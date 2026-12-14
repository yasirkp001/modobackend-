import { readAdmin } from '../adminAccount.js';
import storage from '../storage.js';

/**
 * Middleware to authenticate session tokens
 * Validates Bearer token from Authorization header and checks session validity
 */
async function authenticateSession(req, res, next) {
  // Extract token from Authorization header
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const token = authHeader.substring(7); // Remove 'Bearer ' prefix

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  // Look up session in storage
  const session = storage.sessions.get(token);

  if (!session) {
    return res.status(401).json({ error: 'Invalid session' });
  }

  // Check if session expired
  const now = new Date();
  if (session.expiresAt < now) {
    // Delete expired session
    storage.sessions.delete(token);
    return res.status(401).json({ error: 'Session expired' });
  }

  try {
    const account = await readAdmin();
    if (session.version !== account.version || !storage.sessions.has(token)) {
      storage.sessions.delete(token);
      return res.status(401).json({ error: 'Sign in again with your current credentials.' });
    }
    req.adminAccount = account;
  } catch {
    return res.status(503).json({ error: 'Unable to verify this session.' });
  }

  // Attach session info to request object
  req.session = session;

  // Continue to next middleware/route handler
  next();
}

export default authenticateSession;
