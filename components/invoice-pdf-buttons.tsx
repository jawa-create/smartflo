"use client";

import { useState } from "react";
import Link from "next/link";
import { jsPDF } from "jspdf";
import { openPdfViewer } from "@/components/pdf-viewer";

export type InvoicePdfData = {
  number: string;
  date: string;
  customerName: string;
  customerPhone?: string;
  customerCity?: string;
  lines: { name: string; qty: string; price: string; amount: string }[];
  subtotal: string;
  discount: string;
  delivery?: string;
  total: string;
  amountWords: string;
};

export type StatementPdfData = {
  customerName: string;
  customerPhone?: string;
  customerCity?: string;
  date: string;
  /** Opening debt and dated activity, including older receipts; payment amounts are formatted negative. */
  lines: { label: string; date: string; amount: string; isPayment?: boolean }[];
  totalPending: string;
};

function sanitizeFilename(name: string) {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return cleaned || "invoice";
}

function askFilename(defaultName: string) {
  const raw = window.prompt("File name for this PDF", defaultName);
  if (raw === null) return null;
  let name = sanitizeFilename(raw);
  if (!name.toLowerCase().endsWith(".pdf")) name = `${name}.pdf`;
  return name;
}

function fitRight(doc: jsPDF, text: string, x: number, y: number, maxW: number) {
  const start = doc.getFontSize();
  let size = start;
  while (size > 8 && doc.getTextWidth(text) > maxW) {
    size -= 0.5;
    doc.setFontSize(size);
  }
  doc.text(text, x, y, { align: "right" });
  doc.setFontSize(start);
}

