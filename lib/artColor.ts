"use client";
// Colours taken from a cover: Now Playing's backdrop, the album / playlist / artist page tint, the big cards.
import { useEffect, useState } from "react";

export type RGB = [number, number, number];

/** Pure: rgba pixel bytes → the most vivid colour (tested in artColor.check.ts). Weighs saturated,
 *  mid-bright pixels most, so a red poster on a black background gives red, not grey. Only the cover's main hue counts:
 *  averaging red, teal and gold together gave olive mud. */
export function vividColor(px: Uint8ClampedArray): RGB | null {
  const hues = Array.from({ length: 12 }, () => [0, 0, 0, 0]); // 30° each: summed r, g, b, weight
  let w = 0;
  let ar = 0, ag = 0, ab = 0, n = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue; // transparent
    const R = px[i], G = px[i + 1], B = px[i + 2];
    ar += R; ag += G; ab += B; n++;
    const max = Math.max(R, G, B) / 255, min = Math.min(R, G, B) / 255;
    const l = (max + min) / 2;
    const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
    const weight = s * s * (l > 0.12 && l < 0.88 ? 1 : 0.05);
    if (!weight) continue;
    const d = Math.max(R, G, B) - Math.min(R, G, B);
    const h = R >= G && R >= B ? ((G - B) / d + 6) % 6 : G >= B ? (B - R) / d + 2 : (R - G) / d + 4;
    const bin = hues[Math.floor(h * 2) % 12];
    bin[0] += R * weight; bin[1] += G * weight; bin[2] += B * weight; bin[3] += weight;
    w += weight;
  }
  if (!n) return null;
  // nearly grey artwork: use its plain average instead of amplifying noise
  if (w > n * 0.02) {
    // the strongest hue plus its two neighbours
    const i = hues.reduce((a, c, k) => (c[3] > hues[a][3] ? k : a), 0);
    const [r, g, b, sum] = [0, 1, 2, 3].map((k) => hues[(i + 11) % 12][k] + hues[i][k] + hues[(i + 1) % 12][k]);
    return [Math.round(r / sum), Math.round(g / sum), Math.round(b / sum)];
  }
  return [Math.round(ar / n), Math.round(ag / n), Math.round(ab / n)];
}

const luma = ([r, g, b]: RGB) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as RGB;

/** Pure: a cover colour → a page background that text stays readable on: a deep shade under white text (dark
 *  theme), a pale one under black text (light). */
export function pageTint(rgb: RGB, dark: boolean, max = 52): RGB {
  const l = luma(rgb);
  if (dark) {
    const [r, g, b] = l > max ? mix(rgb, [0, 0, 0], 1 - max / l) : rgb;
    // yellow turns olive when it gets dark: lean it towards orange, so gold covers give a warm brown page
    return r >= g && g > b ? [r, Math.min(g, Math.round(b + (r - b) * 0.62)), b] : [r, g, b];
  }
  return l < 222 ? mix(rgb, [255, 255, 255], (222 - l) / (255 - l)) : rgb;
}

/** Pure: how much colour there is, 0 (grey) to 255. */
export const chroma = (c: RGB) => Math.max(...c) - Math.min(...c);

/** Pure: the same colour, stronger. Averages come out muddy, and a muddy page looks grey: the weaker the colour, the
 *  bigger the push. What's truly grey (black and white covers) stays grey. */
export const richer = (c: RGB) => {
  const l = luma(c);
  const k = chroma(c) < 10 ? 1 : Math.max(1.4, Math.min(5, 90 / chroma(c)));
  return c.map((v) => Math.round(Math.min(255, Math.max(0, l + (v - l) * k)))) as RGB;
};

/** Pure: a cover colour → near-white with a hint of it, for the player's buttons and time bar. */
export function inkTone(rgb: RGB): RGB {
  const l = luma(rgb);
  return l < 205 ? mix(rgb, [255, 255, 255], (205 - l) / (255 - l)) : rgb;
}

/** Pure, in place: a little more colour, nothing so bright that white lyrics on top can't be read, and dark colours
 *  lifted (dim photos gave a nearly black player). Black and grey stay as they are. */
export function toneMesh(px: Uint8ClampedArray) {
  for (let i = 0; i < px.length; i += 4) {
    const c: RGB = [px[i], px[i + 1], px[i + 2]];
    const l = luma(c);
    const lift = l && l < 64 ? (Math.min(2.6, 64 / l) - 1) * Math.min(1, chroma(c) / 24) : 0;
    const k = l > 116 ? (116 + (l - 116) * 0.09) / l : 1 + lift;
    for (let j = 0; j < 3; j++) px[i + j] = (l + (c[j] - l) * 1.55) * k;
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
