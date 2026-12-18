"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fetchAllReports } from "@/actions/reports";
import {
  buildAllReportsPdf,
  buildSingleReportPdf,
  downloadPdf,
  slugReportName,
  type ReportPayload,
} from "@/lib/report-pdf";
import { openPdfViewer } from "@/components/pdf-viewer";

export function ReportControls({
  type,
  from,
  to,
  title,
  summary,
  rows,
  reportTypes = [],
}: {
  type: string;
  from: string;
  to: string;
  title: string;
  summary: { label: string; value: string | number }[];
  rows: Record<string, unknown>[];
  reportTypes?: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"one" | "all" | "view" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function apply(nextType: string, nextFrom: string, nextTo: string) {
    const q = new URLSearchParams({
      type: nextType,
      from: nextFrom,
      to: nextTo,
    });
    router.push(`/reports?${q.toString()}`);
  }

  async function viewOne() {
    setBusy("view");
    setMessage(null);
    try {
      const report: ReportPayload = { title, summary, rows };
      const doc = buildSingleReportPdf(report, from, to);
      await openPdfViewer(doc, title);
    } catch (e) {
      console.error(e);
      setMessage("Could not open PDF");
    } finally {
      setBusy(null);
    }
  }

  async function downloadOne() {
    setBusy("one");
    setMessage(null);
    try {
      const typeLabel = reportTypes.find((t) => t.id === type)?.label ?? title;
      const report: ReportPayload = { title, summary, rows };
      const doc = buildSingleReportPdf(report, from, to);
      downloadPdf(doc, `Smartflo-${slugReportName(typeLabel)}-${from}-to-${to}.pdf`);
      setMessage("PDF downloaded");
    } catch (e) {
      console.error(e);
      setMessage("Could not create PDF");
    } finally {
      setBusy(null);
    }
  }

  async function downloadAll() {
    setBusy("all");
    setMessage(null);
    try {
      const res = await fetchAllReports(from, to);
      if (!("ok" in res) || !res.ok) {
        setMessage(("error" in res && res.error) || "Could not load reports");
        return;
      }
      const doc = buildAllReportsPdf(res.reports, from, to);
      downloadPdf(doc, `Smartflo-all-reports-${from}-to-${to}.pdf`);
      setMessage("All reports PDF downloaded");
    } catch (e) {
      console.error(e);
      setMessage("Could not create all-reports PDF");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="no-print mb-4 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <select
          name="type"
          value={type}
          className="rounded-xl border border-emerald-900/15 bg-white px-3 py-3"
          onChange={(e) => apply(e.target.value, from, to)}
        >
          {reportTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void viewOne()}
          className="rounded-xl bg-white font-semibold text-teal-900 ring-1 ring-emerald-900/10 disabled:opacity-50"
        >
          {busy === "view" ? "Opening…" : "View"}
        </button>
        <button
          type="button"
          disabled={!!busy}
          onClick={() => void downloadOne()}
          className="rounded-xl bg-teal-700 font-semibold text-white disabled:opacity-50"
        >
          {busy === "one" ? "Preparing…" : "Download PDF"}
        </button>
        <input
          type="date"
          name="from"
          defaultValue={from}
          className="rounded-xl border border-emerald-900/15 bg-white px-3 py-3"
          onChange={(e) => apply(type, e.target.value, to)}
        />
        <input
          type="date"
          name="to"
          defaultValue={to}
          className="rounded-xl border border-emerald-900/15 bg-white px-3 py-3"
          onChange={(e) => apply(type, from, e.target.value)}
        />
      </div>
      <button
        type="button"
        disabled={!!busy}
        onClick={() => void downloadAll()}
        className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white disabled:opacity-50"
      >
        {busy === "all" ? "Preparing all reports…" : "Download all reports (one PDF)"}
      </button>
      {message ? <p className="text-sm font-medium text-teal-900">{message}</p> : null}
    </div>
  );
}
