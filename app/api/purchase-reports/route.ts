import { getSession } from "@/lib/session";
import { getPurchaseReport } from "@/lib/purchase-report-data";
import { buildPurchaseReportPdf } from "@/lib/purchase-report-pdf";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!await getSession()) return new Response("Not signed in", { status: 401 });
  const query = new URL(request.url).searchParams;
  const data = await getPurchaseReport(query.get("year") ?? undefined, query.get("month") ?? undefined);
  const pdf = buildPurchaseReportPdf(data);
  return new Response(pdf.output("arraybuffer"), { headers: {
    "Content-Type": "application/pdf",
    "Cache-Control": "private, no-store",
    "Content-Disposition": `${query.get("download") === "1" ? "attachment" : "inline"}; filename="Smartflo-purchases-${data.year}-${data.month}.pdf"`,
  } });
}
