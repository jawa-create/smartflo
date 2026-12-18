# SmartFlo

A mobile-first app for businesses that sell from stock and ship orders by courier. It covers purchases, invoicing, returns, customer balances, parcel tracking and cash-on-delivery (COD) collections.

I built the original system for a business in Pakistan. SmartFlo is the standalone portfolio version. It starts with an empty PostgreSQL database and has no connection to the client's records.

<p align="center">
  <a href="docs/screenshots/dashboard.png"><img src="docs/screenshots/dashboard.png" width="31%" align="top" alt="Dashboard with sales, payment and stock cards. Amounts are hidden."></a>
  <a href="docs/screenshots/workspace.png"><img src="docs/screenshots/workspace.png" width="31%" align="top" alt="Workspace navigation for invoices, purchases, shipments and reports"></a>
  <a href="docs/screenshots/receipt.png"><img src="docs/screenshots/receipt.png" width="31%" align="top" alt="Parcel entry with options to take a photo, upload a slip or enter details manually"></a>
</p>

## Why delivery and payment are separate

A courier can deliver an order on Monday and pay the business on Friday. If marking a parcel delivered also cleared its balance, the owner would lose sight of the money still due.

SmartFlo keeps both statuses. A delivered parcel stays in pending COD until someone records the payout. The app keeps the original amount, shows an estimate after the deduction and records who changed the collection status. Returned parcels drop out of the pending total.

The [collection rules](lib/cod-collections.ts) and [tests](tests/operations.test.ts) cover that distinction.

## A quick tour

| Task | What happens |
| --- | --- |
| Receive stock | Record batch quantities, cost and expiry. A sale uses the earliest-expiring eligible batch first. |
| Invoice a customer | Create and share a PDF, record a partial payment and see the outstanding balance. |
| Handle a return | Match returned units to their original batches and account for the invoice discount. |
| Dispatch parcels | Upload up to five courier slips, review the extracted fields and save each parcel. Manual entry also works. |
| Track shipments | Open the courier's tracking page from a saved parcel. Some couriers require pasting the tracking number. |
| Review the business | Check stock value, customer balances, sales, expenses and profit by period. |

## Implementation

The UI uses Next.js App Router, React, TypeScript and Tailwind CSS. Server actions and route handlers use Prisma with PostgreSQL.

- [Stock allocation](lib/fefo.ts) checks available quantity again when deducting stock to catch concurrent sales.
- [Return accounting](lib/return-accounting.ts) calculates the net invoice total without overwriting the original sale.
- [Receipt scanning](app/api/shipment-log/scan/route.ts) runs on the server. The user reviews the result before saving a parcel.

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
