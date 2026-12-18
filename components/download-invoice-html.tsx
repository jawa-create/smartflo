"use client";

/** Save printable invoice as HTML file (open in browser → Print → Save as PDF). */
export function DownloadInvoiceHtml({ filename }: { filename: string }) {
  function download() {
    const clone = document.documentElement.cloneNode(true) as HTMLElement;
    clone.querySelectorAll(".no-print").forEach((el) => el.remove());
    const html = `<!DOCTYPE html>\n${clone.outerHTML}`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".html") ? filename : `${filename}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={download}
      className="rounded-xl bg-white px-4 py-3 font-semibold text-teal-900 ring-1 ring-emerald-900/10"
    >
      Download HTML
    </button>
  );
}
