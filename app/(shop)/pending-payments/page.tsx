import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, Empty } from "@/components/ui";
import { remainingOpeningBalance } from "@/lib/balance";
import { prisma } from "@/lib/prisma";
import { fmtDate } from "@/lib/dates";
import { money, round2 } from "@/lib/money";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { invoiceReturnState } from "@/lib/return-accounting";
import { activeShipment, isActiveCodShipment } from "@/lib/shipments";

export const dynamic = "force-dynamic";

type PendingInvoice = {
  id: string;
  number: string;
  date: Date;
  dateLabel: string;
  due: number;
  customerId: string;
  customerName: string;
};

type PendingGroup = {
  customerId: string;
  customerName: string;
  total: number;
  opening: number;
  oldest: Date | null;
  invoices: PendingInvoice[];
};

export default async function PendingPaymentsPage() {
  const [invoices, customersWithBalance, digits] = await Promise.all([
    prisma.invoice.findMany({
      where: { paymentCategory: "shop", status: { in: ["unpaid", "partial"] } },
      orderBy: { date: "asc" },
      include: {
        customer: true,
        shipments: true,
        salesReturns: true,
        lines: { include: { returnLines: true } },
      },
    }),
    prisma.customer.findMany({
      where: { walkIn: false, active: true, balance: { gt: 0 } },
      select: { id: true, name: true },
    }),
    getInvoiceNumberDigits(),
  ]);

  const openingBalances = await Promise.all(
    customersWithBalance.map(async (customer) => ({
      ...customer,
      opening: await remainingOpeningBalance(prisma, customer.id),
    })),
  );

  const open: PendingInvoice[] = invoices
    .filter((inv) => {
      if (inv.customer.walkIn) return false;
      const ship = activeShipment(inv.shipments);
      if (ship && isActiveCodShipment(ship)) return false;
      return round2(invoiceReturnState(inv).netTotal - inv.paidAmount) > 0.009;
    })
    .map((inv) => ({
      id: inv.id,
      number: formatInvoiceNumber(inv.number, digits),
      date: inv.date,
      dateLabel: fmtDate(inv.date),
      due: round2(invoiceReturnState(inv).netTotal - inv.paidAmount),
      customerId: inv.customer.id,
      customerName: inv.customer.name,
    }));

  const groups = new Map<string, PendingGroup>();
  for (const customer of openingBalances) {
    groups.set(customer.id, {
      customerId: customer.id,
      customerName: customer.name,
      total: customer.opening,
      opening: customer.opening,
      oldest: null,
      invoices: [],
    });
  }

  for (const inv of open) {
    const current = groups.get(inv.customerId) ?? {
      customerId: inv.customerId,
      customerName: inv.customerName,
      total: 0,
      opening: 0,
      oldest: null,
      invoices: [],
    };
    current.total = round2(current.total + inv.due);
    current.invoices.push(inv);
    if (!current.oldest || inv.date < current.oldest) current.oldest = inv.date;
    groups.set(inv.customerId, current);
  }

  const customers = [...groups.values()]
    .filter((customer) => customer.total > 0.009)
    .sort((a, b) => (a.oldest?.getTime() ?? 0) - (b.oldest?.getTime() ?? 0));
  const totalPending = round2(customers.reduce((sum, customer) => sum + customer.total, 0));

  return (
    <div className="space-y-4">
      <PageHeader title="Pending payments" />

      <Card>
        <p className="text-sm text-emerald-900/60">Total pending</p>
        <p className="text-3xl font-bold text-amber-800">{money(totalPending)}</p>
        <p className="mt-1 text-sm text-emerald-900/60">
          {customers.length} customers · {open.length} invoices
        </p>
      </Card>

      {customers.length === 0 ? (
        <Empty title="No pending payments" />
      ) : (
        <div className="space-y-3">
          {customers.map((customer, index) => (
            <Card key={customer.customerId}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-semibold tabular-nums text-teal-800 ring-1 ring-emerald-900/10">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/customers/${customer.customerId}`}
                      className="font-semibold text-emerald-950"
                    >
                      {customer.customerName}
                    </Link>
                    <p className="mt-0.5 text-xs text-emerald-900/60">
                      {customer.oldest ? `Since ${fmtDate(customer.oldest)}` : "Opening balance"}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/payments/new?customerId=${customer.customerId}&amount=${customer.total}`}
                  className="shrink-0 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white"
                >
                  Take payment
                </Link>
              </div>

              <ul className="mt-3 divide-y divide-emerald-900/5">
                {customer.opening > 0.009 ? (
                  <li>
                    <Link
                      href={`/payments/new?customerId=${customer.customerId}&amount=${customer.opening}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-emerald-950">
                          Opening balance
                        </span>
                        <span className="block text-xs text-emerald-900/60">Before invoices</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold text-amber-800">{money(customer.opening)}</span>
                        <span className="block text-xs font-medium text-teal-800">Pay</span>
                      </span>
                    </Link>
                  </li>
                ) : null}

                {customer.invoices.map((inv) => (
                  <li key={inv.id}>
                    <Link
                      href={`/payments/new?customerId=${inv.customerId}&invoiceId=${inv.id}&amount=${inv.due}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-2.5"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-emerald-950">
                          #{inv.number}
                        </span>
                        <span className="block text-xs text-emerald-900/60">{inv.dateLabel}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold text-amber-800">{money(inv.due)}</span>
                        <span className="block text-xs font-medium text-teal-800">Pay</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>

              {customer.invoices.length + (customer.opening > 0.009 ? 1 : 0) > 1 ? (
                <div className="mt-3 flex items-center justify-between border-t border-emerald-900/5 pt-3">
                  <span className="text-sm font-medium text-emerald-900/70">Total pending</span>
                  <span className="text-base font-bold text-amber-800">{money(customer.total)}</span>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
