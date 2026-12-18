import { BottomNav } from "@/components/bottom-nav";

export const dynamic = "force-dynamic";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-24 pt-5">
      {children}
      <BottomNav />
    </div>
  );
}
