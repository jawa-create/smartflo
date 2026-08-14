import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money, moneyPlain } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { rupeesInWords } from "@/lib/words";
import { Badge, Card, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { InvoicePdfButtons } from "@/components/invoice-pdf-buttons";
import { InvoiceReturnSummary } from "@/components/invoice-return-summary";
import { invoiceReturnState } from "@/lib/return-accounting";
import { sumAmounts } from "@/lib/money";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { labelInvoiceStatus } from "@/lib/balance";
import {
  isReturnedShipment,
  labelPaymentStatus,
  labelShipmentType,
} from "@/lib/shipments";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      createdBy: true,
      shipments: { orderBy: { createdAt: "desc" } },
      salesReturns: true, allocations: true,
      lines: { include: { product: true, returnLines: true, allocations: { include: { batch: true } } } },
    },
  });
  if (!inv) notFound();
  const digits = await getInvoiceNumberDigits();
  const invLabel = formatInvoiceNumber(inv.number, digits);
  const isCod = inv.paymentCategory !== "shop" || inv.status === "cod";
  const returnState = invoiceReturnState(inv);
  const collected = sumAmounts(inv.allocations.map(a => a.amount));
  const due = Math.max(0, returnState.netTotal - collected);
  const pdfData = {
    number: invLabel,
    date: fmtDate(inv.date),
    customerName: inv.customer.name,
    customerPhone: inv.customer.phone || undefined,
    customerCity: inv.customer.address || undefined,
    lines: inv.lines.map((l) => ({
      name: l.product.name,
      qty: l.freeQty > 0 ? `${l.qty} (${l.freeQty} free)` : String(l.qty),
      price: moneyPlain(l.unitPrice),
      amount: moneyPlain(l.lineTotal),
    })),
    subtotal: money(inv.subtotal),
    discount: money(inv.discount),
    delivery: inv.deliveryCharge > 0 ? money(inv.deliveryCharge) : undefined,
    total: money(inv.total),
    amountWords: rupeesInWords(inv.total),
  };

  return (
    <div>
      <div className="no-print">
        <PageHeader title={`Invoice ${invLabel}`} subtitle={fmtDate(inv.date)} />
        <InvoicePdfButtons data={pdfData} newInvoiceHref="/invoices/new" />
      </div>

      <Card>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-emerald-900/60">Customer</p>
            <Link href={`/customers/${inv.customerId}`} className="text-lg font-semibold text-teal-900">
              {inv.customer.name}
            </Link>
            {inv.customer.phone ? <p className="text-sm">{inv.customer.phone}</p> : null}
            {inv.orderSource ? (
              <p className="mt-1 text-sm text-emerald-900/70">Source: {inv.orderSource}</p>
            ) : null}
          </div>
          <Badge
            tone={
              inv.status === "paid" || inv.status === "returned"
                ? "good"
                : inv.status === "cod" || inv.status === "partial"
                  ? "warn"
                  : "bad"
            }
          >
            {labelInvoiceStatus(inv.status)}
          </Badge>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-emerald-900/60">
              <th className="py-1">Item</th>
              <th>Qty</th>
              <th>Price</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l) => (
              <tr key={l.id} className="border-t border-emerald-900/10">
                <td className="py-2">{l.product.name}</td>
                <td>
                  {l.qty}
                  {l.freeQty > 0 ? ` (${l.freeQty} free)` : ""}
                </td>
                <td>{money(l.unitPrice)}</td>
                <td className="text-right">{money(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 space-y-1 text-right">
          <p>Subtotal {money(inv.subtotal)}</p>
          <p>Discount {money(inv.discount)}</p>
          {inv.deliveryCharge > 0 ? <p>Delivery {money(inv.deliveryCharge)}</p> : null}
          <p className="text-xl font-bold">Total {money(inv.total)}</p>
          {isCod ? (
            <p className="text-amber-800">
              COD{inv.paymentCategory === "legacy_cod" ? ` · Historical paid ${money(inv.paidAmount)}` : ""}
            </p>
          ) : (
            <>
              <p>Paid {money(inv.paidAmount)}</p>
              <p>Balance {money(due)}</p>
            </>
          )}
        </div>
      </Card>

      {returnState.returned > 0 ? <InvoiceReturnSummary returned={returnState.returned} netTotal={returnState.netTotal} /> : null}
      <div className="no-print mt-4 space-y-2">
        {inv.shipments.map((s) => (
          <Card key={s.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">
                  {s.type === "cod" ? "Previous COD record (read-only)" : "Saved Non-COD record"}{isReturnedShipment(s) ? " (returned)" : ""}
                </p>
                <p className="text-sm text-emerald-900/70">
                  {labelShipmentType(s.type)} · {s.courier}
                </p>
                <p className="text-sm">
                  {s.type === "cod"
                    ? `COD ${money(s.codAmount)} · ${isReturnedShipment(s) ? "Returned" : labelPaymentStatus(s.paymentStatus, s.type)}`
                    : ""}
                </p>
              </div>
              <Link
                href={`/shipments/${s.id}`}
                className="inline-flex items-center justify-center rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
              >
                Open
              </Link>
            </div>
          </Card>
        ))}
      </div>

      <div className="no-print mt-3 grid grid-cols-2 gap-2">
        <Link
          href={`/invoices/${inv.id}/edit`}
          className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-3 text-center font-semibold text-white"
        >
          Edit invoice
        </Link>
        <Link
          href={`/returns/sales?invoiceId=${inv.id}`}
          className="inline-flex items-center justify-center rounded-xl bg-emerald-50 px-4 py-3 text-center font-semibold text-teal-900 ring-1 ring-emerald-900/10"
        >
          Return items
        </Link>
      </div>
      <div className="no-print mt-2 grid grid-cols-2 gap-2">
        {inv.status !== "paid" && inv.status !== "returned" && !isCod ? (
          <PrimaryLink href={`/payments/new?customerId=${inv.customerId}&invoiceId=${inv.id}`}>
            Take payment
          </PrimaryLink>
        ) : (
          <div />
        )}
        <PrimaryLink href={`/customers/${inv.customerId}`}>Customer</PrimaryLink>
      </div>
    </div>
  );
}
