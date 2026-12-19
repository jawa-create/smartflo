import { PageHeader } from "@/components/page-header";
import { PaymentForm } from "@/components/payment-form";
import { prisma } from "@/lib/prisma";
import { Empty } from "@/components/ui";
import { remainingOpeningBalance } from "@/lib/balance";
import { fmtDate } from "@/lib/dates";
import { formatInvoiceNumber, getInvoiceNumberDigits } from "@/lib/numbers";
import { activeShipment, isActiveCodShipment } from "@/lib/shipments";
import { round2 } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ customerId?: string; invoiceId?: string; amount?: string }>;
}) {
  const { customerId, invoiceId, amount } = await searchParams;
  const amountNumber = amount ? Number(amount) : undefined;
  const presetAmount =
    amountNumber !== undefined && Number.isFinite(amountNumber) && amountNumber > 0
      ? amountNumber
      : undefined;
  const digits = await getInvoiceNumberDigits();

  const raw = await prisma.customer.findMany({
    where: customerId
      ? { id: customerId, active: true }
      : { walkIn: false, active: true, balance: { gt: 0 } },
    orderBy: { balance: "desc" },
    include: {
      invoices: {
        where: { paymentCategory: "shop", status: { in: ["unpaid", "partial"] } },
        orderBy: { date: "asc" },
        include: { shipments: true },
      },
    },
  });
  const list = raw.length || customerId
    ? raw
    : await prisma.customer.findMany({
        where: { walkIn: false, active: true },
        orderBy: { name: "asc" },
        include: {
          invoices: {
            where: { paymentCategory: "shop", status: { in: ["unpaid", "partial"] } },
            orderBy: { date: "asc" },
            include: { shipments: true },
          },
        },
      });

  const customers = await Promise.all(
    list.map(async (c) => {
      const remainingOpening = await remainingOpeningBalance(prisma, c.id);
      const openInvoices = c.invoices
        .filter((inv) => {
          const ship = activeShipment(inv.shipments);
          return !(ship && isActiveCodShipment(ship));
        })
        .map((inv) => ({
          id: inv.id,
          label: `#${formatInvoiceNumber(inv.number, digits)}`,
          due: round2(Math.max(0, inv.total - inv.paidAmount)),
          dateLabel: fmtDate(inv.date),
        }))
        .filter((inv) => inv.due > 0.009);
      return {
        id: c.id,
        name: c.name,
        balance: c.balance,
        remainingOpening,
        openInvoices,
      };
    }),
  );

  return (
    <div>
      <PageHeader
        title="Take payment"
        subtitle={customerId ? customers[0]?.name : undefined}
      />
      {customers.length === 0 ? (
        <Empty title={customerId ? "Client not found" : "No clients yet"} />
      ) : (
        <PaymentForm
          customers={customers}
          presetCustomerId={customerId}
          lockedInvoiceId={invoiceId}
          presetAmount={presetAmount}
        />
      )}
    </div>
  );
}
