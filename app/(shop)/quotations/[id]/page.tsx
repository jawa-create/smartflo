import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { fmtDate, fmtDateNumeric } from "@/lib/dates";
import { rupeesInWords } from "@/lib/words";
import { formatQuotationNumber, getQuotationNumberDigits } from "@/lib/numbers";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { QuotationPdfButtons, type QuotationPdfData } from "@/components/quotation-pdf";
import { QuotationDeleteButton } from "@/components/quotation-delete-button";

export const dynamic = "force-dynamic";

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [q, digits] = await Promise.all([
    prisma.quotation.findUnique({
      where: { id },
      include: { lines: true },
    }),
    getQuotationNumberDigits(),
  ]);
  if (!q) return notFound();

  const numberLabel = formatQuotationNumber(q.number, digits);

  const fmt = (n: number) =>
    n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  const pdfData: QuotationPdfData = {
    number: numberLabel,
    date: fmtDateNumeric(q.date),
    customerName: q.customerName,
    lines: q.lines.map((l) => ({
      name: l.name,
      qty: String(l.qty),
      price: fmt(l.unitPrice),
      amount: fmt(l.lineTotal),
      complimentary: l.lineTotal === 0,
    })),
    subtotal: fmt(q.subtotal),
    discount: fmt(q.discount),
    delivery: q.deliveryCharge ? fmt(q.deliveryCharge) : undefined,
    total: fmt(q.total),
    amountWords: rupeesInWords(q.total),
    notes: q.notes || undefined,
  };

  return (
    <div>
      <PageHeader
        title={`#${numberLabel}`}
        subtitle={fmtDate(q.date)}
        action={
          <Link
            href={`/quotations/${q.id}/edit`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            <Pencil size={14} /> Edit
          </Link>
        }
      />

      <Card className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900/50">
          Customer
        </p>
        <p className="mt-1 text-2xl font-bold text-emerald-950">{q.customerName}</p>
        <p className="mt-1 text-base text-emerald-900/70">
          Invoice #{numberLabel} · {fmtDate(q.date)}
        </p>
      </Card>

      <div className="mb-4">
        <QuotationPdfButtons data={pdfData} />
      </div>

      <Card className="mb-3">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-900/50">
          Items
        </h2>
        <div className="divide-y divide-emerald-900/5">
          {q.lines.map((l, i) => {
            const complimentary = l.lineTotal === 0;
            return (
            <div key={l.id} className="flex items-start justify-between py-2.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-emerald-950">
                  <span className="mr-2 text-xs text-emerald-900/40">{i + 1}.</span>
                  {l.name}
                  {complimentary ? (
                    <span className="ml-2 text-xs font-semibold text-amber-800">Free</span>
                  ) : null}
                </p>
                <p className="mt-0.5 pl-5 text-xs text-emerald-900/60">
                  Rs {fmt(l.unitPrice)} × {l.qty}
                </p>
              </div>
              <span className="ml-2 whitespace-nowrap text-sm font-semibold">
                {complimentary ? "—" : `Rs ${fmt(l.lineTotal)}`}
              </span>
            </div>
            );
          })}
        </div>
      </Card>

      <Card className="mb-3">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-emerald-900/70">Subtotal</span>
            <span className="font-medium">Rs {fmt(q.subtotal)}</span>
          </div>
          {q.discount > 0 && (
            <div className="flex justify-between">
              <span className="text-emerald-900/70">Discount</span>
              <span className="font-medium text-red-700">-Rs {fmt(q.discount)}</span>
            </div>
          )}
          {q.deliveryCharge > 0 && (
            <div className="flex justify-between">
              <span className="text-emerald-900/70">Delivery</span>
              <span className="font-medium">Rs {fmt(q.deliveryCharge)}</span>
            </div>
          )}
          <div className="flex justify-between rounded-xl bg-teal-50 px-3 py-2.5 ring-1 ring-teal-200">
            <span className="font-bold text-teal-800">Total</span>
            <span className="text-lg font-bold text-teal-800">Rs {fmt(q.total)}</span>
          </div>
        </div>
      </Card>

      {q.notes ? (
        <Card className="mb-3">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-emerald-900/50">
            Notes
          </h2>
          <p className="whitespace-pre-wrap text-sm text-emerald-900/80">{q.notes}</p>
        </Card>
      ) : null}

      <div className="mt-6">
        <QuotationDeleteButton id={q.id} />
      </div>
    </div>
  );
}
