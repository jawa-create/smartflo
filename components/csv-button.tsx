"use client";

import { SecondaryButton } from "./ui";

export function CsvButton({
  filename,
  rows,
}: {
  filename: string;
  rows: Record<string, unknown>[];
}) {
  function download() {
    if (!rows.length) return;
    const keys = Object.keys(rows[0]);
    const lines = [
      keys.join(","),
      ...rows.map((r) =>
        keys
          .map((k) => {
            const v = String(r[k] ?? "");
            return `"${v.replaceAll('"', '""')}"`;
          })
          .join(","),
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <SecondaryButton type="button" className="w-auto px-4" onClick={download}>
      Excel
    </SecondaryButton>
  );
}
