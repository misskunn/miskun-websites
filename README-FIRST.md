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

The backend is intentionally configured for a separate MongoDB database named `miskun_shared`. Do not reuse the Electronics database credentials or database. Set a fresh connection string and secrets.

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
Deploy `shared-backend` as a Node Web Service on Render. Build command `npm install`, start command `npm start`. Add the environment variables from `.env.example` in Render. Deploy each frontend folder separately as a Static Site. Set the API URL in its config before deploying.

## Not yet production-certified
Before accepting real payments or live orders, add a payment provider, delivery operations, customer notifications, order tracking UI, privacy/terms pages, rate limiting, automated tests, and production monitoring. The current checkout records orders in MongoDB; it does not charge cards or mobile money.
