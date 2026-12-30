# MISKUN RESTAURANT — Menu Update

## Files
- `index.html` — updated responsive restaurant frontend and menu preview.
- `menu-products.json` — the same 20 menu products, ready to use as a reference when adding products to the Restaurant Admin catalog.

## Deploy
This is the `restaurant` frontend folder. In the `miskun-websites` GitHub repository, replace the contents of the existing `restaurant/` folder with these files. Keep the Render Static Site Root Directory set to `restaurant`.

The frontend continues to use:
- Project key: `restaurant`
- Shared API: `https://miskun-websites.onrender.com`
- Currency: ETB

## Important: live orders
The 20 products are preview fallback items. They are not automatically inserted into MongoDB. To accept live orders, add the products to the Restaurant project in the existing Admin Products dashboard so the API returns real MongoDB product records. Preview items intentionally cannot be submitted as live orders.

The listed prices are suggested sample prices and should be confirmed before publishing.
