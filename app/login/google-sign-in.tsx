"use client";

import Script from "next/script";
import { useRef, useState, useTransition } from "react";
import { beginGoogleLogin, googleLogin } from "@/actions/auth";

type GoogleButton = {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(container: HTMLElement, options: { theme: string; size: string; text: string }): void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleButton } };
  }
}

export function GoogleSignIn({ clientId, next }: { clientId: string; next: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function unavailable() {
    setMessage("Google sign-in is unavailable. You can still use your password.");
  }

  async function showButton() {
    const google = window.google?.accounts.id;
    if (!google) return unavailable();
    const nonce = await beginGoogleLogin().catch(() => null);
    if (!nonce) return unavailable();
    if (!container.current) return;
    google.initialize({
      client_id: clientId,
      nonce,
      callback: ({ credential }) => {
        startTransition(async () => {
          setMessage("");
          const result = await googleLogin(credential, next);
          if (result?.error) {
            setMessage(result.error);
            await showButton();
          }
        });
      },
    });
    container.current.replaceChildren();
    google.renderButton(container.current, { theme: "outline", size: "large", text: "signin_with" });
  }

  return (
    <div className="mt-5 text-center text-sm text-[var(--muted)]">
      <Script src="https://accounts.google.com/gsi/client" onReady={() => { void showButton(); }} onError={unavailable} />
      <div ref={container} className="flex justify-center" inert={pending} />
      <p role="status" className="mt-2">{pending ? "Signing in…" : message}</p>
    </div>
  );
}
