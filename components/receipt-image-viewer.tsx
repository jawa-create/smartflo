"use client";

import { ArrowLeft, Minus, Plus, RotateCcw, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Keeps the receipt above the form; closing never navigates away from it. */
export function ReceiptImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    dialogRef.current?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, []);

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col border-0 bg-slate-950 p-0 text-white backdrop:bg-slate-950">
      <header className="flex shrink-0 items-center gap-3 border-b border-white/10 px-3 py-3 pt-[max(.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onClose} aria-label="Back to parcel details" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-white/10"><ArrowLeft size={22} /></button>
        <div className="min-w-0 flex-1"><h2 id={titleId} className="font-semibold">Receipt</h2></div>
        <button type="button" onClick={onClose} aria-label="Close receipt" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-white/10"><X size={22} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-3" style={{ touchAction: "pan-x pan-y pinch-zoom" }}>
        {/* Local object URL. Use the full uploaded photo for legible small print. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="Uploaded shipment receipt" className="mx-auto block max-w-none rounded-lg"
          style={{ width: `${zoom * 100}%`, minHeight: "100%", objectFit: "contain" }} />
      </div>
      <footer className="flex shrink-0 items-center justify-center gap-4 border-t border-white/10 px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(1, value - .5))} disabled={zoom === 1} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-30"><Minus size={20} /></button>
        <span aria-live="polite" className="w-14 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(4, value + .5))} disabled={zoom === 4} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-30"><Plus size={20} /></button>
        <button type="button" aria-label="Reset zoom" onClick={() => setZoom(1)} className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-white/10"><RotateCcw size={18} /></button>
      </footer>
    </dialog>, document.body,
  );
}
