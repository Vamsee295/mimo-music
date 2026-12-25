"use client";
// A picture you can change: tap the camera on its corner, choose a photo from the gallery, and that's it.
import { useState, type ReactNode } from "react";
import { squarePicture } from "@/lib/picture";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

export function PhotoPick({ label, size, onPick, className = "", children }: { label: string; size: number; onPick: (url: string) => void; className?: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      onPick(await squarePicture(file, size));
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className={`relative ${className}`}>
      {children}
      <label className={`absolute bottom-0 right-0 grid size-11 cursor-pointer place-items-center rounded-full bg-white text-black shadow-[0_4px_16px_rgb(0_0_0/0.35)] transition active:scale-90 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink ${busy ? "animate-pulse" : ""}`}>
        <Icon name="camera" className="size-[22px]" />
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
