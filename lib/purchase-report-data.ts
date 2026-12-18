import { prisma } from "./prisma";
import { buildPurchaseReport, purchaseReportSelection, purchaseYearBounds } from "./purchase-report";
import { monthKey } from "./report-periods";

/** Read-only queries; no stock/accounting repair or migrations run while opening reports. */
export async function getPurchaseReport(year?: string, month?: string) {
  const now = new Date();
  const selected = purchaseReportSelection(year, month, now);
  const product = { select: { id: true, name: true, unit: true, salePrice: true } } as const;
  const [purchases, returns, batches, purchaseDates, returnDates] = await Promise.all([
    prisma.purchase.findMany({ where: { date: purchaseYearBounds(selected.year) }, select: { id: true, number: true, date: true, supplier: { select: { name: true } }, lines: { select: { id: true, productId: true, product, qty: true, unitCost: true, batchNo: true, expiryDate: true } } }, orderBy: [{ date: "desc" }, { number: "desc" }] }),
    prisma.purchaseReturn.findMany({ where: { date: purchaseYearBounds(selected.year) }, select: { id: true, number: true, date: true, purchaseId: true, purchase: { select: { number: true } }, lines: { select: { id: true, productId: true, product, qty: true, batch: { select: { unitCost: true } } } } } }),
    prisma.batch.findMany({ where: { qtyOnHand: { gt: 0 } }, select: { productId: true, product, qtyOnHand: true, unitCost: true, expiryDate: true } }),
    prisma.purchase.findMany({ select: { date: true }, distinct: ["date"] }),
    prisma.purchaseReturn.findMany({ select: { date: true }, distinct: ["date"] }),
  ]);
  const years = [...new Set([selected.year, Number(monthKey(now).slice(0, 4)), ...[...purchaseDates, ...returnDates].map((entry) => Number(monthKey(entry.date).slice(0, 4)))])].sort((a, b) => b - a);
  return { ...buildPurchaseReport({ purchases, returns, batches, ...selected, now }), years };
}
