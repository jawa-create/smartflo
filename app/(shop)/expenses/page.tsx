import Link from "next/link";
import { expensesInRange } from "@/lib/expense-range";
import { isShipmentCategory, monthKey } from "@/lib/report-periods";
import { money, roundMoney, sumAmounts } from "@/lib/money";
import { fmtDate, monthRange } from "@/lib/dates";
import { labelCategory } from "@/lib/expenses";
import { Empty, PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { DateFilter } from "@/components/date-filter";
import { endOfDay, startOfDay } from "@/lib/dates";
import { DeleteExpenseButton } from "@/components/delete-expense-button";

export const dynamic = "force-dynamic";

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const range = monthRange(0);
  const from = sp.from ?? range.from;
  const to = sp.to ?? range.to;
  const type = sp.type === "office" || sp.type === "household" ? sp.type : undefined;
  const allExpenses = await expensesInRange(startOfDay(new Date(from)), endOfDay(new Date(to)));
  const expenses = allExpenses.filter(e=>!type || e.type===type);
  const display = new Map<string, typeof expenses[number]>();
  for(const e of expenses) {
    const shipment=e.type==="office" && isShipmentCategory(e.category);
    const key=shipment?`month:${monthKey(e.date)}`:e.id;
    const existing=display.get(key);
    display.set(key,existing?{...existing,amount:sumAmounts([existing.amount,e.amount])}:{...e,id:key,category:shipment?"Shipments":e.category});
  }
  const office = sumAmounts(expenses.filter((e) => e.type === "office").map((e) => e.amount));
  const household = sumAmounts(expenses.filter((e) => e.type === "household").map((e) => e.amount));
  const total = sumAmounts(expenses.map((e) => e.amount));

  return (
    <div>
      <PageHeader title="Expenses" action={<PrimaryLink href="/expenses/new">Add</PrimaryLink>} />
      <DateFilter from={from} to={to} action="/expenses" />
      <div className="mb-3 flex gap-2 text-sm">
        <Link
          href={`/expenses?from=${from}&to=${to}`}
          className={`rounded-full px-3 py-1 font-semibold ${!type ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"}`}
        >
          All {money(total)}
        </Link>
        <Link
          href={`/expenses?from=${from}&to=${to}&type=office`}
          className={`rounded-full px-3 py-1 font-semibold ${type === "office" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"}`}
        >
          Office {money(office)}
        </Link>
        <Link
          href={`/expenses?from=${from}&to=${to}&type=household`}
          className={`rounded-full px-3 py-1 font-semibold ${type === "household" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"}`}
        >
          House {money(household)}
        </Link>
      </div>
      <p className="mb-3 text-sm">
        <Link href={`/reports?type=office&from=${from}&to=${to}`} className="font-medium text-teal-800">
          Office report
        </Link>
        {" · "}
        <Link href={`/reports?type=household&from=${from}&to=${to}`} className="font-medium text-teal-800">
          Household report
        </Link>
      </p>
      {expenses.length === 0 ? (
        <Empty title="No expenses in this range" />
      ) : (
        <ul className="space-y-2">
          {[...display.values()].map((e) => (
            <li
              key={e.id}
              className="flex items-start justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-emerald-900/5"
            >
              <Link href={e.id.startsWith("month:")?`/expenses/shipments?month=${e.id.slice(6)}`:`/expenses/new?id=${e.id}`} className="min-w-0 flex-1">
                <p className="font-semibold text-emerald-950">
                  {labelCategory(e.category)}{" "}
                  <span className="text-xs font-medium uppercase text-emerald-900/50">{e.type}</span>
                </p>
                <p className="text-sm text-emerald-900/60">
                  {e.id.startsWith("month:")?monthKey(e.date):fmtDate(e.date)}
                  {!e.id.startsWith("month:") && e.notes ? ` · ${e.notes}` : ""}
                </p>
                <p className="mt-1 text-xs font-medium text-teal-800">{e.id.startsWith("month:")?"View parcel charges and manual entries":"Tap to add more"}</p>
              </Link>
              <div className="shrink-0 text-right">
                <p className="font-bold">{money(roundMoney(e.amount))}</p>
                {!e.id.startsWith("month:") ? <DeleteExpenseButton id={e.id} /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
