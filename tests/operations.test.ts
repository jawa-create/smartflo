import assert from "node:assert/strict";
import test from "node:test";
import { afterCodGovernmentCut, collectionWhere } from "../lib/cod-collections";
import { nearestExpiryWarning } from "../lib/fefo";
import { addDays, startOfDay } from "../lib/dates";
import { parsePaymentDate, paymentDateInput } from "../lib/payment-date";
import { invoiceReturnState, remainingBatchReturns } from "../lib/return-accounting";
import { isCodPendingShipment } from "../lib/shipments";
import { receiptContacts } from "../lib/receipt-parties";

test("delivery alone does not settle a COD parcel", () => {
  const parcel = { type: "cod", deliveryStatus: "delivered", paymentStatus: "pending" };
  assert.equal(isCodPendingShipment(parcel), true);
  assert.equal(isCodPendingShipment({ ...parcel, paymentStatus: "received" }), false);
  assert.equal(isCodPendingShipment({ ...parcel, deliveryStatus: "return_to_origin" }), false);
  assert.equal(isCodPendingShipment({ ...parcel, type: "non_cod" }), false);
});

test("the expected COD payout applies the deduction and rounds to paisa", () => {
  assert.equal(afterCodGovernmentCut(12000), 11520);
  assert.equal(afterCodGovernmentCut(99.99), 95.99);
});

test("the expiry warning includes the final day of the warning period", () => {
  const today = startOfDay();
  assert.equal(nearestExpiryWarning(addDays(today, -1), 30).level, "expired");
  assert.equal(nearestExpiryWarning(addDays(today, 30), 30).level, "soon");
  assert.equal(nearestExpiryWarning(addDays(today, 31), 30).level, "ok");
});

test("payment dates follow midnight in Pakistan and reject invalid dates", () => {
  assert.equal(paymentDateInput(new Date("2026-10-31T18:59:59Z")), "2026-10-31");
  assert.equal(paymentDateInput(new Date("2026-10-31T19:00:00Z")), "2026-11-01");
  assert.equal(parsePaymentDate("2026-02-29"), null);
  assert.equal(parsePaymentDate("2028-02-29")?.toISOString(), "2028-02-29T07:00:00.000Z");
});

test("a partial return refunds the discounted unit and leaves delivery intact", () => {
  const invoice = {
    subtotal: 1000, discount: 100, deliveryCharge: 150, total: 1050,
    lines: [{ qty: 2, lineTotal: 1000, returnLines: [{ qty: 1 }] }],
  };
  assert.deepEqual(invoiceReturnState(invoice), {
    fullyReturned: false, returned: 450, netTotal: 600, deliveryRefund: 0,
  });
  assert.equal(invoice.total, 1050);
});

test("a second return cannot put the same units back in stock twice", () => {
  const sold = [
    { batchId: "first", qty: 2, unitCost: 80 },
    { batchId: "second", qty: 1, unitCost: 90 },
  ];
  const previous = [{ batchId: "first", qty: 2 }];
  assert.deepEqual(remainingBatchReturns(sold, previous, 1), [sold[1]]);
  assert.throws(() => remainingBatchReturns(sold, previous, 2), /allocations/);
});

test("a receipt with the sender repeated as the recipient needs manual review", () => {
  const warnings: string[] = [];
  const contact = { name: "Sample sender", address: "Warehouse" };
  const result = receiptContacts({
    sender: { ...contact, section: "Sender" },
    receiver: { ...contact, section: "Receiver" },
  }, warnings);
  assert.equal(result.recipientName, "");
  assert.equal(warnings.length, 1);
});

test("a full return credits the delivery charge once, including any earlier refund", () => {
  const result = invoiceReturnState({
    subtotal: 1000, discount: 100, deliveryCharge: 150, total: 1050,
    lines: [{ qty: 2, lineTotal: 1000, returnLines: [{ qty: 1 }, { qty: 1 }] }],
    salesReturns: [{ deliveryRefund: 50 }],
  });
  assert.deepEqual(result, {
    fullyReturned: true, returned: 1050, netTotal: 0, deliveryRefund: 150,
  });
});

test("the pending COD query excludes returns but keeps delivered parcels", () => {
  assert.deepEqual(collectionWhere("pending"), {
    deletedAt: null,
    type: "cod",
    paymentStatus: "pending",
    deliveryStatus: { not: "return_to_origin" },
  });
  assert.deepEqual(collectionWhere("paid"), {
    deletedAt: null, type: "cod", paymentStatus: "received",
  });
});
