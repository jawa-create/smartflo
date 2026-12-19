import { collectionLabel, parcelLabel } from "@/lib/cod-collections";
import { labelLogDeliveryStatus } from "@/lib/courier-track";
import { prisma } from "@/lib/prisma";
import { addDays } from "@/lib/dates";
import { round2, safeAmount, subtractAmounts, sumAmounts } from "@/lib/money";
import { netLineRevenue } from "@/lib/discount";
import { labelCategory } from "@/lib/expenses";
import { reportBounds, reportCity, reportDate } from "@/lib/report-values";
import type { Prisma, PrismaClient } from "@prisma/client";
import { invoiceRevenueInRange, salesReturnImpact } from "@/lib/sales";
import { ensureCodAccounting, labelInvoiceStatus } from "@/lib/balance";
import {
  activeShipment,
  isActiveCodShipment,
  isCodPendingShipment,
  labelPaymentStatus,
  labelShipmentType,
} from "@/lib/shipments";
import { getAllOwnerSources, labelOwnerSource } from "@/lib/product-sources";
import { ownerToReportId } from "@/lib/report-types";
import { customerLifecycleAt } from "@/lib/customers";
import { expensesInRange } from "@/lib/expense-range";
import { invoiceReturnState } from "@/lib/return-accounting";

/** Allocate report cents once per invoice so line, product and owner totals reconcile. */
function reportLineRevenues(inv: {subtotal:number;discount:number;deliveryCharge:number;lines:{id:string;lineTotal:number}[]}, returns: Awaited<ReturnType<typeof salesReturnImpact>>) {
  const values = new Map(inv.lines.map(l=>[l.id, round2(netLineRevenue(l.lineTotal,inv.subtotal,inv.discount)-sumAmounts(returns.lines.filter(r=>r.invoiceLineId===l.id).map(r=>r.revenue)))]));
  const returnedProducts = sumAmounts(returns.lines.filter(r=>inv.lines.some(l=>l.id===r.invoiceLineId)).map(r=>r.revenue));
  const expected = round2(Math.max(0, inv.subtotal-inv.discount)-returnedProducts);
  const actual = sumAmounts([...values.values()]);
  const adjustment = round2(expected-actual);
  if (adjustment && inv.lines.length) {
    const largest = inv.lines.reduce((a,b)=>(values.get(a.id)??0) >= (values.get(b.id)??0) ? a : b);
    values.set(largest.id,round2((values.get(largest.id)??0)+adjustment));
  }
  return values;
}

