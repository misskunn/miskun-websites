# MISKUN Shared Backend

One API serves seven independent websites: drink, restaurant, lamp, delivery, creative, gallery and solar.
Every database record is tagged with a server-validated project key. Admin-only routes require a JWT.

## Setup
1. Install Node.js 22.
2. Copy `.env.example` to `.env`.
3. Create a separate MongoDB database (recommended: `miskun_shared`). Do not point this service at the existing Electronics database.
4. Set `MONGODB_URI`, `JWT_SECRET` (32+ random characters), `ADMIN_USERNAME`, and `ADMIN_PASSWORD_HASH`.
5. Generate a bcrypt hash locally: `node -e "require('bcryptjs').hash('YOUR_NEW_PASSWORD',12).then(console.log)"`.
6. `npm install`, then `npm start`.

## Admin dashboard
After deployment, open `https://YOUR-BACKEND.onrender.com/admin.html` to sign in. The dashboard uses the same backend origin automatically.

## API
- `GET /api/health`
- `GET /api/:project/products`
- `POST /api/:project/orders`
- `POST /api/:project/messages`
- `POST /api/admin/login`
- Admin: product CRUD, orders and messages under `/api/admin/:project/...`

Allowed project keys: `drink`, `restaurant`, `lamp`, `delivery`, `creative`, `gallery`, `solar`.

## Safety
Never commit `.env`. Keep this service on its own database and credentials. Do not alter the MISKUN ELECTRONICS backend or its collections.
