"use client";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

type DragState = { id: number; from: number; y0: number; scroll0: number; dy: number; h: number };

/** Vertical pointer drag-to-reorder for list rows (touch, mouse, and keyboard arrow fallback). */
export function useDragReorder({
  first = 0,
  last,
  onMove,
  scrollRef,
}: {
  first?: number;
  last: number;
  onMove: (from: number, to: number) => void;
  scrollRef?: RefObject<HTMLElement | null>;
}) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const live = useRef<DragState | null>(null);
  const moveRef = useRef(onMove);
  const boundsRef = useRef({ first, last });

  useEffect(() => {
    moveRef.current = onMove;
    boundsRef.current = { first, last };
  });

  const update = (next: DragState | null) => {
    live.current = next;
    setDrag(next);
  };

  useEffect(() => {
    if (!drag) return;
    const pointerId = drag.id;

    const onMoveWin = (e: globalThis.PointerEvent) => {
      const d = live.current;
      if (!d || e.pointerId !== pointerId) return;
      const box = scrollRef?.current;
      // Nudge scroll when dragging near the top or bottom edge of a scrollable list.
      if (box) {
        const rect = box.getBoundingClientRect();
        if (e.clientY < rect.top + 36) box.scrollTop -= 12;
        else if (e.clientY > rect.bottom - 36) box.scrollTop += 12;
      }
      const scrollNow = box?.scrollTop ?? d.scroll0;
      update({ ...d, dy: e.clientY - d.y0 + (scrollNow - d.scroll0) });
    };

    const finish = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const d = live.current;
      update(null);
      if (!d || e.type === "pointercancel") return;
      const { first: lo, last: hi } = boundsRef.current;
      const to = Math.min(hi, Math.max(lo, d.from + Math.round(d.dy / d.h)));
      if (to !== d.from) moveRef.current(d.from, to);
    };

    window.addEventListener("pointermove", onMoveWin);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    return () => {
      window.removeEventListener("pointermove", onMoveWin);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }, [drag !== null, scrollRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const target = drag ? Math.min(last, Math.max(first, drag.from + Math.round(drag.dy / drag.h))) : -1;

  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < i && i <= target) return -drag.h;
    if (target <= i && i < drag.from) return drag.h;
    return 0;
  };

  const rowClass = (i: number) =>
    drag?.from === i
      ? "relative z-10 scale-[1.02] rounded-xl bg-[var(--card)] shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
      : drag
        ? "relative transition-transform duration-150"
        : "relative";

  const rowStyle = (i: number) => ({ transform: `translateY(${drag?.from === i ? drag.dy : shift(i)}px)` });

  const handleProps = (i: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
      const h = e.currentTarget.closest("li")?.getBoundingClientRect().height || 56;
      const scroll0 = scrollRef?.current?.scrollTop ?? 0;
      update({ id: e.pointerId, from: i, y0: e.clientY, scroll0, dy: 0, h });
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === "ArrowUp" && i > first) {
        e.preventDefault();
        moveRef.current(i, i - 1);
      } else if (e.key === "ArrowDown" && i < last) {
        e.preventDefault();
        moveRef.current(i, i + 1);
      }
    },
  });

  return { dragging: drag !== null, activeIndex: drag?.from ?? -1, rowClass, rowStyle, handleProps };
}
