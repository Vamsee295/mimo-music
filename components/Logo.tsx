"use client";
// Mimo's logo: a thick rounded frame with five flowing waves. Drawn in currentColor. Shapes: lib/logo.ts.
import type { CSSProperties } from "react";
import { FRAME, WAVES } from "@/lib/logo";

/** `live` (music playing): the waves ripple, so the logo itself shows that something is playing. */
export function LogoMark({ className = "", live = false }: { className?: string; live?: boolean }) {
  return (
    <svg viewBox="0 0 512 512" fill="currentColor" className={`${live ? "logo-live" : ""} ${className}`} aria-hidden>
      <path d={FRAME} fillRule="evenodd" />
      {/* the outline keeps the thin ends visible at small sizes */}
      <g stroke="currentColor" strokeWidth={5} strokeLinejoin="round">
        {WAVES.map((d, i) => <path key={i} d={d} className="logo-wave" style={{ "--i": i } as CSSProperties} />)}
      </g>
    </svg>
  );
}
