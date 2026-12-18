import { jsPDF } from "jspdf";
import type { PurchaseReport } from "./purchase-report";
import { money, moneyPlain } from "./money";

const GREEN: [number, number, number] = [18, 85, 76];
const BORDER: [number, number, number] = [185, 205, 195];
const text = (value: string | number) => String(value).replace(/[–—]/g, "-").replace(/’/g, "'").replace(/×/g, "x");
const qty = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 6 });

export function buildPurchaseReportPdf(data: PurchaseReport) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const width = 273, left = 12, bottom = 195;
  let y = 0;
  function header(title: string, note: string) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(...GREEN);
    doc.text("Smartflo", left, 16);
    doc.setFontSize(12); doc.text(text(title), left, 24);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(70, 85, 78);
    const lines = doc.splitTextToSize(text(note), width);
    doc.text(lines, left, 30); y = 34 + lines.length * 3.5;
  }
  function newPage(title: string, note: string) { doc.addPage("a4", "landscape"); header(title, note); }
  function table(title: string, note: string, headers: string[], widths: number[], rows: (string | number)[][], totals?: (string | number)[]) {
    const drawHead = () => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(8);
      const cells = headers.map((value, i) => doc.splitTextToSize(value, widths[i] - 4) as string[]);
      const height = Math.max(8, Math.max(...cells.map((cell) => cell.length)) * 3.5 + 3);
      doc.setDrawColor(...BORDER); doc.setLineWidth(.2); doc.setFillColor(...GREEN); doc.setTextColor(255, 255, 255);
      let x = left;
      widths.forEach((w, i) => { doc.setFillColor(...GREEN); doc.rect(x, y, w, height, "FD"); doc.text(cells[i], x + 2, y + 4); x += w; });
      y += height;
    };
    const continued = () => { newPage(title, `${note} (continued)`); drawHead(); };
    drawHead();
    if (!rows.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(90, 100, 93); doc.text("No records in this view.", left, y + 7); y += 12; }
    const allRows = totals ? [...rows, totals] : rows;
    allRows.forEach((row, index) => {
      const total = !!totals && index === allRows.length - 1;
      doc.setFont("helvetica", total ? "bold" : "normal"); doc.setFontSize(8);
      const cells = row.map((value, i) => doc.splitTextToSize(text(value), widths[i] - 4) as string[]);
      const lineCount = Math.max(1, ...cells.map((cell) => cell.length));
      let offset = 0;
      while (offset < lineCount) {
        const wanted = Math.max(7, (lineCount - offset) * 3.5 + 3);
        if (y + Math.min(wanted, 20) > bottom) continued();
        const capacity = Math.max(1, Math.floor((bottom - y - 3) / 3.5));
        const lines = Math.min(lineCount - offset, capacity);
        const height = Math.max(7, lines * 3.5 + 3);
        doc.setFont("helvetica", total ? "bold" : "normal"); doc.setFontSize(8); doc.setTextColor(30, 48, 38); doc.setDrawColor(...BORDER);
        doc.setFillColor(...(total ? [224, 239, 233] : index % 2 === 0 ? [247, 250, 247] : [255, 255, 255]) as [number, number, number]);
        let x = left;
        widths.forEach((w, i) => {
          doc.setFillColor(...(total ? [224, 239, 233] : index % 2 === 0 ? [247, 250, 247] : [255, 255, 255]) as [number, number, number]);
          doc.rect(x, y, w, height, "FD");
          const part = cells[i].slice(offset, offset + lines);
          if (part.length) doc.text(part, x + 2, y + 4);
          x += w;
        });
        y += height; offset += lines;
        if (offset < lineCount) continued();
      }
    });
  }

  header(`Purchase / Stock In - ${data.periodLabel}`, "Purchasing follows recorded dates. Values are in PKR. Current stock is a separate snapshot at batch cost.");
  const stats = [["Purchases", money(data.summary.gross)], ["Supplier returns", money(data.summary.returns)], ["Net purchasing", money(data.summary.net)], ["Stock-in entries", qty(data.summary.entries)], ["Products received", qty(data.summary.products)], ["Qty received (recorded units)", qty(data.summary.qty)]];
  const start = y;
  stats.forEach(([label, value], i) => {
    const x = left + (i % 3) * 92, top = start + Math.floor(i / 3) * 20;
    doc.setFillColor(237, 246, 240); doc.roundedRect(x, top, 89, 17, 2, 2, "F");
    doc.setTextColor(70, 90, 78); doc.setFontSize(8); doc.setFont("helvetica", "normal"); doc.text(label, x + 3, top + 5);
    doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.setTextColor(...GREEN); doc.text(value, x + 3, top + 12);
  });
  y = start + 45;
  doc.setFontSize(10); doc.text(`Monthly purchasing - ${data.year}`, left, y); y += 4;
  const monthlyNote = `Full year ${data.year}. Returns are deducted in their recorded month.`;
  table(`Monthly purchasing - ${data.year}`, monthlyNote, ["Month", "Stock-ins", "Products", "Qty in", "Purchases", "Returns", "Net purchasing"], [39, 24, 24, 25, 53, 53, 55], data.months.map((month) => [month.label, month.entries, month.products, qty(month.qty), moneyPlain(month.gross), moneyPlain(month.returns), moneyPlain(month.net)]), ["Year total", data.annual.entries, data.annual.products, qty(data.annual.qty), moneyPlain(data.annual.gross), moneyPlain(data.annual.returns), moneyPlain(data.annual.net)]);

  const productsTitle = `Products purchased - ${data.periodLabel}`;
  const productsNote = "Returns may relate to purchases from another period. Quantities use each product's recorded unit. Amounts in PKR.";
  newPage(productsTitle, productsNote);
  table(productsTitle, productsNote, ["Product / unit", "Qty in", "Qty returned", "Net qty", "Avg cost / unit", "Net purchasing"], [98, 27, 30, 27, 43, 48], data.products.map((p) => [`${p.name}\n${p.unit}`, qty(p.qty), qty(p.returnedQty), qty(p.netQty), p.avgCost === null ? "-" : moneyPlain(p.avgCost), moneyPlain(p.net)]), ["Period total", qty(data.summary.qty), "", "", "", moneyPlain(data.summary.net)]);

  const registerTitle = `Stock-in register - ${data.periodLabel}`;
  const registerNote = "One row per received product line. These amounts are gross purchasing before supplier returns. Amounts in PKR.";
  newPage(registerTitle, registerNote);
  table(registerTitle, registerNote, ["Date", "Stock-in", "Product / unit", "Qty", "Cost / unit", "Line total", "Batch", "Expiry"], [25, 20, 85, 20, 30, 33, 32, 28], data.entries.map((entry) => [entry.date, `#${entry.number}`, `${entry.product}\n${entry.unit}`, qty(entry.qty), moneyPlain(entry.unitCost), moneyPlain(entry.total), entry.batch || "-", entry.expiry]), ["Purchases total", "", "", qty(data.summary.qty), "", moneyPlain(data.summary.gross), "", ""]);

  if (data.returns.length) {
    const title = `Supplier returns - ${data.periodLabel}`, note = "Return values use each returned batch's purchase cost. Dates are the saved return dates. Amounts in PKR.";
    newPage(title, note);
    table(title, note, ["Return / date", "Product / unit", "Purchase", "Qty", "Return value"], [42, 124, 29, 28, 50], data.returns.map((entry) => [`#${entry.number}\n${entry.date}`, `${entry.product}\n${entry.unit}`, `#${entry.purchaseNumber}`, qty(entry.qty), moneyPlain(entry.total)]), ["Returns total", "", "", "", moneyPlain(data.summary.returns)]);
  }

  const stockTitle = `Current stock valuation - ${data.asOf}`;
  const stockNote = "Current balances, not historical month-end stock. Includes archived products and expired batches. Sale value uses current prices; it is not realised revenue. Amounts in PKR.";
  newPage(stockTitle, stockNote);
  doc.setFontSize(9); doc.setTextColor(...GREEN);
  doc.text(`At cost: ${money(data.stock.costValue)}     At sale price: ${money(data.stock.saleValue)}     Expired stock at cost: ${money(data.stock.expiredValue)}`, left, y + 2); y += 8;
  table(stockTitle, stockNote, ["Product / unit", "Qty on hand", "Avg cost / unit", "Stock at cost", "At sale price", "Expired qty"], [98, 29, 35, 41, 41, 29], data.stockRows.map((p) => [`${p.name}\n${p.unit}`, qty(p.qty), moneyPlain(p.avgCost), moneyPlain(p.costValue), moneyPlain(p.saleValue), qty(p.expiredQty)]), ["Current stock total", "", "", moneyPlain(data.stock.costValue), moneyPlain(data.stock.saleValue), ""]);

  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page++) { doc.setPage(page); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(95, 110, 100); doc.text(`Purchase / Stock In | ${data.periodLabel}`, left, 203); doc.text(`${page} / ${count}`, 285, 203, { align: "right" }); }
  return doc;
}
