import { collectionFields } from '../middleware/validate.js';
import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/collections
 * Retrieve all featured collections
 */
router.get('/', async (req, res) => {
  try {
    const items = await collections.collections().find().sort({ order: 1, createdAt: 1 }).toArray();
    res.json({ success: true, collections: withIdMany(items) });
  } catch (err) {
    console.error('GET /collections error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to fetch collections' });
  }
});

/**
 * POST /api/collections
 * Create a new collection (requires authentication)
 */
router.post('/', authenticateSession, collectionFields, async (req, res) => {
  try {
    const { title, subtitle, image, category } = req.body;

    if (!title || !subtitle || !category) {
      return res.status(400).json({
        error: 'Missing required fields: title, subtitle, category'
      });
    }

    const newCollection = {
      ...req.body,
      createdAt: new Date().toISOString(),
    };

    const result = await collections.collections().insertOne(newCollection);
    newCollection._id = result.insertedId;

    res.json({ success: true, collection: withId(newCollection) });
  } catch (err) {
    console.error('POST /collections error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to create collection' });
  }
});

/**
 * PUT /api/collections/:id
 * Update a collection (requires authentication)
 */
router.put('/:id', authenticateSession, collectionFields, async (req, res) => {
  try {
    const { id } = req.params;
    const { _id, ...updates } = req.body;

    const filter = safeFilter(id);
    if (!filter) return res.status(400).json({ success: false, error: 'Invalid collection id' });

    const updated = await collections.collections().findOneAndUpdate(
      filter,
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Collection not found' });
    }

    res.json({ success: true, collection: withId(updated) });
  } catch (err) {
    console.error('PUT /collections/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to update collection' });
  }
});

/**
 * DELETE /api/collections/:id
 * Delete a collection (requires authentication)
 */
router.delete('/:id', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;

    const filter = safeFilter(id);
    if (!filter) return res.status(400).json({ success: false, error: 'Invalid collection id' });

    const result = await collections.collections().deleteOne(filter);

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Collection not found' });
    }

    res.json({ success: true, message: 'Collection deleted successfully' });
  } catch (err) {
    console.error('DELETE /collections/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to delete collection' });
  }
});

function safeFilter(id) {
  try {
    return { _id: new ObjectId(id) };
  } catch {
    return { id };
  }
}

export default router;
