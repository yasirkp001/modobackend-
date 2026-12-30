import { productFields } from '../middleware/validate.js';
import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

function validateProduct(data, required = false) {
  for (const field of ['name', 'description', 'category']) {
    if ((required || field in data) && (typeof data[field] !== 'string' || !data[field].trim())) {
      return `A non-empty ${field} is required`;
    }
  }
  if ('price' in data && (!Number.isFinite(data.price) || data.price < 0)) return 'Invalid price';
  if ('featured' in data && typeof data.featured !== 'boolean') return 'Invalid featured status';
  if ('layers' in data && (!Array.isArray(data.layers) || data.layers.some(layer => typeof layer?.name !== 'string'))) {
    return 'Each layer must have a name';
  }
}

/**
 * GET /api/products
 * Retrieve all products
 */
router.get('/', async (req, res) => {
  try {
    const docs = await collections.products().find().sort({ createdAt: -1 }).toArray();
    res.json({ success: true, products: withIdMany(docs) });
  } catch (err) {
    console.error('GET /products error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to fetch products' });
  }
});

/**
 * POST /api/products
 * Create a new product (requires authentication)
 */
router.post('/', authenticateSession, productFields, async (req, res) => {
  try {
    const error = validateProduct(req.body, true);
    if (error) return res.status(400).json({ success: false, error });

    const newProduct = {
      ...req.body,
      createdAt: new Date().toISOString(),
    };

    const result = await collections.products().insertOne(newProduct);
    newProduct._id = result.insertedId;

    res.json({ success: true, product: withId(newProduct) });
  } catch (err) {
    console.error('POST /products error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to create product' });
  }
});

/**
 * GET /api/products/:id
 * Retrieve a single product by ID
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    let product = null;
    try {
      product = await collections.products().findOne({ _id: new ObjectId(id) });
    } catch {
      product = await collections.products().findOne({ id });
    }

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, product: withId(product) });
  } catch (err) {
    console.error('GET /products/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to fetch product' });
  }
});

/**
 * DELETE /api/products/:id
 * Delete a product by ID (requires authentication)
 */
router.delete('/:id', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;

    let result = null;
    try {
      result = await collections.products().deleteOne({ _id: new ObjectId(id) });
    } catch {
      result = await collections.products().deleteOne({ id });
    }

    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (err) {
    console.error('DELETE /products/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to delete product' });
  }
});

/**
 * PUT /api/products/:id
 * Update an existing product (requires authentication)
 */
async function updateProduct(req, res) {
  try {
    const { id } = req.params;
    const error = validateProduct(req.body);
    if (error) return res.status(400).json({ success: false, error });
    const { _id, ...updates } = req.body;
    const filter = safeFilter(id);
    if (!filter) return res.status(400).json({ success: false, error: 'Invalid product id' });

    const result = await collections.products().findOneAndUpdate(
      filter,
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!result) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.json({ success: true, product: withId(result) });
  } catch (err) {
    console.error('PUT /products/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to update product' });
  }
}

router.put('/:id', authenticateSession, productFields, updateProduct);
router.patch('/:id', authenticateSession, productFields, updateProduct);

/**
 * Build a Mongo filter accepting either an ObjectId or a legacy string id
 */
function safeFilter(id) {
  try {
    return { _id: new ObjectId(id) };
  } catch {
    return { id };
  }
}

export default router;
