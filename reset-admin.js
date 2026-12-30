// Explicit local recovery only. Never delete the account or print passwords.
import { connectDB } from './src/db.js';
import { readAdmin, saveAdmin } from './src/adminAccount.js';
import { sessions } from './src/storage.js';
import { email } from './src/middleware/validate.js';

const password = process.env.MODO_RESET_PASSWORD;
if (process.env.VERCEL || !password || password.trim().length < 15 || password.length > 128) {
  throw new Error('Run locally with a new 15–128 character MODO_RESET_PASSWORD.');
}
await connectDB();
const account = await readAdmin();
if (!email(account.email) || !await saveAdmin(account, account.email, password)) {
  throw new Error('Check the admin account before retrying.');
}
await sessions().deleteMany({ version: { $lte: account.version } });
console.log('Admin password updated. Previous sessions revoked.');
process.exit(0);
