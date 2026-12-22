"use client";
// Share lyrics: pick up to six lines, see them on a card with the cover and its colours, send it as a picture.
import { useEffect, useRef, useState } from "react";
import { pageTint, richer, useArtColor, type RGB } from "@/lib/artColor";
import { cleanTitle } from "@/lib/extras";
import { shareImage } from "@/lib/native";
import type { Track } from "@/lib/store";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

const MAX = 6;
const W = 1080, H = 1350, PAD = 84;

/** Words → rows no wider than `max`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const rows: string[] = [];
  let row = "";
  for (const w of text.split(/\s+/)) {
    const next = row ? `${row} ${w}` : w;
    const full = row && ctx.measureText(next).width > max;
    if (full) rows.push(row);
    row = full ? w : next;
  }
  return [...rows, row];
}

const loadCover = (url: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous"; // else the picture can't be read back off the canvas
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url.replace("600x600", "500x500"); // a size nothing else asks for: the page's own copy may be cached without CORS
  });

async function draw(cur: Track, lines: string[], color: RGB | null) {
  const cover = await loadCover(cur.art);
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const base = color ? richer(color) : ([70, 70, 78] as RGB);
  const g = ctx.createLinearGradient(W, 0, 0, H);
  g.addColorStop(0, `rgb(${pageTint(base, true, 104).join(",")})`);
  g.addColorStop(1, `rgb(${pageTint(base, true, 34).join(",")})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (cover) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(PAD, PAD, 168, 168, 26);
    ctx.clip();
    ctx.drawImage(cover, PAD, PAD, 168, 168);
    ctx.restore();
  }
  const x = cover ? PAD + 204 : PAD;
  const fit = (t: string, max: number) => {
    let s = t;
    while (s.length > 1 && ctx.measureText(s === t ? s : `${s}…`).width > max) s = s.slice(0, -1);
    return s === t ? t : `${s}…`;
  };
  ctx.fillStyle = "#fff";
  ctx.font = `600 46px ${font}`;
  ctx.fillText(fit(cleanTitle(cur.title), W - PAD - x), x, PAD + 76);
  ctx.fillStyle = "rgba(255,255,255,.7)";
  ctx.font = `400 38px ${font}`;
  ctx.fillText(fit(cur.artist, W - PAD - x), x, PAD + 130);

  // as big as fits between the header and the footer
  const top = PAD + 168 + 70, bottom = H - PAD - 60;
  let size = 88;
  let rows: string[][] = [];
  const gap = () => size * 0.42;
  const height = () => rows.reduce((n, r) => n + r.length * size * 1.16, 0) + gap() * (rows.length - 1);
  for (; size >= 34; size -= 3) {
    ctx.font = `800 ${size}px ${font}`;
    rows = lines.map((l) => wrap(ctx, l, W - PAD * 2));
    if (height() <= bottom - top && rows.flat().every((r) => ctx.measureText(r).width <= W - PAD * 2)) break;
  }
  ctx.fillStyle = "#fff";
  let y = top + (bottom - top - height()) / 2 + size * 0.86;
  for (const r of rows) {
    for (const t of r) {
      ctx.fillText(t, PAD, y);
      y += size * 1.16;
    }
    y += gap();
  }
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.font = `600 34px ${font}`;
  ctx.fillText("Mimo", PAD, H - PAD);
  return c.toDataURL("image/png");
}

export function LyricShare({ cur, lines: given, at, onClose }: { cur: Track; lines: string[]; at: number; onClose: () => void }) {
  const [lines] = useState(given); // the player re-renders many times a second while it plays
  const dialog = useRef<HTMLDialogElement>(null); // a <dialog>: Android's back button closes it before anything else
  const color = useArtColor(cur.art);
  const first = Math.max(0, lines.findIndex((l, i) => i >= at && l.trim()));
  const [picked, setPicked] = useState<number[]>(() => [first]);
  const [card, setCard] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector("[data-first]")?.scrollIntoView({ block: "center" });
  }, []);
  useEffect(() => {
    let live = true;
    if (picked.length) draw(cur, picked.map((i) => lines[i]), color).then((url) => live && setCard(url), () => live && toast("Couldn't make the card"));
    return () => {
      live = false;
    };
  }, [picked, cur, lines, color]);

  const toggle = (i: number) =>
    setPicked((p) => {
      if (p.includes(i)) return p.length > 1 ? p.filter((x) => x !== i) : p;
      if (p.length === MAX) return (toast(`Up to ${MAX} lines fit on a card`), p);
      return [...p, i].sort((a, b) => a - b);
    });
  const share = async () => {
    try {
      await shareImage("mimo-lyrics.png", card, `${cleanTitle(cur.title)} · ${cur.artist}`);
    } catch {
      toast("Couldn't share the card");
    }
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Share lyrics" className="theme-dark mini-in fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white">
      <div className="mx-auto flex h-full max-w-xl flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
        <div className="flex h-14 shrink-0 items-center gap-2 px-4">
          <button onClick={() => dialog.current?.close()} aria-label="Close" className="-ml-2 grid size-11 place-items-center rounded-full">
            <Icon name="close" className="size-6" />
          </button>
          <p className="flex-1 text-center text-[17px] font-semibold">Share lyrics</p>
          <button onClick={share} disabled={!card} className="h-9 rounded-full bg-white px-4 text-[15px] font-semibold text-black disabled:opacity-40">
            Share
          </button>
        </div>
        <div className="grid h-[46dvh] shrink-0 place-items-center px-6 pb-4">
          {card ? <img src={card} alt="Preview of the card" className="h-full max-h-[calc(46dvh-1rem)] rounded-[20px] object-contain shadow-[0_20px_60px_rgb(0_0_0/0.6)]" /> : <span className="aspect-[4/5] h-full animate-pulse rounded-[20px] bg-white/10" />}
        </div>
        <p className="shrink-0 px-5 pb-2 text-[13px] text-white/55">Tap the lines you want, up to {MAX}.</p>
        <ul className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-6">
          {lines.map((l, i) => {
            const on = picked.includes(i);
            return (
              l.trim() && (
                <li key={i} data-first={i === first || undefined}>
                  <button onClick={() => toggle(i)} aria-pressed={on} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[17px] font-semibold leading-snug transition-colors ${on ? "bg-white/15" : "text-white/55"}`}>
                    <span className="min-w-0 flex-1">{l}</span>
                    {on && <Icon name="check" className="size-5 shrink-0" />}
                  </button>
                </li>
              )
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
