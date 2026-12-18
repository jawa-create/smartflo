"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Camera, Eye, ImagePlus, LoaderCircle, ArrowLeft, Package, RotateCw, ScanLine, Truck, Wallet, X } from "lucide-react";
import {
  createShipmentLog,
  findShipmentLogByCn,
  updateShipmentLog,
  type ShipmentLogInput,
} from "@/actions/shipment-log";
import type { CourierReceiptParse } from "@/lib/gemini-receipt";
import { RECEIPT_BATCH_LIMIT } from "@/lib/receipt-upload";
import { scanReceiptPhoto } from "@/lib/scan-receipt-photo";
import { parcelLabel } from "@/lib/cod-collections";
import { COURIERS } from "@/lib/shipments";
import { LOG_CARD_STATUSES, courierBrandColor } from "@/lib/courier-track";
import { ReceiptCameraCapture } from "@/components/receipt-camera-capture";
import { DateField } from "@/components/date-field";
import { ReceiptImageViewer } from "@/components/receipt-image-viewer";
import {
  ErrorText,
  PrimaryButton,
  SecondaryButton,
  fieldClass,
} from "@/components/ui";

import { shipmentLogFonts } from "@/lib/shipment-log-fonts";
import "./shipment-log-screen.css";

type Props = {
  mode: "create" | "edit";
  logId?: string;
  initial: ShipmentLogInput;
  carryover?: boolean;
};

type BatchSlip = {
  file: File;
  thumbnail: string;
  status: "waiting" | "scanning" | "review" | "saved";
  parsed?: CourierReceiptParse;
  seconds?: string;
  error?: string;
  savedName?: string;
};

function isReady(slip: BatchSlip) {
  return Boolean(slip.parsed?.trackingNumber && slip.parsed.recipientName && !slip.parsed.warnings.length);
}

