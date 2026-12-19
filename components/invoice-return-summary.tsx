import { money } from "@/lib/money";
import { Card } from "./ui";

export function InvoiceReturnSummary({ returned, netTotal }: {
  returned: number; netTotal: number;
}) {
  return <Card className="mt-3 space-y-2">
    <h2 className="font-semibold">After returns</h2>
    <p>Returned {money(returned)} · Net sale {money(netTotal)}</p>
  </Card>;
}
