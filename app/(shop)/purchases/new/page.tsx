import { PageHeader } from "@/components/page-header";
import { PurchaseForm } from "@/components/purchase-form";
import { prisma } from "@/lib/prisma";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  const products = await prisma.product.count();
  return (
    <div>
      <PageHeader title="Receive stock" />
      {products === 0 ? (
        <Empty title="Add a product first" />
      ) : (
        <PurchaseForm />
      )}
    </div>
  );
}
