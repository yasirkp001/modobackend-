import { connectDB, getDB } from './src/db.js';
import 'dotenv/config';

async function resetAdmin() {
  try {
    console.log('🔄 Connecting to MongoDB...');
    await connectDB();
    
    const db = getDB();
    
    // Delete the admin user document
    const result = await db.collection('users').deleteOne({ _id: 'store-admin' });
    
    if (result.deletedCount > 0) {
      console.log('✅ Admin account deleted from database');
      console.log('📝 The system will now use credentials from .env file:');
      console.log(`   Email: ${process.env.ADMIN_EMAIL}`);
      console.log(`   Password: ${process.env.ADMIN_PASSWORD}`);
    } else {
      console.log('ℹ️  No admin account found in database (already using .env)');
    }
    
    // Delete all admin sessions to force re-login
    const sessionsResult = await db.collection('admin_sessions').deleteMany({});
    console.log(`🗑️  Deleted ${sessionsResult.deletedCount} admin session(s)`);
    
    console.log('✅ Admin reset complete! You can now login with the .env credentials.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error resetting admin:', error.message);
    process.exit(1);
  }
}

resetAdmin();
