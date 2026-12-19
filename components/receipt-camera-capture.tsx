"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PrimaryButton, SecondaryButton } from "@/components/ui";
import { RECEIPT_MAX_EDGE, RECEIPT_JPEG_QUALITY } from "@/lib/compress-image";
import { useBackDismiss } from "@/lib/use-back-dismiss";

/** In-app camera — does not write a photo to the phone gallery. */
export function ReceiptCameraCapture({
  open,
  onClose,
  onCapture,
}: {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  return open ? <ReceiptCameraView onClose={onClose} onCapture={onCapture} /> : null;
}

function ReceiptCameraView({ onClose, onCapture }: {
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const activeRef = useRef(false);
  const requestClose = useBackDismiss(true, onClose);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    activeRef.current = true;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          if (!cancelled) setReady(true);
        }
      } catch {
        setError("Camera permission denied — use Upload from gallery instead.");
      }
    })();

    return () => {
      cancelled = true;
      activeRef.current = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  function snap() {
    const video = videoRef.current;
    if (!video || !ready || capturing) return;
    const w = video.videoWidth || 960;
    const h = video.videoHeight || 720;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, RECEIPT_MAX_EDGE / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    setCapturing(true);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    // Release the camera immediately; JPEG encoding no longer competes with preview frames.
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    canvas.toBlob(
      (blob) => {
        if (!activeRef.current) return;
        if (!blob) {
          setCapturing(false);
          setError("Could not capture the photo. Close the camera and try again.");
          return;
        }
        const file = new File([blob], `receipt-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        onCapture(file);
        requestClose();
      },
      "image/jpeg",
      RECEIPT_JPEG_QUALITY,
    );
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <p className="font-semibold">Scan receipt</p>
        <button
          type="button"
          onClick={requestClose}
          className="rounded-full bg-white/15 p-2"
          aria-label="Close camera"
        >
          <X size={20} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full object-cover"
        />
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center text-sm text-white">
            {error}
          </div>
        ) : null}
      </div>
      <div className="space-y-2 bg-black px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <PrimaryButton type="button" onClick={snap} disabled={!ready || capturing || !!error}>
          {capturing ? "Preparing photo…" : "Capture"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={requestClose} className="bg-white/10 text-white ring-white/20">
          Cancel
        </SecondaryButton>
      </div>
    </div>
  );
}
