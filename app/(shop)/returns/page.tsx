import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtDate } from "@/lib/dates";
import { money } from "@/lib/money";
import { purchaseSupplierLabel } from "@/lib/purchases";
import { Card, Empty, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export default async function ReturnsPage() {
  const [sales, purchases] = await Promise.all([
    prisma.salesReturn.findMany({
      include: { customer: true, invoice: true },
      orderBy: { recordedAt: "desc" },
      take: 30,
    }),
    prisma.purchaseReturn.findMany({
      include: { purchase: { include: { supplier: true } } },
      orderBy: { date: "desc" },
      take: 30,
    }),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader title="Returns" subtitle="Start from an invoice or purchase" />
      <p className="text-sm text-emerald-900/70">
        Open an invoice and tap Return items (stock is added back), or open a purchase and tap Return
        to supplier. To bring in new stock, use Receive stock.
      </p>
      <PrimaryLink href="/purchases/new">Receive stock</PrimaryLink>
      <Card>
        <h2 className="mb-2 font-semibold">Sales returns</h2>
        {sales.length === 0 ? (
          <Empty title="None yet" />
        ) : (
          <ul className="space-y-2 text-sm">
            {sales.map((r) => (
              <li key={r.id} className="flex justify-between">
                <span>
                  #{r.number} · {r.customer.name}
                  <span className="block text-emerald-900/55">
                    Invoice #{r.invoice.number} · Sale {fmtDate(r.date)} · Returned {fmtDate(r.recordedAt)}
                  </span>
                </span>
                <Link href={`/invoices/${r.invoiceId}`} className="font-medium text-teal-800">{money(r.total)} · Open</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Purchase returns</h2>
        {purchases.length === 0 ? (
          <Empty title="None yet" />
        ) : (
          <ul className="space-y-2 text-sm">
            {purchases.map((r) => {
              const supplierLabel = purchaseSupplierLabel(r.purchase.supplier?.name);
              return (
                <li key={r.id}>
                  #{r.number} · {supplierLabel ?? `Purchase #${r.purchase.number}`} ·{" "}
                  {fmtDate(r.date)}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Link href="/invoices" className="block text-center font-semibold text-teal-800">
        Find an invoice
      </Link>
    </div>
  );
}
