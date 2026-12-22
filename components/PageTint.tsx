"use client";
// Album, playlist and artist pages take their colour from the cover: the whole page (and the fades behind the clock
// and the tab bar) turns a deep shade of it, with a brighter glow at the top.
import { useLayoutEffect } from "react";
import { pageTint, useArtColor } from "@/lib/artColor";
import { useLibrary } from "@/lib/library";

export function PageTint({ art, glow = true }: { art?: string; glow?: boolean }) {
  const dark = useLibrary((s) => s.settings.theme) === "dark";
  const rgb = useArtColor(art);
  const tint = rgb && pageTint(rgb, dark, 26).join(" ");
  const top = rgb && pageTint(rgb, dark, 88).join(" ");
  useLayoutEffect(() => {
    if (!tint) return;
    const html = document.documentElement.style;
    html.setProperty("--page", `rgb(${tint})`);
    // the fade under the clock sits on the glow, not on the page's own shade
    if (glow && top) html.setProperty("--page-top", `color-mix(in srgb, rgb(${top}) ${dark ? 90 : 60}%, rgb(${tint}))`);
    html.setProperty("--card", `color-mix(in srgb, rgb(${tint}) 86%, ${dark ? "#fff" : "#000"})`);
    return () => {
      html.removeProperty("--page");
      html.removeProperty("--page-top");
      html.removeProperty("--card");
    };
  }, [tint, top, glow, dark]);
  if (!glow || !rgb) return null;
  return (
    <div
      aria-hidden
      className="fade-in pointer-events-none fixed inset-x-0 top-0 -z-10 h-[85vh]"
      style={{ background: `linear-gradient(rgb(${top} / ${dark ? 0.9 : 0.6}), transparent)` }}
    />
  );
}
