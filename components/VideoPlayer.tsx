"use client";
// Watching a music video: YouTube's own player, visible, with the rest of the shelf below it. Without a YouTube key (or
// when a label blocks its video outside YouTube) Apple's short clip plays instead. The song you had on pauses meanwhile.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { searchSongs, type Video } from "@/lib/api";
import { cleanTitle } from "@/lib/extras";
import { ytKey } from "@/lib/library";
import { canSignIn } from "@/lib/account";
import { BACK_EVENT } from "@/lib/native";
import { usePlayer } from "@/lib/store";
import { findClip, loadYT, titleMatch } from "@/lib/youtube";
import { Icon } from "./Icon";
import { useBack } from "./playerMotion";
import { toast } from "./Swipe";
import { btnSecondary } from "./ui";

const useVideo = create<{ now: Video | null; list: Video[]; resume: boolean }>(() => ({ now: null, list: [], resume: false }));

export function openVideo(now: Video, list: Video[]) {
  const p = usePlayer.getState();
  useVideo.setState({ now, list, resume: p.playing });
  p.setPlaying(false);
}

export function VideoPlayer() {
  const now = useVideo((s) => s.now);
  return now && <Watch key="watch" video={now} />;
}

function Watch({ video }: { video: Video }) {
  const list = useVideo((s) => s.list);
  const mount = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  // what's on for which video, so a new video starts clean without resetting state by hand
  const [stage, setStage] = useState<{ id: string; show: "yt" | "clip" | "none"; note?: string }>();
  const show = stage?.id === video.id ? stage.show : "wait";
  const note = stage?.id === video.id ? stage.note : undefined;
  const close = (resume = useVideo.getState().resume) => {
    useVideo.setState({ now: null });
    if (resume) usePlayer.getState().setPlaying(true);
  };
  useBack(BACK_EVENT, () => close());

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    page.current?.focus();
    return () => before?.focus();
  }, []);

  useEffect(() => {
    let live = true;
    let player: YT.Player | undefined;
    const box = mount.current!;
    const clip = (note: string) => live && setStage({ id: video.id, show: video.preview ? "clip" : "none", note });
    page.current?.scrollTo({ top: 0 });
    (async () => {
      const key = ytKey();
      if (!video.yt && !key) return clip(`A short clip. ${canSignIn ? "Sign in with Google on the Account page" : "Add your YouTube key in Settings"} for the full video.`);
      const id = await findClip(video, key).catch(() => null);
      if (!live) return;
      if (!id) return clip("The full video isn't on YouTube, so this is a short clip.");
      const api = await loadYT();
      if (!live) return;
      const el = document.createElement("div");
      box.appendChild(el);
      player = new api.Player(el, {
        videoId: id,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin } as YT.PlayerVars,
        events: {
          onStateChange: (e) => {
            if (e.data !== api.PlayerState.ENDED) return;
            const { list, now } = useVideo.getState();
            const next = list[list.findIndex((v) => v.id === now?.id) + 1];
            if (next) useVideo.setState({ now: next });
          },
          onError: () => clip("Its owner doesn't allow this video outside YouTube, so this is a short clip."),
        },
      });
      setStage({ id: video.id, show: "yt" });
    })();
    return () => {
      live = false;
      player?.destroy();
      box.replaceChildren();
    };
  }, [video]);

  const listen = async () => {
    const title = cleanTitle(video.title);
    const found = await searchSongs(`${title} ${video.artist.split(/,|&/)[0]}`, 10).catch(() => []);
    const song = found.find((t) => titleMatch(title, t.title) >= 0.6);
    if (!song) return toast("Couldn't find the song for this video");
    close(false);
    usePlayer.getState().playList([song], 0);
  };

  const rest = list.filter((v) => v.id !== video.id);
  return (
    <div ref={page} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Video: ${video.title}`} onKeyDown={(e) => e.key === "Escape" && close()} className="theme-dark mini-in no-scrollbar fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-black text-white outline-none">
      <div className="mx-auto max-w-4xl pb-[max(2rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
        <div className="sticky top-0 z-10 bg-black">
          <div className="flex h-12 items-center justify-between px-4">
            <p className="text-[15px] font-semibold">Music video</p>
            <button onClick={() => close()} aria-label="Close video" className="-mr-2 grid size-11 place-items-center rounded-full">
              <Icon name="close" className="size-6" />
            </button>
          </div>
          <div className="relative aspect-video w-full overflow-hidden bg-[#111]">
            <img src={video.art} alt="" className="absolute inset-0 size-full object-cover opacity-50" />
            {show === "wait" && <span role="status" aria-label="Loading video" className="absolute inset-0 m-auto size-9 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />}
            {show === "clip" && <video key={video.id} src={video.preview} poster={video.art} autoPlay playsInline controls className="absolute inset-0 size-full bg-black object-contain" />}
            {show === "none" && <p className="absolute inset-0 grid place-items-center px-8 text-center text-[15px]">This video isn&apos;t available here.</p>}
            <div ref={mount} className="absolute inset-0 [&>iframe]:size-full" />
          </div>
        </div>
        <div className="px-4 pt-4">
          <h2 className="line-clamp-2 text-[21px] font-bold leading-tight tracking-tight">{video.title}</h2>
          <p className="mt-1 text-[15px] text-white/65">{video.artist}</p>
          {note && <p className="mt-2 text-[13px] text-white/55">{note}</p>}
          <div className="mt-4 flex gap-3">
            <button onClick={listen} className={btnSecondary}>
              <Icon name="note" className="size-5" /> Play the song
            </button>
            {video.artistId && (
              <Link prefetch={false} href={`/artist?id=${video.artistId}`} onClick={() => close()} className={btnSecondary}>
                <Icon name="mic" className="size-5" /> Artist
              </Link>
            )}
          </div>
          {rest.length > 0 && <h3 className="mb-1 mt-8 text-[18px] font-semibold tracking-tight">More videos</h3>}
          <ul>
            {rest.slice(0, 20).map((v) => (
              <li key={v.id}>
                <button onClick={() => useVideo.setState({ now: v })} className="flex w-full items-center gap-3 py-2 text-left">
                  <img src={v.art} alt="" loading="lazy" className="cover aspect-video w-[124px] shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[15px] font-medium leading-snug">{v.title}</span>
                    <span className="block truncate text-[13px] text-white/55">{v.artist}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
