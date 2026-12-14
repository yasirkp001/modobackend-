import 'dotenv/config';
import crypto from 'crypto';

// Lightweight in-memory state (data entities live in MongoDB now)
const storage = {
  // Admin login sessions (in-memory by design; re-login after restart)
  sessions: new Map(),
  admin: {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD
  }
};

/**
 * Generates a unique ID
 */
export function generateId() {
  return crypto.randomUUID();
}

/**
 * Formats an order number from a sequence number
 */
export function formatOrderNumber(seq) {
  const year = new Date().getFullYear();
  return `ORD-${year}-${String(seq).padStart(3, '0')}`;
}

export default storage;
