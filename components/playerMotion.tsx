"use client";
// Now Playing's motion. Everything here moves with transform / opacity only, so the phone's GPU does the work.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";

const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
export const calm = () => document.documentElement.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One picture, three places: the mini player's little cover, the full-width cover, and the corner beside the title
 * while lyrics or the queue are open. The cover always travels between them, and pulling the player down runs the
 * same journey under your finger. `p` is how far down we are: 0 = open, 1 = back in the mini player.
 *
 * The screen has three layers, marked data-np: "bg" (backdrop), "cover" (phones; computers keep it in the page) and
 * "ui" (everything else). Styles go straight on them, so a drag never re-renders React.
 */
export function useMorph(corner: boolean, canDrag: boolean, onClosed: () => void) {
  const root = useRef<HTMLDivElement>(null);
  const cornerNow = useRef(corner);
  const closing = useRef(false);
  const g = useRef<{ id: number; y0: number; p0: number; top: number; dy: number; v: number; y: number; t: number; on: boolean } | null>(null);

  const layer = (n: string) => root.current?.querySelector<HTMLElement>(`[data-np="${n}"]`);
  // offsetTop, not getBoundingClientRect: where the mini player rests, even while it is being bumped or moved
  const miniTop = () => {
    const m = document.querySelector<HTMLElement>("[data-mini]");
    return m?.offsetWidth ? m.offsetTop : innerHeight;
  };

  const paint = useCallback((p: number, ms = 0) => {
    const el = root.current;
    const bg = layer("bg");
    const ui = layer("ui");
    const cover = layer("cover");
    if (!el || !bg || !ui) return;
    const top = miniTop();
    const y = p * top;
    bg.style.transition = ms ? `transform ${ms}ms ${EASE}, border-radius ${ms}ms, opacity ${ms * 0.4}ms linear ${p === 1 ? ms * 0.45 : 0}ms` : "none";
    bg.style.transform = `translate3d(0, ${y}px, 0)`;
    bg.style.borderRadius = p ? "28px 28px 0 0" : "0px";
    bg.style.opacity = String(Math.min(1, (1 - p) / 0.25));
    ui.style.transition = ms ? `transform ${ms}ms ${EASE}, opacity ${ms * (p ? 0.35 : 0.6)}ms linear ${p ? 0 : ms * 0.25}ms` : "none";
    ui.style.transform = `translate3d(0, ${y}px, 0)`;
    ui.style.opacity = String(Math.max(0, 1 - p * 2));
    const m = document.querySelector<HTMLElement>("[data-mini]");
    if (!cover?.offsetWidth || !m) return;
    const W = cover.offsetWidth;
    const x0 = cover.offsetLeft;
    const rest = cover.offsetTop; // moves are measured from where the cover sits when open
    let at = { x: 0, y: 0, s: 1 };
    const spot = cornerNow.current && ui.querySelector<HTMLElement>("[data-corner]");
    if (spot) {
      const r = spot.getBoundingClientRect();
      at = { x: r.left - x0, y: r.top - ui.getBoundingClientRect().top - rest, s: spot.offsetWidth / W };
    }
    const to = { x: m.offsetLeft + 9 - x0, y: top + 8 - rest, s: 40 / W };
    const go = (a: number, b: number) => a + (b - a) * p;
    cover.style.transition = ms ? `transform ${ms}ms ${EASE}` : "none";
    cover.style.transform = `translate3d(${go(at.x, to.x)}px, ${go(at.y, to.y)}px, 0) scale(${go(at.s, to.s)})`;
    // two copies: one melts into the backdrop (full size), one has crisp round corners (small). They swap on the way.
    const crisp = spot ? 1 : Math.min(1, p * 5);
    const [soft, sharp] = cover.children as unknown as HTMLElement[];
    soft.style.transition = sharp.style.transition = ms ? `opacity ${ms * 0.55}ms linear` : "none";
    soft.style.opacity = String(1 - crisp);
    sharp.style.opacity = String(crisp);
  }, []);

  // open: start as the mini player, then grow
  useLayoutEffect(() => {
    paint(1);
    void root.current?.offsetWidth; // the browser must see the start before it can animate from it
    paint(0, 440);
    const fit = () => !closing.current && !g.current?.on && paint(0);
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [paint]);

  // lyrics / queue: the cover shrinks into the corner, and grows back
  useLayoutEffect(() => {
    if (cornerNow.current === corner) return;
    cornerNow.current = corner;
    paint(0, 440);
  }, [corner, paint]);

  const close = (ms = 340) => {
    if (closing.current) return;
    if (calm()) return onClosed();
    closing.current = true;
    root.current!.style.pointerEvents = "none"; // the page underneath takes taps straight away
    paint(1, ms);
    setTimeout(onClosed, ms);
  };

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const target = e.target as HTMLElement;
      g.current = null;
      if (closing.current || !e.isPrimary || e.button !== 0 || target.closest("input, textarea, [data-no-drag]")) return;
      if (!canDrag && !target.closest("[data-grab]")) return;
      g.current = { id: e.pointerId, y0: e.clientY, p0: 0, top: miniTop(), dy: 0, v: 0, y: e.clientY, t: e.timeStamp, on: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = g.current;
      if (!d || e.pointerId !== d.id) return;
      if (!d.on) {
        if (e.clientY - d.y0 < 8) return; // a press without moving stays a tap (buttons still work)
        d.on = true;
        d.y0 = e.clientY;
        // caught while still opening: carry on from where it is, not from the end
        d.p0 = new DOMMatrix(getComputedStyle(layer("bg")!).transform).m42 / d.top;
        e.currentTarget.setPointerCapture(d.id); // keep following even when the pointer leaves the sheet
      }
      const dt = e.timeStamp - d.t;
      if (dt > 0) d.v = d.v * 0.4 + ((e.clientY - d.y) / dt) * 0.6;
      d.y = e.clientY;
      d.t = e.timeStamp;
      d.dy = Math.max(0, d.p0 * d.top + e.clientY - d.y0);
      paint(Math.min(1, d.dy / d.top));
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const d = g.current;
      g.current = null;
      if (!d?.on || e.pointerId !== d.id) return;
      // the release ends a drag, not a tap: don't let it click the button / link underneath
      // (the click comes right after pointerup, before any timer; if none comes, the guard is gone a tick later)
      const eat = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault());
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 0);
      const v = e.timeStamp - d.t > 80 ? 0 : d.v; // held still before letting go: no throw
      // where the throw would land decides, not where the finger let go; and it leaves at the finger's speed
      if (d.dy + v * 260 > d.top * 0.33) close(Math.min(340, Math.max(180, (d.top - d.dy) / Math.max(v, 1.4))));
      else paint(0, 360);
    },
    onPointerCancel: () => {
      const on = g.current?.on;
      g.current = null;
      if (on) paint(0, 360);
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(), // a mouse drag must move the sheet, not ghost-drag the cover image
  };
  return { root, close, handlers };
}

