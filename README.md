# modobackend-

MODO storefront and admin API built with Express and MongoDB.

## Local setup

1. Use Node.js 22 and run `npm ci`.
2. Copy `.env.example` to `.env`. Set your MongoDB connection string, database name and initial admin credentials.
3. Run `npm start` or `npm run dev` for automatic restarts.
4. Visit `http://localhost:5001/` to check the API status.

Once the admin updates their credentials, the saved account in MongoDB takes precedence over the initial environment values. Sessions use hashed tokens in MongoDB and expire after 24 hours.

On Vercel, uploaded images are stored in MongoDB. For local development, the server serves images from `../frontend/public` relative to this repository. It needs write access to `../frontend/public/uploads`. Use persistent storage for uploads when deploying.
