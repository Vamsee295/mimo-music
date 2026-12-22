"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { create } from "zustand";
import { Icon, type IconName } from "./Icon";
import { guestActive, usePlayer, type Track } from "@/lib/store";

const TRIGGER = 90; // px of drag needed to fire the action
const START = 10; // px before we decide it's a sideways drag (not a tap or a scroll)

type Action = { label: string; icon: IconName; tone: "ink" | "accent" | "note"; onSwipe: () => void };

/** Drag a row sideways to act on it (Spotify/Apple-style swipe actions). Works with mouse and touch.
 *  Vertical scrolling and taps are left alone: only a clearly horizontal drag engages.
 *  `dir` + label/icon/tone/onSwipe is the main action; `alt` (optional) is the action for the other direction. */
export function Swipe({
  dir,
  label,
  icon,
  tone,
  onSwipe,
  alt,
  children,
}: {
  dir: "right" | "left";
  label: string;
  icon: IconName;
  tone: "ink" | "accent" | "note";
  onSwipe: () => void;
  alt?: Action;
  children: ReactNode;
}) {
  const main: Action = { label, icon, tone, onSwipe };
  const mainSign = dir === "right" ? 1 : -1;
  const row = useRef<HTMLDivElement>(null);
  const g = useRef({ x: 0, y: 0, id: -1, dragging: false, dead: false, dx: 0, armed: false, sign: 1 });
  const justDragged = useRef(false);
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState(false);
  const [sign, setSign] = useState(mainSign); // direction of the drag in progress → which action shows
  const action = sign === mainSign ? main : (alt ?? main);

  const move = (dx: number, animate: boolean) => {
    const el = row.current;
    if (!el) return;
    el.style.transition = animate ? "transform 0.28s cubic-bezier(0.22,1,0.36,1)" : "none";
    el.style.transform = `translate3d(${dx}px,0,0)`;
  };

  const end = () => {
    const s = g.current;
    if (s.dragging) {
      justDragged.current = true; // swallow the click that follows the drag
      setTimeout(() => (justDragged.current = false), 0);
      if (s.armed) {
        const fire = s.sign === mainSign ? main.onSwipe : (alt ?? main).onSwipe;
        move(s.sign * (row.current?.offsetWidth ?? 400), true); // fly out…
        setTimeout(() => {
          fire();
          move(0, false); // …then snap home for the next swipe
          setActive(false);
          setArmed(false);
        }, 220);
      } else {
        move(0, true);
        setActive(false);
        setArmed(false);
      }
    }
    s.dragging = false;
    s.dead = false;
    s.id = -1;
  };

  return (
    <div className="relative overflow-hidden">
      {/* action revealed behind the row */}
      <div
        aria-hidden
        className={`absolute inset-0 flex items-center gap-2 px-5 transition-colors ${sign === 1 ? "justify-start" : "justify-end"} ${
          active ? (action.tone !== "ink" ? (armed ? "bg-accent text-paper" : "bg-accent/25 text-ink/70") : armed ? "bg-ink/20 text-accent" : "bg-ink/[0.07] text-ink/50") : "opacity-0"
        }`}
      >
        <Icon name={action.icon} className={`size-5 transition-transform ${armed ? "scale-125" : ""}`} />
        <span className="font-semibold text-[14px]">{action.label}</span>
      </div>

      <div
        ref={row}
        // see-through at rest (the page may be tinted, the mini player is glass); solid while it slides over the action
        className={`relative touch-pan-y ${active ? "bg-[var(--row,var(--page))]" : ""}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false, dead: false, dx: 0, armed: false, sign: mainSign };
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (s.id !== e.pointerId || s.dead) return;
          const dx = e.clientX - s.x;
          const dy = e.clientY - s.y;
          if (!s.dragging) {
            if (Math.abs(dy) > START && Math.abs(dy) > Math.abs(dx)) return void (s.dead = true); // a scroll
            if (Math.abs(dx) < START) return;
            const d = Math.sign(dx);
            if (d !== mainSign && !alt) return; // only one action, and this is the other way
            s.sign = d;
            setSign(d);
            s.dragging = true;
            setActive(true);
            // keep getting moves if the pointer leaves the row; can throw if the pointer already ended
            // (fast flick, or synthetic events) — the swipe still works without capture, so ignore that
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
          }
          // follow the finger in the allowed direction; resist past the trigger point
          const d = Math.max(0, dx * s.sign);
          const shown = d <= TRIGGER ? d : TRIGGER + (d - TRIGGER) * 0.35;
          s.dx = shown * s.sign;
          move(s.dx, false);
          const now = d >= TRIGGER;
          if (now !== s.armed) {
            s.armed = now;
            setArmed(now);
            if (now) navigator.vibrate?.(12);
          }
        }}
        onPointerUp={end}
        onPointerCancel={end}
        // images/links inside would start the browser's own drag-and-drop and cancel the swipe
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (justDragged.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ── toast: a bar above the mini player (Spotify-style), optional cover + Undo ──
// Hidden by a timer, not by animationend: with reduced motion the animation lasts 1 ms and the toast vanished.
type ToastOpts = { art?: string; undo?: () => void };
const useToast = create<{ msg: string; opts: ToastOpts; n: number; show: (m: string, o?: ToastOpts) => void }>((set) => ({
  msg: "",
  opts: {},
  n: 0,
  show: (msg, opts = {}) => set((s) => ({ msg, opts, n: s.n + 1 })),
}));
export const toast = (m: string, o?: ToastOpts) => useToast.getState().show(m, o);

/** Play next / Add to queue with a toast, Undo, a buzz and a bump on the mini player. */
export function queueSong(t: Track, next: boolean) {
  const p = usePlayer.getState();
  if (guestActive()) return next ? p.playNext(t) : p.addToQueue(t); // party guest: becomes a request, with its own toast
  const pos = p.index < 0 ? -1 : next ? p.index + 1 : p.index + 1 + p.manual;
  if (next) p.playNext(t);
  else p.addToQueue(t);
  navigator.vibrate?.(12);
  document.querySelector("[data-mini]")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 280, easing: "ease-out" });
  toast(next ? `“${t.title}” plays next` : `Added “${t.title}” to queue`, {
    art: t.art,
    undo:
      pos < 0
        ? undefined
        : () => {
            const s = usePlayer.getState();
            const i = s.queue[pos]?.id === t.id ? pos : s.queue.findLastIndex((x, j) => j > s.index && x.id === t.id);
            if (i > s.index) s.removeAt(i);
          },
  });
}

export function Toaster() {
  const { msg, opts, n } = useToast();
  const [gone, setGone] = useState(0); // n of the toast that finished
  const [leaving, setLeaving] = useState(0);
  useEffect(() => {
    if (!n) return;
    const ms = opts.undo ? 3500 : 2200;
    const a = setTimeout(() => setLeaving(n), ms);
    const b = setTimeout(() => setGone(n), ms + 200);
    return () => (clearTimeout(a), clearTimeout(b));
  }, [n, opts]);
  if (!msg || gone === n) return null;
  return (
    <div
      key={n}
      role="status"
      className={`toast ${leaving === n ? "toast-out" : ""} pointer-events-none fixed inset-x-3 bottom-[var(--toast-b)] z-[75] mx-auto flex max-w-md items-center gap-3 rounded-full glass-thick py-2 pl-2.5 pr-3 text-[14px] font-medium text-ink md:bottom-[108px]`}
    >
      {opts.art && <img src={opts.art.replace("600x600", "100x100")} alt="" className="size-9 shrink-0 rounded-lg" />}
      <span className={`min-w-0 flex-1 truncate ${opts.art ? "" : "pl-2"}`}>{msg}</span>
      {opts.undo && (
        <button
          onClick={() => {
            opts.undo?.();
            setGone(n);
            toast("Removed from queue");
          }}
          className="tap pointer-events-auto shrink-0 px-2 py-1.5 text-[13px] font-semibold"
        >
          Undo
        </button>
      )}
    </div>
  );
}
