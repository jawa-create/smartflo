import { prisma } from "./prisma";
import { REPORT_START, monthKey } from "./report-periods";
import { invoiceReturnState } from "./return-accounting";
import { categoryKey, labelCategory } from "./expenses";
import { roundMoney, sumAmounts } from "./money";
import { annualTotals, MONTHS, MONTH_NAMES, type AnnualKind, type AnnualSection, type HistoricalSection, type AnnualRow, type AnnualTable } from "./annual-report-types";

export async function getAnnualReports(yearChoice: string, kindChoice: string) {
  const currentKey = monthKey(new Date());
  const currentYear = Number(currentKey.slice(0,4));
  const [archive, dates, expenseDates, liveSales] = await Promise.all([
    prisma.reportArchive.findUnique({ where: { key: "annual-history" }, select: { data: true } }),
    prisma.invoice.findMany({ where: { date: { gte: REPORT_START } }, select: { date: true }, distinct: ["date"] }),
    prisma.expense.findMany({ where: { date: { gte: REPORT_START } }, select: { date: true }, distinct: ["date"] }),
    prisma.invoice.findMany({
      where: { date: { gte: REPORT_START } },
      select: {
        date: true, total: true, subtotal: true, discount: true, deliveryCharge: true,
        salesReturns: { select: { deliveryRefund: true } },
        lines: { select: { qty: true, lineTotal: true, returnLines: { select: { qty: true } } } },
      },
    }),
  ]);
  const history = (archive?.data as unknown as { reports: HistoricalSection[] } | null)?.reports ?? [];
  const years = [...new Set([...history.map(h => h.year), currentYear, ...[...dates, ...expenseDates].filter(d => d.date >= REPORT_START).map(d => Number(monthKey(d.date).slice(0,4)))])].sort((a,b) => b-a);
  const yearSales: Record<number, number> = {};
  for (const y of years) {
    if (y < 2026) {
      const old = history.find((h) => h.year === y && h.type === "sales");
      const total = old?.total?.values?.[0];
      yearSales[y] = typeof total === "number"
        ? roundMoney(total)
        : roundMoney(sumAmounts((old?.months ?? []).map((row) => (typeof row.values[0] === "number" ? row.values[0] : 0))));
    } else {
      yearSales[y] = roundMoney(sumAmounts(
        liveSales
          .filter((invoice) => monthKey(invoice.date).slice(0, 4) === String(y))
          .map((invoice) => invoiceReturnState(invoice).netTotal),
      ));
    }
  }
  const year = /^\d{4}$/.test(yearChoice) && years.includes(Number(yearChoice)) ? Number(yearChoice) : currentYear;
  const selectedYears = yearChoice === "all" ? years.slice().reverse() : [year];
  const kinds: AnnualKind[] = kindChoice === "all" ? ["sales", "office", "household"] : [(["sales", "office", "household"].includes(kindChoice) ? kindChoice : "sales") as AnnualKind];
  const from = new Date(Math.max(REPORT_START.getTime(), new Date(`${Math.min(...selectedYears)}-01-01T00:00:00+05:00`).getTime()));
  const to = new Date(`${Math.max(...selectedYears)+1}-01-01T00:00:00+05:00`);
  const hasLivePeriod = from < to;
  const [invoices, expenses] = await Promise.all([
    hasLivePeriod && kinds.includes("sales") ? prisma.invoice.findMany({
      where: { date: { gte: from, lt: to } },
      select: { date: true, total: true, subtotal: true, discount: true, deliveryCharge: true,
        salesReturns: { select: { deliveryRefund: true } },
        lines: { select: { id: true, qty: true, lineTotal: true,
          allocations: { select: { batchId: true, qty: true, unitCost: true } },
          returnLines: { select: { batchId: true, qty: true, unitCost: true } },
        } },
      },
    }) : [],
    hasLivePeriod ? prisma.expense.findMany({
      where: { date: { gte: from, lt: to }, ...(kinds.includes("sales") ? {} : { type: { in: kinds } }) },
      select: { date: true, type: true, category: true, amount: true }, orderBy: [{ date: "asc" }, { id: "asc" }],
    }) : [],
  ]);
  const sections: AnnualSection[] = [];
  for (const y of selectedYears) for (const kind of kinds) {
    const old = history.find(h => h.year === y && h.type === kind);
    const title = kind === "sales" ? "Yearly Sales Report" : kind === "office" ? "Office Expenses" : "Home Expenses";
    if (y < 2026 && old) {
      const rows: AnnualRow[] = [];
      for (let m=1;m<=12;m++) {
        const row = old.months.find(r => r.month === m)!; rows.push(row);
        if (kind === "sales" && m%3===0) { const q = old.quarters.find(r => r.label === `Q${m/3}`); if(q) rows.push({ ...q, total: true }); }
      }
      if (old.total) rows.push({ ...old.total, total: true });
      sections.push({ kind, title, year:y, columns:old.columns, rows, note:"Historical figures preserved from the supplied workbook." });
      continue;
    }
    if (y < 2026) continue;
    if (kind === "sales") {
      const monthly: AnnualRow[] = [];
      for (let m=1;m<=12;m++) {
        const key = `${y}-${String(m).padStart(2,"0")}`;
        if(key < "2026-09") { monthly.push(old?.months.find(r => r.month===m) ?? { label:MONTHS[m-1],values:Array(7).fill(null) }); continue; }
        if(key > currentKey) { monthly.push({ label:MONTHS[m-1], values:Array(7).fill(null) }); continue; }
        const sales = invoices.filter(i => monthKey(i.date)===key);
        const revenue = sumAmounts(sales.map(i => invoiceReturnState(i).netTotal));
        const cost = sumAmounts(sales.map(i => sumAmounts(i.lines.map(l => {
          const original = sumAmounts(l.allocations.map(a => a.qty*a.unitCost));
          const returned = sumAmounts(l.returnLines.map(r => {
            const batch = l.allocations.filter(a => a.batchId===r.batchId);
            const qty = batch.reduce((s,a) => s+a.qty,0);
            const unit = r.unitCost ?? (qty > 0 ? batch.reduce((s,a) => s+a.qty*a.unitCost,0)/qty : 0);
            return r.qty*unit;
          }));
          return roundMoney(Math.max(0,original-returned));
        }))));
        const monthExpenses = expenses.filter(e => monthKey(e.date)===key);
        const office = sumAmounts(monthExpenses.filter(e => e.type==="office").map(e=>e.amount));
        const household = sumAmounts(monthExpenses.filter(e => e.type==="household").map(e=>e.amount));
        const gross = roundMoney(revenue-cost);
        monthly.push({label:MONTHS[m-1],values:[revenue,cost,gross,office,household,roundMoney(gross-office-household),revenue > 0 ? gross/revenue*100 : 0]});
      }
      const rows: AnnualRow[]=[];
      for(let m=1;m<=12;m++) { rows.push(monthly[m-1]); if(m%3===0) {
        const oldQuarter = y===2026 && m<=6 ? old?.quarters.find(q=>q.label===`Q${m/3}`) : null;
        rows.push({...oldQuarter ?? annualTotals(monthly.slice(m-3,m),true),label:`Q${m/3}`,total:true});
      } }
      rows.push(annualTotals(rows.filter(r=>r.label.startsWith("Q")),true));
      sections.push({kind,title,year:y,columns:old?.columns ?? ["Month","Sales","COGS","G.Margin","Off.Exp","H.Exp","Net.Profit","% Per"],rows,note:y===2026 ? "January-August: saved history. September onward: app records. Returns reverse the invoice month." : "App records. Returns reverse the original sale month."});
    } else {
      const tables: AnnualTable[] = [];
      let historyTotal = 0;
      if (y===2026 && old) {
        const rows = old.months.filter(r=>r.month!<=8);
        const total = old.total ?? annualTotals(rows);
        historyTotal = typeof total.values.at(-1) === "number" ? total.values.at(-1) as number : 0;
        tables.push({heading:"January-August - saved history",columns:old.columns,rows:[...rows, {...total, total:true}]});
      }
      const live = expenses.filter(e=>e.type===kind && Number(monthKey(e.date).slice(0,4))===y);
      for(let m=y===2026?9:1;m<=12;m++) {
        const key=`${y}-${String(m).padStart(2,"0")}`;
        const monthExpenses = live.filter(e=>monthKey(e.date)===key);
        const categories = [...new Set(monthExpenses.map(e=>categoryKey(e.category)))];
        const amounts=categories.map(c=>sumAmounts(monthExpenses.filter(e=>categoryKey(e.category)===c).map(e=>e.amount)));
        tables.push({heading:MONTH_NAMES[m-1],month:m,columns:["Month",...categories.map(labelCategory),"Total"],rows:[{label:MONTHS[m-1],month:m,values:key>currentKey ? Array(categories.length+1).fill(null) : [...amounts,sumAmounts(amounts)]}]});
      }
      sections.push({kind,title,year:y,columns:[],rows:[],tables,yearTotal:roundMoney(historyTotal+sumAmounts(live.map(e=>e.amount))),note:y===2026 ? "January-August: saved history. September onward: each month's actual expense categories." : "Each month's expense names and amounts come from the app."});
    }
  }
  return { years, yearChoice:yearChoice==="all"?"all":String(year), yearSales, sections };
}
