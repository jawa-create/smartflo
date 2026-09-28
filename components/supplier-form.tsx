"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSupplier } from "@/actions/suppliers";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";

export function SupplierForm({
  supplier,
}: {
  supplier?: { id: string; name: string; phone: string; notes: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      action={(fd) => {
        start(async () => {
          const res = await saveSupplier(fd);
          if (res.error) {
            setError(res.error);
            return;
          }
          router.replace("/suppliers");
        });
      }}
    >
      {supplier ? <input type="hidden" name="id" value={supplier.id} /> : null}
      <div>
        <Label>Name</Label>
        <input className={fieldClass} name="name" required defaultValue={supplier?.name} />
      </div>
      <div>
        <Label>Phone</Label>
        <input className={fieldClass} name="phone" defaultValue={supplier?.phone} />
      </div>
      <div>
        <Label>Notes</Label>
        <input className={fieldClass} name="notes" defaultValue={supplier?.notes} />
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton disabled={pending}>{pending ? "Saving…" : "Save supplier"}</PrimaryButton>
    </form>
  );
}
