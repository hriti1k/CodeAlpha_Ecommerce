# ShopNest — CodeAlpha E-commerce Store

A simple full-stack e-commerce demo for **CodeAlpha Full Stack Development Internship, Task 1**. No external API keys, payment account or separate database installation needed.

## Requirements covered

| Internship requirement | Implementation |
| --- | --- |
| Product listings | 500 demo products, 10 categories, category filter, search, sorting and pagination |
| HTML, CSS, JavaScript | Responsive vanilla frontend in `public/` |
| Express.js (Node.js) backend | REST endpoints in `server.js` |
| Shopping cart | Persistent per-user cart, quantity changes, removal, server-calculated totals |
| Product details page | Individual product view with description, price and stock |
| Order processing | Cash-on-delivery demo checkout, transactional order creation, stock decrement and order history |
| User registration/login | Scrypt password hashing, random cookie sessions, logout |
| Database for products, users, orders | SQLite with additional cart, order item and session tables |

## Run locally (Windows / macOS / Linux)

1. Install **Node.js 22.13+** (Node.js 22 or newer LTS) and npm. Check `node -v`.
2. Extract the ZIP. Open the `CodeAlpha_Ecommerce` folder in VS Code.
3. In its terminal run:

```bash
npm install
npm start
```

4. Open http://localhost:3001. SQLite initializes automatically in `data/shop.db`.
5. Create an account (password at least 8 characters). Browse products, add to cart, change quantity, enter a delivery address, place a cash-on-delivery demo order and view order history. Sign out and sign back in to confirm persistence.

The first `npm install` needs internet to download Express. No external API credentials are needed. If port 3001 is busy, set `PORT` (PowerShell: `$env:PORT=3002`). A warning about experimental SQLite support on Node 22 is normal.

## Tests

```bash
npm test
```

Eight automated store/database tests cover auth, catalog, cart, checkout, stock conflicts and persistence. Syntax checks were also performed. Express was not installed in the build environment, so HTTP and browser end-to-end tests still need to be run on your laptop after `npm install`.

## Design notes

- Prices are stored in integer paise and computed on the server, not trusted from browser input.
- Sessions are random, hashed in SQLite and sent using HttpOnly, SameSite cookies. Use HTTPS and `NODE_ENV=production` (or `COOKIE_SECURE=true`) for a public deployment. For local HTTP leave those unset.
- For a public deployment use a persistent writable disk for SQLite (optional `DB_PATH` setting), HTTPS, backups and stronger distributed authentication rate limiting. Do not publish `data/` or real credentials.
- Checkout is a **demo cash-on-delivery** workflow. No real payment, shipping or emails are processed. Product illustrations are emoji, so no external image services are required. Admin dashboard is outside the assignment scope.

## Suggested internship submission

Repository name: `CodeAlpha_Ecommerce`. Upload the source code (not `node_modules` or `data`), include this README, record a short working demo, post it on LinkedIn with the GitHub repository link, then submit using CodeAlpha's form. GitHub upload and live deployment are not performed by this package.

## Catalog update
The 500-product catalog includes the original eight products. Start the server to add the new products automatically to the existing SQLite database, retaining old IDs, user accounts, carts, orders and existing stock. Restarting does not duplicate products. The storefront shows 24 products per page. Prices, product options and emoji illustrations are demo data, not real retail listings.
