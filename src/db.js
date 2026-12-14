import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config();

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error('MONGODB_URI is not set in .env');
}

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 10000,
});

let db = null;

/**
 * Connect to MongoDB and cache the database handle
 * @param {string} [dbName] Optional database name override
 * @returns {Promise<import('mongodb').Db>}
 */
export async function connectDB() {
  if (db) return db;
  await client.connect();
  db = client.db(process.env.MONGODB_DB || 'modo-mattress');
  console.log('✅ Connected to MongoDB');
  return db;
}

/**
 * Get the connected database (must call connectDB first)
 */
export function getDB() {
  if (!db) throw new Error('Database not connected. Call connectDB() first.');
  return db;
}

/**
 * Collection helpers for each entity
 */
export const collections = {
  products: () => getDB().collection('products'),
  orders: () => getDB().collection('orders'),
  reviews: () => getDB().collection('reviews'),
  contacts: () => getDB().collection('contacts'),
  collections: () => getDB().collection('featured_collections'),
  users: () => getDB().collection('users'),
};

export default { connectDB, getDB, collections };

/**
 * Serialize a Mongo doc for API responses, adding a plain-string `id`
 * alongside the native `_id` (admin/frontend use `id` everywhere).
 */
export function withId(doc) {
  if (!doc) return doc;
  return { ...doc, id: String(doc._id) };
}

/**
 * Map an array of Mongo docs with withId()
 */
export function withIdMany(docs) {
  return (docs || []).map(withId);
}
