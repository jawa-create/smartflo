import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/product-form";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const existingSources = (
    await prisma.product.findMany({ distinct: ["ownerSource"], select: { ownerSource: true } })
  ).map((p) => p.ownerSource);

  return (
    <div>
      <PageHeader title="Add product" />
      <ProductForm existingSources={existingSources} />
    </div>
  );
}
