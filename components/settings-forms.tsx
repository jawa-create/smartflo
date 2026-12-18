"use client";

import { useTransition } from "react";
import { createUser, saveShopSettings, setUserActive } from "@/actions/settings";
import { Label, PrimaryButton, fieldClass } from "@/components/ui";

export function SettingsForms({
  shop,
  users,
}: {
  shop: { name: string; phone: string; address: string; expiryWarningDays: number };
  users: { id: string; name: string; email: string; role: string; active: boolean }[];
}) {
  const [pending, start] = useTransition();

  return (
    <div className="space-y-8">
      <form
        action={(fd) => {
          start(async () => {
            await saveShopSettings(fd);
          });
        }}
        className="space-y-3"
      >
        <h2 className="font-semibold">Shop</h2>
        <div>
          <Label>Business name</Label>
          <input className={fieldClass} name="name" defaultValue={shop.name} />
        </div>
        <div>
          <Label>Phone</Label>
          <input className={fieldClass} name="phone" defaultValue={shop.phone} />
        </div>
        <div>
          <Label>Address</Label>
          <input className={fieldClass} name="address" defaultValue={shop.address} />
        </div>
        <div>
          <Label>Expiry warning (days)</Label>
          <input
            className={fieldClass}
            name="expiryWarningDays"
            type="number"
            defaultValue={shop.expiryWarningDays}
          />
        </div>
        <PrimaryButton disabled={pending}>Save shop</PrimaryButton>
      </form>

      <div>
        <h2 className="mb-2 font-semibold">Users</h2>
        <ul className="mb-4 space-y-2 text-sm">
          {users.map((u) => (
            <li key={u.id} className="flex items-center justify-between rounded-xl bg-emerald-50/80 p-3">
              <span>
                {u.name} · {u.email}
                <span className="block text-emerald-900/55">
                  {u.role} {u.active ? "" : "(inactive)"}
                </span>
              </span>
              <button
                className="text-sm font-semibold text-teal-900"
                onClick={() =>
                  start(async () => {
                    await setUserActive(u.id, !u.active);
                  })
                }
              >
                {u.active ? "Disable" : "Enable"}
              </button>
            </li>
          ))}
        </ul>
        <form
          action={(fd) => {
            start(async () => {
              await createUser(fd);
            });
          }}
          className="space-y-3"
        >
          <h3 className="font-medium">Add user</h3>
          <input className={fieldClass} name="name" placeholder="Name" required />
          <input className={fieldClass} name="email" type="email" placeholder="Email" required />
          <input className={fieldClass} name="password" type="password" minLength={12} placeholder="Password (12+ characters)" required />
          <select className={fieldClass} name="role" defaultValue="staff">
            <option value="staff">Staff</option>
            <option value="owner">Owner</option>
          </select>
          <PrimaryButton disabled={pending}>Add user</PrimaryButton>
        </form>
      </div>
    </div>
  );
}
