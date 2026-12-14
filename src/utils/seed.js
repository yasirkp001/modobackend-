import { collections } from '../db.js';

export async function seedIfEmpty() {
  const now = new Date().toISOString();

  // ── Featured Collections ──────────────────────────
  const collectionCount = await collections.collections().countDocuments();
  if (collectionCount === 0) {
    const featuredCollections = [
      { title: 'Upholstered Beds',      subtitle: 'Soft luxury, structured form',       image: '/Untitled-Design-1-.png', category: 'bed-frame', order: 1, createdAt: now },
      { title: 'Wooden Beds',           subtitle: 'Natural grain, timeless appeal',      image: '/Untitled-Design-2-.png', category: 'bed-frame', order: 2, createdAt: now },
      { title: 'Hydraulic Storage Beds',subtitle: 'Hidden storage, elevated design',     image: '/Untitled-Design-3-.png', category: 'bed-frame', order: 3, createdAt: now },
      { title: 'Natural Mattresses',    subtitle: 'Breathable comfort, organic materials',image: '/Untitled-Design-4-.png', category: 'mattress',  order: 4, createdAt: now },
      { title: 'Bedroom Furniture',     subtitle: 'Refined details, functional art',     image: '/Untitled-Design-5-.png', category: 'furniture', order: 5, createdAt: now },
      { title: 'Bespoke Collection',    subtitle: 'Made to your vision',                 image: '/Untitled-Design-6-.png', category: 'bedding',   order: 6, createdAt: now },
    ];
    await collections.collections().insertMany(featuredCollections);
    console.log(`✅ Seeded ${featuredCollections.length} featured collections`);
  } else {
    console.log(`ℹ️  ${collectionCount} collections already exist — skipping`);
  }

  console.log('✨ Seed check complete');
}

export default seedIfEmpty;
