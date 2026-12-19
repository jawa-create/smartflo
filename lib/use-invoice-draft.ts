"use client";

import { useEffect, useCallback, useRef } from "react";

const STORAGE_KEY = "smartflo_invoice_draft";

/** Serialisable subset of the invoice form state we want to persist. */
export type InvoiceDraft = {
  customer: {
    id: string;
    name: string;
    address?: string;
    balance: number;
    walkIn: boolean;
    code?: string;
    lastInvoiceDate?: string | null;
    lastInvoiceNumber?: number | null;
  } | null;
  lines: {
    product: {
      id: string;
      name: string;
      unit: string;
      salePrice: number;
      defaultCost: number;
      qty: number;
      nearestExpiry: string | null;
    };
    qty: number | "";
    freeQty: number;
    unitPrice: number;
  }[];
  discount: number;
  payMode: "paid" | "partial" | "credit";
  payAmount: number;
  deliveryCharge: number;
  invoiceDate: string;
  orderSource: string;
  parcelMode: "none" | "cod";
  courier: string;
  codAmount: number;
};

/** Load a saved draft from sessionStorage (returns null if nothing saved). */
export function loadDraft(): InvoiceDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as InvoiceDraft;
  } catch {
    return null;
  }
}

/** Clear the saved draft (call after successful save). */
export function clearDraft() {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Hook that auto-saves the current draft to sessionStorage on every change.
 * Uses a debounced write (300ms) to avoid hammering storage on rapid typing.
 */
export function useAutoSaveDraft(draft: InvoiceDraft) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const persist = useCallback((d: InvoiceDraft) => {
    // Only save if there's something worth saving
    if (!d.customer && d.lines.length === 0) {
      clearDraft();
      return;
    }
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
      /* storage full or unavailable */
    }
  }, []);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => persist(draft), 300);
    return () => clearTimeout(timer.current);
  }, [draft, persist]);
}
