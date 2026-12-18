"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type BrowserInstallEvent = Event & { prompt(): Promise<unknown> };
const dismissedKey = "smartflo-install-dismissed";

export function InstallAppPrompt() {
  const [installEvent, setInstallEvent] = useState<BrowserInstallEvent | null>(null);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    let dismissed = false;
    try { dismissed = sessionStorage.getItem(dismissedKey) === "1"; } catch {}
    if (dismissed) return;

    const onAvailable = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BrowserInstallEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onAvailable);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onAvailable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!installEvent) return null;

  function dismiss() {
    setInstallEvent(null);
    try { sessionStorage.setItem(dismissedKey, "1"); } catch {}
  }

  async function install() {
    const event = installEvent;
    dismiss();
    try { await event?.prompt(); } catch {}
  }

  return (
    <aside aria-label="Install SmartFlo"
      className="fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-2xl border border-blue-100 bg-white p-3 text-teal-900 shadow-xl">
      <Download className="size-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 font-semibold">Install SmartFlo</p>
      <button type="button" onClick={() => void install()} className="min-h-11 rounded-xl bg-brand px-3 text-sm font-semibold text-white">
        Download app
      </button>
      <button type="button" aria-label="Dismiss install prompt" onClick={dismiss} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-slate-100">
        <X className="size-5" aria-hidden="true" />
      </button>
    </aside>
  );
}
