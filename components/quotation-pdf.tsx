"use client";

import { useState } from "react";
import { Download, Eye, Share2 } from "lucide-react";
import { jsPDF } from "jspdf";
import { openPdfViewer } from "@/components/pdf-viewer";

export type QuotationPdfData = {
  number: string;
  date: string;
  customerName: string;
  lines: {
    name: string;
    qty: string;
    price: string;
    amount: string;
    complimentary?: boolean;
  }[];
  subtotal: string;
  discount: string;
  delivery?: string;
  total: string;
  amountWords: string;
  notes?: string;
};

function sanitizeFilename(name: string) {
  return (
    name
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .slice(0, 80) || "invoice"
  );
}

function fitRight(doc: jsPDF, text: string, x: number, y: number, maxW: number) {
  const start = doc.getFontSize();
  let size = start;
  while (size > 7 && doc.getTextWidth(text) > maxW) {
    size -= 0.5;
    doc.setFontSize(size);
  }
  doc.text(text, x, y, { align: "right" });
  doc.setFontSize(start);
}

const C = {
  navy: [16, 34, 50] as [number, number, number], // #102232
  blue: [55, 163, 220] as [number, number, number], // #37A3DC
  soft: [232, 244, 251] as [number, number, number],
  text: [16, 34, 50] as [number, number, number],
  muted: [90, 105, 120] as [number, number, number],
  line: [200, 220, 232] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  free: [146, 100, 40] as [number, number, number],
};

function drawAngledHeader(doc: jsPDF, pageW: number, y0: number, h: number) {
  doc.setFillColor(...C.blue);
  doc.rect(0, y0, pageW, h, "F");

  doc.setFillColor(...C.navy);
  doc.moveTo(0, y0);
  doc.lineTo(pageW * 0.52, y0);
  doc.lineTo(pageW * 0.6, y0 + h * 0.25);
  doc.lineTo(pageW, y0 + h * 0.25);
  doc.lineTo(pageW, y0 + h);
  doc.lineTo(0, y0 + h);
  doc.close();
  doc.fill();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(36);
  doc.setTextColor(...C.white);
  doc.text("INVOICE", pageW - 14, y0 + h - 10, { align: "right" });
}

/** Light bar on top, dark flush to page bottom — no gap. */
function drawBottomBars(doc: jsPDF, pageW: number, pageH: number) {
  const lightH = 3;
  const darkH = 8;
  const lightY = pageH - darkH - lightH;
  const darkY = pageH - darkH;
  doc.setFillColor(...C.blue);
  doc.rect(0, lightY, pageW, lightH, "F");
  doc.setFillColor(...C.navy);
  doc.rect(0, darkY, pageW, darkH, "F");
}

