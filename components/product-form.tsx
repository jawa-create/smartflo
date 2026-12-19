"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveProduct } from "@/actions/products";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";
import { addDays, toInputDate } from "@/lib/dates";
import { DEFAULT_OWNER_SOURCES } from "@/lib/product-sources";

export function ProductForm({
  product,
  existingSources = [],
}: {
  product?: {
    id: string;
    name: string;
    unit: string;
    salePrice: number;
    defaultCost: number;
    minStock: number;
    ownerSource?: string;
  };
  existingSources?: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const sources = [...new Set([...DEFAULT_OWNER_SOURCES, ...existingSources])];
  const initial = product?.ownerSource || "Company";
  const [source, setSource] = useState(sources.includes(initial) ? initial : "custom");
  const [custom, setCustom] = useState(sources.includes(initial) ? "" : initial);

  return (
    <form
      className="space-y-3"
      action={(fd) => {
        start(async () => {
          const ownerSource = source === "custom" ? custom : source;
          fd.set("ownerSource", ownerSource);
          const res = await saveProduct(fd);
          if (res.error) {
            setError(res.error);
            return;
          }
          router.replace("/stock");
        });
      }}
    >
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <div>
        <Label>Name</Label>
        <input className={fieldClass} name="name" required defaultValue={product?.name} />
      </div>
      <div>
        <Label>Product owner</Label>
        <select
          className={fieldClass}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          {sources.map((s) => (
            <option key={s} value={s}>
              {s === "Company" ? "Company (Smartflo)" : s}
            </option>
          ))}
          <option value="custom">Add another source…</option>
        </select>
        {source === "custom" ? (
          <input
            className={`${fieldClass} mt-2`}
            placeholder="Source name"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            required
          />
        ) : null}
      </div>
      <div>
        <Label>Sale price</Label>
        <input
          className={fieldClass}
          name="salePrice"
          type="number"
          step="0.01"
          required
          defaultValue={product?.salePrice}
        />
      </div>
      <div>
        <Label>Default cost (owner)</Label>
        <input
          className={fieldClass}
          name="defaultCost"
          type="number"
          step="0.01"
          defaultValue={product?.defaultCost ?? 0}
        />
      </div>
      <div>
        <Label>Low stock level</Label>
        <input
          className={fieldClass}
          name="minStock"
          type="number"
          defaultValue={product?.minStock ?? 0}
        />
      </div>
      {!product ? (
        <div className="space-y-3 rounded-2xl bg-emerald-50/80 p-3 ring-1 ring-emerald-900/10">
          <p className="font-semibold text-emerald-950">Opening stock</p>
          <div>
            <Label>Qty</Label>
            <input className={fieldClass} name="openingQty" type="number" step="0.01" min="0" />
          </div>
          <div>
            <Label>Expiry date</Label>
            <input
              className={fieldClass}
              name="expiryDate"
              type="date"
              defaultValue={toInputDate(addDays(new Date(), 365))}
            />
          </div>
        </div>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending}>{pending ? "Saving…" : "Save product"}</PrimaryButton>
    </form>
  );
}
