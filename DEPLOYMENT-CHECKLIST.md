# MISKUN Websites — Deployment Checklist

Use this checklist when deploying the shared backend and all seven static frontend sites on Render (no changes were made to GitHub, Render, or MongoDB Atlas during verification).

## 1. Shared Backend (`shared-backend/`)
- [ ] Root Directory set to `shared-backend` (or deploy its contents).
- [ ] Build Command: `npm install`
- [ ] Start Command: `npm start`
- [ ] Environment Variables configured on Render:
  - `MONGODB_URI` — MongoDB Atlas connection string
  - `DB_NAME` — database name (defaults to `miskun_shared`)
  - `JWT_SECRET` — random string, **minimum 32 characters**
  - `ADMIN_USERNAME` — admin dashboard username
  - `ADMIN_PASSWORD_HASH` — bcrypt hash of the admin password
  - `ALLOWED_ORIGINS` — comma-separated list of the 7 frontend URLs (e.g., `https://miskun-solar.onrender.com,...`)
  - `PORT` — automatically set by Render (defaults to `5000` locally)
- [ ] Verify `GET /api/health` returns `{ "success": true, "database": "connected" }`.
- [ ] Verify `POST /api/admin/login` issues a JWT token and `admin.html` can load products, orders, and messages.

## 2. Seven Static Frontends
For each site below, deploy as a Static Site on Render with Publish Directory `.` (no build command needed), and confirm `assets/js/config.js` has the live `API_BASE` URL:

- [ ] `solar/` — `PROJECT: "solar"`
- [ ] `creative/` — `PROJECT: "creative"`
- [ ] `restaurant/` — `PROJECT: "restaurant"`
- [ ] `drink/` — `PROJECT: "drink"`
- [ ] `gallery/` — `PROJECT: "gallery"`
- [ ] `delivery/` — `PROJECT: "delivery"`
- [ ] `lamp/` — `PROJECT: "lamp"`

## 3. Post-Deployment Smoke Tests
- [ ] Load each of the 7 sites on desktop and mobile viewports.
- [ ] Confirm products load from `/api/:project/products` (not just `DEMO_PRODUCTS`).
- [ ] Submit a test order on one site and verify it appears in `admin.html`.
- [ ] Submit a test message on one site and verify it appears in `admin.html`.
- [ ] Update an order status in `admin.html` and confirm persistence after refresh.
- [ ] Confirm CORS blocks unknown origins and allows all 7 deployed site origins.
