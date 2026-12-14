import 'dotenv/config';
import crypto from 'crypto';

import { getDB } from './db.js';

export const sessions = () => getDB().collection('admin_sessions');
export const tokenId = token => crypto.createHash('sha256').update(token).digest('hex');

const storage = {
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
