import { monthBounds, monthKey } from "./report-periods";
import { reportDate } from "./report-values";
import { roundMoney, subtractAmounts, sumAmounts } from "./money";

export type PurchaseReportProduct = { id: string; name: string; unit: string; salePrice: number };
export type PurchaseReportEntry = {
  id: string; number: number; date: Date; supplier: { name: string } | null;
  lines: { id: string; productId: string; product: PurchaseReportProduct; qty: number; unitCost: number; batchNo: string; expiryDate: Date }[];
};
export type PurchaseReportReturn = {
  id: string; number: number; date: Date; purchaseId: string; purchase: { number: number };
  lines: { id: string; productId: string; product: PurchaseReportProduct; qty: number; batch: { unitCost: number } }[];
};
export type PurchaseReportBatch = {
  productId: string; product: PurchaseReportProduct; qtyOnHand: number; unitCost: number; expiryDate: Date;
};
const sumQty = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) * 1_000_000) / 1_000_000;

export const PURCHASE_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function purchaseReportSelection(year?: string, month?: string, now = new Date()) {
  const current = monthKey(now);
  const selectedYear = /^\d{4}$/.test(year ?? "") && Number(year) >= 2000 && Number(year) <= 2100 ? Number(year) : Number(current.slice(0, 4));
  const selectedMonth = /^(0[1-9]|1[0-2])$/.test(month ?? "") ? month! : "all";
  return { year: selectedYear, month: selectedMonth };
}

export function purchaseYearBounds(year: number) {
  return { gte: monthBounds(`${year}-01`).gte, lt: monthBounds(`${year + 1}-01`).gte };
}

