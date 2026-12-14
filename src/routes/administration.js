import express from 'express';
import { getDB } from '../db.js';
import storage from '../storage.js';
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

function accountSessions(current, revokeOthers = false) {
  const sessions = [];
  const now = new Date();
  for (const [token, session] of storage.sessions) {
    if (session.adminEmail !== current.adminEmail) continue;
    const isCurrent = session === current;
    if (session.expiresAt <= now || (revokeOthers && !isCurrent)) {
      storage.sessions.delete(token);
      continue;
    }
    sessions.push({ isCurrent, createdAt: session.createdAt, expiresAt: session.expiresAt });
  }
  return { email: current.adminEmail, sessions };
}

router.get('/sessions', (req, res) => {
  res.json(accountSessions(req.session));
});

router.delete('/sessions/others', (req, res) => {
  res.json(accountSessions(req.session, true));
});

export default router;
