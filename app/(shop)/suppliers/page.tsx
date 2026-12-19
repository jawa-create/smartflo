import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { Empty, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const suppliers = await prisma.supplier.findMany({ orderBy: { name: "asc" } });
  return (
    <div>
      <PageHeader title="Suppliers" action={<PrimaryLink href="/suppliers/new">Add</PrimaryLink>} />
      {suppliers.length === 0 ? (
        <Empty title="No suppliers" />
      ) : (
        <ul className="space-y-2">
          {suppliers.map((s) => (
            <li key={s.id}>
              <Link
                href={`/suppliers/${s.id}`}
                className="block rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5"
              >
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-emerald-900/60">{s.phone || "No phone"}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
