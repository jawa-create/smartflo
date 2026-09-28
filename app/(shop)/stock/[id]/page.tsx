import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { money, moneyClass, round2 } from "@/lib/money";
import { fmtDate, startOfDay, toInputDate } from "@/lib/dates";
import { Badge, Card, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/product-form";
import { ProductDeleteButton } from "@/components/product-delete-button";
import { AdjustForm } from "@/components/adjust-form";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  const [product, sales, digits] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: { batches: { include: { supplier: true }, orderBy: { expiryDate: "asc" } } },
    }),
    prisma.invoiceLine.findMany({
      where: { productId: id },
      orderBy: [{ invoice: { date: "desc" } }, { id: "desc" }],
      take: 80,
      select: {
        id: true,
        qty: true,
        freeQty: true,
        lineTotal: true,
        unitPrice: true,
        returnLines: { select: { qty: true } },
        invoice: {
          select: {
            id: true,
            number: true,
            date: true,
            customer: { select: { id: true, name: true } },
          },
        },
      },
    }),
    getInvoiceNumberDigits(),
  ]);
  if (!product) notFound();
  const today = startOfDay();
  const qty = product.batches.reduce((s, b) => s + b.qtyOnHand, 0);
  const existingSources = (
    await prisma.product.findMany({ distinct: ["ownerSource"], select: { ownerSource: true } })
  ).map((p) => p.ownerSource);
  const salesNet = sales
    .map((line) => {
      const returned = line.returnLines.reduce((s, r) => s + r.qty, 0);
      const netQty = round2(line.qty - returned);
      return { ...line, returned, netQty };
    })
    .filter((l) => l.netQty > 0.0001);
  const soldQty = salesNet.reduce((s, l) => s + l.netQty, 0);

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
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">Sold to</h2>
          {salesNet.length > 0 ? (
            <p className="text-xs text-emerald-900/55">
              Last {salesNet.length} · {soldQty} pcs
            </p>
          ) : null}
        </div>
        {salesNet.length === 0 ? (
          <p className="text-sm text-emerald-900/60">No sales yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {salesNet.map((line) => {
              const free = line.freeQty > 0 ? ` +${line.freeQty} free` : "";
              const amount = round2(line.netQty * line.unitPrice);
              return (
                <li key={line.id}>
                  <Link
                    href={`/invoices/${line.invoice.id}`}
                    className="-mx-1 flex items-start justify-between gap-3 rounded-xl px-1 py-1.5 hover:bg-emerald-50/80"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-emerald-950">
                        {line.invoice.customer.name}
                      </p>
                      <p className="mt-0.5 text-xs text-emerald-900/60">
                        {fmtDate(line.invoice.date)} · #
                        {formatInvoiceNumber(line.invoice.number, digits)} · qty {line.netQty}
                        {free}
                        {line.returned > 0 ? ` · returned ${line.returned}` : ""}
                      </p>
                    </div>
                    <span className={`shrink-0 font-semibold ${moneyClass}`}>
                      {money(amount)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <p className="mb-2 font-semibold">Edit product</p>
        <ProductForm product={product} existingSources={existingSources} />
        <ProductDeleteButton id={product.id} name={product.name} />
      </Card>
    </div>
  );
}
