import type { Prisma } from "@prisma/client";
import { lockInvoiceAccounting } from "./accounting-lock";
import { round2 } from "./money";
import { StockError } from "./fefo";
import { nextNumber } from "./numbers";
import { recalcCustomerBalance, refreshInvoicePaid } from "./balance";
import { invoiceReturnState, remainingBatchReturns } from "./return-accounting";
export type SalesReturnInput = { invoiceId: string; lines: { invoiceLineId: string; qty: number }[]; restock?: boolean; reason?: string };
export async function processSalesReturn(tx: Prisma.TransactionClient, input: SalesReturnInput, userId: string) {
  if (input.lines.some(l => !Number.isFinite(l.qty) || l.qty < 0)) throw new StockError("Enter valid return quantities");
  const wanted = input.lines.filter(l=>l.qty>0);
  if (!wanted.length) throw new StockError("Pick qty to return");
  if (new Set(wanted.map(l=>l.invoiceLineId)).size!==wanted.length) throw new StockError("Each product can appear only once");
      await lockInvoiceAccounting(tx, input.invoiceId);
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"sales-return-number"}))`;
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: {
        lines: { include: { allocations: true, returnLines: true } }, shipments: true, salesReturns: true,
      } });
      const before = invoiceReturnState(invoice);
      if (before.fullyReturned) throw new StockError("This invoice has already been fully returned");
      const isCod = invoice.paymentCategory !== "shop" || invoice.status === "cod";
      const created = await tx.salesReturn.create({ data: {
        number: await nextNumber(tx, "salesReturn"), invoiceId: invoice.id, customerId: invoice.customerId,
        date: invoice.date, recordedAt: new Date(), reason: input.reason?.trim() ?? "", total: 0, creditAccount: !isCod,
      } });
      let damagedCost = 0;
      for (const w of wanted) {
        const line = invoice.lines.find(l => l.id === w.invoiceLineId);
        if (!line) throw new StockError("Invoice line not found");
        const already = line.returnLines.reduce((a,r) => a + r.qty, 0);
        if (already + w.qty > line.qty + 0.0001) throw new StockError("Cannot return more than sold");
        const parts = remainingBatchReturns(line.allocations, line.returnLines, w.qty);
        for (const part of parts) {
          if (input.restock !== false) await tx.batch.update({ where: { id: part.batchId }, data: { qtyOnHand: { increment: part.qty } } });
          else damagedCost += part.qty * part.unitCost;
          const returnLine = await tx.salesReturnLine.create({ data: {
            salesReturnId: created.id, invoiceLineId: line.id, productId: line.productId,
            batchId: part.batchId, qty: part.qty, unitPrice: line.qty > 0 ? line.lineTotal / line.qty : 0,
            unitCost: part.unitCost, restocked: input.restock !== false,
          } });
          line.returnLines.push(returnLine);
        }
      }
      const after = invoiceReturnState(invoice);
      const deliveryRefund = round2(after.deliveryRefund - before.deliveryRefund);
      const updated = await tx.salesReturn.update({ where: { id: created.id }, data: {
        total: round2(before.netTotal - after.netTotal), deliveryRefund, creditAccount: !isCod && !after.fullyReturned,
      } });
      if (damagedCost > 0) await tx.expense.create({ data: {
        type: "office", category: "Returned item loss", amount: round2(damagedCost),
        date: invoice.date, notes: `Damaged items from return #${created.number}`, createdById: userId,
      } });
      await refreshInvoicePaid(tx, invoice.id);
      await recalcCustomerBalance(tx, invoice.customerId);
      return updated;
}
