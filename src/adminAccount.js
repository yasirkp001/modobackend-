import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { collections } from './db.js';
import storage from './storage.js';

const deriveKey = promisify(scrypt);
const adminId = 'store-admin';

export async function readAdmin() {
  const saved = await collections.users().findOne({ _id: adminId });
  if (saved) return saved;
  return { email: storage.admin.email?.trim().toLowerCase(), version: 0 };
}

export async function matchesPassword(account, password) {
  if (typeof password !== 'string' || !password) return false;
  if (account.version === 0) return password === storage.admin.password;
  const actual = await deriveKey(password, account.salt, 64);
  return timingSafeEqual(actual, Buffer.from(account.passwordHash, 'hex'));
}

export async function saveAdmin(account, email, password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64);
  const updated = { email, salt, passwordHash: hash.toString('hex'), version: account.version + 1 };
  try {
    const result = await collections.users().updateOne(
      { _id: adminId, version: account.version },
      { $set: updated },
      { upsert: account.version === 0 }
    );
    return result.matchedCount + result.upsertedCount === 1;
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
}
