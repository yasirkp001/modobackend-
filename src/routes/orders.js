import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import { text, email } from '../middleware/validate.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

/**
 * POST /api/orders
 * Create a new order (public endpoint)
 */
router.post('/', async (req, res) => {
  try {
    const { customerName, customerEmail, customerPhone, shippingAddress, items } = req.body;

    if (!text(customerName, 120) || !email(customerEmail) || !text(customerPhone, 30) ||
        !text(shippingAddress, 1000) || !Array.isArray(items) || items.length < 1 || items.length > 50 ||
        items.some(i => !text(i?.productId, 24) || !ObjectId.isValid(i.productId) ||
          !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 100)) {
      return res.status(400).json({ error: 'Invalid order details.' });
    }
    const ids = items.map(i => new ObjectId(i.productId));
    const products = await collections.products().find({ _id: { $in: ids } }).toArray();
    const lines = [];
    let totalMinor = 0;
    for (const [index, id] of ids.entries()) {
      const product = products.find(p => p._id.equals(id));
      if (!product || product.inStock === false || !Number.isFinite(product.price) ||
          product.price <= 0 || product.price > 100000000) {
        return res.status(409).json({ error: 'Contact the store for availability and pricing.' });
      }
      const { quantity } = items[index];
      const minor = Math.round(product.price * 100);
      if (!minor) return res.status(409).json({ error: 'Price unavailable.' });
      totalMinor += quantity * minor;
      lines.push({ productId: String(id), productName: product.name, quantity, price: minor / 100 });
    }
    const orderNumber = 'ORD-' + new ObjectId().toHexString();
    const total = totalMinor / 100;

    const newOrder = {
      orderNumber,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      items: lines,
      total,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    const result = await collections.orders().insertOne(newOrder);
    newOrder._id = result.insertedId;

    res.json({ success: true, order: withId(newOrder) });
  } catch (err) {
    console.error('POST /orders error:', err.name);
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
    console.error('GET /orders error:', err.name);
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
    console.error('GET /orders/:id error:', err.name);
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
    console.error('PUT /orders/:id/status error:', err.name);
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
