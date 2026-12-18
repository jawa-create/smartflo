import { getSession } from "@/lib/session";
import { getAnnualReports } from "@/lib/annual-reports";
import { buildAnnualReportPdf } from "@/lib/annual-report-pdf";
export const dynamic="force-dynamic";
export async function GET(request:Request) {
  if(!await getSession()) return new Response("Not signed in",{status:401});
  const query=new URL(request.url).searchParams;
  const data=await getAnnualReports(query.get("year")??"",query.get("type")??"sales");
  const pdf=buildAnnualReportPdf(data.sections);
  return new Response(pdf.output("arraybuffer"),{headers:{"Content-Type":"application/pdf","Cache-Control":"private, no-store","Content-Disposition":`${query.get("download")==="1"?"attachment":"inline"}; filename="Smartflo-reports-${data.yearChoice}.pdf"`}});
}
