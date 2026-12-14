import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/reviews
 * Retrieve all reviews (public)
 */
router.get('/', async (req, res) => {
  try {
    const docs = await collections.reviews().find().sort({ createdAt: -1 }).toArray();
    res.json({ success: true, reviews: withIdMany(docs) });
  } catch (err) {
    console.error('GET /reviews error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews' });
  }
});

/**
 * GET /api/reviews/product/:productId
 * Retrieve all reviews for a specific product (public)
 */
router.get('/product/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const docs = await collections.reviews()
      .find({ productId })
      .sort({ createdAt: -1 })
      .toArray();
    res.json({ success: true, reviews: withIdMany(docs) });
  } catch (err) {
    console.error('GET /reviews/product error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch reviews' });
  }
});

/**
 * POST /api/reviews
 * Create a new review (public)
 */
router.post('/', async (req, res) => {
  try {
    const { productId, productName, customerName, rating, comment } = req.body;

    if (!productId || !productName || !customerName || !rating || !comment) {
      return res.status(400).json({
        error: 'Missing required fields: productId, productName, customerName, rating, comment'
      });
    }

    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res.status(400).json({
        error: 'Rating must be a number between 1 and 5'
      });
    }

    const newReview = {
      ...req.body,
      createdAt: new Date().toISOString(),
    };

    const result = await collections.reviews().insertOne(newReview);
    newReview._id = result.insertedId;

    res.json({ success: true, review: withId(newReview) });
  } catch (err) {
    console.error('POST /reviews error:', err);
    res.status(500).json({ success: false, error: 'Failed to create review' });
  }
});

/**
 * DELETE /api/reviews/:id
 * Delete a review by ID (requires authentication)
 */
router.delete('/:id', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await collections.reviews().deleteOne(safeFilter(id));

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    res.json({ success: true, message: 'Review deleted successfully' });
  } catch (err) {
    console.error('DELETE /reviews/:id error:', err);
    res.status(500).json({ success: false, error: 'Failed to delete review' });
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
