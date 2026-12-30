export const text = (value, max) => typeof value === 'string' && value.length <= max && !!value.trim();
export const email = value => text(value, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const category = value => ['mattress', 'bed-frame', 'bedding', 'furniture'].includes(value);
const image = value => typeof value === 'string' && value.length <= 2048 &&
  (!value || /^\/(?!\/)[\w./-]+$/.test(value) || /^https:\/\/[^\s]+$/i.test(value));
const short = value => typeof value === 'string' && value.length <= 300;
const list = value => Array.isArray(value) && value.length <= 40 && value.every(short);
const layer = value => value && text(value.name, 100) && /^#[0-9a-f]{6}$/i.test(value.color);

export function fields(schema) {
  return (req, res, next) => {
    const entries = Object.entries(req.body || {});
    if (!entries.length || entries.some(([key, value]) =>
      !Object.hasOwn(schema, key) || !schema[key](value))) {
      return res.status(400).json({ error: 'Check the submitted fields.' });
    }
    next();
  };
}

export const productFields = fields({
  name: value => text(value, 150), description: value => text(value, 6000), category,
  price: value => Number.isFinite(value) && value >= 0 && value <= 100000000,
  featured: value => typeof value === 'boolean', inStock: value => typeof value === 'boolean',
  imageUrl: image, dimensions: short, materials: short, layerLabel: short,
  layers: value => Array.isArray(value) && value.length <= 30 && value.every(item =>
    layer(item) && Object.keys(item).every(k => ['name', 'color'].includes(k))),
  sizes: list, features: list, firmness: short, color: short,
  gallery: value => Array.isArray(value) && value.length <= 16 && value.every(image),
});

export const collectionFields = fields({
  title: value => text(value, 150), subtitle: value => text(value, 500), image, category,
  order: value => Number.isSafeInteger(value) && value > 0,
});
