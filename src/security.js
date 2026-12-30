import { getDB } from './db.js';
import { tokenId } from './storage.js';

const hosted = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const local = port => ['localhost', '127.0.0.1'].map(host => 'http://' + host + ':' + port);
const adminOrigins = ['https://modoadmin.vercel.app', process.env.ADMIN_ORIGIN].filter(Boolean);
export const origins = ['https://modofrontend.vercel.app', process.env.STOREFRONT_ORIGIN].filter(Boolean);
if (!hosted) {
  adminOrigins.push(...local(5174));
  for (const port of [5173, 5192, 4173]) origins.push(...local(port));
}
origins.push(...adminOrigins);

export const cookieName = hosted ? '__Host-modo' : 'modoDev';
export const cookieOptions = { httpOnly: true, secure: hosted, sameSite: 'strict', path: '/' };

export function adminRequest(req, res, next) {
  const origin = req.get('origin');
  if (req.get('X-Modo-Admin') !== '1' || (origin && !adminOrigins.includes(origin))) {
    return res.status(403).json({ error: 'Please use the admin panel.' });
  }
  res.set('Cache-Control', 'private, no-store');
  next();
}

// Bound each form independently across serverless instances.
export function rateLimit(scope, maximum) {
  return async (req, res, next) => {
    const duration = 300000;
    const bucket = Math.floor(Date.now() / duration);
    const expiresAt = new Date((bucket + 1) * duration);
    const ip = process.env.VERCEL === '1' ? req.get('x-real-ip') || req.ip : req.ip;
    const key = tokenId([scope, ip, bucket].join(':'));
    try {
      const limit = await getDB().collection('admin_login_limits').findOneAndUpdate(
        { _id: key }, { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: 'after' }
      );
      if (limit.count > maximum) {
        res.set('Retry-After', String(Math.ceil((expiresAt - Date.now()) / 1000)));
        return res.status(429).json({ error: 'Too many requests. Try again in five minutes.' });
      }
    } catch (error) { return next(error); }
    next();
  };
}
