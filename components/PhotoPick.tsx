"use client";
// A picture you can change: tap the camera on its corner (or anywhere on it: `whole`), choose a photo from the
// gallery, then the part of it to show (CropPhoto).
import { useState, type ReactNode } from "react";
import { cropPhoto } from "./CropPhoto";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

export function PhotoPick({ label, size, onPick, whole = false, className = "", children }: { label: string; size: number; onPick: (url: string) => void; whole?: boolean; className?: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await cropPhoto(file, size, whole); // `whole` pictures are round
      if (url) onPick(url);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  };
  const badge = "absolute bottom-0 right-0 grid size-11 place-items-center rounded-full bg-white text-black shadow-[0_4px_16px_rgb(0_0_0/0.35)]";
  const focus = "cursor-pointer transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink";
  const camera = <Icon name="camera" className="size-[22px]" />;
  return (
    <div className={`relative ${whole ? "transition-transform duration-150 has-[label:active]:scale-95" : ""} ${className}`}>
      {children}
      <label className={`${whole ? "absolute inset-0 rounded-full" : `${badge} active:scale-90`} ${focus} ${busy ? "animate-pulse" : ""}`}>
        {whole ? <span className={badge}>{camera}</span> : camera}
        <span className="sr-only">{label}</span>
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = ""; // choosing the same photo again still counts
          }}
        />
      </label>
    </div>
  );
}
