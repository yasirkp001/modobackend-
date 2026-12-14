import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import { formatOrderNumber } from '../storage.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

/**
 * POST /api/orders
 * Create a new order (public endpoint)
 */
router.post('/', async (req, res) => {
  try {
    const { customerName, customerEmail, customerPhone, shippingAddress, items } = req.body;

    if (!customerName || !customerEmail || !customerPhone || !shippingAddress || !items) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: customerName, customerEmail, customerPhone, shippingAddress, items'
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Items must be a non-empty array'
      });
    }

    for (const item of items) {
      if (!item.productId || !item.productName || !item.quantity || !item.price) {
        return res.status(400).json({
          success: false,
          error: 'Each item must have: productId, productName, quantity, price'
        });
      }
    }

    const existingCount = await collections.orders().countDocuments();
    const orderNumber = formatOrderNumber(existingCount + 1);
    const total = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);

    const newOrder = {
      orderNumber,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      items,
      total,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    const result = await collections.orders().insertOne(newOrder);
    newOrder._id = result.insertedId;

    res.json({ success: true, order: withId(newOrder) });
  } catch (err) {
    console.error('POST /orders error:', err);
    res.status(500).json({ success: false, error: 'Failed to create order' });
  }
});

/**
 * GET /api/orders
 * Get all orders (authentication required)
 */
router.get('/', authenticateSession, async (req, res) => {
  try {
    const docs = await collections.orders().find().sort({ createdAt: -1 }).toArray();
    res.json({ success: true, orders: withIdMany(docs) });
  } catch (err) {
    console.error('GET /orders error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch orders' });
  }
});

/**
 * GET /api/orders/:id
 * Get a single order by ID (authentication required)
 */
router.get('/:id', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;
    const order = await collections.orders().findOne(safeFilter(id));
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    res.json({ success: true, order: withId(order) });
  } catch (err) {
    console.error('GET /orders/:id error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch order' });
  }
});

/**
 * PUT /api/orders/:id/status
 * Update order status (authentication required)
 */
router.put('/:id/status', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ success: false, message: 'Status is required' });
    }

    const validStatuses = ['pending', 'processing', 'shipped', 'delivered'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const updated = await collections.orders().findOneAndUpdate(
      safeFilter(id),
      { $set: { status } },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, order: withId(updated) });
  } catch (err) {
    console.error('PUT /orders/:id/status error:', err);
    res.status(500).json({ success: false, error: 'Failed to update order status' });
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
