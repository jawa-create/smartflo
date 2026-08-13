"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

async function buildPdf(filename: string) {
  const sheet = document.querySelector(".invoice-sheet") as HTMLElement | null;
  if (!sheet) throw new Error("Invoice sheet not found");

  // Wait for layout/fonts so capture isn't blank or half-rendered
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  await new Promise((r) => setTimeout(r, 120));

  const html2canvas = (await import("html2canvas")).default;
  const { jsPDF } = await import("jspdf");

  const prevMinHeight = sheet.style.minHeight;
  const prevWidth = sheet.style.width;
  sheet.style.minHeight = "297mm";
  sheet.style.width = "210mm";

  let canvas: HTMLCanvasElement;
  try {
    canvas = await html2canvas(sheet, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      scrollX: 0,
      scrollY: 0,
      windowWidth: Math.max(sheet.scrollWidth, 794),
      windowHeight: Math.max(sheet.scrollHeight, 1123),
    });
  } finally {
    sheet.style.minHeight = prevMinHeight;
    sheet.style.width = prevWidth;
  }

  if (!canvas.width || !canvas.height) {
    throw new Error("PDF capture failed");
  }

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  const imgData = canvas.toDataURL("image/jpeg", 0.95);

  let heightLeft = imgHeight;
  let position = 0;
  pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 2) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  const safeName = filename.endsWith(".pdf") ? filename : `${filename}.pdf`;
  return { pdf, filename: safeName };
}

export function PrintActions({
  backHref,
  downloadFilename,
  autoAction,
}: {
  backHref: string;
  downloadFilename?: string;
  autoAction?: "download" | "share" | null;
}) {
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const ranAuto = useRef(false);
  const baseName = (downloadFilename || "invoice").replace(/\.(html|pdf)$/i, "");

  async function downloadPdf() {
    setBusy("download");
    setMessage(null);
    try {
      const { pdf, filename } = await buildPdf(baseName);
      pdf.save(filename);
      setMessage("PDF downloaded");
    } catch (e) {
      console.error(e);
      setMessage("Could not create PDF — try Chrome or Safari");
    } finally {
      setBusy(null);
    }
  }

  async function sharePdf() {
    setBusy("share");
    setMessage(null);
    try {
      const { pdf, filename } = await buildPdf(baseName);
      const blob = pdf.output("blob");
      const file = new File([blob], filename, { type: "application/pdf" });

      if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Invoice",
          text: "Invoice PDF",
        });
        setMessage("Share sheet opened");
        return;
      }

      pdf.save(filename);
      setMessage("PDF downloaded — attach it in WhatsApp");
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setMessage(null);
      } else {
        console.error(e);
        setMessage("Share failed — use Download, then attach the PDF in WhatsApp");
      }
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    if (ranAuto.current) return;
    if (autoAction !== "download" && autoAction !== "share") return;
    ranAuto.current = true;
    const t = window.setTimeout(() => {
      if (autoAction === "download") void downloadPdf();
      if (autoAction === "share") void sharePdf();
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAction]);

  return (
    <div className="no-print mb-6 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void downloadPdf()}
          className="rounded-xl bg-teal-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy === "download" ? "Preparing…" : "Download"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void sharePdf()}
          className="rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy === "share" ? "Preparing…" : "Share"}
        </button>
        <Link
          href={backHref}
          className="rounded-xl bg-white px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10"
        >
          Back to invoice
        </Link>
      </div>
      {message ? <p className="text-sm font-medium text-teal-900">{message}</p> : null}
    </div>
  );
}
