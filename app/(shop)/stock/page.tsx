import { prisma } from "@/lib/prisma";
import { startOfDay } from "@/lib/dates";
import { PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { StockBrowser } from "@/components/stock-browser";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  const today = startOfDay();
  const products = await prisma.product.findMany({
    where: { active: true },
    include: {
      batches: { select: { qtyOnHand: true, expiryDate: true } },
    },
    orderBy: { name: "asc" },
  });

  const rows = products.map((p) => {
    const qty = p.batches.reduce((s, b) => s + b.qtyOnHand, 0);
    const live = p.batches
      .filter((b) => b.qtyOnHand > 0)
      .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime())[0];
    const expired = live ? live.expiryDate < today : false;
    return {
      id: p.id,
      name: p.name,
      salePrice: p.salePrice,
      unit: p.unit,
      ownerSource: p.ownerSource,
      active: p.active,
      qty,
      nearestExpiry: live?.expiryDate.toISOString() ?? null,
      expired,
    };
  });

  return (
    <div>
      <PageHeader
        title="Stock"
        subtitle="Qty and nearest expiry"
        action={<PrimaryLink href="/stock/new">Add product</PrimaryLink>}
      />
      <StockBrowser products={rows} />
    </div>
  );
}
