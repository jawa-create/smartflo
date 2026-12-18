import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { fmtDate } from "@/lib/dates";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { SupplierForm } from "@/components/supplier-form";

export const dynamic = "force-dynamic";

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: { purchases: { orderBy: { date: "desc" }, take: 30 } },
  });
  if (!supplier) notFound();

  return (
    <div className="space-y-4">
      <PageHeader title={supplier.name} />
      <Card>
        <h2 className="mb-2 font-semibold">Purchases</h2>
        <ul className="space-y-2 text-sm">
          {supplier.purchases.map((p) => (
            <li key={p.id}>
              <Link href={`/purchases/${p.id}`}>
                #{p.number} · {fmtDate(p.date)}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Edit</h2>
        <SupplierForm supplier={supplier} />
      </Card>
    </div>
  );
}
