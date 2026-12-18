import Link from "next/link";
import {
  BarChart3,
  ClipboardList,
  FileText,
  LogOut,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  Truck,
  Undo2,
  UserMinus,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { getSession } from "@/lib/session";
import { PageHeader } from "@/components/page-header";

export const dynamic = "force-dynamic";

export default async function MorePage() {
  const session = await getSession();
  const links = [
    { href: "/quotations", label: "Invoice generator", icon: FileText },
    { href: "/invoices", label: "All invoices", icon: ClipboardList },
    { href: "/inactive-customers", label: "Inactive Customers", icon: UserMinus },
    { href: "/purchases", label: "Purchases / stock in", icon: ShoppingBag },
    { href: "/shipments", label: "COD Payment", icon: Package },
    { href: "/shipment-log", label: "Add & Track Shipment", icon: Truck },
    { href: "/returns", label: "Returns", icon: Undo2 },
    { href: "/expenses", label: "Expenses", icon: Receipt },
    { href: "/reports", label: "Reports", icon: BarChart3 },
    { href: "/reports/annual", label: "Monthly & Yearly Reports", icon: FileText },
    ...(session?.role === "owner"
      ? [
          { href: "/settings", label: "Settings", icon: Settings },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader title="More" />
      <ul className="space-y-2">
        {links.map((l) => {
          const Icon = l.icon;
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                prefetch={true}
                className="flex items-center gap-3 rounded-2xl bg-white p-4 font-medium shadow-sm ring-1 ring-emerald-900/5"
              >
                <Icon size={20} />
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={logoutAction} className="mt-6">
        <button className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3 font-semibold text-red-800 ring-1 ring-red-200">
          <LogOut size={18} /> Sign out
        </button>
      </form>
    </div>
  );
}
