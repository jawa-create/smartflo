"use client";

import { useCallback, useEffect, useRef } from "react";

const OVERLAY_KEY = "smartfloOverlay";
let sequence = 0;

type OverlayEntry = { marker: string; dismiss: () => void };
const overlays: OverlayEntry[] = [];
let listening = false;

function onPopState() {
  // Only the newest overlay owns the entry that was just popped.
  overlays.pop()?.dismiss();
}

function listen() {
  if (listening) return;
  window.addEventListener("popstate", onPopState);
  listening = true;
}

/**
 * While `active`, add one same-page history entry so Android/browser Back
 * closes the overlay instead of leaving the page. Call the returned function
 * from every in-app close button so the entry is consumed too.
 */
export function useBackDismiss(active: boolean, onDismiss: () => void) {
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);
  const entry = useRef<OverlayEntry | null>(null);

  useEffect(() => {
    if (!active) return;
    const marker = `smartflo-overlay-${++sequence}`;
    const current: OverlayEntry = { marker, dismiss: () => dismiss.current() };
    entry.current = current;
    window.history.pushState(
      { ...(window.history.state ?? {}), [OVERLAY_KEY]: marker },
      "",
      window.location.href,
    );
    overlays.push(current);
    listen();
    return () => {
      const index = overlays.indexOf(current);
      if (index >= 0) overlays.splice(index, 1);
      entry.current = null;
    };
  }, [active]);

  return useCallback(() => {
    const current = entry.current;
    if (!current) return;
    if (window.history.state?.[OVERLAY_KEY] === current.marker) {
      window.history.back();
    } else {
      const index = overlays.indexOf(current);
      if (index >= 0) overlays.splice(index, 1);
      entry.current = null;
      dismiss.current();
    }
  }, []);
}
