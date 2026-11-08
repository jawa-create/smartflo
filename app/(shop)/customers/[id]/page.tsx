import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money, moneyClass } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Card, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "@/components/customer-form";
import { CustomerInvoices, ProductsBought } from "@/components/customer-history";
import { PaymentDeleteButton } from "@/components/payment-delete-button";
import { labelInvoiceStatus, remainingOpeningBalance } from "@/lib/balance";
import { customerLifecycleAt, labelCustomerLifecycle } from "@/lib/customers";
import { StatementPdfButtons } from "@/components/invoice-pdf-buttons";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { invoiceReturnState } from "@/lib/return-accounting";
import { REPORT_START } from "@/lib/report-periods";

export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [customer, invoiceLines] = await Promise.all([
    prisma.customer.findUnique({
      where: { id },
      include: {
        invoices: {
          orderBy: { date: "desc" },
          take: 40,
          select: {
            id: true,
            number: true,
            date: true,
            total: true, subtotal: true, discount: true, deliveryCharge: true,
            salesReturns: true, lines: { include: { returnLines: true } },
            status: true,
            paymentCategory: true,
            paidAmount: true,
          },
        },
        payments: {
          orderBy: { date: "desc" },
          take: 40,
          include: {
            allocations: { include: { invoice: { select: { number: true } } } },
          },
        },
      },
    }),
    prisma.invoiceLine.findMany({
      where: { invoice: { customerId: id } },
      select: {
        productId: true,
        qty: true,
        lineTotal: true,
        unitPrice: true,
        product: { select: { name: true } },
        returnLines: { select: { qty: true } },
      },
      take: 400,
    }),
  ]);
  if (!customer) notFound();
  if (customer.walkIn) redirect("/customers");

  const lifecycle = customerLifecycleAt(customer);
  const productMap = new Map<string, { name: string; qty: number; amount: number }>();
  for (const line of invoiceLines) {
    const returned = line.returnLines.reduce((s, r) => s + r.qty, 0);
    const netQty = line.qty - returned;
    if (netQty <= 0.0001) continue;
    const cur = productMap.get(line.productId) ?? {
      name: line.product.name,
      qty: 0,
      amount: 0,
    };
    cur.qty += netQty;
    // Scale amount by remaining qty share of original line
    const ratio = line.qty > 0 ? netQty / line.qty : 0;
    cur.amount += line.lineTotal * ratio;
    productMap.set(line.productId, cur);
  }
  const products = [...productMap.values()]
    .map((p) => ({ ...p, amount: Math.round(p.amount * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);
  const digits = await getInvoiceNumberDigits();
  const invoiceRows = customer.invoices.map((inv) => ({
    id: inv.id,
    number: formatInvoiceNumber(inv.number, digits),
    date: fmtDate(inv.date),
    amount: invoiceReturnState(inv).netTotal,
    status: labelInvoiceStatus(inv.status),
  }));
  const remainingOpening = await remainingOpeningBalance(prisma, customer.id);
  const pendingInvoices = customer.invoices.filter(
    (inv) => inv.paymentCategory === "shop" && (inv.status === "unpaid" || inv.status === "partial"),
  );
  const pendingFromBills = pendingInvoices.reduce(
    (s, inv) => s + Math.max(0, invoiceReturnState(inv).netTotal - inv.paidAmount),
    0,
  );

  /** Older invoices and their checkout payments are represented by opening debt. */
  const booksStart = REPORT_START;

  const [statementInvoices, statementPayments] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        customerId: id,
        date: { gte: booksStart },
        status: { not: "cod" },
        paymentCategory: "shop",
        shipments: { none: { type: "cod" } },
      },
      orderBy: { date: "asc" },
      select: { number: true, date: true, total: true, status: true, subtotal: true, discount: true, deliveryCharge: true, salesReturns: true, lines: { include: { returnLines: true } } },
    }),
    prisma.payment.findMany({
      where: {
        customerId: id,
        method: { not: "cod" },
        NOT: {
          notes: "Paid with invoice",
          allocations: { some: { invoice: { date: { lt: booksStart } } } },
        },
      },
      orderBy: { date: "asc" },
      select: { date: true, amount: true },
    }),
  ]);

  type LedgerLine = {
    label: string;
    date: string;
    amount: string;
    isPayment?: boolean;
    sortAt: number;
  };
  const ledger: LedgerLine[] = [];

  if (customer.openingBalance > 0.009) {
    ledger.push({
      label: "Opening (before September)",
      date: "—",
      amount: money(customer.openingBalance),
      // Opening debt always precedes the ledger, including backdated receipts.
      sortAt: Number.NEGATIVE_INFINITY,
    });
  }
  for (const inv of statementInvoices) {
    const state = invoiceReturnState(inv);
    ledger.push({
      label: `Invoice #${formatInvoiceNumber(inv.number, digits)}`,
      date: fmtDate(inv.date),
      amount: money(state.netTotal),
      sortAt: new Date(inv.date).getTime(),
    });
  }
  for (const p of statementPayments) {
    ledger.push({
      label: "Payment received",
      date: fmtDate(p.date),
      // ASCII hyphen — Unicode minus breaks jsPDF width/layout
      amount: `- ${money(p.amount)}`,
      isPayment: true,
      sortAt: new Date(p.date).getTime() + 1,
    });
  }
  ledger.sort((a, b) => a.sortAt - b.sortAt);

  const statementData = {
    customerName: customer.name,
    customerCity: customer.address || undefined,
    date: fmtDate(new Date()),
    lines: ledger.map(({ label, date, amount, isPayment }) => ({
      label,
      date,
      amount,
      isPayment,
    })),
    totalPending: money(customer.balance),
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={customer.name}
        subtitle={`${customer.address || "No city"} · ${labelCustomerLifecycle(lifecycle)} customer`}
      />
      <Card>
        <p className="text-sm text-emerald-900/60">Pending payment (not COD)</p>
        <p className={`text-3xl font-bold ${moneyClass}`}>{money(customer.balance)}</p>
        {customer.openingBalance > 0.009 ? (
          <p className="mt-1 text-sm text-emerald-900/65">
            Opening (before Sep) {money(customer.openingBalance)}
            {remainingOpening < customer.openingBalance - 0.009
              ? ` · still due ${money(remainingOpening)}`
              : ""}
            {pendingFromBills > 0.009 ? ` · bills due ${money(pendingFromBills)}` : ""}
          </p>
        ) : remainingOpening > 0.009 || pendingFromBills > 0.009 ? (
          <p className="mt-1 text-sm text-emerald-900/65">
            {remainingOpening > 0.009 ? `Opening still due ${money(remainingOpening)}` : ""}
            {remainingOpening > 0.009 && pendingFromBills > 0.009 ? " · " : ""}
            {pendingFromBills > 0.009 ? `Bills due ${money(pendingFromBills)}` : ""}
          </p>
        ) : null}
        {!customer.walkIn &&
        (ledger.length > 0 || customer.balance > 0.009) ? (
          <div className="mt-3">
            <StatementPdfButtons data={statementData} />
          </div>
        ) : null}
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <PrimaryLink href={`/invoices/new`}>New invoice</PrimaryLink>
        <PrimaryLink href={`/payments/new?customerId=${customer.id}&amount=${customer.balance}`}>Take payment</PrimaryLink>
      </div>

      <Card>
        <h2 className="mb-2 font-semibold">Products bought</h2>
        <ProductsBought products={products} />
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">Invoices</h2>
        <CustomerInvoices invoices={invoiceRows} />
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">Payment history</h2>
        {customer.payments.length === 0 ? (
          <p className="text-sm text-emerald-900/60">None yet.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {customer.payments.map((p) => {
              const parts: string[] = [];
              if (p.openingAmount > 0.009) {
                parts.push(`Opening (${money(p.openingAmount)})`);
              }
              for (const a of p.allocations) {
                parts.push(`#${formatInvoiceNumber(a.invoice.number, digits)} (${money(a.amount)})`);
              }
              const appliedTo = parts.length > 0 ? parts.join(", ") : "Not linked to an invoice";
              const isCod = p.method === "cod";
              return (
                <li
                  key={p.id}
                  className="flex items-start justify-between gap-3 border-b border-emerald-900/5 pb-3 last:border-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-emerald-950">
                      {money(p.amount)} · {isCod ? "COD remittance" : p.method}
                    </p>
                    <p className="mt-0.5 text-xs text-emerald-900/60">
                      {fmtDate(p.date)} · Applied to {appliedTo}
                    </p>
                    {p.notes ? (
                      <p className="mt-0.5 text-xs text-emerald-900/50">{p.notes}</p>
                    ) : null}
                  </div>
                  {!isCod ? (
                    <PaymentDeleteButton paymentId={p.id} amountLabel={money(p.amount)} />
                  ) : (
                    <span className="shrink-0 text-xs text-emerald-900/45">Historical COD collection</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {!customer.walkIn ? (
        <Card>
          <h2 className="mb-2 font-semibold">Edit</h2>
          <CustomerForm customer={customer} />
        </Card>
      ) : null}
    </div>
  );
}
