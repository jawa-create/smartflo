# How SmartFlo evolved

I built the original system for a small business in Pakistan. SmartFlo is the version I can share publicly. I started this repository from a clean copy to keep the business's records and configuration private. You can browse [the 45 reconstructed changes](https://github.com/jawa-create/smartflo/commits/codex/smartflo-history/) in a separate branch. I kept the original author dates and rewrote the messages to describe the code included here. The starting point includes later work, so the individual snapshots are for reading the diffs.

## August 2026 · Stock and invoicing

A product can arrive in several batches, each with its own cost and expiry date. When staff sell a unit, the app [chooses the batch that expires first](https://github.com/jawa-create/smartflo/blob/main/lib/fefo.ts) and records its cost with the sale. That gives the owner a way to check the margin later.

I also separated customer credit from cash on delivery. Otherwise a customer could show up on the list of people to call for payment even after paying the courier.

## September 2026 · Corrections and partial payments

Staff needed to be able to leave an invoice halfway through and come back to it. I added [drafts for the current browser tab](https://github.com/jawa-create/smartflo/blob/main/lib/use-invoice-draft.ts) and a way to edit saved invoices.

A payment can settle one invoice or go toward the customer's full balance. For a general payment, [the allocation logic](https://github.com/jawa-create/smartflo/blob/main/actions/payments.ts) pays down the opening balance first, then works through unpaid invoices from oldest to newest.

## October 2026 · Returns and reporting

Suppose a customer buys three discounted items and returns one. Crediting the full list price would give them back more than they paid for that item. The [return calculation](https://github.com/jawa-create/smartflo/blob/main/lib/return-accounting.ts) accounts for the invoice discount and any previous returns.

I added receipt scanning to speed up parcel entry. Staff can [check the details](https://github.com/jawa-create/smartflo/blob/main/components/shipment-log-form.tsx) before saving a parcel, and they can enter it manually if the image is hard to read.

## November 2026 · Following up on money owed

A courier might deliver on Monday and pay the shop on Friday. I added a [separate collection status](https://github.com/jawa-create/smartflo/blob/main/lib/cod-collections.ts) so staff can see what the courier still owes between those two dates.

I also made it easier to find customers who haven't ordered recently and to see the combined amount due across several invoices.

## December 2026 · Preparing a standalone version

I separated the app from the original setup, documented how to start with an empty database and added [tests for the business rules](https://github.com/jawa-create/smartflo/blob/main/tests/operations.test.ts). The public version also supports [optional Google sign-in](https://github.com/jawa-create/smartflo/blob/main/lib/google-identity.ts) for existing team members.

## Selected changes

- [Record opening stock as a batch when adding a product](https://github.com/jawa-create/smartflo/commit/140a5bd820cc825832b194d1dbb6d47b59924a25)
- [Update batch and sales costs when the product cost changes](https://github.com/jawa-create/smartflo/commit/3174c4681bca6e13d1e4c3f7bb24dca7214585e2)
- [Refresh the customer balance after undoing a payment](https://github.com/jawa-create/smartflo/commit/64831845ac5c9c8312937f0049840871461d2e34)
- [Show which customers bought a product on its stock page](https://github.com/jawa-create/smartflo/commit/14dcca708fa9950419b9d3a9b2c8463005a50490)
- [Subtract returns from quantities sold in product history](https://github.com/jawa-create/smartflo/commit/20dfe70b355cb8fd00ae62b4039eff6dbbb3bc44)
- [Check both tracking codes before flagging a duplicate parcel](https://github.com/jawa-create/smartflo/commit/7cef430b5e2469a7b4da14f7d3abc3db4ce63e74)
- [Use the report column order when printing](https://github.com/jawa-create/smartflo/commit/d4aed0b369dc851cd55ed7734bea2ed342db68fa)
- [Pass the customer balance to the payment form](https://github.com/jawa-create/smartflo/commit/576291ca8495eab692b2422659da1fcf130c0e03)
- [Show the combined balance below a customer’s unpaid invoices](https://github.com/jawa-create/smartflo/commit/10b80758219ba70908d79f8884acba866f784175)
- [Reduce receipt image dimensions and JPEG quality before upload](https://github.com/jawa-create/smartflo/commit/714b56abc97cdf2ee0b0d7e778e771a74d299e7f)
