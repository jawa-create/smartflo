import { prisma } from "@/lib/prisma";
import { PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { CustomerBrowser } from "@/components/customer-browser";
import { customerLifecycleAt } from "@/lib/customers";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const customers = await prisma.customer.findMany({
    where: { active: true },
    orderBy: [{ walkIn: "desc" }, { balance: "desc" }, { name: "asc" }],
  });

  const rows = customers.map((c) => ({
    id: c.id,
    name: c.name,
    address: c.address ?? "",
    phone: c.phone ?? "",
    balance: c.balance,
    walkIn: c.walkIn,
    lifecycle: customerLifecycleAt(c),
  }));

  return (
    <div>
      <PageHeader title="Customers" action={<PrimaryLink href="/customers/new">Add</PrimaryLink>} />
      <CustomerBrowser customers={rows} />
    </div>
  );
}
