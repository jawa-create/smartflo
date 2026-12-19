"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

async function buildPdf(filename: string) {
  const sheet = document.querySelector(".invoice-sheet") as HTMLElement | null;
  if (!sheet) throw new Error("Invoice sheet not found");

  const html2canvas = (await import("html2canvas")).default;
  const { jsPDF } = await import("jspdf");

  // Temporarily expand so the full A4 sheet is captured
  const prevMinHeight = sheet.style.minHeight;
  sheet.style.minHeight = "297mm";

  const canvas = await html2canvas(sheet, {
    scale: 2,
    useCORS: true,
    allowTaint: true,
    backgroundColor: "#ffffff",
    logging: false,
    windowWidth: sheet.scrollWidth,
    windowHeight: sheet.scrollHeight,
  });

  sheet.style.minHeight = prevMinHeight;

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  const imgData = canvas.toDataURL("image/jpeg", 0.98);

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
}: {
  backHref: string;
  downloadFilename?: string;
}) {
  const searchParams = useSearchParams();
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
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
      setMessage("Could not create PDF — open in Chrome or Safari and try again");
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
        setMessage("Opened share sheet");
        return;
      }

      // Desktop / unsupported: download PDF, user attaches in WhatsApp
      pdf.save(filename);
      setMessage("PDF downloaded — attach this file in WhatsApp");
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
    const action = searchParams.get("action");
    if (action === "download") void downloadPdf();
    if (action === "share") void sharePdf();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once when landing with ?action=
  }, []);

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
