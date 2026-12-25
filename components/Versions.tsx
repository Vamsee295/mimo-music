"use client";
// "Wrong version?": the YouTube videos that could be this song; tap one and Mimo plays that from now on.
// Opened from any song's ⋯ menu with openVersions(track); drawn once, in the layout.
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { ytKey } from "@/lib/library";
import { canSignIn } from "@/lib/account";
import { askSignIn } from "./GoogleSignIn";
import { BACK_EVENT } from "@/lib/native";
import type { Track } from "@/lib/store";
import { useData } from "@/lib/useData";
import { pickVersion, savedVersion, versions } from "@/lib/youtube";
import { compact } from "./Discover";
import { Icon } from "./Icon";
import { useBack } from "./playerMotion";
import { toast } from "./Swipe";
import { fmt } from "./TrackRow";

/** The player listens: the song it's playing now has another video. */
export const VERSION_EVENT = "mimo:version";
const useOpen = create<{ track: Track | null }>(() => ({ track: null }));
export const openVersions = (track: Track) => (ytKey() ? useOpen.setState({ track }) : canSignIn ? askSignIn() : toast("Add your free YouTube key in Settings first"));
/** Songs whose video can be chosen: not your own files, and not a video picked from YouTube itself. */
export const hasVersions = (t: Track) => /^\d+$/.test(t.id);

export function Versions() {
  const track = useOpen((s) => s.track);
  return track && <Sheet track={track} />;
}

function Sheet({ track }: { track: Track }) {
  const close = () => useOpen.setState({ track: null });
  const { data, error } = useData(`versions:${track.id}`, () => versions(track, ytKey()));
  const box = useRef<HTMLDivElement>(null);
  const now = savedVersion(track.id);
  useBack(BACK_EVENT, close);
  useEffect(() => void box.current?.focus(), []);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Versions of ${track.title}`} ref={box} tabIndex={-1} onKeyDown={(e) => e.key === "Escape" && close()} className="theme-dark fixed inset-0 z-[90] text-white outline-none">
      <button aria-label="Close" onClick={close} className="fade-in absolute inset-0 cursor-default bg-black/50" />
      <div className="mini-in glass-thick absolute inset-x-0 bottom-0 mx-auto flex max-h-[80dvh] max-w-xl flex-col rounded-t-[28px] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] font-bold tracking-tight">Pick the right version</h2>
            <p className="truncate text-[14px] text-white/65">{track.title} · {fmt(track.duration)}</p>
          </div>
          <button onClick={close} aria-label="Close" className="-mr-2 -mt-1 grid size-11 place-items-center rounded-full">
            <Icon name="close" className="size-6" />
          </button>
        </div>
        <ul className="no-scrollbar min-h-[220px] overflow-y-auto overscroll-contain px-3">
          {!data && !error && <li role="status" className="px-3 py-10 text-center text-[15px] text-white/65">Looking on YouTube…</li>}
          {error && <li className="px-3 py-10 text-center text-[15px] text-white/75">YouTube didn&apos;t answer. Check your connection, or today&apos;s free searches may be used up (they come back at 1:30 PM).</li>}
          {data && !data.length && <li className="px-3 py-10 text-center text-[15px] text-white/75">YouTube has nothing for this song.</li>}
          {data?.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => {
                  pickVersion(track.id, c.id);
                  dispatchEvent(new CustomEvent(VERSION_EVENT, { detail: track.id }));
                  toast("Saved. This version plays from now on");
                  close();
                }}
                aria-current={c.id === now || undefined}
                className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left active:bg-white/10 ${c.id === now ? "bg-white/10" : ""}`}
              >
                <img src={`https://i.ytimg.com/vi/${c.id}/mqdefault.jpg`} alt="" loading="lazy" className="aspect-video w-[104px] shrink-0 rounded-lg bg-white/10 object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-medium leading-snug">{c.title}</span>
                  <span className="block truncate text-[13px] text-white/60">{[c.channel.replace(/ - Topic$/, ""), fmt(c.seconds), c.views && `${compact(c.views)} views`].filter(Boolean).join(" · ")}</span>
                </span>
                {c.id === now && <Icon name="check" className="mr-1 size-5 shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