/** Pure read model: returns follow their saved return date; stock is today's on-hand snapshot. */
export function buildPurchaseReport(input: {
  purchases: PurchaseReportEntry[]; returns: PurchaseReportReturn[]; batches: PurchaseReportBatch[];
  year: number; month: string; now?: Date;
}) {
  const { year, month } = purchaseReportSelection(String(input.year), input.month, input.now);
  const yearBounds = purchaseYearBounds(year);
  const inYear = (date: Date) => date >= yearBounds.gte && date < yearBounds.lt;
  const purchases = input.purchases.filter((entry) => inYear(entry.date));
  const returns = input.returns.filter((entry) => inYear(entry.date));
  const inPeriod = (date: Date) => month === "all" || monthKey(date) === `${year}-${month}`;
  const selectedPurchases = purchases.filter((entry) => inPeriod(entry.date));
  const selectedReturns = returns.filter((entry) => inPeriod(entry.date));
  const stock = new Map<string, { id: string; name: string; unit: string; qty: number; costValue: number; saleValue: number; expiredQty: number; expiredValue: number }>();
  const today = reportDate(input.now ?? new Date());
  for (const batch of input.batches) {
    if (batch.qtyOnHand <= 0) continue;
    const current = stock.get(batch.productId) ?? { id: batch.productId, name: batch.product.name, unit: batch.product.unit, qty: 0, costValue: 0, saleValue: 0, expiredQty: 0, expiredValue: 0 };
    const costValue = roundMoney(batch.qtyOnHand * batch.unitCost);
    current.qty = sumQty([current.qty, batch.qtyOnHand]);
    current.costValue = sumAmounts([current.costValue, costValue]);
    current.saleValue = sumAmounts([current.saleValue, roundMoney(batch.qtyOnHand * batch.product.salePrice)]);
    if (reportDate(batch.expiryDate) < today) {
      current.expiredQty = sumQty([current.expiredQty, batch.qtyOnHand]);
      current.expiredValue = sumAmounts([current.expiredValue, costValue]);
    }
    stock.set(batch.productId, current);
  }
  const stockRows = [...stock.values()].map((row) => ({ ...row, avgCost: row.qty ? roundMoney(row.costValue / row.qty) : 0 })).sort((a, b) => b.costValue - a.costValue || a.name.localeCompare(b.name));
  const months = PURCHASE_MONTHS.map((label, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const received = purchases.filter((p) => monthKey(p.date) === key);
    const sentBack = returns.filter((p) => monthKey(p.date) === key);
    const lines = received.flatMap((p) => p.lines);
    const gross = sumAmounts(lines.map((line) => roundMoney(line.qty * line.unitCost)));
    const returnValue = sumAmounts(sentBack.flatMap((p) => p.lines.map((line) => roundMoney(line.qty * line.batch.unitCost))));
    return { key, month: String(i + 1).padStart(2, "0"), label, entries: received.length, products: new Set(lines.map((line) => line.productId)).size, qty: sumQty(lines.map((line) => line.qty)), gross, returns: returnValue, net: subtractAmounts(gross, returnValue) };
  });
  const products = new Map<string, { id: string; name: string; unit: string; qty: number; returnedQty: number; gross: number; returns: number }>();
  function productRow(product: PurchaseReportProduct) {
    const row = products.get(product.id) ?? { id: product.id, name: product.name, unit: product.unit, qty: 0, returnedQty: 0, gross: 0, returns: 0 };
    products.set(product.id, row); return row;
  }
  const entries = selectedPurchases.flatMap((purchase) => purchase.lines.map((line) => {
    const row = productRow(line.product);
    row.qty = sumQty([row.qty, line.qty]);
    const total = roundMoney(line.qty * line.unitCost);
    row.gross = sumAmounts([row.gross, total]);
    return { id: line.id, purchaseId: purchase.id, number: purchase.number, date: reportDate(purchase.date), supplier: purchase.supplier?.name ?? "", productId: line.productId, product: line.product.name, unit: line.product.unit, qty: line.qty, unitCost: line.unitCost, total, batch: line.batchNo, expiry: reportDate(line.expiryDate) };
  })).sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number || a.product.localeCompare(b.product));
  const returnEntries = selectedReturns.flatMap((ret) => ret.lines.map((line) => {
    const row = productRow(line.product);
    row.returnedQty = sumQty([row.returnedQty, line.qty]);
    const total = roundMoney(line.qty * line.batch.unitCost);
    row.returns = sumAmounts([row.returns, total]);
    return { id: line.id, number: ret.number, date: reportDate(ret.date), purchaseId: ret.purchaseId, purchaseNumber: ret.purchase.number, product: line.product.name, unit: line.product.unit, qty: line.qty, total };
  })).sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number);
  const productRows = [...products.values()].map((row) => ({ ...row, netQty: sumQty([row.qty, -row.returnedQty]), avgCost: row.qty ? roundMoney(row.gross / row.qty) : null, net: subtractAmounts(row.gross, row.returns) })).sort((a, b) => b.gross - a.gross || a.name.localeCompare(b.name));
  const gross = sumAmounts(entries.map((line) => line.total));
  const returnValue = sumAmounts(returnEntries.map((line) => line.total));
  const asOf = reportDate(input.now ?? new Date());
  return {
    year, month, asOf, periodLabel: month === "all" ? String(year) : `${PURCHASE_MONTHS[Number(month) - 1]} ${year}`,
    from: `${year}-${month === "all" ? "01" : month}-01`,
    to: reportDate(new Date((month === "all" ? yearBounds.lt : monthBounds(`${year}-${month}`).lt).getTime() - 1)),
    summary: { gross, returns: returnValue, net: subtractAmounts(gross, returnValue), entries: selectedPurchases.length, products: new Set(entries.map((line) => line.productId)).size, qty: sumQty(entries.map((line) => line.qty)) },
    annual: { gross: sumAmounts(months.map((m) => m.gross)), returns: sumAmounts(months.map((m) => m.returns)), net: sumAmounts(months.map((m) => m.net)), entries: purchases.length, products: new Set(purchases.flatMap((p) => p.lines.map((l) => l.productId))).size, qty: sumQty(months.map((m) => m.qty)) },
    stock: { costValue: sumAmounts(stockRows.map((row) => row.costValue)), saleValue: sumAmounts(stockRows.map((row) => row.saleValue)), expiredValue: sumAmounts(stockRows.map((row) => row.expiredValue)), products: stockRows.length },
    months, products: productRows, entries, returns: returnEntries, stockRows,
  };
}
export type PurchaseReport = ReturnType<typeof buildPurchaseReport>;
