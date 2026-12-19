import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { money } from "@/lib/money";
import { fmtDate, startOfDay, toInputDate } from "@/lib/dates";
import { Badge, Card, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/product-form";
import { AdjustForm } from "@/components/adjust-form";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const product = await prisma.product.findUnique({
    where: { id },
    include: { batches: { include: { supplier: true }, orderBy: { expiryDate: "asc" } } },
  });
  if (!product) notFound();
  const today = startOfDay();
  const qty = product.batches.reduce((s, b) => s + b.qtyOnHand, 0);
  const existingSources = (
    await prisma.product.findMany({ distinct: ["ownerSource"], select: { ownerSource: true } })
  ).map((p) => p.ownerSource);

  return (
    <div className="space-y-4">
      <PageHeader title={product.name} subtitle={`${qty} in stock`} />
      <PrimaryLink href="/purchases/new">Receive stock</PrimaryLink>
      <Card>
        <p className="mb-2 font-semibold">Batches</p>
        <p className="mb-3 text-xs text-emerald-900/55">
          Fix quantity or expiry here — both are saved on the batch you counted.
        </p>
        <ul className="space-y-2 text-sm">
          {product.batches.length === 0 ? <li>No batches yet.</li> : null}
          {product.batches.map((b) => {
            const expired = b.expiryDate < today;
            return (
              <li key={b.id} className="rounded-xl bg-emerald-50/70 p-3">
                <div className="flex justify-between">
                  <span>Qty {b.qtyOnHand}</span>
                  <Badge tone={expired ? "bad" : "warn"}>{fmtDate(b.expiryDate)}</Badge>
                </div>
                <p className="text-emerald-900/60">
                  {[b.supplier?.name, session?.role === "owner" ? `cost ${money(b.unitCost)}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {session?.role === "owner" ? (
                  <AdjustForm batchId={b.id} expiryDate={toInputDate(b.expiryDate)} />
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <p className="mb-2 font-semibold">Edit product</p>
        <ProductForm product={product} existingSources={existingSources} />
      </Card>
    </div>
  );
}
