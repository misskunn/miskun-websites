MISKUN SHARED BACKEND — FULL SERVER.JS REPLACEMENT

1. This ZIP contains a complete replacement server.js, not a patch.
2. In GitHub open misskunn/miskun-websites/server.js.
3. Choose Edit, select all old contents, and replace them with this server.js.
4. Commit the change. Render should deploy the shared backend.
5. Check https://miskun-websites.onrender.com/api/health
   Expected: {"success":true,"database":"connected"}
6. Open Shared Admin, choose drink, and click Import 64 products.

Important:
- The bulk import route expects an authenticated request containing { products: [...] }
  with exactly 64 original catalog records.
- It refuses to import if the drink project already has any products, to avoid duplicates.
- Stock is deliberately initialized to 0. Enter the actual verified stock quantities
  in Shared Admin before customers place orders.
- Order lookup now supports both MongoDB ObjectIds and legacy IDs like "drink-0"
  by falling back to an exact product-name match.
- Keep the existing Render environment variables unchanged.
- This backend uses the miskun_shared database; it does not connect to the separate
  MISKUN ELECTRONICS database.
