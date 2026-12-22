"use client";
// Explore's tiles: a photo in the tile's own colour. Blending 20 photos live (CSS mix-blend-mode) took a phone up to 100 ms
// for a single frame, so each tile is painted once onto a small picture and that plain picture is shown.
import { useEffect, useState } from "react";
import type { RGB } from "./artColor";

const W = 376, H = 218; // the tile at 2×
const made = new Map<string, string>(); // for as long as the app is open

function paint(img: HTMLImageElement, color: RGB): Promise<string> {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true })!; // stays off the graphics chip, which is busy with the page
  const rgb = color.join(" ");
  ctx.fillStyle = `rgb(${rgb})`;
  ctx.fillRect(0, 0, W, H);
  // the photo covers the right 72%, showing the upper part (faces)
  const x = W * 0.28, w = W - x;
  const k = Math.max(w / img.width, H / img.height);
  const [sw, sh] = [w / k, H / k];
  ctx.globalCompositeOperation = "luminosity";
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.22, sw, sh, x, 0, w, H);
  ctx.globalCompositeOperation = "source-over";
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.28, `rgb(${rgb})`);
  g.addColorStop(0.66, `rgb(${rgb} / 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(URL.createObjectURL(b)) : reject(new Error("no picture"))), "image/webp", 0.85));
}

/** The finished tile picture, or undefined while it's being made (or if the photo can't be read: the plain colour stays). */
export function useTinted(photo: string | undefined, color: RGB) {
  const key = photo && `${photo}|${color}`;
  const [, ready] = useState("");
  useEffect(() => {
    if (!photo || !key || made.has(key)) return;
    let live = true;
    const img = new Image();
    img.crossOrigin = "anonymous"; // else the canvas can't be read back
    img.onload = () =>
      paint(img, color).then(
        (url) => {
          made.set(key, url);
          if (live) ready(key);
        },
        () => {},
      );
    img.src = photo;
    return () => {
      live = false;
    };
    // `key` stands for photo + color (a new array every render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key ? made.get(key) : undefined;
}
