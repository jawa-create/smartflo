"use client";

import type { jsPDF } from "jspdf";

function isMobilePdfWeak() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod|Android/i.test(ua);
}

/**
 * Full-screen PDF viewer. Desktop uses iframe; mobile Safari/Chrome often
 * blank iframes for blob PDFs — so we show Open / Share / Download instead.
 */
export function openPdfViewer(doc: jsPDF, title = "Document") {
  if (typeof document === "undefined") return;

  document.getElementById("smartflo-pdf-overlay")?.remove();

  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const file = new File([blob], `${title.replace(/[\\/:*?"<>|]+/g, "-")}.pdf`, {
    type: "application/pdf",
  });

  const root = document.createElement("div");
  root.id = "smartflo-pdf-overlay";
  root.setAttribute(
    "style",
    "position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;background:#e2e8f0;width:100%;height:100%;height:100dvh;",
  );

  const bar = document.createElement("div");
  bar.setAttribute(
    "style",
    "flex-shrink:0;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 16px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.08);",
  );

  const back = document.createElement("button");
  back.type = "button";
  back.textContent = "← Back";
  back.setAttribute(
    "style",
    "border-radius:12px;background:#ecfdf5;padding:8px 16px;font-size:14px;font-weight:600;color:#153e54;border:1px solid rgba(6,78,59,.12);cursor:pointer;",
  );

  const label = document.createElement("p");
  label.textContent = title;
  label.setAttribute(
    "style",
    "margin:0;flex:1;min-width:120px;font-size:14px;font-weight:500;color:#022c22;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;",
  );

  function btnStyle(primary: boolean) {
    return primary
      ? "border-radius:12px;background:#1f4d66;padding:8px 14px;font-size:13px;font-weight:600;color:#fff;border:0;cursor:pointer;"
      : "border-radius:12px;background:#fff;padding:8px 14px;font-size:13px;font-weight:600;color:#153e54;border:1px solid rgba(6,78,59,.12);cursor:pointer;";
  }

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.textContent = "Open";
  openBtn.setAttribute("style", btnStyle(true));
  openBtn.onclick = () => {
    const w = window.open(url, "_blank");
    if (!w) {
      // popup blocked — navigate
      window.location.href = url;
    }
  };

  const shareBtn = document.createElement("button");
  shareBtn.type = "button";
  shareBtn.textContent = "Share";
  shareBtn.setAttribute("style", btnStyle(false));
  shareBtn.onclick = async () => {
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
        return;
      }
    } catch {
      /* ignore */
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  };

  const dlBtn = document.createElement("button");
  dlBtn.type = "button";
  dlBtn.textContent = "Download";
  dlBtn.setAttribute("style", btnStyle(false));
  dlBtn.onclick = () => {
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  };

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    URL.revokeObjectURL(url);
    root.remove();
    window.removeEventListener("popstate", onPop);
  }
  function onPop() {
    close();
  }
  back.onclick = () => window.history.back();
  window.addEventListener("popstate", onPop);
  window.history.pushState({ smartfloPdfView: true }, "");

  bar.append(back, label, openBtn, shareBtn, dlBtn);
  root.appendChild(bar);

  if (isMobilePdfWeak()) {
    const panel = document.createElement("div");
    panel.setAttribute(
      "style",
      "flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;",
    );
    const msg = document.createElement("p");
    msg.textContent = "Open or download.";
    msg.setAttribute("style", "margin:0;max-width:320px;font-size:15px;line-height:1.45;color:#153e54;");
    panel.append(msg, openBtn.cloneNode(true) as HTMLButtonElement);
    const open2 = panel.querySelector("button");
    if (open2) {
      open2.setAttribute("style", btnStyle(true));
      (open2 as HTMLButtonElement).onclick = () => openBtn.click();
    }
    root.appendChild(panel);
  } else {
    const frame = document.createElement("iframe");
    frame.title = title;
    frame.src = url;
    frame.setAttribute(
      "style",
      "flex:1 1 auto;width:100%;border:0;background:#fff;min-height:0;height:100%;",
    );
    root.appendChild(frame);
  }

  document.body.appendChild(root);
}
