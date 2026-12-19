import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { SalesReturnForm } from "@/components/sales-return-form";

export const dynamic = "force-dynamic";

export default async function SalesReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ invoiceId?: string }>;
}) {
  const { invoiceId } = await searchParams;
  if (!invoiceId) notFound();
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      customer: true,
      lines: { include: { product: true, returnLines: true } },
    },
  });
  if (!invoice) notFound();

  return (
    <div>
      <PageHeader
        title={`Return · Invoice #${invoice.number}`}
        subtitle={invoice.customer.name}
      />
      <SalesReturnForm
        invoiceId={invoice.id}
        lines={invoice.lines.map((l) => ({
          id: l.id,
          name: l.product.name,
          sold: l.qty,
          returned: l.returnLines.reduce((s, r) => s + r.qty, 0),
          unitPrice: l.unitPrice,
        }))}
      />
    </div>
  );
}
