"use client";

import Image from "next/image";
import { type CSSProperties, useEffect, useState } from "react";
import "./launch-splash.css";
import motion from "@/lib/launch-motion.json";

export function LaunchSplash() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (!visible) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timeout = window.setTimeout(() => setVisible(false), reduced ? 200 : motion.revealMs + motion.holdMs + motion.fadeMs + 300);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setVisible(false); };
    const background = () => { if (document.hidden) setVisible(false); };
    window.addEventListener("keydown", escape);
    document.addEventListener("visibilitychange", background);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("keydown", escape);
      document.removeEventListener("visibilitychange", background);
    };
  }, [visible]);

  if (!visible) return null;
  return (
    <div
      className="launch-splash"
      role="status"
      aria-label="Opening Smartflo"
      style={{ "--launch-exit-delay": `${motion.revealMs + motion.holdMs}ms`, "--launch-exit-duration": `${motion.fadeMs}ms` } as CSSProperties}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === "smartflo-launch-away") setVisible(false);
      }}
    >
      <div className="launch-splash__content">
        <div className="launch-splash__brand">
          {motion.segments.map((segment, index) => <span key={index} className="launch-splash__piece" aria-hidden="true" style={{ clipPath: `inset(0 ${(1 - segment.to) * 100}% 0 ${segment.from * 100}%)` }}>
            <span className={`launch-splash__ribbon${segment.fromBottom ? " launch-splash__ribbon--bottom" : ""}`} style={{ animationDelay: `${segment.delayMs}ms`, animationDuration: `${motion.letterMs}ms` }}>
              <Image src="/brand/launch/smartflo-logo-hd.webp" alt="" width={2132} height={738} unoptimized loading="eager" fetchPriority="high" draggable={false} />
            </span>
          </span>)}
        </div>
      </div>
      <button type="button" className="launch-splash__dismiss" onClick={() => setVisible(false)} aria-label="Skip animation and open Smartflo" />
    </div>
  );
}
