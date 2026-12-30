import express from 'express';
import sharp from 'sharp';
import { origins, rateLimit } from './security.js';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { promises as fs } from 'fs';
import { connectDB, getDB } from './db.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Create Express app
const app = express();

// Configure multer for file uploads
const uploadDir = join(__dirname, '../../frontend/public/uploads');

// Ensure upload directory exists
const hosted = process.env.VERCEL === '1';
if (!hosted) await fs.mkdir(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, fields: 0, files: 1, parts: 2 },
});

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  });
  const origin = req.get('origin');
  if (origin && !origins.includes(origin) && !['GET', 'HEAD'].includes(req.method)) {
    return res.status(403).json({ error: 'Origin not allowed.' });
  }
  next();
});
app.use(cors({ origin: origins, credentials: true, allowedHeaders: ['Content-Type', 'X-Modo-Admin'] }));
app.use(express.json({ limit: '48kb' }));
app.use('/api', (req, res, next) => {
  if (req.body == null) req.body = {};
  if (Array.isArray(req.body) || typeof req.body !== 'object') {
    return res.status(400).json({ error: 'Expected a JSON object.' });
  }
  next();
});
for (const path of ['contacts', 'orders', 'newsletter', 'reviews']) {
  app.post('/api/' + path, rateLimit(path, 10));
}

// Serve frontend public images statically
const frontendPublic = join(__dirname, '../../frontend/public');
if (!hosted) app.use('/images', express.static(frontendPublic));
// Also serve at root path so /Untitled-Design-1-.png works directly
if (!hosted) app.use(express.static(frontendPublic));

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Backend API running'
  });
});

// Route imports
import administrationRoutes from './routes/administration.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import reviewRoutes from './routes/reviews.js';
import contactRoutes from './routes/contacts.js';
import collectionRoutes from './routes/collections.js';
import authenticateSession from './middleware/auth.js';

// Image upload endpoint
if (hosted) {
  app.get(['/uploads/:name', '/images/uploads/:name'], async (req, res, next) => {
    try {
      const file = await getDB().collection('uploaded_images').findOne({ _id: req.params.name });
      if (!file || !/^image\/(png|jpeg|gif|webp|avif)$/.test(file.mime)) return res.sendStatus(404);
      res.set('X-Content-Type-Options', 'nosniff').type(file.mime).send(file.data.buffer);
    } catch (error) {
      next(error);
    }
  });
}

app.post('/api/upload', authenticateSession, rateLimit('uploads', 40), upload.single('image'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Image required.' });
  let data;
  try {
    const image = sharp(req.file.buffer, { limitInputPixels: 25000000, failOn: 'error' });
    const { format, pages } = await image.metadata();
    if (!['jpeg','png','webp','gif','heif'].includes(format) || pages > 1) {
      return res.status(415).json({ error: 'Choose a still photo.' });
    }
    data = await image.rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 }).toBuffer();
  } catch {
    return res.status(415).json({ error: 'Choose a valid image up to 25 megapixels.' });
  }
  if (data.length > 4000000) return res.status(413).json({ error: 'Choose a smaller image.' });
  const filename = randomUUID() + '.webp';
  try {
    if (hosted) {
      await getDB().collection('uploaded_images').insertOne({ _id: filename, mime: 'image/webp', data });
    } else {
      await fs.writeFile(join(uploadDir, filename), data, { flag: 'wx' });
    }
    res.json({ success: true, imageUrl: '/uploads/' + filename, filename });
  } catch (error) { next(error); }
});

app.post('/api/newsletter', async (req, res, next) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  try {
    await getDB().collection('newsletter').updateOne(
      { _id: email }, { $setOnInsert: { createdAt: new Date() } }, { upsert: true }
    );
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', administrationRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/collections', collectionRoutes);

// 404 handler for unmatched routes
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.path}`
  });
});

// Error handler middleware
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.code === 'LIMIT_FILE_SIZE' || err.status === 413 ? 413
    : err instanceof multer.MulterError || err.status === 400 ? 400 : 500;
  console.error('Request error', status, err.name);
  res.status(status).json({ error: status === 413 ? 'Request too large.' :
    status === 400 ? 'Invalid request.' : 'Internal server error.' });
});

await connectDB();
for (const name of ['admin_sessions', 'admin_login_limits']) {
  await getDB().collection(name).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}
if (!hosted) {
  const port = process.env.PORT || 5001;
  app.listen(port, () => console.log('Server running on port', port));
}

export default app;