function drawQuotationPdf(data: QuotationPdfData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const pageH = 297;
  const margin = 16;
  const right = pageW - margin;
  const innerW = pageW - margin * 2;
  const n = data.lines.length;

  const dense = n >= 12;
  const compact = n >= 8;
  const rowFont = dense ? 8.5 : compact ? 9 : 9.5;
  const rowHMin = dense ? 7 : compact ? 7.8 : 8.5;
  const lineStep = dense ? 3.3 : 3.7;
  const thH = dense ? 7.5 : 8.5;

  const bottomReserve = 12;
  // Room for gap + thank-you/totals + signature in lower empty area
  const summaryReserve = dense ? 68 : 74;
  const contentBottom = pageH - bottomReserve - 2;

  const headerH = 48;
  drawAngledHeader(doc, pageW, 0, headerH);
  doc.setFillColor(...C.blue);
  doc.rect(0, headerH + 1.5, pageW, 1.2, "F");

  let y = headerH + 12;

  // Invoice # / Date — bold & visible
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...C.navy);
  doc.text(`Invoice # : ${data.number}`, margin, y);
  doc.text(`Date : ${data.date}`, right, y, { align: "right" });
  y += 9;

  // Invoice to + larger name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...C.blue);
  doc.text("Invoice to", margin, y);
  y += 7;
  const nameSize = dense ? 17 : 19;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(nameSize);
  doc.setTextColor(...C.navy);
  const nameLines = doc.splitTextToSize(data.customerName, innerW);
  doc.text(nameLines, margin, y);
  y += nameLines.length * (nameSize * 0.45) + 6;

  // Table — accent blue header matching top design
  const col = {
    left: margin,
    sr: margin + 8,
    item: margin + 14,
    price: right - 62,
    qty: right - 34,
    amt: right - 2,
  };
  const itemW = col.price - col.item - 4;

  function drawTableHead() {
    doc.setFillColor(...C.blue);
    doc.rect(col.left, y, innerW, thH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(rowFont);
    doc.setTextColor(...C.white);
    const mid = y + thH * 0.68;
    doc.text("#", col.sr, mid, { align: "center" });
    doc.text("Item", col.item, mid);
    doc.text("Price", col.price, mid, { align: "right" });
    doc.text("Qty", col.qty, mid, { align: "right" });
    doc.text("Amount", col.amt, mid, { align: "right" });
    y += thH;
  }

  drawTableHead();

  data.lines.forEach((line, i) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(rowFont);
    const wrap = doc.splitTextToSize(line.name, itemW);
    const rowH = Math.max(rowHMin, wrap.length * lineStep + 3);

    if (y + rowH > contentBottom - summaryReserve) {
      drawBottomBars(doc, pageW, pageH);
      doc.addPage();
      y = 14;
      drawTableHead();
    }

    if (i % 2 === 0) {
      doc.setFillColor(...C.soft);
      doc.rect(col.left, y, innerW, rowH, "F");
    }

    doc.setDrawColor(...C.line);
    doc.setLineWidth(0.2);
    doc.line(col.left, y + rowH, right, y + rowH);

    const textY = y + Math.min(rowH * 0.62, 5);
    doc.setTextColor(...C.text);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(rowFont);
    doc.text(String(i + 1), col.sr, textY, { align: "center" });
    doc.text(wrap, col.item, textY);
    fitRight(doc, line.price, col.price, textY, 26);
    fitRight(doc, line.qty, col.qty, textY, 16);

    if (line.complimentary) {
      doc.setTextColor(...C.free);
      doc.setFont("helvetica", "italic");
      fitRight(doc, "Free", col.amt, textY, 28);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...C.text);
      fitRight(doc, line.amount, col.amt, textY, 32);
    }

    y += rowH;
  });

  // Clear gap after table before thank-you / totals
  y += 22;
  if (y + summaryReserve > contentBottom) {
    drawBottomBars(doc, pageW, pageH);
    doc.addPage();
    y = 24;
  }

  const blockTop = y;
  const leftW = innerW * 0.48;

  // Left column
  let leftY = blockTop;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...C.blue);
  doc.text("Thank you for your business", margin, leftY);
  leftY += 6;

  if (data.amountWords) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    const words = doc.splitTextToSize(data.amountWords, leftW);
    doc.text(words, margin, leftY);
    leftY += words.length * 3.5 + 2;
  }

  if (data.notes) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...C.muted);
    const notes = doc.splitTextToSize(data.notes, leftW);
    doc.text(notes, margin, leftY);
    leftY += notes.length * 3.5;
  }

  // Right totals — compact width so label & amount sit closer
  let rightY = blockTop;
  const totW = 62;
  const totL = right - totW;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...C.navy);
  doc.text("Subtotal", totL, rightY);
  fitRight(doc, data.subtotal, right, rightY, 36);
  rightY += 6;

  if (data.discount && data.discount !== "0") {
    doc.text("Discount", totL, rightY);
    fitRight(doc, data.discount, right, rightY, 36);
    rightY += 6;
  }

  if (data.delivery && data.delivery !== "0") {
    doc.text("Delivery", totL, rightY);
    fitRight(doc, data.delivery, right, rightY, 36);
    rightY += 6;
  }

  rightY += 3;
  // Total bar — larger amount
  const boxH = 14;
  const boxW = totW + 6;
  const boxX = right - boxW;
  const boxY = rightY - 2;
  doc.setFillColor(...C.blue);
  doc.roundedRect(boxX, boxY, boxW, boxH, 1.2, 1.2, "F");
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...C.white);
  const labelY = boxY + boxH * 0.72;
  doc.setFontSize(16);
  doc.text("Total", boxX + 3.5, labelY);
  doc.setFontSize(17);
  fitRight(doc, data.total, right - 3, labelY, 40);

  // Signature centered in the empty space between totals and bottom bars
  const totalsEnd = boxY + boxH;
  const footerTop = pageH - bottomReserve - 2;
  const sigW = 54;
  const sigX = right - sigW;
  const sigLineY = totalsEnd + Math.max(22, (footerTop - totalsEnd) * 0.45);

  doc.setDrawColor(...C.navy);
  doc.setLineWidth(0.5);
  doc.line(sigX, sigLineY, right, sigLineY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...C.muted);
  doc.text("Authorized signature", sigX + sigW / 2, sigLineY + 4.5, { align: "center" });

  drawBottomBars(doc, pageW, pageH);
  return doc;
}

export function QuotationPdfButtons({ data }: { data: QuotationPdfData }) {
  const [busy, setBusy] = useState<"download" | "share" | "view" | null>(null);
  const defaultName = sanitizeFilename(data.customerName);

  async function handleDownload() {
    setBusy("download");
    try {
      const doc = drawQuotationPdf(data);
      const raw = window.prompt("File name for this PDF", defaultName);
      if (raw === null) return;
      let name = sanitizeFilename(raw);
      if (!name.toLowerCase().endsWith(".pdf")) name += ".pdf";
      doc.save(name);
    } finally {
      setBusy(null);
    }
  }

  async function handleShare() {
    setBusy("share");
    try {
      const doc = drawQuotationPdf(data);
      const blob = doc.output("blob");
      const file = new File([blob], `${defaultName}.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: data.customerName });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleView() {
    setBusy("view");
    try {
      await openPdfViewer(drawQuotationPdf(data), `Quotation ${data.number}`);
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid grid-cols-3 gap-2">
      <button
        type="button"
        disabled={!!busy}
        onClick={handleView}
        className="flex items-center justify-center gap-2 rounded-xl bg-white px-3 py-3 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10 disabled:opacity-50"
      >
        <Eye size={16} /> {busy === "view" ? "…" : "View"}
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={handleDownload}
        className="flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-3 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        <Download size={16} /> {busy === "download" ? "…" : "Download"}
      </button>
      <button
        type="button"
        disabled={!!busy}
        onClick={handleShare}
        className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50 px-3 py-3 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10 disabled:opacity-50"
      >
        <Share2 size={16} /> {busy === "share" ? "…" : "Share"}
      </button>
    </div>
  );
}
