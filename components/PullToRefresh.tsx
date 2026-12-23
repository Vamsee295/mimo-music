"use client";
// Pull Home down from the top to fetch new songs. The page doesn't move; a glass disc follows your finger.
import { useEffect, useRef, useState } from "react";
import { refreshHome } from "@/lib/refresh";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

const FULL = 84; // px of disc travel that counts

export function PullToRefresh() {
  const disc = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const main = disc.current?.closest("main");
    if (!main) return;
    let x = 0, y = 0, d = 0;
    let on: boolean | null = false; // null = finger down, direction not known yet
    let working = false;
    const place = (px: number, ease = false) => {
      const el = disc.current;
      if (!el) return;
      el.style.transition = ease ? "transform 0.3s cubic-bezier(0.23, 1, 0.32, 1), opacity 0.3s" : "none";
      el.style.transform = `translate(-50%, ${px - 56}px) rotate(${px * 3}deg)`;
      el.style.opacity = String(Math.min(1, px / 40));
    };
    const start = (e: TouchEvent) => {
      on = !working && main.scrollTop <= 0 && e.touches.length === 1 ? null : false;
      [x, y, d] = [e.touches[0].clientX, e.touches[0].clientY, 0];
    };
    const move = (e: TouchEvent) => {
      if (on === false) return;
      const dx = e.touches[0].clientX - x, dy = e.touches[0].clientY - y;
      if (on === null) {
        if (Math.hypot(dx, dy) < 10) return;
        on = dy > Math.abs(dx) && main.scrollTop <= 0; // sideways is a shelf, up is scrolling
        if (!on) return;
      }
      d = 130 * (1 - Math.exp(-Math.max(0, dy) / 160)); // softer the further you pull
      place(d);
    };
    const end = async () => {
      if (on !== true) return void (on = false);
      on = false;
      if (d < FULL) return place(0, true);
      working = true;
      setBusy(true);
      navigator.vibrate?.(8);
      place(FULL, true);
      const say = await refreshHome().then(() => "Home is up to date", () => "Couldn't refresh. Check your connection");
      working = false;
      setBusy(false);
      place(0, true);
      toast(say);
    };
    const stop = () => (on === true && place(0, true), void (on = false));
    main.addEventListener("touchstart", start, { passive: true });
    main.addEventListener("touchmove", move, { passive: true });
    main.addEventListener("touchend", end);
    main.addEventListener("touchcancel", stop);
    return () => {
      main.removeEventListener("touchstart", start);
      main.removeEventListener("touchmove", move);
      main.removeEventListener("touchend", end);
      main.removeEventListener("touchcancel", stop);
    };
  }, []);
  return (
    <div ref={disc} role="status" className="glass-thick pointer-events-none fixed left-1/2 top-[env(safe-area-inset-top)] z-30 grid size-11 place-items-center rounded-full opacity-0 md:hidden" style={{ transform: "translate(-50%, -56px)" }}>
      <span className={`pull-spin ${busy ? "animate-spin" : ""}`}><Icon name="repeat" className="size-5" /></span>
      {busy && <span className="sr-only">Refreshing</span>}
    </div>
  );
}
