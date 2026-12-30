MISKUN DRINK — CORS FIX
=======================

PROBLEM FOUND
The shared API only allowed the localhost development origins by default.
The live MISKUN DRINK frontend (https://miskun-drink.onrender.com) is a
different origin, so the browser could not read /api/drink/products.
The frontend then displayed preview/demo products, which cannot place live
orders. This also explains why the catalog may appear empty/unavailable.

FILES
- server-cors-fix.patch: exact small patch for server.js

INSTALL
1. Open the GitHub repository: misskunn/miskun-websites
2. Open server.js and tap Edit (pencil).
3. Find the block beginning:
   const DEFAULT_DEV_ORIGINS = [
4. Add the DEFAULT_PRODUCTION_ORIGINS block shown in the patch directly
   after the DEFAULT_DEV_ORIGINS array.
5. Replace the allowedOrigins line with the three-array version in the patch.
6. Commit the change to main.
7. Render should redeploy the MISKUN Shared Backend automatically.
   Wait until the backend service is Live.

IMPORTANT
- Do not change config.js; the DRINK page already has PROJECT: "drink".
- Do not change the MISKUN ELECTRONICS or MISKUN MAIN WEBSITE projects.
- No stock values or product records are changed by this fix.
- The patch includes the known live MISKUN frontend domains. If you use a
  custom domain, add its exact https:// origin to DEFAULT_PRODUCTION_ORIGINS
  or ALLOWED_ORIGINS in Render environment variables.

TEST AFTER DEPLOY
1. Open https://miskun-websites.onrender.com/api/drink/products
   in the browser. It should show JSON with success:true and count:64.
2. Open https://miskun-drink.onrender.com
3. Refresh the page, clear any old demo item from Your bag, then select a
   product from Our drinks.
4. If stock is greater than zero, place an order and check Shared Admin
   > drink > Load orders.

If the API endpoint does not show count:64, the issue is then database
catalog data rather than the frontend CORS connection.
