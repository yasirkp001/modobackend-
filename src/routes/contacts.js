import { fields, text, email as validEmail } from '../middleware/validate.js';
import express from 'express';
import { ObjectId } from 'mongodb';
import { collections, withId, withIdMany } from '../db.js';
import authenticateSession from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/contacts
 * Returns all contact submissions (admin only)
 */
router.get('/', authenticateSession, async (req, res) => {
  try {
    const docs = await collections.contacts().find().sort({ createdAt: -1 }).toArray();
    res.json({ success: true, contacts: withIdMany(docs) });
  } catch (err) {
    console.error('GET /contacts error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to fetch contacts' });
  }
});

/**
 * POST /api/contacts
 * Creates a new contact submission (public endpoint)
 */
router.post('/', async (req, res) => {
  try {
    const { name, email, message } = req.body;

    const { phone = '' } = req.body;
    if (!text(name, 120) || !validEmail(email) || !text(message, 5000) ||
        typeof phone !== 'string' || !/^[0-9+ ()-]{0,30}$/.test(phone)) {
      return res.status(400).json({ error: 'Invalid contact details.' });
    }
    const newContact = {
      name: name.trim(), email, phone, message,
      status: 'new',
      createdAt: new Date().toISOString(),
    };

    const result = await collections.contacts().insertOne(newContact);
    newContact._id = result.insertedId;

    res.json({ success: true, contact: withId(newContact) });
  } catch (err) {
    console.error('POST /contacts error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to submit contact' });
  }
});

/**
 * DELETE /api/contacts/:id
 * Deletes a contact submission by ID (admin only)
 */
router.delete('/:id', authenticateSession, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await collections.contacts().deleteOne(safeFilter(id));

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Contact not found' });
    }

    res.json({ success: true, message: 'Contact deleted successfully' });
  } catch (err) {
    console.error('DELETE /contacts/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to delete contact' });
  }
});

/**
 * PUT /api/contacts/:id
 * Update a contact (e.g. mark as read) (admin only)
 */
router.put('/:id', authenticateSession, fields({ status: s => ['new','read','replied'].includes(s) }), async (req, res) => {
  try {
    const { id } = req.params;
    const { _id, ...updates } = req.body;

    const updated = await collections.contacts().findOneAndUpdate(
      safeFilter(id),
      { $set: updates },
      { returnDocument: 'after' }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Contact not found' });
    }

    res.json({ success: true, contact: withId(updated) });
  } catch (err) {
    console.error('PUT /contacts/:id error:', err.name);
    res.status(500).json({ success: false, error: 'Failed to update contact' });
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
