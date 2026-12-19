import { reportColumns } from "./report-values";
import { jsPDF } from "jspdf";
import { formatReportRange } from "@/lib/dates";
import { money } from "@/lib/money";

export type ReportPayload = {
  id?: string;
  title: string;
  summary: { label: string; value: string | number }[];
  rows: Record<string, unknown>[];
};

const TEAL: [number, number, number] = [15, 49, 70];
const COUNT_KEYS = new Set(["Number", "Invoice", "Qty", "Invoices", "Min", "#", "Entries", "Customers"]);

export function slugReportName(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatCell(key: string, value: unknown) {
  if (value == null) return "";
  if (typeof value === "number") {
    if (COUNT_KEYS.has(key) || key.endsWith("%")) return String(value);
    return money(value);
  }
  return String(value);
}

function drawHeader(doc: jsPDF, title: string, from: string, to: string, pageLabel?: string) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...TEAL);
  doc.text("Smartflo", margin, 16);
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text(title, margin, 24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text(formatReportRange(from, to), margin, 30);
  if (pageLabel) {
    doc.text(pageLabel, pageW - margin, 16, { align: "right" });
  }
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.6);
  doc.line(margin, 33, pageW - margin, 33);
  return 40;
}

function ensureSpace(doc: jsPDF, y: number, need: number, from: string, to: string, title: string) {
  const pageH = doc.internal.pageSize.getHeight();
  if (y + need < pageH - 12) return y;
  doc.addPage();
  return drawHeader(doc, title, from, to);
}

function drawSummary(
  doc: jsPDF,
  summary: { label: string; value: string | number }[],
  y: number,
  from: string,
  to: string,
  title: string,
) {
  if (!summary.length) return y;
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const colW = (pageW - margin * 2 - 6) / 2;
  let col = 0;
  let rowY = y;

  for (const s of summary) {
    rowY = ensureSpace(doc, rowY, 16, from, to, title);
    const x = margin + col * (colW + 6);
    doc.setFillColor(245, 250, 248);
    doc.roundedRect(x, rowY, colW, 14, 2, 2, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90, 90, 90);
    doc.text(s.label, x + 3, rowY + 5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...TEAL);
    const val = typeof s.value === "number" ? money(s.value) : String(s.value);
    doc.text(val, x + 3, rowY + 11);
    col += 1;
    if (col >= 2) {
      col = 0;
      rowY += 16;
    }
  }
  if (col !== 0) rowY += 16;
  return rowY + 4;
}

function drawTable(
  doc: jsPDF,
  rows: Record<string, unknown>[],
  y: number,
  from: string,
  to: string,
  title: string,
) {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 12;
  const innerW = pageW - margin * 2;

  if (!rows.length) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(10);
    doc.setTextColor(120, 120, 120);
    doc.text("No rows in this range.", margin, y + 6);
    return y + 14;
  }

  const keys = reportColumns(rows);
  // Never omit financial columns from an export.
  const visibleKeys = keys;
  const colW = innerW / visibleKeys.length;

  const drawHeaderRow = (atY: number) => {
    doc.setFillColor(...TEAL);
    doc.rect(margin, atY, innerW, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    visibleKeys.forEach((k, i) => {
      const label = doc.splitTextToSize(k, colW - 2)[0] ?? k;
      doc.text(label, margin + i * colW + 1.5, atY + 5.5);
    });
    return atY + 8;
  };

  y = ensureSpace(doc, y, 20, from, to, title);
  y = drawHeaderRow(y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const cells = visibleKeys.map((k) => {
      const text = formatCell(k, row[k]);
      return doc.splitTextToSize(text, colW - 2);
    });
    const lines = Math.max(1, ...cells.map((c) => c.length));
    const rowH = Math.max(7, lines * 3.6 + 2);
    y = ensureSpace(doc, y, rowH + 2, from, to, title);
    // If we just started a new page near top after ensureSpace, redraw header when y is small
    if (y <= 48) {
      y = drawHeaderRow(y);
    }
    if (r % 2 === 0) {
      doc.setFillColor(245, 250, 248);
      doc.rect(margin, y, innerW, rowH, "F");
    }
    doc.setTextColor(30, 30, 30);
    visibleKeys.forEach((k, i) => {
      const cell = cells[i];
      doc.text(cell, margin + i * colW + 1.5, y + 4.5);
    });
    y += rowH;
  }

  return y + 4;
}

/** Append one report section. Starts on a new page when `newPage` is true (except first). */
export function appendReportToPdf(
  doc: jsPDF,
  report: ReportPayload,
  from: string,
  to: string,
  opts?: { newPage?: boolean; index?: number; total?: number },
) {
  const wide = reportColumns(report.rows).length > 10;
  if (opts?.newPage) doc.addPage("a4", wide ? "landscape" : "portrait");
  else if (wide) { doc.addPage("a4", "landscape"); doc.deletePage(1); }
  const pageLabel =
    opts?.index != null && opts?.total != null ? `${opts.index}/${opts.total}` : undefined;
  let y = drawHeader(doc, report.title, from, to, pageLabel);
  y = drawSummary(doc, report.summary, y, from, to, report.title);
  y = drawTable(doc, report.rows, y, from, to, report.title);
  return y;
}

export function buildSingleReportPdf(report: ReportPayload, from: string, to: string) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  appendReportToPdf(doc, report, from, to);
  return doc;
}

export function buildAllReportsPdf(reports: ReportPayload[], from: string, to: string) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  // Cover
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...TEAL);
  doc.text("Smartflo", pageW / 2, 60, { align: "center" });
  doc.setFontSize(16);
  doc.setTextColor(30, 30, 30);
  doc.text("All reports", pageW / 2, 72, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(90, 90, 90);
  doc.text(formatReportRange(from, to), pageW / 2, 82, { align: "center" });
  doc.setFontSize(10);
  doc.text(`${reports.length} reports included`, pageW / 2, 92, { align: "center" });

  reports.forEach((report, i) => {
    appendReportToPdf(doc, report, from, to, {
      newPage: true,
      index: i + 1,
      total: reports.length,
    });
  });
  return doc;
}

export function downloadPdf(doc: jsPDF, filename: string) {
  const name = filename.toLowerCase().endsWith(".pdf") ? filename : `${filename}.pdf`;
  doc.save(name);
}
