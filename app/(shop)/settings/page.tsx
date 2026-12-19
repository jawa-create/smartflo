import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui";
import { SettingsForms } from "@/components/settings-forms";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (session?.role !== "owner") redirect("/more");
  const [shop, users] = await Promise.all([
    prisma.shopSettings.findUnique({ where: { id: "default" } }),
    prisma.user.findMany({ orderBy: { createdAt: "asc" } }),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <Card>
        <SettingsForms
          shop={{
            name: shop?.name ?? "Smartflo",
            phone: shop?.phone ?? "",
            address: shop?.address ?? "",
            expiryWarningDays: shop?.expiryWarningDays ?? 180,
          }}
          users={users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            active: u.active,
          }))}
        />
      </Card>
    </div>
  );
}
