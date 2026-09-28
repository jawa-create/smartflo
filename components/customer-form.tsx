"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveCustomer } from "@/actions/customers";
import { customerLifecycleAt, type CustomerLifecycle } from "@/lib/customers";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";
import { CityInput } from "@/components/city-input";

export function CustomerForm({
  customer,
}: {
  customer?: {
    id: string;
    name: string;
    phone?: string;
    address: string;
    openingBalance: number;
    newUntil?: Date | string | null;
  };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const defaultSegment: CustomerLifecycle = customer
    ? customerLifecycleAt({ newUntil: customer.newUntil ?? null })
    : "old";
  const [segment, setSegment] = useState<CustomerLifecycle>(defaultSegment);

  return (
    <form
      className="space-y-3"
      action={(fd) => {
        start(async () => {
          const res = await saveCustomer(fd);
          if (res.error) {
            setError(res.error);
            return;
          }
          router.replace("/customers");
        });
      }}
    >
      {customer ? <input type="hidden" name="id" value={customer.id} /> : null}
      <div>
        <Label>Name</Label>
        <input className={fieldClass} name="name" required defaultValue={customer?.name} />
      </div>
      <div>
        <Label>City</Label>
        <CityInput name="address" defaultValue={customer?.address ?? ""} placeholder="Start typing city" />
      </div>
      <div>
        <Label>Phone (optional)</Label>
        <input
          className={fieldClass}
          name="phone"
          placeholder="Helps tell same names apart"
          defaultValue={customer?.phone}
        />
      </div>
      <div>
        <Label>Customer type</Label>
        <input type="hidden" name="segment" value={segment} />
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSegment("old")}
            className={`rounded-xl py-3 text-sm font-semibold ${
              segment === "old"
                ? "bg-teal-700 text-white"
                : "bg-white ring-1 ring-emerald-900/10 text-teal-900"
            }`}
          >
            Old customer
          </button>
          <button
            type="button"
            onClick={() => setSegment("new")}
            className={`rounded-xl py-3 text-sm font-semibold ${
              segment === "new"
                ? "bg-teal-700 text-white"
                : "bg-white ring-1 ring-emerald-900/10 text-teal-900"
            }`}
          >
            New customer
          </button>
        </div>
        <p className="mt-1.5 text-xs text-emerald-900/55">
          New stays new for 2 months, then becomes old automatically. Default is old.
        </p>
      </div>
      <div>
        <Label>Opening balance (before September)</Label>
        <input
          className={fieldClass}
          name="openingBalance"
          type="number"
          step="0.01"
          defaultValue={customer?.openingBalance ?? 0}
        />
        <p className="mt-1 text-xs text-emerald-900/55">
          Money they already owed before you started recording invoices here. Overall payments clear
          this first.
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending}>{pending ? "Saving…" : "Save customer"}</PrimaryButton>
    </form>
  );
}
