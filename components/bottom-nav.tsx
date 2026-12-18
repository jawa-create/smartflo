"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FilePlus2, Home, Menu, Package, Users } from "lucide-react";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/invoices/new", label: "Invoice", icon: FilePlus2 },
  { href: "/stock", label: "Stock", icon: Package },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/more", label: "More", icon: Menu },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-emerald-900/10 bg-white/95 backdrop-blur">
      <div className="mx-auto grid max-w-3xl grid-cols-5">
        {items.map((item) => {
          const active =
            item.href === "/"
              ? path === "/"
              : path === item.href || path.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={active ? false : true}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium ${
                active ? "text-brand" : "text-emerald-900/55"
              }`}
            >
              <Icon size={22} strokeWidth={active ? 2.4 : 2} />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
