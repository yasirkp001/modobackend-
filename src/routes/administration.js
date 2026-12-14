import express from 'express';
import { getDB } from '../db.js';
import { sessions } from '../storage.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateSession);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/storage', async (req, res) => {
  try {
    const db = getDB();
    const [stats, names] = await Promise.all([
      db.command({ dbStats: 1 }),
      db.listCollections({ type: 'collection' }, { nameOnly: true }).toArray(),
    ]);
    const collections = await Promise.all(names.map(async ({ name }) => {
      try {
        const info = await db.command({ collStats: name });
        return { name, records: info.count, bytes: info.size };
      } catch {
        return { name, records: null, bytes: null };
      }
    }));
    res.json({
      dataBytes: stats.dataSize,
      storageBytes: stats.storageSize,
      indexBytes: stats.indexSize,
      collections: collections.sort((a, b) => b.bytes - a.bytes),
      measuredAt: new Date(),
    });
  } catch {
    res.status(503).json({ error: 'Database statistics are unavailable.' });
  }
});

async function accountSessions(req, res, next) {
  try {
    const current = req.session;
    const filter = { adminEmail: current.adminEmail, version: current.version };
    if (req.method === 'DELETE') {
      await sessions().deleteMany({ ...filter, _id: { $ne: current._id } });
    }
    const active = await sessions().find({ ...filter, expiresAt: { $gt: new Date() } }).toArray();
    res.json({
      email: current.adminEmail,
      sessions: active.map(({ _id, createdAt, expiresAt }) => ({
        isCurrent: _id === current._id, createdAt, expiresAt,
      })),
    });
  } catch (error) {
    next(error);
  }
}

router.get('/sessions', accountSessions);
router.delete('/sessions/others', accountSessions);

export default router;
