"use server";

import { requireUser } from "@/lib/session";
import { reportData } from "@/lib/reports";
import { getReportTypes } from "@/lib/report-types";

export async function fetchAllReports(from: string, to: string) {
  await requireUser();
  const fromD = new Date(from);
  const toD = new Date(to);
  if (Number.isNaN(fromD.getTime()) || Number.isNaN(toD.getTime())) {
    return { error: "Invalid date range" as const };
  }

  const reportTypes = await getReportTypes();
  const reports = [];
  for (const t of reportTypes) {
    const data = await reportData(t.id, fromD, toD);
    reports.push({
      id: t.id,
      title: data.title,
      summary: data.summary,
      rows: data.rows as Record<string, unknown>[],
    });
  }
  return { ok: true as const, reports };
}
