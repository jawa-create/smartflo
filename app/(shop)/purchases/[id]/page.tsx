import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Card, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { purchaseSupplierLabel } from "@/lib/purchases";

export const dynamic = "force-dynamic";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const purchase = await prisma.purchase.findUnique({
    where: { id },
    include: { supplier: true, lines: { include: { product: true, batch: true } } },
  });
  if (!purchase) notFound();
  const total = purchase.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const supplierLabel = purchaseSupplierLabel(purchase.supplier?.name);

  return (
    <div className="space-y-3">
      <PageHeader
        title={`Purchase #${purchase.number}`}
        subtitle={supplierLabel ?? fmtDate(purchase.date)}
      />
      <Card>
        <p className="text-sm text-emerald-900/60">{fmtDate(purchase.date)}</p>
        <ul className="mt-3 space-y-2 text-sm">
          {purchase.lines.map((l) => (
            <li key={l.id} className="flex justify-between">
              <span>
                {l.product.name} × {l.qty}
                <span className="block text-emerald-900/55">Exp {fmtDate(l.expiryDate)}</span>
              </span>
              <span>{money(l.qty * l.unitCost)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-right text-lg font-bold">{money(total)}</p>
      </Card>
      <PrimaryLink href={`/returns/purchase?purchaseId=${purchase.id}`}>Return to supplier</PrimaryLink>
    </div>
  );
}
