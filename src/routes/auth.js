import express from 'express';
import { getDB } from '../db.js';
import { generateId, sessions, tokenId } from '../storage.js';
import authenticateSession from '../middleware/auth.js';

import { readAdmin, matchesPassword, saveAdmin } from '../adminAccount.js';

const router = express.Router();

/**
 * POST /api/auth/login
 * Authenticates admin credentials and creates a session
 */
router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  try {
    const ip = process.env.VERCEL === '1' ? req.get('x-real-ip') || req.ip : req.ip;
    const attempts = getDB().collection('admin_login_limits');
    const windowMs = 5 * 60 * 1000;
    const bucket = Math.floor(Date.now() / windowMs);
    const key = tokenId(ip + ':' + bucket);
    const limit = await attempts.findOneAndUpdate(
      { _id: key },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
      { upsert: true, returnDocument: 'after' }
    );
    if (limit.count > 10) {
      return res.status(429).json({ error: 'Too many sign-in attempts. Try again in five minutes.' });
    }
    const account = await readAdmin();
    if (email.trim().toLowerCase() !== account.email || !await matchesPassword(account, password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    await attempts.deleteOne({ _id: key });
    const token = generateId();
    const now = new Date();
    await sessions().insertOne({
      _id: tokenId(token),
      adminEmail: account.email,
      version: account.version,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    });
    res.set('Cache-Control', 'no-store').json({ success: true, token, adminEmail: account.email });
  } catch {
    res.status(503).json({ error: 'Sign-in is temporarily unavailable.' });
  }
});

router.put('/credentials', authenticateSession, async (req, res) => {
  const { currentPassword, newPassword, email } = req.body ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (newPassword !== undefined && (typeof newPassword !== 'string' || newPassword.trim().length < 10 || newPassword.length > 128)) {
    return res.status(400).json({ error: 'Use 10 to 128 characters for the new password.' });
  }
  try {
    const account = req.adminAccount;
    if (!await matchesPassword(account, currentPassword)) {
      return res.status(403).json({ error: 'The current password is incorrect.' });
    }
    if (address === account.email && (!newPassword || newPassword === currentPassword)) {
      return res.status(400).json({ error: 'Change your email or enter a different password.' });
    }
    if (!await saveAdmin(account, address, newPassword ?? currentPassword)) {
      return res.status(409).json({ error: 'Login details changed in another session. Sign in again.' });
    }
    // The version check already invalidated older sessions.
    await sessions().deleteMany({ version: account.version }).catch(() => {});
    res.json({ success: true });
  } catch {
    res.status(503).json({ error: 'Could not confirm the change. Check your login details before retrying.' });
  }
});

/**
 * POST /api/auth/logout
 * Logs out the authenticated admin by deleting their session
 */
router.post('/logout', authenticateSession, async (req, res, next) => {
  try {
    await sessions().deleteOne({ _id: req.session._id });
  } catch (err) {
    return next(err);
  }

  // Return success response
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

/**
 * GET /api/auth/verify
 * Verifies if the current session is valid
 */
router.get('/verify', authenticateSession, (req, res) => {
  // If we reach here, the session is valid (middleware passed)
  res.json({
    valid: true,
    adminEmail: req.session.adminEmail
  });
});

export default router;
