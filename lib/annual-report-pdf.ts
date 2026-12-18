import { jsPDF } from "jspdf";
import type { AnnualSection, AnnualTable } from "./annual-report-types";

const GREEN: [number, number, number] = [18, 85, 76];
const BORDER: [number, number, number] = [119, 151, 139];
const PT_TO_MM = 25.4 / 72;

function valueText(value: number | string | null, column: string) {
  if (value == null) return "";
  return typeof value === "number"
    ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + (column === "% Per" ? "%" : "")
    : String(value);
}

function tableLayout(doc: jsPDF, table: AnnualTable, width: number, font: number) {
  const count = table.columns.length;
  const widths = count === 2
    ? [width - 30, 30]
    : [20, ...Array(count - 2).fill((width - 50) / (count - 2)), 30];
  doc.setFont("helvetica", "normal");
  doc.setFontSize(font);
  const headers: string[][] = table.columns.map((c, i) => doc.splitTextToSize(c, widths[i] - 4));
  const lineHeight = font * PT_TO_MM * 1.08;
  const headerHeight = Math.max(6, Math.max(...headers.map(lines => lines.length)) * lineHeight + 2.5);
  const rowHeight = font >= 9 ? 7.5 : font >= 8.5 ? 6 : 5.6;
  const headingHeight = table.heading ? 4.5 : 0;
  return { widths, headers, lineHeight, headerHeight, rowHeight, headingHeight,
    height: headingHeight + headerHeight + table.rows.length * rowHeight };
}

function drawTable(doc: jsPDF, table: AnnualTable, x: number, y: number, width: number, font: number) {
  const layout = tableLayout(doc, table, width, font);
  doc.setLineWidth(0.2);
  doc.setDrawColor(...BORDER);
  if (table.heading) {
    doc.setFillColor(...GREEN);
    doc.rect(x, y, width, layout.headingHeight, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(font);
    doc.setTextColor(255, 255, 255);
    doc.text(table.heading, x + 2, y + 3.2);
    y += layout.headingHeight;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(font);
  doc.setTextColor(255, 255, 255);
  let left = x;
  layout.widths.forEach((cellWidth, i) => {
    doc.setFillColor(...GREEN);
    doc.rect(left, y, cellWidth, layout.headerHeight, "FD");
    layout.headers[i].forEach((text, line) => doc.text(text, left + 2, y + 3.1 + line * layout.lineHeight));
    left += cellWidth;
  });
  y += layout.headerHeight;
  for (const row of table.rows) {
    doc.setFont("helvetica", row.total ? "bold" : "normal");
    doc.setTextColor(25, 25, 25);
    left = x;
    layout.widths.forEach((cellWidth, i) => {
      doc.setFillColor(...(row.total ? [224, 239, 233] : [255, 255, 255]) as [number, number, number]);
      doc.rect(left, y, cellWidth, layout.rowHeight, "FD");
      const text = i === 0 ? row.label : valueText(row.values[i - 1], table.columns[i]);
      doc.text(text, i === 0 ? left + 2 : left + cellWidth - 2, y + layout.rowHeight / 2 + font * PT_TO_MM * 0.35,
        { align: i === 0 ? "left" : "right" });
      left += cellWidth;
    });
    y += layout.rowHeight;
  }
  return y;
}

function expenseLayout(doc: jsPDF, tables: AnnualTable[], width: number, font: number) {
  const rows: { tables: AnnualTable[]; height: number }[] = [];
  for (let i = 0; i < tables.length; i++) {
    const table = tables[i], next = tables[i + 1];
    // Small monthly tables can sit side by side; wide custom-category tables get the full width.
    const pair = table.month != null && table.columns.length <= 5 && next?.month != null && next.columns.length <= 5;
    const group = pair ? [table, next] : [table];
    const cellWidth = pair ? (width - 5) / 2 : width;
    rows.push({ tables: group, height: Math.max(...group.map(t => tableLayout(doc, t, cellWidth, font).height)) });
    if (pair) i++;
  }
  return { rows, height: rows.reduce((sum, row) => sum + row.height + 2, 0) };
}

export function buildAnnualReportPdf(sections: AnnualSection[]) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  let page = 0;
  for (const section of sections) {
    const tables = section.tables ?? [{ columns: section.columns, rows: section.rows }];
    let format: "a4" | "a3" | "a2" = "a4", width = 273, bottom = 197, font = section.kind === "sales" ? 9 : 8.5;
    let plan = expenseLayout(doc, tables, width, font);
    if (section.kind !== "sales" && plan.height + (section.yearTotal == null ? 0 : 9) > bottom - 30) {
      font = 8;
      plan = expenseLayout(doc, tables, width, font);
      if (plan.height + (section.yearTotal == null ? 0 : 9) > bottom - 30) {
        // Keep large future/custom-category reports on one readable page instead of splitting categories.
        format = "a3"; width = 396; bottom = 284;
        plan = expenseLayout(doc, tables, width, font);
        if (plan.height + (section.yearTotal == null ? 0 : 9) > bottom - 30) {
          format = "a2"; width = 570; bottom = 407;
          plan = expenseLayout(doc, tables, width, font);
        }
      }
    }
    if (page++) doc.addPage(format, "landscape");
    else if (format !== "a4") { doc.addPage(format, "landscape"); doc.deletePage(1); }
    doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(20, 50, 45);
    doc.text(`${section.title} - ${section.year}`, 12, 17);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(80, 80, 80);
    doc.text(section.note, 12, 24);
    let y = 30;
    for (const row of plan.rows) {
      const cellWidth = row.tables.length === 2 ? (width - 5) / 2 : width;
      row.tables.forEach((table, i) => drawTable(doc, table, 12 + i * (cellWidth + 5), y, cellWidth, font));
      y += row.height + 2;
    }
    if (section.yearTotal != null) {
      doc.setDrawColor(...BORDER); doc.setFillColor(224, 239, 233); doc.rect(12, y, width, 7, "FD");
      doc.setTextColor(25, 25, 25); doc.setFont("helvetica", "bold"); doc.setFontSize(9);
      doc.text("YEAR TOTAL", 14, y + 4.7);
      doc.text(valueText(section.yearTotal, "Total"), 10 + width, y + 4.7, { align: "right" });
    }
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(100, 100, 100);
    doc.text("Amounts in PKR", 12, bottom + 8);
  }
  const count = doc.getNumberOfPages();
  for (let i = 1; i <= count; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(100, 100, 100);
    doc.text(`${i} / ${count}`, doc.internal.pageSize.getWidth() - 12, doc.internal.pageSize.getHeight() - 5, { align: "right" });
  }
  return doc;
}