/** The cover's own colours, slowly drifting. A new song's colours fade in over the last one's. */
export function Backdrop({ mesh }: { mesh: string | null }) {
  const [layers, setLayers] = useState<string[]>([]);
  if (mesh && layers.at(-1) !== mesh) setLayers([...layers.slice(-1), mesh]);
  return (
    <div className="np-drift absolute inset-0">
      {layers.map((src) => (
        <img key={src} src={src} alt="" className="np-mesh absolute inset-0 size-full object-fill" />
      ))}
    </div>
  );
}

/** Play turns into pause (and back): one shrinks into a blur while the other springs out of it. */
export function PlayPause({ playing, className }: { playing: boolean; className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className={`${className} overflow-visible`} aria-hidden>
      <path className="morph" data-on={!playing} d="M8 5.6v12.8a1 1 0 001.5.86l10.4-6.4a1 1 0 000-1.72L9.5 4.74A1 1 0 008 5.6z" />
      <path className="morph" data-on={playing} d="M7.2 5h2.4v14H7.2zM14.4 5h2.4v14h-2.4z" />
    </svg>
  );
}

const FRONT = "M12.8 6.9v10.2L20 12z";
const BACK = "M4 6.9v10.2L11.2 12z";
/** Skip button: on each press the front arrow vanishes, the back one takes its place and a new one grows behind. */
export function SkipButton({ back, className, icon, label, onClick }: { back?: boolean; className: string; icon: string; label: string; onClick: () => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const run = () => {
    navigator.vibrate?.(8);
    onClick();
    if (calm()) return;
    const [front, rear, fresh] = svg.current!.children;
    const o = { duration: 460, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)" };
    front.animate([{ scale: 1, opacity: 1 }, { scale: 0, opacity: 0, offset: 0.4 }, { scale: 0, opacity: 0 }], o);
    rear.animate([{ translate: "0 0" }, { translate: "8.8px 0" }], o);
    fresh.animate([{ scale: 0, opacity: 0 }, { scale: 0, opacity: 0, offset: 0.2 }, { scale: 1, opacity: 1 }], o);
  };
  return (
    <button onClick={run} aria-label={label} className={className}>
      <svg ref={svg} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={1.9} strokeLinejoin="round" className={`${icon} skip-icon ${back ? "-scale-x-100" : ""}`} aria-hidden>
        <path d={FRONT} />
        <path d={BACK} />
        <path d={BACK} opacity={0} />
      </svg>
    </button>
  );
}

/** One line of text that glides sideways when it's too long for its space, resting a few seconds at the start. */
export function Marquee({ text, className = "" }: { text: string; className?: string }) {
  const box = useRef<HTMLParagraphElement>(null);
  const [w, setW] = useState(0); // the text's width when it doesn't fit, else 0
  useEffect(() => {
    const el = box.current!;
    const measure = () => {
      const t = (el.firstElementChild!.firstElementChild as HTMLElement).offsetWidth;
      setW(t > el.clientWidth ? t : 0);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return (
    <p ref={box} className={`overflow-hidden whitespace-nowrap ${w ? "[mask-image:linear-gradient(to_right,#000_88%,transparent)]" : ""} ${className}`}>
      <span className={`inline-block ${w ? "marquee" : ""}`} style={w ? ({ "--mq": `${-w - 48}px`, animationDuration: `${(w + 48) / 26 / 0.75}s` } as CSSProperties) : undefined}>
        <span className="inline-block">{text}</span>
        {w > 0 && <span aria-hidden className="inline-block pl-12">{text}</span>}
      </span>
    </p>
  );
}

/** Three dancing bars: this is the song you're hearing. They rest while paused. */
export function PlayingBars({ on, className = "" }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden className={`eq flex h-3.5 items-end gap-[3px] ${on ? "" : "eq-off"} ${className}`}>
      <i /> <i /> <i />
    </span>
  );
}

/** A row of choices with one thumb that slides to the picked one. */
export function Segments<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; label: string }) {
  const at = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative grid h-10 w-full auto-cols-fr grid-flow-col rounded-full bg-ink/10 p-[3px]">
      <span aria-hidden className="absolute inset-y-[3px] left-[3px] rounded-full bg-ink/25 transition-transform duration-300 ease-[cubic-bezier(0.3,1.2,0.4,1)]" style={{ width: `calc((100% - 6px) / ${options.length})`, transform: `translateX(${at * 100}%)` }} />
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`relative truncate px-1 text-[14px] font-medium transition-colors ${value === v ? "text-ink" : "text-ink/75"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Android back button, handled here before the app's own handling (lib/native.ts). */
export function useBack(event: string, onBack: () => void) {
  const fn = useRef(onBack);
  useEffect(() => {
    fn.current = onBack;
  });
  useEffect(() => {
    const h = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation(), fn.current());
    window.addEventListener(event, h, true);
    return () => window.removeEventListener(event, h, true);
  }, [event]);
}
