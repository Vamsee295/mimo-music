// A photo from the gallery → a small square picture, kept with your library (and so in your account).
// The library lives in localStorage (about 5 MB in all), so a picture may take about 45 KB, however big the photo was.
const MOST = 60_000; // characters of the finished data: URL

/** Pure (tested in picture.check.ts): the middle square of a photo; portraits keep a little more of the top, where faces are. */
export function middle(w: number, h: number) {
  const side = Math.min(w, h);
  return { x: Math.round((w - side) / 2), y: Math.round((h - side) * (h > w ? 0.35 : 0.5)), side };
}
/** What may be shown or kept as someone's picture. */
export const isPicture = (v: unknown): v is string => typeof v === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 200_000;

export async function squarePicture(photo: Blob, size: number): Promise<string> {
  const img = await createImageBitmap(photo).catch(() => {
    throw new Error("Couldn't open that picture. Try another");
  });
  const { x, y, side } = middle(img.width, img.height);
  const out = Math.min(size, side);
  const c = document.createElement("canvas");
  c.width = c.height = out;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, x, y, side, side, 0, 0, out, out);
  img.close();
  let url = "";
  for (const q of [0.86, 0.74, 0.6, 0.45]) {
    url = c.toDataURL("image/webp", q); // a browser that can't make WebP gives a PNG: then JPEG
    if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", q);
    if (url.length <= MOST) break;
  }
  return url;
}
