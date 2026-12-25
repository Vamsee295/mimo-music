// A photo from the gallery → a small square picture, kept with your library (and so in your account). You choose the part
// that shows (components/CropPhoto.tsx).
// The library lives in localStorage (about 5 MB in all), so a picture may take about 45 KB, however big the photo was.
const MOST = 60_000; // characters of the finished data: URL
const SHARP = 160; // the smallest square worth zooming in to, in photo pixels

/** The part of the photo inside the frame: its centre, and how far it's zoomed in (1 = as much as fits). */
export type View = { x: number; y: number; zoom: number };

// All pure, tested in picture.check.ts
export const sideOf = (v: View, w: number, h: number) => Math.min(w, h) / v.zoom;
export const maxZoom = (w: number, h: number) => Math.min(8, Math.max(1, Math.min(w, h) / SHARP));

/** Where it starts: the middle; portraits keep a little more of the top, where faces are. */
export function startView(w: number, h: number): View {
  return { x: w / 2, y: h > w ? (h - w) * 0.35 + w / 2 : h / 2, zoom: 1 };
}

/** The frame always stays inside the photo: no empty edges. */
export function keepInside(v: View, w: number, h: number): View {
  const zoom = Math.min(maxZoom(w, h), Math.max(1, v.zoom));
  const half = Math.min(w, h) / zoom / 2;
  return { zoom, x: Math.min(w - half, Math.max(half, v.x)), y: Math.min(h - half, Math.max(half, v.y)) };
}

/** Move by `dx,dy` and zoom to `zoom`, as shares of the frame. The spot `px,py` (from the frame's centre) stays under the fingers. */
export function moveView(v: View, w: number, h: number, dx: number, dy: number, zoom = v.zoom, px = 0, py = 0): View {
  const z = Math.min(maxZoom(w, h), Math.max(1, zoom));
  const before = sideOf(v, w, h);
  const after = Math.min(w, h) / z;
  return keepInside({ zoom: z, x: v.x + px * before - (px + dx) * after, y: v.y + py * before - (py + dy) * after }, w, h);
}

/** What may be shown or kept as someone's picture. */
export const isPicture = (v: unknown): v is string => typeof v === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 200_000;

const WORK = 1600; // px: big photos are made smaller first, so moving them stays smooth
export async function openPhoto(photo: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(photo).catch(() => {
    throw new Error("Couldn't open that picture. Try another");
  });
  const k = Math.min(1, WORK / Math.min(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c;
}

/** A quarter turn to the right. */
export function turnPhoto(photo: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = photo.height;
  c.height = photo.width;
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(photo, 0, 0);
  return c;
}

/** The part in the frame, `size` px square, small enough to keep. */
export function savePhoto(photo: HTMLCanvasElement, v: View, size: number): string {
  const side = sideOf(v, photo.width, photo.height);
  const out = Math.round(Math.min(size, side));
  const c = document.createElement("canvas");
  c.width = c.height = out;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, v.x - side / 2, v.y - side / 2, side, side, 0, 0, out, out);
  let url = "";
  for (const q of [0.86, 0.74, 0.6, 0.45]) {
    url = c.toDataURL("image/webp", q); // a browser that can't make WebP gives a PNG: then JPEG
    if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", q);
    if (url.length <= MOST) break;
  }
  return url;
}
