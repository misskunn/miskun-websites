# MISKUN Websites — Starter Delivery

This package contains seven independent frontends plus a separate shared API:
- MISKUN DRINK
- MISKUN RESTAURANT
- MISKUN LAMP
- MISKUN DELIVERY
- MISKUN CREATIVE
- MOMENTS, UNFOLDING (gallery)
- MISKUN SOLAR SYSTEM

The existing MISKUN ELECTRONICS frontend/backend/database are intentionally not included or modified.

## Important
This is a working starter package with responsive pages, interactive cart/checkout preview, product search, restaurant bowl builder, lamp toggle, gallery panels, planet selector, contact forms, and a shared API designed for isolated project data. Preview items are local demo data until the API is connected.

The backend is intentionally configured for a separate MongoDB database named `miskun_shared`. Do not reuse the Electronics database credentials or database. Set a fresh connection string and secrets. The backend only accepts browser requests from the exact origins listed in `ALLOWED_ORIGINS`; update that variable with the seven actual Render Static Site URLs after creating them.

## Run a frontend locally
From the package folder:
`python3 -m http.server 8081 --directory drink`
Then open `http://localhost:8081`.
Use ports 8081–8087 for the seven sites.

## Run backend locally
1. Open `shared-backend`.
2. Copy `.env.example` to `.env` and fill it with your own values.
3. `npm install`
4. `npm start`

Set each frontend's `API_BASE` in `assets/js/config.js` to the deployed API root, e.g. `https://your-api.onrender.com` (no trailing slash).

## Deploy
Deploy `shared-backend` as a Node Web Service on Render. Build command `npm install`, start command `npm start`. Add the environment variables from `.env.example` in Render. The admin dashboard is served at `/admin.html` on the backend URL. Deploy each frontend folder separately as a Static Site. Set the API URL in its config before deploying, then update `ALLOWED_ORIGINS` with the exact seven deployed Static Site origins and redeploy the backend.

## Important production limits
The checkout records orders in MongoDB and verifies product prices/stock on the server; it does not charge cards or mobile money. Before real commercial launch, add a payment provider, delivery operations, customer notifications, customer order tracking, privacy/terms pages, rate limiting, automated integration/concurrency tests, backups, and production monitoring. Test with non-production data first.
