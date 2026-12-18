import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money, moneyPlain } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { rupeesInWords } from "@/lib/words";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { InvoicePdfButtons } from "@/components/invoice-pdf-buttons";

export const dynamic = "force-dynamic";

export default async function PrintInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      lines: { include: { product: true } },
    },
  });
  if (!inv) notFound();
  const digits = await getInvoiceNumberDigits();
  const invNo = formatInvoiceNumber(inv.number, digits);
  const pdfData = {
    number: invNo,
    date: fmtDate(inv.date),
    customerName: inv.customer.name,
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

  const compact = inv.lines.length >= 8;

  return (
    <div className="print-stage min-h-dvh bg-slate-100 print:bg-white">
      <div className="no-print mx-auto max-w-[210mm] px-4 pt-4">
        <InvoicePdfButtons data={pdfData} backHref={`/invoices/${inv.id}`} />
      </div>

      <article
        className="invoice-sheet mx-auto mb-8 flex w-[210mm] flex-col bg-white text-slate-900 shadow-lg print:mb-0 print:shadow-none"
        style={{ minHeight: "297mm", color: "#111827" }}
      >
        <div
          className={`border-b-4 ${compact ? "px-8 py-6" : "px-10 py-12"}`}
          style={{ borderColor: "#0f3146" }}
        >
          <div className="flex items-end justify-between gap-6">
            <h1
              className={`font-bold tracking-tight ${compact ? "text-3xl" : "text-5xl"}`}
              style={{ color: "#0f3146" }}
            >
              Invoice
            </h1>
            <div className="text-right">
              <p className={`font-bold ${compact ? "text-xl" : "text-3xl"}`}>{invNo}</p>
              <p className={`mt-1 text-slate-600 ${compact ? "text-sm" : "text-base"}`}>
                {fmtDate(inv.date)}
              </p>
            </div>
          </div>
        </div>

        <div className={compact ? "px-8 py-5" : "px-10 py-10"}>
          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#0f3146" }}>
            Bill to
          </p>
          <p className={`mt-2 font-semibold ${compact ? "text-lg" : "text-2xl"}`}>
            {inv.customer.name}
          </p>
          {inv.customer.address ? (
            <p className={`text-slate-600 ${compact ? "text-sm" : "text-base"}`}>
              {inv.customer.address}
            </p>
          ) : null}
        </div>

        <div className={`flex-1 ${compact ? "px-8" : "px-10"}`}>
          <table className={`w-full table-fixed border-collapse ${compact ? "text-sm" : "text-base"}`}>
            <colgroup>
              <col style={{ width: "8%" }} />
              <col style={{ width: "40%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "20%" }} />
            </colgroup>
            <thead>
              <tr className="border-y-2 text-left" style={{ borderColor: "#0f3146", color: "#0f3146" }}>
                <th className={`${compact ? "py-2" : "py-4"} pr-2 font-semibold`}>#</th>
                <th className={`${compact ? "py-2" : "py-4"} font-semibold`}>Item</th>
                <th className={`${compact ? "py-2" : "py-4"} pr-2 text-right font-semibold`}>Qty</th>
                <th className={`${compact ? "py-2" : "py-4"} pr-2 text-right font-semibold`}>Price</th>
                <th className={`${compact ? "py-2" : "py-4"} text-right font-semibold`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={l.id} className="border-b border-slate-200">
                  <td className={`${compact ? "py-1.5" : "py-4"} pr-2 text-slate-500`}>{i + 1}</td>
                  <td className={`${compact ? "py-1.5 text-sm" : "py-4 text-lg"}`}>{l.product.name}</td>
                  <td className={`${compact ? "py-1.5" : "py-4"} pr-2 text-right`}>
                    {l.qty}
                    {l.freeQty > 0 ? ` (${l.freeQty} free)` : ""}
                  </td>
                  <td
                    className={`${compact ? "py-1.5" : "py-4"} pr-2 whitespace-nowrap text-right tabular-nums`}
                  >
                    {moneyPlain(l.unitPrice)}
                  </td>
                  <td
                    className={`${compact ? "py-1.5" : "py-4"} whitespace-nowrap text-right font-medium tabular-nums`}
                  >
                    {moneyPlain(l.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={`flex justify-end ${compact ? "mt-5" : "mt-10"}`}>
            <div className={`w-80 space-y-2 tabular-nums ${compact ? "text-sm" : "text-base"}`}>
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{money(inv.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount</span>
                <span>{money(inv.discount)}</span>
              </div>
              {inv.deliveryCharge > 0 ? (
                <div className="flex justify-between">
                  <span>Delivery</span>
                  <span>{money(inv.deliveryCharge)}</span>
                </div>
              ) : null}
              <div
                className={`flex justify-between border-t-2 font-bold ${compact ? "pt-2 text-lg" : "pt-4 text-2xl"}`}
                style={{ borderColor: "#0f3146", color: "#0f3146" }}
              >
                <span>Total</span>
                <span>{money(inv.total)}</span>
              </div>
            </div>
          </div>

          <p className={`italic text-slate-600 ${compact ? "mt-4 text-sm" : "mt-8 text-base"}`}>
            {rupeesInWords(inv.total)}
          </p>
        </div>

        <div className={`mt-auto ${compact ? "px-8 pb-8 pt-8" : "px-10 pb-12 pt-20"}`}>
          <div className={`grid grid-cols-2 gap-16 ${compact ? "text-sm" : "text-base"}`}>
            <div>
              <div className={`border-b border-slate-500 ${compact ? "h-10" : "h-16"}`} />
              <p className="mt-2 text-slate-500">Customer Signature</p>
            </div>
            <div>
              <div className={`border-b border-slate-500 ${compact ? "h-10" : "h-16"}`} />
              <p className="mt-2 text-slate-500">Authorized Signature</p>
            </div>
          </div>
          <div
            className={`border-t-4 text-center ${compact ? "mt-6 pt-3" : "mt-12 pt-5"}`}
            style={{ borderColor: "#0f3146" }}
          >
            <p className={`text-slate-500 ${compact ? "text-sm" : "text-base"}`}>
              Thank you for your business
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
