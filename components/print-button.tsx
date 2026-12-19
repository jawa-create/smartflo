"use client";

import Link from "next/link";

/** Separate entry points to the invoice PDF page. */
export function InvoicePdfLinks({ invoiceId }: { invoiceId: string }) {
  const base = `/print/invoice/${invoiceId}`;
  return (
    <div className="flex shrink-0 gap-2">
      <Link
        href={`${base}?action=download`}
        className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-3 text-base font-semibold text-white"
      >
        Download
      </Link>
      <Link
        href={`${base}?action=share`}
        className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-3 text-base font-semibold text-white"
      >
        Share
      </Link>
    </div>
  );
}

/** Report print view — no Excel. */
export function PrintButton({ href, label = "Print view" }: { href?: string; label?: string }) {
  if (href) {
    return (
      <Link
        href={href}
        className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-50 px-4 py-3 text-base font-semibold text-teal-900 ring-1 ring-emerald-900/10"
      >
        {label}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-50 px-4 py-3 text-base font-semibold text-teal-900 ring-1 ring-emerald-900/10"
      onClick={() => {
        window.alert("Open a report, then use Print view.");
      }}
    >
      {label}
    </button>
  );
}
