"use client";

import { useActionState } from "react";
import { loginAction } from "@/actions/auth";
import { ErrorText, fieldClass, Label, PrimaryButton } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <form action={action} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-emerald-900/5">
      <input type="hidden" name="next" value={next} />
      <div>
        <Label htmlFor="login-email">Email</Label>
        <input className={fieldClass} id="login-email" name="email" type="email" autoComplete="username" required />
      </div>
      <div>
        <Label htmlFor="login-password">Password</Label>
        <input className={fieldClass} id="login-password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <ErrorText>{state?.error}</ErrorText>
      <PrimaryButton disabled={pending}>{pending ? "Signing in…" : "Sign in"}</PrimaryButton>
    </form>
  );
}
