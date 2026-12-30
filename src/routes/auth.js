import express from 'express';
import { adminRequest, rateLimit, cookieName, cookieOptions } from '../security.js';
import { generateId, sessions, tokenId } from '../storage.js';
import authenticateSession from '../middleware/auth.js';

import { readAdmin, matchesPassword, saveAdmin } from '../adminAccount.js';

const router = express.Router();


/**
 * POST /api/auth/login
 * Authenticates admin credentials and creates a session
 */
router.post('/login', adminRequest, rateLimit('login', 10), async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password || password.length > 128 || email.length > 254) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  try {
    const account = await readAdmin();
    if (email.trim().toLowerCase() !== account.email || !await matchesPassword(account, password)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = generateId();
    const now = new Date();
    await sessions().insertOne({
      _id: tokenId(token),
      adminEmail: account.email,
      version: account.version,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: 86400000 });
    res.json({ success: true, adminEmail: account.email });
  } catch {
    res.status(503).json({ error: 'Sign-in is temporarily unavailable.' });
  }
});

router.put('/credentials', authenticateSession, rateLimit('credentials', 5), async (req, res) => {
  const { currentPassword, newPassword, email } = req.body ?? {};
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (newPassword !== undefined && (typeof newPassword !== 'string' || newPassword.trim().length < 15 || newPassword.length > 128)) {
    return res.status(400).json({ error: 'Use 15 to 128 characters for the new password.' });
  }
  try {
    const account = req.adminAccount;
    if (typeof currentPassword !== "string" || currentPassword.length > 128 || !await matchesPassword(account, currentPassword)) {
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
    res.clearCookie(cookieName, cookieOptions);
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

  res.clearCookie(cookieName, cookieOptions);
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
