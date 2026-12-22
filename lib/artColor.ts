"use client";
// Colours taken from a cover: Now Playing's backdrop, the album / playlist / artist page tint, the big cards.
import { useEffect, useState } from "react";

type RGB = [number, number, number];

/** Pure: rgba pixel bytes → the most vivid colour (tested in artColor.check.ts). Weighs saturated,
 *  mid-bright pixels most, so a red poster on a black background gives red, not grey. */
export function vividColor(px: Uint8ClampedArray): RGB | null {
  let r = 0, g = 0, b = 0, w = 0;
  let ar = 0, ag = 0, ab = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; // transparent
    const R = px[i], G = px[i + 1], B = px[i + 2];
    ar += R; ag += G; ab += B; n++;
    const max = Math.max(R, G, B) / 255, min = Math.min(R, G, B) / 255;
    const l = (max + min) / 2;
    const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
    const weight = s * s * (l > 0.12 && l < 0.88 ? 1 : 0.05);
    r += R * weight; g += G * weight; b += B * weight; w += weight;
  }
  if (!n) return null;
  // nearly grey artwork: use its plain average instead of amplifying noise
  return w > n * 0.02 ? [Math.round(r / w), Math.round(g / w), Math.round(b / w)] : [Math.round(ar / n), Math.round(ag / n), Math.round(ab / n)];
}

const luma = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as RGB;

/** Pure: a cover colour → a page background that text stays readable on: a deep shade under white text (dark
 *  theme), a pale one under black text (light). */
export function pageTint(rgb: RGB, dark: boolean, max = 52): RGB {
  const l = luma(rgb);
  if (dark) return l > max ? mix(rgb, [0, 0, 0], 1 - max / l) : rgb;
  return l < 222 ? mix(rgb, [255, 255, 255], (222 - l) / (255 - l)) : rgb;
}

/** Pure, in place: a little more colour, and nothing so bright that white lyrics on top can't be read. */
export function toneMesh(px: Uint8ClampedArray) {
  for (let i = 0; i < px.length; i += 4) {
    const c: RGB = [px[i], px[i + 1], px[i + 2]];
    const l = luma(c);
    const k = l > 92 ? (92 + (l - 92) * 0.18) / l : 1;
    for (let j = 0; j < 3; j++) px[i + j] = (l + (c[j] - l) * 1.2) * k;
  }
}

const colours = new Map<string, RGB>(); // the same cover shows up on many cards and pages

/** Loads the small version of a cover and hands it over once it can be read. */
function readCover(url: string, ready: (img: HTMLImageElement) => void, failed?: () => void) {
  let live = true;
  const img = new Image();
  img.crossOrigin = "anonymous"; // Apple's artwork CDN allows this; without it the canvas can't be read
  img.onerror = () => live && failed?.();
  img.onload = () => {
    if (!live) return;
    try {
      ready(img);
    } catch {
      failed?.(); // image not readable (no CORS): keep the default look
    }
  };
  img.src = url.replace("600x600", "100x100");
  return () => {
    live = false;
  };
}

/** The artwork's colour as [r, g, b], or null while loading / if the image can't be read. */
export function useArtColor(url: string | undefined): RGB | null {
  const [, loaded] = useState("");
  useEffect(() => {
    if (!url || colours.has(url)) return;
    return readCover(url, (img) => {
      const c = document.createElement("canvas");
      c.width = c.height = 24; // a thumbnail is plenty for one colour
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, 24, 24);
      const rgb = vividColor(ctx.getImageData(0, 0, 24, 24).data);
      if (rgb) colours.set(url, rgb);
      loaded(url);
    });
  }, [url]);
  return (url && colours.get(url)) || null;
}

/**
 * Now Playing's backdrop: the cover reduced to a coarse grid of its own colours, then the same grid upside down
 * under it, so the page carries on from the cover's bottom edge instead of starting a new picture. Lower down it is
 * mirrored sideways too, so it doesn't read as a reflection. Far cheaper than blurring the full cover with CSS,
 * which made low-end phones stutter. Returns a small data: URL; keeps the last song's until the new one is ready.
 */
export function useArtMesh(url: string | undefined) {
  const [mesh, setMesh] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    return readCover(
      url,
      (img) => {
        const grid = document.createElement("canvas");
        grid.width = 6;
        grid.height = 12;
        const g = grid.getContext("2d", { willReadFrequently: true })!;
        g.imageSmoothingQuality = "high";
        g.drawImage(img, 0, 0, 6, 6);
        g.setTransform(1, 0, 0, -1, 0, 12);
        g.drawImage(img, 0, 0, 6, 6);
        g.setTransform(-1, 0, 0, -1, 6, 12);
        g.beginPath();
        g.rect(0, 0, 6, 4); // the four rows furthest from the cover
        g.clip();
        g.drawImage(img, 0, 0, 6, 6);
        g.resetTransform();
        const data = g.getImageData(0, 0, 6, 12);
        toneMesh(data.data);
        g.putImageData(data, 0, 0);
        const big = document.createElement("canvas");
        big.width = 48; // smooth upscale here; the browser stretches it to the screen smoothly too
        big.height = 96;
        const b = big.getContext("2d")!;
        b.imageSmoothingQuality = "high";
        b.filter = "blur(4px)";
        b.drawImage(grid, -4, -4, 56, 104);
        setMesh(big.toDataURL("image/png"));
      },
      () => setMesh(null),
    );
  }, [url]);
  return mesh;
}