export async function reportData(type: string, from: Date, to: Date, db: PrismaClient | Prisma.TransactionClient = prisma) {
  const { from: fromD, to: toD } = reportBounds(from, to);

  if (type === "sales") {
    await ensureCodAccounting(db);
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: { customer: true, shipments: true, salesReturns: true, lines: { include: { returnLines: true } } },
        orderBy: { date: "desc" },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);
    const total = round2(
      invoices.reduce((s, i) => s + i.total, 0) - returns.revenue,
    );
    const withActive = invoices.map((i) => ({ inv: i, ship: activeShipment(i.shipments) }));
    const shop = withActive.filter(({ ship, inv }) => inv.paymentCategory !== "cod" && inv.paymentCategory !== "legacy_cod" && inv.status !== "cod" && !(ship && isActiveCodShipment(ship)));
    const cod = withActive.filter(({ ship }) => ship && isActiveCodShipment(ship));
    const shopCollected = sumAmounts(shop.map(({ inv }) => inv.paidAmount));
    const shopCredit = sumAmounts(shop.map(({ inv }) => Math.max(0, invoiceReturnState(inv).netTotal - inv.paidAmount)));
    const codReceived = sumAmounts(
      cod
        .filter(({ ship }) => ship?.paymentStatus === "received")
        .map(({ ship, inv }) => ship?.codAmount ?? inv.total),
    );
    const codPending = sumAmounts(
      cod
        .filter(({ ship }) => ship && isCodPendingShipment(ship))
        .map(({ ship, inv }) => ship?.codAmount ?? inv.total),
    );

    // Attribute return revenue to new/old using the original invoice's customer lifecycle
    const returnInvoices = returns.byInvoice.size
      ? await db.invoice.findMany({
          where: { id: { in: [...returns.byInvoice.keys()] } },
          include: { customer: true },
        })
      : [];
    const returnInvMap = new Map(returnInvoices.map((i) => [i.id, i]));
    let newReturnSales = 0;
    let oldReturnSales = 0;
    for (const [invId, amt] of returns.byInvoice) {
      const inv = returnInvMap.get(invId);
      if (!inv) continue;
      if (customerLifecycleAt(inv.customer, inv.date) === "new") newReturnSales += amt;
      else oldReturnSales += amt;
    }

    const newCustomerSales = round2(
      sumAmounts(
        invoices
          .filter((i) => customerLifecycleAt(i.customer, i.date) === "new")
          .map((i) => i.total),
      ) - newReturnSales,
    );
    const oldCustomerSales = round2(
      sumAmounts(
        invoices
          .filter((i) => customerLifecycleAt(i.customer, i.date) === "old")
          .map((i) => i.total),
      ) - oldReturnSales,
    );
    return {
      title: "Sales",
      summary: [
        { label: "Invoices", value: String(invoices.filter(i=>i.status!=="returned").length) },
        { label: "Total sales", value: total },
        ...(returns.revenue > 0
          ? [{ label: "Returns (subtracted)", value: -returns.revenue }]
          : []),
        { label: "New customer sales", value: newCustomerSales },
        { label: "Old customer sales", value: oldCustomerSales },
        { label: "Payment received", value: shopCollected },
        { label: "Pending payment", value: shopCredit },
        { label: "Historical invoice COD received", value: codReceived },
        { label: "Historical invoice COD pending", value: codPending },
      ],
      rows: withActive.map(({ inv: i, ship }) => {
        const returned = returns.byInvoice.get(i.id) ?? 0;
        const net = round2(i.total - returned);
        return {
          Number: i.number,
          Date: reportDate(i.date),
          Customer: i.customer.name,
          Type: customerLifecycleAt(i.customer, i.date) === "new" ? "New" : "Old",
          Total: net,
          Returned: returned,
          Delivery: round2(Math.max(0, i.deliveryCharge - invoiceReturnState(i).deliveryRefund)),
          Paid: i.paidAmount,
          Status:
            ship && isActiveCodShipment(ship) && i.status !== "paid"
              ? "COD pending"
              : labelInvoiceStatus(i.status),
        };
      }),
    };
  }

  if (type === "stock") {
    const products = await db.product.findMany({
      include: { batches: true },
      orderBy: { name: "asc" },
    });
    return {
      title: "Stock on hand",
      summary: [],
      rows: products.map((p) => {
        const live = p.batches.filter((b) => b.qtyOnHand > 0);
        const qty = live.reduce((s, b) => s + b.qtyOnHand, 0);
        const value = live.reduce((s, b) => s + b.qtyOnHand * b.unitCost, 0);
        const nearest = live.sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime())[0];
        return {
          Product: p.name,
          Qty: qty,
          "Cost value": round2(value),
          "Nearest expiry": nearest ? reportDate(nearest.expiryDate) : "",
        };
      }),
    };
  }

  if (type === "expiry") {
    const settings = await db.shopSettings.findUnique({ where: { id: "default" } });
    const days = settings?.expiryWarningDays ?? 180;
    const today = reportBounds(new Date(), new Date()).from;
    const soon = addDays(today, days);
    const batches = await db.batch.findMany({
      where: { qtyOnHand: { gt: 0 }, expiryDate: { lte: soon } },
      include: { product: true },
      orderBy: { expiryDate: "asc" },
    });
    return {
      title: "Expiry",
      summary: [{ label: "Warning days", value: String(days) }],
      rows: batches.map((b) => ({
        Product: b.product.name,
        Qty: b.qtyOnHand,
        Expiry: reportDate(b.expiryDate),
        Status: b.expiryDate < today ? "Expired" : "Soon",
      })),
    };
  }

  if (type === "low") {
    const products = await db.product.findMany({
      where: { active: true },
      include: { batches: true },
      orderBy: { name: "asc" },
    });
    const rows = products
      .map((p) => {
        const qty = p.batches.reduce((s, b) => s + b.qtyOnHand, 0);
        return { Product: p.name, Qty: qty, Min: p.minStock };
      })
      .filter((r) => r.Qty <= r.Min);
    return { title: "Low stock", summary: [], rows };
  }

  if (type === "profit") {
    const { revenue: invRevenue, cost: invCost, invoices } = await invoiceRevenueInRange({
      date: { gte: fromD, lte: toD },
    }, db);
    const returns = await salesReturnImpact(fromD, toD, db);
    const expenses = await expensesInRange(fromD, toD, db);

    const rows: Record<string, unknown>[] = [];

    for (const inv of invoices) {
      const lineRevenue = reportLineRevenues(inv, returns);
      for (const l of inv.lines) {
        const cogs = l.allocations.reduce(
          (a, x) => a + safeAmount(x.qty) * safeAmount(x.unitCost),
          0,
        );
        const returned = returns.lines.filter(r => r.invoiceLineId === l.id);
        const netRevenue = lineRevenue.get(l.id) ?? 0;
        const netCost = round2(cogs - sumAmounts(returned.map(r => r.cost)));
        rows.push({
          Invoice: inv.number,
          Product: l.product.name,
          Qty: round2(l.qty - sumAmounts(returned.map(r => r.qty))),
          Revenue: netRevenue,
          Cost: netCost,
          Profit: round2(netRevenue - netCost),
        });
      }
    }

    for (const inv of invoices) {
      const delivery = round2(Math.max(0, inv.deliveryCharge - Math.max(0, (returns.byInvoice.get(inv.id) ?? 0) - sumAmounts(returns.lines.filter(r=>r.invoiceId===inv.id).map(r=>r.revenue)))));
      if (delivery > 0) rows.push({ Invoice: inv.number, Product: "Delivery charges", Qty: 0, Revenue: delivery, Cost: 0, Profit: delivery });
    }

    const revenue = round2(safeAmount(invRevenue) - safeAmount(returns.revenue));
    const cost = round2(safeAmount(invCost) - safeAmount(returns.cost));
    const gross = round2(revenue - cost);
    const grossMarginPct = revenue > 0 ? round2((gross / revenue) * 100) : 0;
    const office = sumAmounts(expenses.filter((e) => e.type === "office").map((e) => e.amount));
    const household = sumAmounts(expenses.filter((e) => e.type === "household").map((e) => e.amount));
    const netProfit = subtractAmounts(gross, office, household);
    const returnTotal = safeAmount(returns.revenue);

    return {
      title: "Profit",
      summary: [
        { label: "Revenue (after discount)", value: revenue },
        { label: "Returns", value: returnTotal > 0 ? -returnTotal : 0 },
        { label: "Cost of goods", value: cost },
        { label: "Gross profit", value: gross },
        { label: "Gross margin %", value: `${grossMarginPct}%` },
        { label: "Office expense", value: office },
        { label: "Household expense", value: household },
        { label: "Net profit", value: netProfit },
      ],
      rows,
    };
  }

  const allOwners = await getAllOwnerSources(db);
  const matchedOwner = allOwners.find((o) => ownerToReportId(o) === type);

  if (matchedOwner || type === "profit-company" || type.startsWith("profit-owner-")) {
    const owner = matchedOwner ?? "Company";
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: {
          customer: true,
          lines: { include: { product: true, allocations: true } },
        },
        orderBy: { date: "desc" },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);

    const rows: Record<string, unknown>[] = [];
    let revenue = 0;
    let cost = 0;
    let qtySold = 0;

    for (const inv of invoices) {
      const lineRevenue = reportLineRevenues(inv, returns);
      for (const l of inv.lines) {
        if (l.product.ownerSource !== owner) continue;
        const cogs = l.allocations.reduce(
          (a, x) => a + safeAmount(x.qty) * safeAmount(x.unitCost),
          0,
        );
        const returned = returns.lines.filter(r => r.invoiceLineId === l.id);
        const netSold = lineRevenue.get(l.id) ?? 0;
        const netCost = round2(cogs - sumAmounts(returned.map(r => r.cost)));
        const netQty = round2(l.qty - sumAmounts(returned.map(r => r.qty)));
        revenue += netSold;
        cost += cogs;
        qtySold += l.qty;
        if (owner !== "Company") {
          rows.push({
            Date: reportDate(inv.date),
            Customer: inv.customer.name,
            Invoice: inv.number,
            Product: l.product.name,
            Qty: netQty,
            Cost: netCost,
            Sold: netSold,
            Profit: round2(netSold - netCost),
          });
        } else {
          rows.push({
            Invoice: inv.number,
            Product: l.product.name,
            Qty: netQty,
            Revenue: netSold,
            Cost: netCost,
            Profit: round2(netSold - netCost),
          });
        }
      }
    }

    for (const line of returns.lines) {
      if (line.ownerSource !== owner) continue;
      // Return revenue is already included in the reconciled line values.
      cost -= line.cost;
      qtySold -= line.qty;
    }

    revenue = round2(revenue);
    cost = round2(cost);
    const gross = round2(revenue - cost);
    const grossMarginPct = revenue > 0 ? round2((gross / revenue) * 100) : 0;
    const title = `${labelOwnerSource(owner)} products — sales & profit`;

    return {
      title,
      summary: [
        { label: "Sold", value: revenue },
        { label: "Qty", value: String(round2(qtySold)) },
        { label: "Cost", value: cost },
        { label: "Profit", value: gross },
        { label: "Gross margin %", value: `${grossMarginPct}%` },
        { label: "Lines", value: String(rows.length) },
        ...(returns.lines.some((l) => l.ownerSource === owner)
          ? [{ label: "Returns (subtracted)", value: -round2(
              returns.lines
                .filter((l) => l.ownerSource === owner)
                .reduce((s, l) => s + l.revenue, 0),
            ) }]
          : []),
      ],
      rows,
    };
  }

  if (type === "customers") {
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: { customer: true, lines: { include: { product: true, returnLines: true } } },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);
    const map = new Map<
      string,
      { Customer: string; Invoices: number; Sales: number; Products: string }
    >();
    for (const inv of invoices) {
      const city = (inv.customer.address || "").trim();
      const customerLabel = city ? `${inv.customer.name} · ${city}` : inv.customer.name;
      const cur = map.get(inv.customerId) ?? {
        Customer: customerLabel,
        Invoices: 0,
        Sales: 0,
        Products: "",
      };
      if (inv.status !== "returned" && (returns.byInvoice.get(inv.id) ?? 0) < inv.total - 0.009) cur.Invoices += 1;
      cur.Sales = round2(cur.Sales + inv.total);
      const names = inv.lines.map(l => ({ ...l, remaining: round2(l.qty - sumAmounts(l.returnLines.map(r => r.qty))) })).filter(l => l.remaining > 0).map(l => `${l.product.name}×${l.remaining}`).join(", ");
      cur.Products = cur.Products ? `${cur.Products}; ${names}` : names;
      map.set(inv.customerId, cur);
    }
    for (const [customerId, amt] of returns.byCustomer) {
      const cur = map.get(customerId);
      if (cur) cur.Sales = round2(cur.Sales - amt);
    }
    const rows = [...map.values()].sort((a, b) => b.Sales - a.Sales);
    return { title: "Customer ranking", summary: [], rows };
  }

  if (type === "products" || type === "product-sales" || type === "product-profit") {
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: { lines: { include: { product: true, allocations: true } } },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);
    const map = new Map<
      string,
      { Product: string; Qty: number; Sales: number; Profit: number }
    >();
    for (const inv of invoices) {
      const lineRevenue = reportLineRevenues(inv, returns);
      for (const l of inv.lines) {
        const cogs = l.allocations.reduce((a, x) => a + x.qty * x.unitCost, 0);
        const net = lineRevenue.get(l.id) ?? 0;
        const cur = map.get(l.productId) ?? {
          Product: l.product.name,
          Qty: 0,
          Sales: 0,
          Profit: 0,
        };
        cur.Qty += l.qty;
        cur.Sales = round2(cur.Sales + net);
        cur.Profit = round2(cur.Profit + (net - cogs));
        map.set(l.productId, cur);
      }
    }
    for (const [productId, ret] of returns.byProduct) {
      const cur = map.get(productId) ?? {
        Product: ret.name,
        Qty: 0,
        Sales: 0,
        Profit: 0,
      };
      cur.Qty = round2(cur.Qty - ret.qty);
      // Sales already includes returns in the invoice line allocation.
      cur.Profit = round2(cur.Profit + ret.cost);
      map.set(productId, cur);
    }
    const byProfit = type === "product-profit";
    const rows = [...map.values()]
      .filter((r) => r.Qty > 0.0001 || r.Sales > 0.009)
      .sort((a, b) => (byProfit ? b.Profit - a.Profit : b.Sales - a.Sales));
    return {
      title: byProfit ? "Products by profit" : "Products by sales",
      summary: returns.lines.length > 0
        ? [{ label: "Returns (subtracted)", value: -sumAmounts(returns.lines.map(r=>r.revenue)) }]
        : [],
      rows,
    };
  }

  if (type === "office" || type === "household" || type === "expenses") {
    const expenses = (await expensesInRange(fromD, toD, db)).filter(e=>type==="expenses"||e.type===type);
    const total = sumAmounts(expenses.map((e) => e.amount));
    const byCat = new Map<string, number>();
    for (const e of expenses) {
      byCat.set(e.category, sumAmounts([byCat.get(e.category) ?? 0, e.amount]));
    }
    const title =
      type === "office"
        ? "Office expenses"
        : type === "household"
          ? "Household expenses"
          : "All expenses";
    const grouped = new Map<
      string,
      { Type?: string; Category: string; Entries: number; Amount: number }
    >();
    for (const e of expenses) {
      const key = type === "expenses" ? `${e.type}|${e.category}` : e.category;
      const cur = grouped.get(key) ?? {
        ...(type === "expenses" ? { Type: e.type === "office" ? "Office" : "Household" } : {}),
        Category: labelCategory(e.category),
        Entries: 0,
        Amount: 0,
      };
      cur.Entries += 1;
      cur.Amount = round2(safeAmount(cur.Amount) + safeAmount(e.amount));
      grouped.set(key, cur);
    }
    const rows = [...grouped.values()].sort((a, b) => b.Amount - a.Amount);
    return {
      title,
      summary: [
        { label: "Total", value: total },
        ...[...byCat.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ({ label: labelCategory(k), value: v })),
      ],
      rows,
    };
  }

  if (type === "credit") {
    await ensureCodAccounting(db);

    const customers = await db.customer.findMany({
      where: { walkIn: false, balance: { gt: 0 } },
      include: {
        invoices: {
          where: {
            date: { gte: fromD, lte: toD },
            paymentCategory: "shop",
            status: { not: "cod" },
            NOT: {
              shipments: {
                some: { type: "cod", deliveryStatus: { not: "return_to_origin" } },
              },
            },
          },
          orderBy: { date: "desc" },
          include: { salesReturns: true, lines: { include: { returnLines: true } } },
        },
      },
      orderBy: { balance: "desc" },
    });
    const totalPending = sumAmounts(customers.map((c) => c.balance));
    return {
      title: "Pending payments (shop accounts — not COD)",
      paymentCustomerIds: customers.map((c) => c.id),
      summary: [
        { label: "Customers with pending", value: String(customers.length) },
        { label: "Total pending", value: totalPending },
      ],
      rows: customers.map((c) => {
        const periodCredit = round2(
          c.invoices.reduce((s, i) => s + Math.max(0, invoiceReturnState(i).netTotal - i.paidAmount), 0),
        );
        const last = c.invoices[0];
        return {
          Customer: c.name,
          City: reportCity(c.address),
          "Pending (all time)": c.balance,
          "Unpaid in period": periodCredit,
          Invoices: c.invoices.length,
          "Last invoice": last ? reportDate(last.date) : "—",
        };
      }),
    };
  }

  if (type === "sources") {
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: { customer: true },
        orderBy: { date: "desc" },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);
    const map = new Map<string, { Source: string; Invoices: number; Sales: number }>();
    for (const inv of invoices) {
      const src = inv.orderSource || "Unspecified";
      const cur = map.get(src) ?? { Source: src, Invoices: 0, Sales: 0 };
      if ((returns.byInvoice.get(inv.id) ?? 0) < inv.total - 0.009) cur.Invoices += 1;
      cur.Sales = round2(cur.Sales + inv.total);
      map.set(src, cur);
    }
    const invoiceSources = new Map(invoices.map(i=>[i.id,i.orderSource || "Unspecified"]));
    for (const [invoiceId, amount] of returns.byInvoice) {
      const src = invoiceSources.get(invoiceId) || "Unspecified";
      const cur = map.get(src) ?? { Source: src, Invoices: 0, Sales: 0 };
      cur.Sales = round2(cur.Sales - amount);
      map.set(src, cur);
    }
    const rows = [...map.values()].sort((a, b) => b.Sales - a.Sales);
    const total = round2(sumAmounts(invoices.map((i) => i.total)) - returns.revenue);
    return {
      title: "Sales by order source",
      summary: [
        { label: "Invoices", value: String(invoices.filter(i=>(returns.byInvoice.get(i.id) ?? 0)<i.total-0.009).length) },
        { label: "Total sales", value: total },
      ],
      rows,
    };
  }

  if (type === "cities") {
    const [invoices, returns] = await Promise.all([
      db.invoice.findMany({
        where: { date: { gte: fromD, lte: toD } },
        include: { customer: true },
      }),
      salesReturnImpact(fromD, toD, db),
    ]);
    const customersById = new Map(invoices.map((i) => [i.customerId, i.customer]));
    // Also load customers for returns whose sale may be outside period
    const missingIds = [...returns.byCustomer.keys()].filter((id) => !customersById.has(id));
    if (missingIds.length) {
      const extra = await db.customer.findMany({
        where: { id: { in: missingIds } },
        select: { id: true, address: true, name: true },
      });
      for (const c of extra) customersById.set(c.id, c as (typeof invoices)[0]["customer"]);
    }
    const map = new Map<
      string,
      { City: string; Customers: number; Invoices: number; Sales: number; ids: Set<string> }
    >();
    for (const inv of invoices) {
      const city = reportCity(inv.customer.address);
      const cur = map.get(city) ?? {
        City: city,
        Customers: 0,
        Invoices: 0,
        Sales: 0,
        ids: new Set<string>(),
      };
      if ((returns.byInvoice.get(inv.id) ?? 0) < inv.total - 0.009) cur.Invoices += 1;
      cur.Sales = round2(cur.Sales + inv.total);
      if ((returns.byInvoice.get(inv.id) ?? 0) < inv.total - 0.009) cur.ids.add(inv.customerId);
      cur.Customers = cur.ids.size;
      map.set(city, cur);
    }
    for (const [customerId, amt] of returns.byCustomer) {
      const customer = customersById.get(customerId);
      const city = reportCity(customer?.address ?? "");
      const cur = map.get(city) ?? {
        City: city,
        Customers: 0,
        Invoices: 0,
        Sales: 0,
        ids: new Set<string>(),
      };
      cur.Sales = round2(cur.Sales - amt);
      map.set(city, cur);
    }
    const rows = [...map.values()]
      .sort((a, b) => b.Sales - a.Sales)
      .map(({ City, Customers, Invoices, Sales }) => ({ City, Customers, Invoices, Sales }));
    const total = round2(sumAmounts(invoices.map((i) => i.total)) - returns.revenue);
    return {
      title: "Sales by city",
      summary: [
        { label: "Total sales", value: total },
        ...rows.map((r) => ({ label: r.City, value: r.Sales })),
      ],
      rows,
    };
  }

  if (type === "cod-history") {
    const shipments = await db.shipment.findMany({
      where: { date: { gte: fromD, lte: toD }, type: "cod" },
      include: { invoice: true },
      orderBy: { date: "desc" },
    });
    const pending = shipments.filter(isCodPendingShipment);
    const received = shipments.filter(
      (s) => s.paymentStatus === "received" && s.deliveryStatus !== "return_to_origin",
    );
    const returned = shipments.filter((s) => s.deliveryStatus === "return_to_origin");
    return {
      title: "Previous invoice-linked COD history",
      summary: [
        { label: "COD parcels", value: String(shipments.length) },
        { label: "COD received", value: sumAmounts(received.map((s) => s.codAmount)) },
        { label: "COD pending", value: sumAmounts(pending.map((s) => s.codAmount)) },
        { label: "Returned (excluded)", value: sumAmounts(returned.map((s) => s.codAmount)) },
      ],
      rows: shipments.map((s) => ({
        Date: reportDate(s.date),
        Invoice: s.invoice.number,
        Courier: s.courier,
        Customer: s.recipientName,
        "COD amount": s.codAmount,
        Payment:
          s.deliveryStatus === "return_to_origin"
            ? "Returned"
            : labelPaymentStatus(s.paymentStatus, s.type),
      })),
    };
  }

  if (type === "cod" || type === "shipments") {
    const parcels = await db.shipmentLog.findMany({
      where: { deletedAt: null, ...(type === "cod" ? { type: "cod" } : {}), date: { gte: fromD, lte: toD } },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    return {
      title: type === "cod" ? "Parcel COD collections (by dispatch date)" : "Tracked shipments",
      summary: [
        { label: "Parcels", value: String(parcels.length) },
        { label: "Shipping cost", value: sumAmounts(parcels.map(p => p.shippingCost)) },
        { label: "COD paid", value: sumAmounts(parcels.filter(p => p.type === "cod" && p.paymentStatus === "received").map(p => p.codAmount)) },
        { label: "COD pending", value: sumAmounts(parcels.filter(isCodPendingShipment).map(p => p.codAmount)) },
      ],
      rows: parcels.map(p => ({
        Parcel: parcelLabel(p.number), Date: reportDate(p.date), Type: labelShipmentType(p.type), Courier: p.courier,
        CN: p.trackingNumber || "Unavailable", Recipient: p.recipientName,
        "COD amount": p.type === "cod" ? p.codAmount : 0, "Ship cost": p.shippingCost,
        Delivery: labelLogDeliveryStatus(p.deliveryStatus), "COD payment": p.type === "cod" ? collectionLabel(p) : "—",
        "Received on": p.receivedAt ? reportDate(p.receivedAt) : "—",
      })),
    };
  }

  return reportData("sales", from, to);
}
