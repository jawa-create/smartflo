import { prisma } from "@/lib/prisma";
import { PrimaryLink } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { labelInvoiceStatus } from "@/lib/balance";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { InvoiceBrowser } from "@/components/invoice-browser";
import { monthRange, parseInputDate, startOfDay, endOfDay, fmtDate } from "@/lib/dates";
import { invoiceReturnState } from "@/lib/return-accounting";

export const dynamic = "force-dynamic";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; pay?: string }>;
}) {
  const params = await searchParams;
  const currentMonth = monthRange(0);
  const fromStr = params.from || currentMonth.from;
  const toStr = params.to || currentMonth.to;
  const payFilter = params.pay || "all"; // all | credit | cod | paid

  const fromDate = parseInputDate(fromStr);
  const toDate = parseInputDate(toStr);

  const where: Record<string, unknown> = {};

  if (fromDate && toDate) {
    where.date = {
      gte: startOfDay(fromDate),
      lte: endOfDay(toDate),
    };
  }

  if (payFilter === "credit") {
    where.status = { in: ["unpaid", "partial"] };
  } else if (payFilter === "cod") {
    where.status = "cod";
  } else if (payFilter === "paid") {
    where.status = "paid";
  } else if (payFilter === "returned") {
    where.status = "returned";
  }

  const digits = await getInvoiceNumberDigits();
  const invoices = await prisma.invoice.findMany({
    where,
    select: {
      id: true,
      number: true,
      date: true,
      total: true,
      subtotal: true, discount: true, deliveryCharge: true,
      salesReturns: true, lines: { include: { returnLines: true } },
      status: true,
      customer: { select: { name: true, address: true } },
    },
    orderBy: { number: "desc" },
    take: 300,
  });

  const rows = invoices.map((inv) => ({
    id: inv.id,
    number: inv.number,
    numberLabel: formatInvoiceNumber(inv.number, digits),
    customerName: inv.customer.name,
    customerCity: inv.customer.address ?? "",
    date: inv.date.toISOString(),
    dateLabel: fmtDate(inv.date),
    total: invoiceReturnState(inv).netTotal,
    status: inv.status,
    statusLabel: labelInvoiceStatus(inv.status),
  }));

  return (
    <div>
      <PageHeader title="Invoices" action={<PrimaryLink href="/invoices/new">New</PrimaryLink>} />
      <InvoiceBrowser
        invoices={rows}
        from={fromStr}
        to={toStr}
        payFilter={payFilter}
      />
    </div>
  );
}
