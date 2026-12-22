"use client";
// Long pages are built piece by piece. Opening Home used to create about 2,000 elements in one go, which froze a phone
// for a fifth of a second; now only what's on (or near) the screen is made, and the rest as you scroll towards it.
import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";

/** Calls `near` when the element comes within `margin` px of the visible part of the page. */
function useNear(near: () => void, on: boolean, margin: number) {
  const ref = useRef<HTMLDivElement>(null);
  const fn = useRef(near);
  useEffect(() => {
    fn.current = near;
  });
  useEffect(() => {
    if (!on || !ref.current) return;
    // <main> is what scrolls, so the margin has to be measured from it
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && startTransition(() => fn.current()), { root: ref.current.closest("main"), rootMargin: `${margin}px 0px` });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on, margin]);
  return ref;
}

/** A page section that's only built when you get near it. `h`: about how tall it is, so the page keeps its length. */
export function Lazy({ h = 300, children }: { h?: number; children: ReactNode }) {
  const [on, setOn] = useState(false);
  const ref = useNear(() => setOn(true), !on, 700);
  return on ? children : <div ref={ref} aria-hidden style={{ height: h }} />;
}

/** For long lists: how many rows to draw now, and the marker to put after the last one. */
export function useGrow(total: number, first = 20, step = 40) {
  const [n, setN] = useState(first);
  const ref = useNear(() => setN((x) => x + step), n < total, 1500);
  // a new key per step: the marker is watched afresh, in case it is still near after growing
  return { count: Math.min(n, total), more: n < total && <div key={n} ref={ref} aria-hidden className="h-px" /> };
}

/** For sideways shelves: the first few cards, then all of them as soon as you touch the shelf. */
export function useOnTouch() {
  const [all, setAll] = useState(false);
  const wake = () => !all && startTransition(() => setAll(true));
  return { all, wake: all ? {} : { onScroll: wake, onTouchStart: wake, onPointerEnter: wake, onFocus: wake } };
}
