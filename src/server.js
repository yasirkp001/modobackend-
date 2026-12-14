import express from 'express';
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

const multerStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = file.originalname.split('.').pop();
    cb(null, 'product-' + uniqueSuffix + '.' + ext);
  }
});

const upload = multer({
  storage: hosted ? multer.memoryStorage() : multerStorage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: function (req, file, cb) {
    // Accept images only
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed!'), false);
    }
    cb(null, true);
  }
});

// Configure middleware
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve frontend public images statically
const frontendPublic = join(__dirname, '../../frontend/public');
app.use('/images', express.static(frontendPublic));
// Also serve at root path so /Untitled-Design-1-.png works directly
app.use(express.static(frontendPublic));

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
      if (!file) return res.sendStatus(404);
      res.set('X-Content-Type-Options', 'nosniff').type(file.mime).send(file.data.buffer);
    } catch (error) {
      next(error);
    }
  });
}

app.post('/api/upload', authenticateSession, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No image file uploaded'
      });
    }

    if (hosted) {
      const mime = req.file.mimetype;
      if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(mime)) {
        return res.status(400).json({ error: 'Unsupported image type' });
      }
      req.file.filename = randomUUID() + '.' + mime.split('/')[1];
      await getDB().collection('uploaded_images').insertOne({
        _id: req.file.filename, mime, data: req.file.buffer,
      });
    }
    // Return the URL path to the uploaded image
    const imageUrl = `/uploads/${req.file.filename}`;
    
    res.json({
      success: true,
      imageUrl: imageUrl,
      filename: req.file.filename
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to upload image'
    });
  }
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
  // Log error
  console.error('Error:', err);

  // Return JSON error response
  const statusCode = err.statusCode || err.status || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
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
