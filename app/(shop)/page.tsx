import Link from "next/link";
import type { ReactNode } from "react";
import { FilePlus2, PackagePlus, Receipt, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getShopSettings } from "@/lib/shop-settings";
import { money, moneyClass, round2, subtractAmounts, sumAmounts } from "@/lib/money";
import { invoiceStatsInRange, salesReturnImpact } from "@/lib/sales";
import { addDays, endOfDay, fmtDate, monthRange, startOfDay, todayRange } from "@/lib/dates";
import { Card, Badge } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { DateFilter } from "@/components/date-filter";
import { expensesInRange } from "@/lib/expense-range";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const defaults = todayRange();
  const from = sp.from ?? defaults.from;
  const to = sp.to ?? defaults.to;
  const fromD = startOfDay(new Date(from));
  const toD = endOfDay(new Date(to));

  const settings = await getShopSettings();
  const warningDays = settings?.expiryWarningDays ?? 180;
  const today = startOfDay();
  const soon = addDays(today, warningDays);
  const isToday = from === defaults.from && to === defaults.to;

  const [
    salesStats,
    returns,
    expenseAgg,
    expiring,
    expired,
    lowStockRows,
    periodPayments,
    allPending,
    pendingCodShipments,
    receivedCodParcels,
  ] = await Promise.all([
    invoiceStatsInRange({ date: { gte: fromD, lte: toD } }),
    salesReturnImpact(fromD, toD),
    expensesInRange(fromD, toD),
    prisma.batch.findMany({
      where: { qtyOnHand: { gt: 0 }, expiryDate: { gte: today, lte: soon } },
      include: { product: { select: { name: true } } },
      orderBy: { expiryDate: "asc" },
      take: 6,
    }),
    prisma.batch.count({
      where: { qtyOnHand: { gt: 0 }, expiryDate: { lt: today } },
    }),
    prisma.$queryRaw<{ id: string; name: string; minStock: number; qty: number }[]>`
      SELECT p.id, p.name, p."minStock",
             COALESCE(SUM(b."qtyOnHand"), 0)::float AS qty
      FROM "Product" p
      LEFT JOIN "Batch" b ON b."productId" = p.id
      WHERE p.active = true
      GROUP BY p.id, p.name, p."minStock"
      HAVING COALESCE(SUM(b."qtyOnHand"), 0) <= p."minStock"
      ORDER BY qty ASC
      LIMIT 6
    `,
    prisma.payment.findMany({
      where: { date: { gte: fromD, lte: toD } },
      select: { amount: true, method: true },
    }),
    prisma.customer.aggregate({
      where: { balance: { gt: 0 }, walkIn: false },
      _sum: { balance: true },
    }),
    prisma.shipmentLog.findMany({
      where: {
        type: "cod",
        deletedAt: null,
        paymentStatus: "pending",
        deliveryStatus: { not: "return_to_origin" },
      },
      select: { codAmount: true },
    }),
    prisma.shipmentLog.findMany({ where: { deletedAt: null, type: "cod", paymentStatus: "received", receivedAt: { gte: fromD, lte: toD } }, select: { codAmount: true } }),
  ]);

  const { revenue: salesRev, cost: salesCost, invoiceCount } = salesStats;
  const salesTotal = round2(salesRev - returns.revenue);
  const paymentReceived = sumAmounts(
    periodPayments.filter((p) => p.method !== "cod").map((p) => p.amount),
  );
  const pendingTotal = round2(allPending._sum.balance ?? 0);
  const codReceived = sumAmounts(
    receivedCodParcels.map((p) => p.codAmount),
  );
  const codPending = sumAmounts(pendingCodShipments.map((s) => s.codAmount));
  const cogs = round2(salesCost - returns.cost);
  const gross = round2(salesTotal - cogs);
  const office = sumAmounts(expenseAgg.filter(e=>e.type==="office").map(e=>e.amount));
  const household = sumAmounts(expenseAgg.filter(e=>e.type==="household").map(e=>e.amount));
  const net = subtractAmounts(gross, office, household);
  const rangeQuery = `from=${from}&to=${to}`;
  const lowStock = lowStockRows.map((p) => ({
    id: p.id,
    name: p.name,
    qty: Number(p.qty),
    minStock: Number(p.minStock),
  }));
  const month = monthRange(0);

  return (
    <div>
      <PageHeader title={settings?.name ?? "Smartflo"} />

      <DateFilter from={from} to={to} />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Quick href="/invoices/new" icon={<FilePlus2 size={22} />} label="New invoice" />
        <Quick href="/purchases/new" icon={<PackagePlus size={22} />} label="Receive stock" />
        <Quick href="/payments/new" icon={<Wallet size={22} />} label="Take payment" />
        <Quick href="/expenses/new" icon={<Receipt size={22} />} label="Add expense" />
      </div>

      <Card className="brand-panel mt-4">
        <p className="text-sm text-white/85">{isToday ? "Today sales" : "Sales in range"}</p>
        <p className={`text-3xl font-bold text-white ${moneyClass}`}>{money(salesTotal)}</p>
        <p className="text-sm text-white/85">
          {invoiceCount} invoices · Gross {money(gross)} · Net {money(net)}
        </p>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <HomeStat
          href={`/reports?type=sales&${rangeQuery}`}
          label="Payment received"
          value={paymentReceived}
        />
        <HomeStat
          href="/pending-payments"
          label="Pending payments"
          value={pendingTotal}
          tone="amber"
        />
        <HomeStat
          href="/shipments?status=paid"
          label="COD received"
          value={codReceived}
        />
        <HomeStat
          href="/shipments"
          label="COD pending"
          value={codPending}
          tone="amber"
        />
      </div>

      <p className="mt-2 text-right text-xs">
        <Link href={`/reports?type=profit&${rangeQuery}`} className="font-medium text-teal-800">
          Full profit report
        </Link>
        {" · "}
        <Link href={`/?from=${month.from}&to=${month.to}`} className="font-medium text-teal-800">
          This month
        </Link>
      </p>

      {expired > 0 ? (
        <Link href="/reports?type=expiry" className="mt-3 block">
          <div className="rounded-2xl bg-red-50 p-4 text-red-900 ring-1 ring-red-200">
            {expired} expired batch(es)
          </div>
        </Link>
      ) : null}

      <Section title="Expiry soon" href="/reports?type=expiry">
        {expiring.length === 0 ? (
          <p className="text-sm text-emerald-900/60">None</p>
        ) : (
          <ul className="space-y-2">
            {expiring.map((b) => (
              <li key={b.id} className="flex items-center justify-between text-sm">
                <span>
                  {b.product.name}{" "}
                  <span className="text-emerald-900/50">× {b.qtyOnHand}</span>
                </span>
                <Badge tone="warn">{fmtDate(b.expiryDate)}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Low stock" href="/reports?type=low">
        {lowStock.length === 0 ? (
          <p className="text-sm text-emerald-900/60">None</p>
        ) : (
          <ul className="space-y-2">
            {lowStock.map((p) => (
              <li key={p.id} className="flex justify-between text-sm">
                <span>{p.name}</span>
                <Badge tone="bad">
                  {p.qty} / min {p.minStock}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function HomeStat({
  href,
  label,
  value,
  tone = "teal",
}: {
  href: string;
  label: string;
  value: number;
  tone?: "teal" | "amber";
}) {
  return (
    <Link href={href} className="block">
      <Card>
        <p className="text-sm text-emerald-900/70">{label}</p>
        <p
          className={`text-xl font-bold ${tone === "amber" ? "text-amber-800" : "text-teal-900"} ${moneyClass}`}
        >
          {money(value)}
        </p>
      </Card>
    </Link>
  );
}

function Quick({
  href,
  icon,
  label,
}: {
  href: string;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      prefetch={true}
      className="flex flex-col items-center gap-2 rounded-2xl bg-teal-700 px-2 py-4 text-center text-sm font-semibold text-white"
    >
      {icon}
      {label}
    </Link>
  );
}

function Section({
  title,
  href,
  children,
}: {
  title: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <Card className="mt-3">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold text-emerald-950">{title}</h2>
        <Link href={href} className="text-sm font-medium text-teal-800">
          See all
        </Link>
      </div>
      {children}
    </Card>
  );
}
