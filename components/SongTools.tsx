"use client";
// Find and sort inside an album, playlist or Liked Songs.
import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { arrange, SORTS, type Sort } from "@/lib/arrange";
import type { Track } from "@/lib/store";
import { Icon } from "./Icon";

/** `sorted`: for the Play button. `shown`: sorted and searched. `at(i)`: where shown song i sits in the original list. */
export function useSongTools(tracks: Track[]) {
  const [sort, setSort] = useState<Sort>("default");
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState(false);
  const [menu, setMenu] = useState<CSSProperties | null>(null);
  const shown = arrange(tracks, sort, finding ? q : "");
  const round = "grid size-10 shrink-0 place-items-center rounded-full transition-colors";
  const close = () => (setFinding(false), setQ(""));

  const tools = tracks.length > 4 && (
    <div className="mb-2 flex h-11 items-center justify-end gap-2">
      {finding ? (
        <label className="fade-in flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-ink/10 pl-3.5 pr-1">
          <Icon name="search" className="size-[18px] shrink-0 text-ink/60" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => (e.key === "Escape" ? close() : e.key === "Enter" && e.currentTarget.blur())}
            enterKeyHint="search"
            placeholder="Find a song here"
            aria-label="Find a song in this list"
            className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink/45"
          />
          <button onClick={close} aria-label="Close search" className="grid size-9 shrink-0 place-items-center text-ink/60">
            <Icon name="close" className="size-4" />
          </button>
        </label>
      ) : (
        <button onClick={() => setFinding(true)} aria-label="Find a song in this list" className={`${round} bg-ink/10`}>
          <Icon name="search" className="size-5" />
        </button>
      )}
      <button
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.top > innerHeight / 2;
          setMenu({ right: Math.max(12, document.documentElement.clientWidth - r.right), ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }), transformOrigin: up ? "bottom right" : "top right" });
        }}
        aria-label={`Sort: ${SORTS.find(([id]) => id === sort)![1]}`}
        aria-haspopup="menu"
        className={`${round} ${sort === "default" ? "bg-ink/10" : "bg-ink text-paper"}`}
      >
        <Icon name="sort" className="size-5" />
      </button>
      {menu &&
        createPortal(
          <>
            <button aria-label="Close menu" className="fade-in fixed inset-0 z-[80] cursor-default bg-black/30 md:bg-transparent" onClick={() => setMenu(null)} />
            <div role="menu" style={menu} className="pop-in glass-thick fixed z-[81] w-[240px] rounded-[26px] py-2 text-[16px]">
              {SORTS.map(([id, label]) => (
                <button key={id} role="menuitemradio" aria-checked={sort === id} onClick={() => (setSort(id), setMenu(null))} className="flex w-full items-center justify-between px-5 py-2.5 text-left hover:bg-ink/10 active:bg-ink/10">
                  {label}
                  {sort === id && <Icon name="check" className="size-5" />}
                </button>
              ))}
            </div>
          </>,
          document.body,
        )}
    </div>
  );

  return {
    tools,
    sorted: sort === "default" ? tracks : arrange(tracks, sort).map((x) => x.track),
    shown: shown.map((x) => x.track),
    at: (i: number) => shown[i].i,
    none: !!tracks.length && !shown.length && <p className="py-10 text-center text-[15px] text-ink/60">No songs here match “{q.trim()}”.</p>,
  };
}
