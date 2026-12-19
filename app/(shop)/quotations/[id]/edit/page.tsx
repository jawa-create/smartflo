import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { toInputDate } from "@/lib/dates";
import { formatQuotationNumber, getQuotationNumberDigits } from "@/lib/numbers";
import { PageHeader } from "@/components/page-header";
import { QuotationForm } from "@/components/quotation-form";
import { getNextQuotationNumber } from "@/actions/quotations";

export const dynamic = "force-dynamic";

export default async function EditQuotationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const q = await prisma.quotation.findUnique({
    where: { id },
    include: { lines: true },
  });
  if (!q) return notFound();

  const [suggested, digits] = await Promise.all([
    getNextQuotationNumber(),
    getQuotationNumberDigits(),
  ]);
  const numberLabel = formatQuotationNumber(q.number, digits);

  return (
    <div>
      <PageHeader title={`Edit #${numberLabel}`} subtitle={q.customerName} />
      <QuotationForm
        mode="edit"
        quotationId={q.id}
        suggestedNumber={suggested.display}
        numberDigits={digits}
        initial={{
          customerName: q.customerName,
          date: toInputDate(q.date),
          number: q.number,
          numberLabel,
          lines: q.lines.map((l) => ({
            name: l.name,
            qty: l.qty,
            unitPrice: l.unitPrice,
            complimentary: l.lineTotal === 0,
          })),
          discount: q.discount,
          deliveryCharge: q.deliveryCharge,
          notes: q.notes,
        }}
      />
    </div>
  );
}
