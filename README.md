# modobackend-

MODO storefront and admin API built with Express and MongoDB.

## Local setup

1. Use Node.js 22 and run `npm ci`.
2. Copy `.env.example` to `.env`. Set your MongoDB connection string, database name and initial admin email.
3. Run `npm start` or `npm run dev` for automatic restarts.
4. Visit `http://localhost:5001/` to check the API status.

For initial setup or account recovery, provide a new password through a private one-time environment variable named `MODO_RESET_PASSWORD` and run `node reset-admin.js` locally. Clear the variable immediately. The script preserves the existing admin email and revokes previous sessions. The server only authenticates against the saved database record.

Use the admin and storefront same-origin API proxies. For custom domains set `ADMIN_ORIGIN` and `STOREFRONT_ORIGIN` to the respective HTTPS origins without trailing slashes. Set `NODE_ENV=production` outside local development.

Run `node test/security.mjs` with a disposable local MongoDB instance. Set `TEST_MONGO_PORT` to use a different loopback port. The test uses a separate random database and removes it afterwards.

 Sessions use hashed tokens in MongoDB and expire after 24 hours.

On Vercel, uploaded images are stored in MongoDB. For local development, the server serves images from `../frontend/public` relative to this repository. It needs write access to `../frontend/public/uploads`. Use persistent storage for uploads when deploying.
