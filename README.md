# SmartFlo

> **Development archive.** I reconstructed this series from selected changes made between August and November 2026. Each patch uses the original author date and a new commit message. The starting point includes later work from the public version, so these snapshots represent individual changes rather than historical releases. Use [main](https://github.com/jawa-create/smartflo) for the current app.

SmartFlo helps a small business keep track of what it buys, what it sells and what it’s still owed. The owner and staff use the same records on their phones or computers.

I built the original system for a business in Pakistan. When a customer calls about an order, the person answering can open the invoice, see what was sold and check how much has been paid. If they record a payment during the call, the customer’s balance and the dashboard both reflect it.

<p align="center">
  <a href="docs/screenshots/dashboard.png"><img src="docs/screenshots/dashboard.png" width="31%" align="top" alt="Dashboard with sales, payment and stock cards. Amounts are hidden."></a>
  <a href="docs/screenshots/workspace.png"><img src="docs/screenshots/workspace.png" width="31%" align="top" alt="Workspace navigation for invoices, purchases, shipments and reports"></a>
  <a href="docs/screenshots/receipt.png"><img src="docs/screenshots/receipt.png" width="31%" align="top" alt="Parcel entry with options to take a photo, upload a slip or enter details manually"></a>
</p>

## How the pieces fit together

Say a shop receives two batches of the same product at different prices. A customer buys a few units, pays part of the bill and takes the rest on credit.

1. **Receiving stock** — Staff record the supplier, quantity, cost and expiry date for each batch. The owner can see how much stock is on hand and what it cost.
2. **Making the sale** — Staff select the customer and products, apply any discount and share a PDF invoice. SmartFlo takes units from the batch that expires first and keeps the cost of those units with the sale.
3. **Collecting the balance** — The unpaid amount appears in pending payments. When the customer pays, staff can put the money toward that invoice or their overall balance.
4. **Handling a return** — If the customer brings an item back, staff can trace it to the original batch. The return accounts for the discount on the sale, so the customer gets the right credit.
5. **Reviewing the month** — The owner can compare sales with the cost of the goods sold, check expenses and see the profit for the period. They can also see which customers still owe money.

## What else can the team do?

| Area | Everyday tasks |
| --- | --- |
| Inventory and suppliers | Find a product, check approaching expiry dates, review purchases and record stock sent back to a supplier. |
| Customers | Look up a customer’s history, find inactive customers and follow up on unpaid invoices. |
| Expenses and reports | Record operating costs, review monthly figures and compare results across the year. |
| Delivery | Enter a parcel manually or scan up to five courier slips. Check the details before saving and open the courier’s tracking page from the parcel. |
| Cash on delivery | Track what the courier still owes the shop after delivery. Mark the payout when it arrives. |
| Team access | The owner can add staff accounts and manage sign-in access from Settings. |

## About this version

This repository contains a standalone version of the app. It starts with an empty database. The screenshots hide business figures. No client records or shared login are included.

I built the interface with **Next.js, React, TypeScript and Tailwind CSS**. Server actions and API routes use **Prisma** to read and write **PostgreSQL**.

If you’re reading the code, start with [how a sale uses stock](lib/fefo.ts), [how a payment is applied](actions/payments.ts) and [how a return changes the balance](lib/return-accounting.ts). The [business rule tests](tests/operations.test.ts) cover examples of the calculations.

## Run locally

Use Node.js 24, npm and Docker Compose. The included database listens on localhost port 5434. Use a dedicated development database.

```sh
cp .env.example .env
openssl rand -hex 32
```

Paste the generated value into `SMARTFLO_AUTH_SECRET` in `.env`. Set `SMARTFLO_OWNER_NAME`, `SMARTFLO_OWNER_EMAIL` and `SMARTFLO_OWNER_PASSWORD`. Choose a password of at least 16 characters and at most 72 UTF-8 bytes.

```sh
docker compose up -d --wait database
npm ci
npm run db:push
npm run db:create-owner
```

The owner command runs only on a database with no users. Remove the three owner values from `.env` after setup. Keep the database URL and signing secret.

Run `npm run dev`, open [localhost:3000](http://localhost:3000) and sign in. Start by adding a product under **Stock**, then receive a batch under **Purchases / stock in**.

### Sign in with Google (optional)

Password sign-in works by default. To enable Google, create a [web client ID](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) and add `http://localhost:3000` to its authorized JavaScript origins. For a hosted instance, add its exact HTTPS origin too. Set `GOOGLE_CLIENT_ID` in the server environment and restart the app. No Google client secret is needed.

Each installation serves one business. An owner adds staff in **Settings**. The first Google sign-in links a verified Gmail or Google Workspace address to an existing active account. Later sign-ins must match the same Google identity. Visitors can’t create accounts by signing in. Existing installations need the new nullable `User.googleSubject` column and its unique index before upgrading.

### Optional receipt scanner

For local scanning, set `GEMINI_API_KEY` in `.env.local` and restart the server. Scanning sends the uploaded image to Google Gemini. Use the [fictional receipt](scripts/fixtures/fictional-tcs-receipt.jpg) for a walkthrough. The key stays on the server.

The portfolio uses Pakistani rupees, Pakistan time for payment dates and a fixed 4% COD deduction estimate. These are business-specific defaults. The reporting period for live entries starts in September 2026.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

The unit tests use in-memory examples. They need no database or API key. The standard local build also runs without a Gemini key. A Vercel production build runs an additional check against Gemini using the fictional receipt, so set the key in that deployment's environment.
