import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { fmtDate } from "@/lib/dates";
import { formatQuotationNumber, getQuotationNumberDigits } from "@/lib/numbers";
import { PageHeader } from "@/components/page-header";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function QuotationsPage() {
  const [quotations, digits] = await Promise.all([
    prisma.quotation.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    getQuotationNumberDigits(),
  ]);

  const fmt = (n: number) =>
    n.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div>
      <PageHeader
        title="Invoice generator"
        subtitle="Custom invoices for clients — not linked to stock. Last 5 kept."
        action={
          <Link
            href="/quotations/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <Plus size={16} /> New
          </Link>
        }
      />

      {quotations.length === 0 ? (
        <Empty
          title="No custom invoices yet"
          hint="Create one with any client name and product text — same idea as Excel, faster on phone."
        />
      ) : (
        <ul className="space-y-2">
          {quotations.map((q) => (
            <li key={q.id}>
              <Link
                href={`/quotations/${q.id}`}
                className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5"
              >
                <div>
                  <p className="font-semibold text-emerald-950">{q.customerName}</p>
                  <p className="mt-0.5 text-xs text-emerald-900/60">
                    #{formatQuotationNumber(q.number, digits)} · {fmtDate(q.date)}
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-sm font-bold text-teal-800">Rs {fmt(q.total)}</span>
                  <span className="text-xs font-medium text-teal-800/70">Open / Edit</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
