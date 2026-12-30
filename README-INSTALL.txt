# MISKUN DRINK Bulk Import update

Included:
- `admin.html`: shared dashboard with a DRINK-only import section and the original 64-product catalog embedded.
- `server-bulk-import.patch`: exact backend changes to apply to your existing `server.js`.
- `drink-catalog-original-64.json`: original catalog data extracted from `drink.html`.

## Apply changes
1. Replace the repository's root `admin.html` with this `admin.html`.
2. Open your existing root `server.js` and apply the changes in `server-bulk-import.patch`:
   - change JSON body limit from `1mb` to `2mb`;
   - insert the route immediately after the admin product CRUD route declarations and before the public product POST route.
3. Check that the backend deploys successfully on Render.
4. Open `https://miskun-websites.onrender.com/admin.html`, sign in, choose `drink`.
5. Press **Import 64 products** once. The server rejects the import if any DRINK products already exist.
6. After import, use each product's **Edit** button to set its real stock count.

Important:
- The import route is protected by the existing admin JWT authentication.
- It only imports into project `drink`.
- It preserves the original names, categories, ETB prices, descriptions, IDs and image keys.
- Stock is intentionally initialized to `0`; no real inventory quantities were supplied.
- No live database import is performed by creating or deploying these files. You must press the import button after deployment.
- MISKUN ELECTRONICS and MISKUN MAIN WEBSITE are not touched.
