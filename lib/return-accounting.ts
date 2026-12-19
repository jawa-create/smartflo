import { roundMoney, sumAmounts } from "./money";
import { netLineRevenue } from "./discount";

type ReturnLine = { qty: number; batchId?: string };
export type ReturnInvoice = {
  total: number; subtotal: number; discount: number; deliveryCharge: number;
  lines: { id?: string; qty: number; lineTotal: number; returnLines: ReturnLine[] }[];
  salesReturns?: { deliveryRefund: number }[];
};
/** Net figures are derived; original invoice and payment records stay intact. */
export function invoiceReturnState(invoice: ReturnInvoice) {
  const fullyReturned = invoice.lines.length > 0 && invoice.lines.every(l => sumAmounts(l.returnLines.map(r => r.qty)) >= l.qty - 0.0001);
  const returnedProducts = sumAmounts(invoice.lines.map(l => {
    const returned = Math.min(l.qty, sumAmounts(l.returnLines.map(r => r.qty)));
    return netLineRevenue(l.qty > 0 ? l.lineTotal * returned / l.qty : 0, invoice.subtotal, invoice.discount);
  }));
  const productTotal = roundMoney(Math.max(0, invoice.total - invoice.deliveryCharge));
  const productRefund = fullyReturned ? productTotal : Math.min(productTotal, returnedProducts);
  const deliveryRefund = fullyReturned ? invoice.deliveryCharge : Math.min(invoice.deliveryCharge, sumAmounts((invoice.salesReturns ?? []).map(r => r.deliveryRefund)));
  const returned = roundMoney(productRefund + deliveryRefund);
  return { fullyReturned, returned, netTotal: roundMoney(Math.max(0, invoice.total - returned)), deliveryRefund };
}
export function remainingBatchReturns(allocations: { batchId: string; qty: number; unitCost: number }[], returns: { batchId: string; qty: number }[], qty: number) {
  const used = new Map<string, number>();
  for (const r of returns) used.set(r.batchId, (used.get(r.batchId) ?? 0) + r.qty);
  let left = qty;
  const result: { batchId: string; qty: number; unitCost: number }[] = [];
  for (const a of allocations) {
    const consumed = Math.min(a.qty, used.get(a.batchId) ?? 0);
    used.set(a.batchId, (used.get(a.batchId) ?? 0) - consumed);
    const take = Math.min(left, Math.max(0, a.qty - consumed));
    if (take > 0) result.push({ batchId: a.batchId, qty: take, unitCost: a.unitCost });
    left -= take;
  }
  if (left > 0.0001) throw new Error("Sold batch allocations do not cover this return");
  return result;
}