export function ShipmentLogForm({ mode, logId, initial, carryover = false }: Props) {
  const router = useRouter();
  const galleryRef = useRef<HTMLInputElement>(null);
  const queueRef = useRef<HTMLOListElement>(null);
  const scanController = useRef<AbortController | null>(null);
  const scanStartedAt = useRef(0);
  const duplicateCheck = useRef(0);
  const batchRef = useRef<BatchSlip[]>([]);
  const batchControllers = useRef(new Map<string, AbortController>());
  const [batch, setBatch] = useState<BatchSlip[]>([]);
  const [retryFile, setRetryFile] = useState<File | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [singleScanning, setScanning] = useState(false);
  const [scanPhase, setScanPhase] = useState<"preparing" | "reading">("preparing");
  const [scanSeconds, setScanSeconds] = useState(0);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scanCancelled, setScanCancelled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const receiptHistory = useRef(false);
  const [dupHint, setDupHint] = useState<string | null>(null);

  const [date, setDate] = useState(initial.date);
  const [recipientName, setRecipientName] = useState(initial.recipientName);
  const [destination, setDestination] = useState(initial.destination ?? "");
  const [courier, setCourier] = useState(initial.courier || COURIERS[0]);
  const [trackingNumber, setTrackingNumber] = useState(initial.trackingNumber);
  const [webtrackCode, setWebtrackCode] = useState(initial.webtrackCode ?? "");
  const [type, setType] = useState<"cod" | "non_cod">(initial.type);
  const [codAmount, setCodAmount] = useState(String(initial.codAmount ?? 0));
  const [shippingCost, setShippingCost] = useState(String(initial.shippingCost ?? 0));
  const [deliveryStatus, setDeliveryStatus] = useState(initial.deliveryStatus ?? "in_transit");
  const activeSlip = batch.find((slip) => slip.status !== "saved");
  const slipIndex = activeSlip ? batch.indexOf(activeSlip) : -1;
  const savedSlips = batch.filter((slip) => slip.status === "saved").length;
  const waitingSlips = batch.filter((slip) => slip.status === "waiting").length;
  const slipsLeft = batch.length - savedSlips - 1;
  const hasBatch = batch.length > 0;
  const scanning = singleScanning || activeSlip?.status === "scanning" || activeSlip?.status === "waiting";
  const displayedPreview = activeSlip?.thumbnail ?? preview;

  useEffect(() => {
    const list = queueRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (list && current) {
      list.scrollLeft = Math.max(0, current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2);
    }
  }, [hasBatch, slipIndex]);

  useEffect(() => {
    if (!singleScanning) return;
    const timer = window.setInterval(() => setScanSeconds(Math.floor((performance.now() - scanStartedAt.current) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [singleScanning]);

  useEffect(() => () => scanController.current?.abort(), []);
  useEffect(() => {
    const controllers = batchControllers.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
      for (const slip of batchRef.current) URL.revokeObjectURL(slip.thumbnail);
      batchRef.current = [];
    };
  }, []);
  useEffect(() => {
    // Warm the serverless scan function while the user lines up the receipt.
    const controller = new AbortController();
    void fetch("/api/shipment-log/scan", { method: "GET", cache: "no-store", signal: controller.signal }).catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => {
    const closeReceipt = () => {
      receiptHistory.current = false;
      setReceiptOpen(false);
    };
    window.addEventListener("popstate", closeReceipt);
    return () => {
      window.removeEventListener("popstate", closeReceipt);
      if (receiptHistory.current && window.history.state?.smartfloReceipt) {
        const state = { ...window.history.state };
        delete state.smartfloReceipt;
        window.history.replaceState(state, "", window.location.href);
      }
    };
  }, []);

  function openReceipt() {
    if (!displayedPreview || receiptHistory.current) return;
    // A same-page entry lets Android/browser Back dismiss only the image.
    window.history.pushState({ ...window.history.state, smartfloReceipt: true }, "", window.location.href);
    receiptHistory.current = true;
    setReceiptOpen(true);
  }

  function closeReceipt() {
    if (receiptHistory.current && window.history.state?.smartfloReceipt) window.history.back();
    receiptHistory.current = false;
    setReceiptOpen(false);
  }

  async function checkDuplicate(cn: string) {
    const request = ++duplicateCheck.current;
    if (!cn.trim()) {
      setDupHint(null);
      return;
    }
    const { match } = await findShipmentLogByCn(cn).catch(() => ({ match: null }));
    if (request !== duplicateCheck.current) return;
    if (match && match.id !== logId) {
      setDupHint(`Already logged as ${parcelLabel(match.number)} · ${match.recipientName} (${match.courier}).`);
    } else {
      setDupHint(null);
    }
  }

  function applyParse(p: CourierReceiptParse) {
    if (p.date) setDate(p.date);
    if (p.recipientName) setRecipientName(p.recipientName);
    if (p.destination) setDestination(p.destination);
    if (p.courier) setCourier(p.courier);
    if (p.trackingNumber) setTrackingNumber(p.trackingNumber);
    setWebtrackCode(p.webtrackCode || "");
    setType(p.type);
    setCodAmount(String(p.codAmount));
    setShippingCost(String(Math.round(p.shippingCost)));
    setWarnings(p.warnings);
    if (p.trackingNumber) void checkDuplicate(p.trackingNumber);
  }

  async function onFile(file: File, prepared = false) {
    if (scanController.current) return;
    const controller = new AbortController();
    scanController.current = controller;
    scanStartedAt.current = performance.now();
    setScanSeconds(0);
    setScanPhase(prepared ? "reading" : "preparing");
    setScanResult(null);
    setScanCancelled(false);
    setError(null);
    setWarnings([]);
    setDupHint(null);
    setScanning(true);
    if (!prepared || file !== retryFile) {
      setRetryFile(null);
      setPreview(URL.createObjectURL(file));
    }
    try {
      const { parsed, seconds } = await scanReceiptPhoto(file, controller, prepared, (compressed) => {
        setRetryFile(compressed);
        setScanPhase("reading");
      });
      applyParse(parsed);
      setScanResult(`Receipt read in ${seconds}s. Check the details below before saving.`);
    } catch (error) {
      if (scanController.current === controller) {
        setError(error instanceof Error ? error.message : "Could not scan the receipt.");
      }
    } finally {
      if (scanController.current === controller) {
        scanController.current = null;
        setScanning(false);
      }
    }
  }

  function cancelScan() {
    scanController.current?.abort();
    scanController.current = null;
    setScanning(false);
    setScanCancelled(true);
    setScanResult("Scan cancelled. You can retry or enter the details manually.");
  }

  function resetParcelFields() {
    ++duplicateCheck.current;
    setDate(initial.date);
    setRecipientName(initial.recipientName);
    setDestination(initial.destination ?? "");
    setCourier(initial.courier || COURIERS[0]);
    setTrackingNumber(initial.trackingNumber);
    setWebtrackCode(initial.webtrackCode ?? "");
    setType(initial.type);
    setCodAmount(String(initial.codAmount ?? 0));
    setShippingCost(String(initial.shippingCost ?? 0));
    setDeliveryStatus(initial.deliveryStatus ?? "in_transit");
    setRetryFile(null);
  }

  function commitBatch(slips: BatchSlip[]) {
    batchRef.current = slips;
    setBatch(slips);
  }

  function showBatchSlip(slip?: BatchSlip) {
    resetParcelFields();
    setWarnings([]);
    setDupHint(null);
    setError(slip?.error ?? null);
    if (slip?.parsed) applyParse(slip.parsed);
  }

  function updateBatchSlip(thumbnail: string, updates: Partial<BatchSlip>) {
    const slips = batchRef.current;
    const index = slips.findIndex((slip) => slip.thumbnail === thumbnail);
    if (index === -1) return;
    const next = [...slips];
    next[index] = { ...slips[index], ...updates };
    commitBatch(next);
  }

  function continueBatch() {
    const controllers = batchControllers.current;
    // Two workers keep the rest moving while limiting simultaneous photo compression and requests.
    while (controllers.size < 2) {
      const slip = batchRef.current.find((candidate) => candidate.status === "waiting");
      if (!slip) break;
      const { thumbnail } = slip;
      const controller = new AbortController();
      controllers.set(thumbnail, controller);
      updateBatchSlip(thumbnail, { status: "scanning" });
      void scanReceiptPhoto(slip.file, controller).then(
        (result) => finishScan({ status: "review", ...result }),
        (error: unknown) => finishScan({ status: "review", error: error instanceof Error ? error.message : "Could not scan the receipt." }),
      ).finally(() => {
        controllers.delete(thumbnail);
        continueBatch();
      });

      function finishScan(updates: Partial<BatchSlip>) {
        if (!batchRef.current.some((candidate) => candidate.thumbnail === thumbnail)) return;
        updateBatchSlip(thumbnail, updates);
        const active = batchRef.current.find((candidate) => candidate.status !== "saved");
        if (active?.thumbnail === thumbnail) showBatchSlip(active);
      }
    }
  }

  function selectPhotos(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length || scanController.current || pending || batchRef.current.length) return;
    if (files.length > RECEIPT_BATCH_LIMIT || (mode === "edit" && files.length > 1)) {
      setError(mode === "edit" ? "Select one photo when editing a parcel." : "Select up to five receipt photos at a time.");
      return;
    }
    if (mode === "edit") {
      void onFile(files[0]);
      return;
    }
    const slips: BatchSlip[] = files.map((file) => ({
      file,
      thumbnail: URL.createObjectURL(file),
      status: "waiting",
    }));
    setPreview(null);
    setScanResult(null);
    setScanCancelled(false);
    showBatchSlip();
    commitBatch(slips);
    continueBatch();
  }

  function markSlipSaved(thumbnail: string) {
    updateBatchSlip(thumbnail, { status: "saved", savedName: recipientName });
    const next = batchRef.current.find((slip) => slip.status !== "saved");
    if (!next) {
      router.replace("/shipment-log");
      return;
    }
    showBatchSlip(next);
    window.scrollTo(0, 0);
  }

  function removeBatchSlip(thumbnail: string) {
    const slips = batchRef.current;
    const slip = slips.find((candidate) => candidate.thumbnail === thumbnail);
    if (!slip || slip.status === "saved" || pending) return;
    const wasActive = slips.find((candidate) => candidate.status !== "saved") === slip;
    const remaining = slips.filter((candidate) => candidate !== slip);
    const next = remaining.find((candidate) => candidate.status !== "saved");
    commitBatch(next ? remaining : []);
    batchControllers.current.get(thumbnail)?.abort();
    URL.revokeObjectURL(thumbnail);
    if (!next) {
      for (const saved of remaining) URL.revokeObjectURL(saved.thumbnail);
    }
    if (wasActive) showBatchSlip(next);
    continueBatch();
  }

  function removeQueuedSlip(event: MouseEvent<HTMLButtonElement>) {
    const thumbnail = event.currentTarget.dataset.thumbnail;
    if (thumbnail) removeBatchSlip(thumbnail);
  }

  function cancelCurrentReceipt() {
    if (activeSlip) removeBatchSlip(activeSlip.thumbnail);
    else cancelScan();
  }

  function retryBatchSlip(event: MouseEvent<HTMLButtonElement>) {
    const thumbnail = event.currentTarget.dataset.thumbnail;
    if (!thumbnail || pending) return;
    const slip = batchRef.current.find((candidate) => candidate.thumbnail === thumbnail);
    if (slip?.status !== "review" || !slip.error) return;
    if (activeSlip?.thumbnail === thumbnail) setError(null);
    updateBatchSlip(thumbnail, { status: "waiting", error: undefined });
    continueBatch();
  }

  function retryCurrentPhoto() {
    if (retryFile) void onFile(retryFile, true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending || scanning) return;
    setPending(true);
    setError(null);
    const payload: ShipmentLogInput = {
      date,
      recipientName,
      destination,
      courier,
      trackingNumber,
      webtrackCode,
      type,
      codAmount: type === "cod" ? Number(codAmount) : 0,
      shippingCost: Math.round(Number(shippingCost)),
      deliveryStatus,
    };
    try {
      const res =
        mode === "create"
          ? await createShipmentLog(payload)
          : logId
            ? await updateShipmentLog(logId, payload)
            : { error: "Missing id" };
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      if (activeSlip) markSlipSaved(activeSlip.thumbnail);
      else router.replace("/shipment-log");
    } catch {
      setError("Could not save the parcel. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={`ship-log sl-entry ${shipmentLogFonts}`}>
      {mode === "create" ? (
        <header className="sl-top sl-entry-top">
          <Link href="/shipment-log" className="sl-back-link" aria-label="Back to shipment log"><ArrowLeft size={19} /></Link>
          <div>
            <h1>Add parcel</h1>
            {hasBatch ? <p>{savedSlips} saved · {batch.length - savedSlips} to review</p> : null}
          </div>
        </header>
      ) : null}
      <ReceiptCameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void onFile(file, true)}
      />
      {receiptOpen && displayedPreview ? <ReceiptImageViewer src={displayedPreview} onClose={closeReceipt} /> : null}
      <form onSubmit={submit} className={hasBatch ? "sl-entry-form sl-entry-form-batch" : "sl-entry-form"}>
        <section className="sl-form-panel sl-scan-panel" aria-labelledby="sl-scan-title">
          <div className="sl-section-heading">
            <span className="sl-section-icon"><ScanLine size={20} aria-hidden="true" /></span>
            <div>
              <h2 id="sl-scan-title">Start with a receipt</h2>
              {mode === "create" ? <p>Upload up to {RECEIPT_BATCH_LIMIT} receipts at a time.</p> : null}
            </div>
          </div>
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            multiple={mode === "create"}
            className="hidden"
            onChange={(e) => selectPhotos(e.currentTarget)}
          />
          <div className="sl-scan-actions">
            <SecondaryButton
              type="button"
              onClick={() => setCameraOpen(true)}
              disabled={scanning || pending || hasBatch}
            >
              <span className="inline-flex items-center gap-2">
                <Camera size={18} /> Take photo
              </span>
            </SecondaryButton>
            <SecondaryButton
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="sl-photo-action"
              disabled={scanning || pending || hasBatch}
            >
              <span className="inline-flex items-center gap-2">
                <ImagePlus size={18} /> {mode === "create" ? "Upload" : "Upload photo"}
              </span>
            </SecondaryButton>
          </div>
          {mode === "create" && !displayedPreview && !hasBatch ? <a className="sl-add-manually" href="#sl-recipient">Add manually</a> : null}
        </section>

        {hasBatch ? (
          <section className="sl-receipt-queue" aria-label="Receipt queue">
            <p className="sl-queue-summary" role="status">
              <strong>{batch.length} {batch.length === 1 ? "receipt" : "receipts"}</strong>
              <span>{batch.filter((slip) => slip.status === "review" && isReady(slip)).length} ready</span>
              <span>{batch.filter((slip) => slip.status === "scanning").length} scanning</span>
              {waitingSlips ? <span>{waitingSlips} up next</span> : null}
              <span>{batch.filter((slip) => slip.status === "review" && !isReady(slip)).length} need details</span>
            </p>
            <ol className="sl-queue-list" ref={queueRef} tabIndex={0} aria-label="Scroll to see all receipts">
              {batch.map((slip, index) => {
                const { file, thumbnail, parsed, seconds } = slip;
                const current = index === slipIndex;
                const status = {
                  saved: "Saved",
                  review: isReady(slip) ? "Ready" : "Needs details",
                  scanning: "Scanning",
                  waiting: "Up next",
                }[slip.status];
                const name = slip.savedName || parsed?.recipientName || file.name;
                return (
                  <li key={thumbnail} className="sl-queue-item" aria-current={current ? "step" : undefined}>
                    <div className="sl-queue-controls">
                      <span className="sl-queue-thumb">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={thumbnail} alt="" />
                        <span>{index + 1}</span>
                      </span>
                      <span className="sl-queue-copy">
                        <strong title={name}>{name}</strong>
                        <small>{slip.status === "review" && parsed?.courier ? `${parsed.courier} · ` : ""}{status}</small>
                      </span>
                      {slip.status !== "saved" ? (
                        <button className="sl-queue-remove" type="button" aria-label={`Remove receipt ${index + 1}`}
                          data-thumbnail={thumbnail} disabled={pending} onClick={removeQueuedSlip}>
                          <X size={16} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                    {seconds ? <p className="sl-queue-time">Scanned in {seconds}s</p> : null}
                    {slip.status === "review" && slip.error ? (
                      <button className="sl-queue-retry" type="button" data-thumbnail={thumbnail} onClick={retryBatchSlip} disabled={pending}>
                        <RotateCw size={15} aria-hidden="true" /> Retry scan
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}

        {displayedPreview ? (
          <section className="sl-form-panel" aria-labelledby="sl-receipt-title">
            <div className="sl-receipt-heading">
              <h2 id="sl-receipt-title">Receipt</h2>
              <button type="button" onClick={openReceipt}><Eye size={16} aria-hidden="true" /> View receipt</button>
            </div>
            {scanning ? (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-teal-50 px-3 py-2">
                <p role="status" className="flex items-center gap-2 text-sm font-medium text-teal-900">
                  <LoaderCircle size={17} className="motion-safe:animate-spin" aria-hidden="true" />
                  {activeSlip ? "Scanning receipt…" : scanPhase === "preparing" ? "Preparing photo…" : "Reading receipt…"}
                  {!activeSlip ? <span className="tabular-nums text-teal-700">{scanSeconds}s</span> : null}
                </p>
                <button type="button" onClick={cancelCurrentReceipt} className="min-h-11 px-2 text-sm font-semibold text-teal-900">Cancel</button>
              </div>
            ) : scanResult && (!hasBatch || scanCancelled) ? (
              <p role="status" className="mt-3 rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-900">{scanResult}</p>
            ) : null}
            {!hasBatch && !scanning && retryFile && (error || scanCancelled) ? (
              <button type="button" onClick={retryCurrentPhoto} disabled={pending} className="mt-2 min-h-11 text-sm font-semibold text-teal-800 underline underline-offset-4">Retry this photo</button>
            ) : null}
            <button type="button" onClick={openReceipt} aria-label="Open receipt image" className="sl-receipt-preview">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={displayedPreview} alt="Receipt preview" className="max-h-40 w-full rounded-lg object-contain" />
            </button>
            {warnings.length ? (
              <ul className="mt-2 space-y-1 text-sm text-amber-900">
                {warnings.map((w) => (
                  <li key={w}>• {w}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <ErrorText>{error}</ErrorText>

        <section className="sl-form-panel" aria-labelledby="sl-recipient-title">
          <div className="sl-section-heading"><span className="sl-section-icon"><Package size={20} /></span><div><h2 id="sl-recipient-title">Parcel details</h2></div></div>
          <div className="sl-form-grid">
            <label className="sl-wide"><span>Recipient <small>Required</small></span><input id="sl-recipient" className={fieldClass} value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Customer name" autoComplete="name" required /></label>
            <label><span>Destination city</span><input className={fieldClass} value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Destination city" autoComplete="address-level2" /></label>
            <label><span>Dispatch date</span><DateField value={date} onChange={setDate} label="Dispatch date" /></label>
          </div>
        </section>

        <section className="sl-form-panel" aria-labelledby="sl-courier-title" style={{ "--courier-color": courierBrandColor(courier) } as CSSProperties}>
          <div className="sl-section-heading"><span className="sl-section-icon"><Truck size={20} /></span><div><h2 id="sl-courier-title">Courier & tracking</h2></div></div>
          <fieldset className="sl-courier-picker"><legend>Courier</legend><div>
            {COURIERS.map((c) => <button type="button" key={c} aria-pressed={courier === c} onClick={() => setCourier(c)} style={{ "--courier-color": courierBrandColor(c) } as CSSProperties}><span aria-hidden="true" />{c}</button>)}
          </div></fieldset>
          <div className="sl-form-grid">
            <label className={courier === "Daewoo" ? "" : "sl-wide"}><span>Tracking / CN number <small>Required</small></span><input className={fieldClass} value={trackingNumber} onChange={(e) => { ++duplicateCheck.current; setTrackingNumber(e.target.value); setDupHint(null); }} onBlur={() => void checkDuplicate(trackingNumber)} placeholder="Consignment number" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required={!carryover} /></label>
            {courier === "Daewoo" ? <label><span>WT code <small>4 digits</small></span><input className={fieldClass} value={webtrackCode} onChange={(e) => setWebtrackCode(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Handwritten on the slip" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required={!carryover} /></label> : null}
          </div>
          {dupHint ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-950">{dupHint}</p>
          ) : null}
        </section>

        <section className="sl-form-panel" aria-labelledby="sl-payment-title">
          <div className="sl-section-heading"><span className="sl-section-icon"><Wallet size={20} /></span><div><h2 id="sl-payment-title">Payment & delivery</h2></div></div>
          <div className="sl-form-grid">
            <label><span>Parcel type</span><select className={fieldClass} value={type} onChange={(e) => setType(e.target.value as "cod" | "non_cod")}><option value="cod">COD</option><option value="non_cod">Non-COD</option></select></label>
            {type === "cod" ? <label><span>COD amount (PKR)</span><input type="number" min={0} step={1} inputMode="decimal" className={fieldClass} value={codAmount} onChange={(e) => setCodAmount(e.target.value)} /></label> : null}
            <label><span>Shipment charges (PKR)</span><input type="number" min={0} step="any" inputMode="decimal" className={fieldClass} value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} onBlur={() => setShippingCost(String(Math.round(Number(shippingCost) || 0)))} /></label>
            <label><span>Delivery status</span><select className={fieldClass} value={deliveryStatus} onChange={(e) => setDeliveryStatus(e.target.value)}>{carryover ? <option value="unknown">Delivery details unavailable</option> : null}{LOG_CARD_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          </div>
        </section>

        <div className="sl-form-footer">
        <PrimaryButton type="submit" disabled={pending || scanning}>
          {pending ? "Saving…" : slipsLeft ? "Save & next" : mode === "create" ? "Save to log" : "Save changes"}
        </PrimaryButton>
        <SecondaryButton type="button" disabled={pending} onClick={() => {
          if (activeSlip) removeBatchSlip(activeSlip.thumbnail);
          else { cancelScan(); router.replace("/shipment-log"); }
        }}>
          {activeSlip ? "Skip slip" : "Cancel"}
        </SecondaryButton>
        </div>
      </form>
    </div>
  );
}
