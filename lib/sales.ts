import { prisma } from "./prisma";
import type { Prisma } from "@prisma/client";
import { round2, safeAmount, sumAmounts } from "./money";
import { netLineRevenue } from "./discount";
import { invoiceReturnState } from "./return-accounting";

type Range = { gte: Date; lte: Date };

export type ReturnImpactLine = {
  invoiceLineId: string;
  productId: string;
  productName: string;
  ownerSource: string;
  customerId: string;
  invoiceId: string;
  orderSource: string;
  qty: number;
  revenue: number;
  cost: number;
};

export type SalesReturnImpact = {
  revenue: number;
  cost: number;
  count: number;
  qty: number;
  lines: ReturnImpactLine[];
  byInvoice: Map<string, number>;
  byCustomer: Map<string, number>;
  byProduct: Map<
    string,
    { qty: number; revenue: number; cost: number; name: string; ownerSource: string }
  >;
};

/** Reverse revenue/cost/qty in the original invoice's reporting period. */
export async function salesReturnImpact(from: Date, to: Date, db: Pick<Prisma.TransactionClient, "salesReturn"> = prisma): Promise<SalesReturnImpact> {
  const returns = await db.salesReturn.findMany({
    where: { invoice: { date: { gte: from, lte: to } } },
    include: {
      lines: {
        include: {
          batch: true,
          product: { select: { id: true, name: true, ownerSource: true } },
          invoiceLine: {
            include: {
              invoice: {
                select: {
                  id: true,
                  customerId: true,
                  orderSource: true,
                  subtotal: true,
                  discount: true,
                  total: true,
                  deliveryCharge: true,
                  lines: { include: { returnLines: true } },
                  salesReturns: { select: { deliveryRefund: true } },
                },
              },
              allocations: true,
            },
          },
        },
      },
    },
  });

  let revenue = 0;
  let cost = 0;
  let qty = 0;
  const lines: ReturnImpactLine[] = [];
  const byInvoice = new Map<string, number>();
  const byCustomer = new Map<string, number>();
  const byProduct = new Map<
    string,
    { qty: number; revenue: number; cost: number; name: string; ownerSource: string }
  >();
  const represented = new Map<string, { returned: number; customerId: string }>();

  for (const ret of returns) {
    for (const line of ret.lines) {
      const inv = line.invoiceLine.invoice;
      represented.set(inv.id, { returned: invoiceReturnState(inv).returned, customerId: inv.customerId });
      const lineRev = netLineRevenue(
        line.invoiceLine.qty > 0 ? safeAmount(line.qty) * line.invoiceLine.lineTotal / line.invoiceLine.qty : 0,
        inv.subtotal,
        inv.discount,
      );
      const sold = line.invoiceLine.allocations.filter((a) => a.batchId === line.batchId);
      const soldQty = sold.reduce((s, a) => s + a.qty, 0);
      const soldCost = sold.reduce((s, a) => s + a.qty * a.unitCost, 0);
      const unitCost =
        soldQty > 0 ? soldCost / soldQty : safeAmount(line.batch.unitCost);
      const lineCost = safeAmount(line.qty) * (line.unitCost ?? unitCost);

      revenue += lineRev;
      cost += lineCost;
      qty += safeAmount(line.qty);

      lines.push({
        invoiceLineId: line.invoiceLineId,
        productId: line.productId,
        productName: line.product.name,
        ownerSource: line.product.ownerSource,
        customerId: inv.customerId,
        invoiceId: inv.id,
        orderSource: inv.orderSource || "Unspecified",
        qty: safeAmount(line.qty),
        revenue: lineRev,
        cost: lineCost,
      });

      byInvoice.set(inv.id, round2((byInvoice.get(inv.id) ?? 0) + lineRev));
      byCustomer.set(inv.customerId, round2((byCustomer.get(inv.customerId) ?? 0) + lineRev));

      const cur = byProduct.get(line.productId) ?? {
        qty: 0,
        revenue: 0,
        cost: 0,
        name: line.product.name,
        ownerSource: line.product.ownerSource,
      };
      cur.qty += safeAmount(line.qty);
      cur.revenue = round2(cur.revenue + lineRev);
      cur.cost = round2(cur.cost + lineCost);
      byProduct.set(line.productId, cur);
    }
  }

  for (const [id, state] of represented) {
    const difference = round2(state.returned - (byInvoice.get(id) ?? 0));
    revenue = round2(revenue + difference);
    byInvoice.set(id, state.returned);
    byCustomer.set(state.customerId, round2((byCustomer.get(state.customerId) ?? 0) + difference));
  }
  return {
    revenue: round2(revenue),
    cost: round2(cost),
    count: returns.length,
    qty: round2(qty),
    lines,
    byInvoice,
    byCustomer,
    byProduct,
  };
}

export function productNetTotal(subtotal: number, discount: number, deliveryCharge = 0) {
  return round2(Math.max(0, subtotal - discount) + deliveryCharge);
}

export async function invoiceStatsInRange(where: { date: Range }) {
  const invoices = await prisma.invoice.findMany({
    where,
    select: {
      subtotal: true,
      discount: true,
      deliveryCharge: true,
      status: true,
      lines: {
        select: {
          allocations: { select: { qty: true, unitCost: true } },
        },
      },
    },
  });
  let revenue = 0;
  let cost = 0;
  for (const inv of invoices) {
    revenue +=
      Math.max(0, safeAmount(inv.subtotal) - safeAmount(inv.discount)) +
      safeAmount(inv.deliveryCharge);
    for (const l of inv.lines) {
      cost += l.allocations.reduce((a, x) => a + safeAmount(x.qty) * safeAmount(x.unitCost), 0);
    }
  }
  return {
    revenue: round2(revenue),
    cost: round2(cost),
    invoiceCount: invoices.filter(i => i.status !== "returned").length,
    delivery: round2(sumAmounts(invoices.map((i) => safeAmount(i.deliveryCharge)))),
  };
}

export async function invoiceRevenueInRange(where: { date: Range }, db: Pick<Prisma.TransactionClient, "invoice"> = prisma) {
  const invoices = await db.invoice.findMany({
    where,
    include: { lines: { include: { product: true, allocations: true } } },
  });
  let revenue = 0;
  let cost = 0;
  for (const inv of invoices) {
    revenue +=
      Math.max(0, safeAmount(inv.subtotal) - safeAmount(inv.discount)) +
      safeAmount(inv.deliveryCharge);
    for (const l of inv.lines) {
      cost += l.allocations.reduce((a, x) => a + safeAmount(x.qty) * safeAmount(x.unitCost), 0);
    }
  }
  return {
    revenue: round2(revenue),
    cost: round2(cost),
    invoices,
    invoiceCount: invoices.length,
    delivery: round2(sumAmounts(invoices.map((i) => safeAmount(i.deliveryCharge)))),
  };
}
