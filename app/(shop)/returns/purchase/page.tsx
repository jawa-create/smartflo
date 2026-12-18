import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { PurchaseReturnForm } from "@/components/purchase-return-form";
import { purchaseSupplierLabel } from "@/lib/purchases";
import { fmtDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function PurchaseReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ purchaseId?: string }>;
}) {
  const { purchaseId } = await searchParams;
  if (!purchaseId) notFound();
  const purchase = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    include: {
      supplier: true,
      lines: { include: { product: true, batch: true } },
    },
  });
  if (!purchase) notFound();
  const supplierLabel = purchaseSupplierLabel(purchase.supplier?.name);

  return (
    <div>
      <PageHeader
        title={`Return · Purchase #${purchase.number}`}
        subtitle={supplierLabel ?? fmtDate(purchase.date)}
      />
      <PurchaseReturnForm
        purchaseId={purchase.id}
        lines={purchase.lines
          .filter((l) => l.batch)
          .map((l) => ({
            batchId: l.batch!.id,
            name: l.product.name,
            qtyOnHand: l.batch!.qtyOnHand,
          }))}
      />
    </div>
  );
}
