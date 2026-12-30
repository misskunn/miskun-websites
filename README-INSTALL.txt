MISKUN DRINK — Shared Backend Fix

Files
- server.js.patch: exact changes for the existing shared-backend/server.js.

What this fixes
1. Adds the missing POST /api/admin/drink/products/bulk endpoint used by the
   DRINK admin's "Import 64 products" button.
2. Raises JSON request limit from 1mb to 2mb.
3. Fixes order product lookup: older cart IDs such as "drink-0" can now fall
   back to an exact product-name lookup instead of being rejected immediately.

Important
- This is a PATCH, not a complete replacement server.js. Keep your existing
  server.js and apply these changes to it.
- Do not replace server.js with the patch file.
- The import route requires the existing admin login/JWT.
- It imports only when the drink project currently has zero products.
- Imported stock is deliberately 0. Enter verified real stock in Shared Admin
  before accepting customer orders.
- No MongoDB data is deleted or changed by applying this code patch.

How to apply
1. Open the existing shared-backend/server.js in GitHub or Acode.
2. Change express.json limit from "1mb" to "2mb".
3. Insert the complete DRINK BULK IMPORT block from the patch immediately
   before // ---- PUBLIC PRODUCTS ----.
4. Replace the existing resolveProjectProduct function with the patched
   version shown in the patch.
5. Save/commit the file and let the Render shared backend deploy.
6. Open https://miskun-websites.onrender.com/api/health and confirm database
   is connected. Then return to Shared Admin and try Import 64 products.

If the DRINK project already contains products, the import intentionally stops
with a 409 response to prevent duplicates. Do not delete existing products
without first checking them.
