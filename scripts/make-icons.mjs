// Renders every app icon from lib/logo.ts: favicon, web/PWA, Apple touch, Android launcher, launch screen, notification.
// Run from the repo root:  npx tsx scripts/make-icons.mjs      (sharp comes with Next.js)
import fs from "node:fs";
import sharp from "sharp";
import { COLORS, FRAME, WAVES } from "../lib/logo.ts";

/** tile: rounded | square | circle | none · scale: size of the logo's 512 grid on the canvas · bold: thicker waves, for
 *  sizes where the thin ends would vanish · flat: one colour, no window (Android tints it) */
function svg({ tile = "none", scale = 1, logo = true, waves = true, bold = 0, flat = false, size = 512 }) {
  const shape = { rounded: `<rect width="512" height="512" rx="116"`, square: `<rect width="512" height="512"`, circle: `<circle cx="256" cy="256" r="256"` }[tile];
  const lines = waves ? `<g fill="#fff" stroke="#fff" stroke-width="${bold}" stroke-linejoin="round">${WAVES.map((d) => `<path d="${d}"/>`).join("")}</g>` : "";
  const mark = `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${flat ? "" : `<rect x="70" y="70" width="372" height="372" rx="90" fill="${COLORS.window}"/>`}<path fill="${flat ? "#fff" : "url(#f)"}" fill-rule="evenodd" d="${FRAME}"/>${lines}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><defs><linearGradient id="f" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset=".3" stop-color="${COLORS.light}"/><stop offset="1" stop-color="${COLORS.shade}"/></linearGradient></defs>${shape ? `${shape} fill="${COLORS.back}"/>` : ""}${logo ? mark : ""}</svg>\n`;
}
const png = (file, size, o) => sharp(Buffer.from(svg({ ...o, size: Math.max(512, size) }))).resize(size).png({ compressionLevel: 9 }).toFile(file);

fs.writeFileSync("app/icon.svg", svg({ tile: "rounded", scale: 0.84, bold: 7 }));
const jobs = [
  png("public/icon-512.png", 512, { tile: "rounded", scale: 0.72 }),
  png("public/icon-192.png", 192, { tile: "rounded", scale: 0.72, bold: 2 }),
  png("app/apple-icon.png", 180, { tile: "square", scale: 0.7, bold: 2 }), // iOS rounds the corners itself
  png("public/mark.png", 128, { scale: 1, bold: 5, flat: true }), // the bare logo in white, for inside the app
  png("public/icon-maskable.png", 512, { tile: "square", scale: 0.62 }), // Android crops to its own shape
];
const res = "android/app/src/main/res";
if (fs.existsSync(res)) {
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = `${res}/mipmap-${d}`;
    jobs.push(
      png(`${dir}/ic_launcher.png`, 48 * k, { tile: "rounded", scale: 0.76, bold: 3 }), // older launchers
      png(`${dir}/ic_launcher_round.png`, 48 * k, { tile: "circle", scale: 0.66, bold: 3 }),
      // adaptive icon: 108dp layers of which launchers show the middle 72dp; the frame's corners stay inside a circle
      png(`${dir}/ic_launcher_foreground.png`, 108 * k, { scale: 0.52, bold: 2 }),
      png(`${dir}/ic_launcher_monochrome.png`, 108 * k, { scale: 0.52, bold: 3, flat: true }),
    );
  }
  // launch screen (Android draws it at 288dp): the empty frame, exactly where Splash.tsx starts before the waves flow in
  jobs.push(png(`${res}/drawable/launch_mark.png`, 864, { scale: 0.5, waves: false }));
  // "Now playing" in the status bar: Android tints it, so plain white on nothing
  jobs.push(png(`${res}/drawable/ic_stat_mimo.png`, 96, { scale: 0.92, bold: 9, flat: true }));
}
await Promise.all(jobs);
console.log(`${jobs.length + 1} icons`);