function drawPdf(data: InvoicePdfData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const innerW = pageW - margin * 2;
  const right = pageW - margin;
  const compact = data.lines.length >= 8;
  let y = compact ? 16 : 22;

  // Right edges so Price and Amount never share a column.
  const cols = {
    n: margin + 2,
    item: margin + 11,
    qty: right - 88,
    price: right - 46,
    amt: right - 2,
  };
  const qtyW = 20;
  const priceW = 38;
  const amtW = 40;
  const itemW = cols.qty - cols.item - 4;
  const rowFont = compact ? 9.5 : 11;
  const rowBase = compact ? 7.5 : 11;
  const headerH = compact ? 8 : 10;

  // Space needed after the table for totals + words + signatures + thanks.
  const footerReserve = compact ? 78 : 92;

  function tableHeader() {
    doc.setFillColor(15, 49, 70);
    doc.rect(margin, y, innerW, headerH, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(compact ? 9 : 10);
    doc.text("#", cols.n, y + headerH * 0.7);
    doc.text("Item", cols.item, y + headerH * 0.7);
    doc.text("Qty", cols.qty, y + headerH * 0.7, { align: "right" });
    doc.text("Price", cols.price, y + headerH * 0.7, { align: "right" });
    doc.text("Amount", cols.amt, y + headerH * 0.7, { align: "right" });
    y += headerH;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(compact ? 22 : 32);
  doc.setTextColor(15, 49, 70);
  doc.text("Invoice", margin, y);

  doc.setFontSize(compact ? 14 : 18);
  doc.setTextColor(20, 20, 20);
  doc.text(data.number, pageW - margin, y, { align: "right" });
  y += compact ? 6 : 9;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(compact ? 10 : 12);
  doc.setTextColor(80, 80, 80);
  doc.text(data.date, pageW - margin, y, { align: "right" });

  y += compact ? 5 : 8;
  doc.setDrawColor(15, 49, 70);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageW - margin, y);

  y += compact ? 8 : 12;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(compact ? 9 : 11);
  doc.setTextColor(15, 49, 70);
  doc.text("BILL TO", margin, y);
  y += compact ? 5 : 7;
  doc.setFontSize(compact ? 13 : 16);
  doc.setTextColor(20, 20, 20);
  doc.text(data.customerName, margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(compact ? 10 : 12);
  if (data.customerPhone) {
    y += compact ? 5 : 7;
    doc.text(data.customerPhone, margin, y);
  }
  if (data.customerCity) {
    y += compact ? 5 : 7;
    doc.setTextColor(90, 90, 90);
    doc.text(data.customerCity, margin, y);
  }

  y += compact ? 8 : 12;
  tableHeader();

  data.lines.forEach((line, i) => {
    const item = doc.splitTextToSize(line.name, itemW);
    const rowH = Math.max(rowBase, item.length * (compact ? 4 : 5) + (compact ? 3 : 5));
    if (y + rowH > pageH - footerReserve) {
      doc.addPage();
      y = 14;
      tableHeader();
    }
    if (i % 2 === 0) {
      doc.setFillColor(245, 250, 248);
      doc.rect(margin, y, innerW, rowH, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(rowFont);
    doc.setTextColor(30, 30, 30);
    const textY = y + (compact ? 5 : 7);
    doc.text(String(i + 1), cols.n, textY);
    doc.text(item, cols.item, textY);
    fitRight(doc, line.qty, cols.qty, textY, qtyW);
    fitRight(doc, line.price, cols.price, textY, priceW);
    fitRight(doc, line.amount, cols.amt, textY, amtW);
    y += rowH;
  });

  y += compact ? 5 : 8;
  // Keep totals + signatures together — never leave signatures alone on a blank page.
  const blockH = footerReserve - 10;
  if (y + blockH > pageH - 12) {
    doc.addPage();
    y = 20;
  }

  doc.setDrawColor(15, 49, 70);
  doc.setLineWidth(0.5);
  doc.line(margin + 90, y, pageW - margin, y);
  y += compact ? 7 : 9;
  doc.setFontSize(compact ? 10 : 11);
  const totals = [
    ["Subtotal", data.subtotal],
    ["Discount", data.discount],
    ...(data.delivery ? [["Delivery", data.delivery] as const] : []),
  ];
  for (const [label, value] of totals) {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(70, 70, 70);
    doc.setFontSize(compact ? 10 : 11);
    doc.text(label, margin + 100, y);
    fitRight(doc, value, pageW - margin, y, 70);
    y += compact ? 6 : 7;
  }
  y += 1;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(compact ? 12 : 14);
  doc.setTextColor(15, 49, 70);
  doc.text("Total", margin + 100, y);
  fitRight(doc, data.total, pageW - margin, y, 70);

  y += compact ? 8 : 10;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(compact ? 9.5 : 11);
  doc.setTextColor(70, 70, 70);
  const words = doc.splitTextToSize(data.amountWords, innerW);
  doc.text(words, margin, y);
  y += words.length * (compact ? 4.5 : 5.5) + (compact ? 10 : 14);

  const sigW = (innerW - 16) / 2;
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.4);
  doc.line(margin, y + 14, margin + sigW, y + 14);
  doc.line(pageW - margin - sigW, y + 14, pageW - margin, y + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(compact ? 9 : 10);
  doc.setTextColor(110, 110, 110);
  doc.text("Customer Signature", margin, y + 19);
  doc.text("Authorized Signature", pageW - margin - sigW, y + 19);

  y += compact ? 28 : 32;
  // Pin thank-you near the bottom of the last page when there is room.
  const thanksY = Math.min(Math.max(y, pageH - 18), pageH - 14);
  doc.setDrawColor(15, 49, 70);
  doc.setLineWidth(0.8);
  doc.line(margin, thanksY - 6, pageW - margin, thanksY - 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(compact ? 10 : 11);
  doc.setTextColor(90, 90, 90);
  doc.text("Thank you for your business", pageW / 2, thanksY, { align: "center" });

  return doc;
}

function drawStatementPdf(data: StatementPdfData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const pageH = 297;
  const margin = 16;
  const innerW = pageW - margin * 2;
  const right = pageW - margin;
  const rowH = 11;
  const bottomSafe = 28; // leave room for page number
  const footerBlockH = 42; // total pending + thanks

  const cols = {
    label: margin + 2,
    date: margin + 78,
    amount: right - 2,
  };
  const labelW = cols.date - cols.label - 4;
  const amountW = 48;

  let y = 0;
  let pageIndex = 1;

  function drawPageChrome(continued: boolean) {
    y = 18;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(continued ? 16 : 22);
    doc.setTextColor(15, 49, 70);
    doc.text(continued ? "Pending statement (continued)" : "Pending statement", margin, y);
    doc.setFontSize(10);
    doc.setTextColor(80, 80, 80);
    doc.setFont("helvetica", "normal");
    doc.text(data.date, pageW - margin, y, { align: "right" });

    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(20, 20, 20);
    doc.text(data.customerName, margin, y + 4);
    if (!continued) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(90, 90, 90);
      const sub = [data.customerPhone, data.customerCity].filter(Boolean).join(" · ");
      if (sub) {
        y += 6;
        doc.text(sub, margin, y + 4);
      }
    }

    y += 8;
    doc.setDrawColor(15, 49, 70);
    doc.setLineWidth(0.6);
    doc.line(margin, y, pageW - margin, y);
    y += 6;
  }

  function drawTableHeader() {
    doc.setFillColor(15, 49, 70);
    doc.rect(margin, y, innerW, 10, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Detail", cols.label, y + 7);
    doc.text("Date", cols.date, y + 7);
    doc.text("Amount", cols.amount, y + 7, { align: "right" });
    y += 10;
  }

  function ensureSpace(needMm: number, continuedHeader: boolean) {
    if (y + needMm <= pageH - bottomSafe) return;
    doc.addPage();
    pageIndex += 1;
    drawPageChrome(true);
    if (continuedHeader) drawTableHeader();
  }

  drawPageChrome(false);
  drawTableHeader();

  const lines = data.lines ?? [];
  if (lines.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text("Nothing pending", margin + 2, y + 7);
    y += 14;
  }

  lines.forEach((row, i) => {
    ensureSpace(rowH + 2, true);
    if (i % 2 === 0) {
      doc.setFillColor(245, 250, 248);
      doc.rect(margin, y, innerW, rowH, "F");
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    const label = doc.splitTextToSize(row.label, labelW)[0] ?? row.label;
    doc.text(label, cols.label, y + 7);
    doc.text(row.date, cols.date, y + 7);
    if (row.isPayment) doc.setTextColor(160, 40, 40);
    fitRight(doc, row.amount, cols.amount, y + 7, amountW);
    y += rowH;
  });

  // Total + thanks on their own block; new page if they won't fit
  ensureSpace(footerBlockH, false);
  y += 8;
  doc.setDrawColor(15, 49, 70);
  doc.setLineWidth(0.6);
  doc.line(margin + 90, y, pageW - margin, y);
  y += 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(15, 49, 70);
  doc.text("Total pending", margin + 90, y);
  fitRight(doc, data.totalPending, pageW - margin, y, 55);

  y += 16;
  doc.setDrawColor(15, 49, 70);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageW - margin, y);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(90, 90, 90);
  doc.text("Thank you for your business", pageW / 2, y, { align: "center" });

  // Page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(120, 120, 120);
    doc.text(`Page ${p} of ${totalPages}`, pageW / 2, pageH - 12, { align: "center" });
  }

  void pageIndex;
  return doc;
}

async function saveOrShare(doc: jsPDF, filename: string, mode: "download" | "share") {
  if (mode === "download") {
    doc.save(filename);
    return "PDF downloaded";
  }
  const blob = doc.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  if (typeof navigator.share === "function") {
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Invoice", text: filename });
        return "Share sheet opened";
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return null;
    }
    await navigator.share({ title: "Invoice", text: filename });
    doc.save(filename);
    return "Share sheet opened — attach the downloaded PDF if needed";
  }
  doc.save(filename);
  return "PDF downloaded — attach it in WhatsApp";
}

export function InvoicePdfButtons({
  data,
  backHref,
  newInvoiceHref,
}: {
  data: InvoicePdfData;
  backHref?: string;
  newInvoiceHref?: string;
}) {
  const [busy, setBusy] = useState<"download" | "share" | "view" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const defaultName = sanitizeFilename(data.customerName);

  async function run(mode: "download" | "share") {
    const filename = askFilename(defaultName);
    if (!filename) return;
    setBusy(mode);
    setMessage(null);
    try {
      const msg = await saveOrShare(drawPdf(data), filename, mode);
      setMessage(msg);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setMessage(null);
      } else {
        console.error(e);
        setMessage(mode === "share" ? "Share failed — try Download" : "Could not create PDF");
      }
    } finally {
      setBusy(null);
    }
  }

  async function view() {
    setBusy("view");
    setMessage(null);
    try {
      await openPdfViewer(drawPdf(data), `Invoice ${data.number}`);
    } catch (e) {
      console.error(e);
      setMessage("Could not open PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="no-print mb-4 space-y-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void view()}
          className="rounded-xl bg-white px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10 disabled:opacity-50"
        >
          {busy === "view" ? "Opening…" : "View"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("download")}
          className="rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy === "download" ? "Preparing…" : "Download"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("share")}
          className="rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy === "share" ? "Preparing…" : "Share"}
        </button>
        {newInvoiceHref ? (
          <Link
            href={newInvoiceHref}
            className="rounded-xl bg-white px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            New invoice
          </Link>
        ) : null}
        {backHref ? (
          <Link
            href={backHref}
            className="rounded-xl bg-white px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10"
          >
            Back to invoice
          </Link>
        ) : null}
      </div>
      {message ? <p className="text-sm font-medium text-teal-900">{message}</p> : null}
    </div>
  );
}

export function StatementPdfButtons({ data }: { data: StatementPdfData }) {
  const [busy, setBusy] = useState<"download" | "share" | "view" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const defaultName = sanitizeFilename(`${data.customerName} pending`);

  async function run(mode: "download" | "share") {
    const filename = askFilename(defaultName);
    if (!filename) return;
    setBusy(mode);
    setMessage(null);
    try {
      const msg = await saveOrShare(drawStatementPdf(data), filename, mode);
      setMessage(msg);
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") setMessage(null);
      else {
        console.error(e);
        setMessage("Could not create PDF");
      }
    } finally {
      setBusy(null);
    }
  }

  async function view() {
    setBusy("view");
    setMessage(null);
    try {
      await openPdfViewer(drawStatementPdf(data), `Pending · ${data.customerName}`);
    } catch (e) {
      console.error(e);
      setMessage("Could not open PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void view()}
          className="rounded-xl bg-white px-3 py-3 text-sm font-semibold text-teal-900 ring-1 ring-emerald-900/10 disabled:opacity-50"
        >
          {busy === "view" ? "Opening…" : "View"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("download")}
          className="rounded-xl bg-teal-700 px-3 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === "download" ? "Preparing…" : "Download"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void run("share")}
          className="rounded-xl bg-emerald-600 px-3 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy === "share" ? "Preparing…" : "Share"}
        </button>
      </div>
      {message ? <p className="text-sm font-medium text-teal-900">{message}</p> : null}
    </div>
  );
}
