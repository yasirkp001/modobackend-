import { readAdmin } from '../adminAccount.js';
import { sessions, tokenId } from '../storage.js';

export default async function authenticateSession(req, res, next) {
  const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1];
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const session = await sessions().findOne({ _id: tokenId(token), expiresAt: { $gt: new Date() } });
    if (!session) return res.status(401).json({ error: 'Invalid or expired session' });
    const account = await readAdmin();
    if (session.version !== account.version || session.adminEmail !== account.email) {
      return res.status(401).json({ error: 'Sign in again with your current credentials.' });
    }
    req.adminAccount = account;
    req.session = session;
  } catch {
    return res.status(503).json({ error: 'Unable to verify this session.' });
  }
  res.set('Cache-Control', 'no-store');
  next();
}
