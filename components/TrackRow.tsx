"use client";
import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useLibrary } from "@/lib/library";
import { usePlayer, type Track } from "@/lib/store";
import { Icon } from "./Icon";
import { useGrow } from "./Lazy";
import { Explicit } from "./ui";
import { PlayingBars } from "./playerMotion";
import { Swipe, queueSong, toast } from "./Swipe";
import { LibraryPicker } from "./AddToLibrary";
import { canDownload, download, removeDownload, useDownloading } from "@/lib/downloads";
import { requestSong, useParty } from "@/lib/party";
import { radioAfter } from "@/lib/radio";
import { shareSong } from "@/lib/native";
import { hasVersions, openVersions } from "./Versions";

export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A song, then others like it (Autoplay lines them up; with Autoplay off they're added here). */
const startRadio = async (t: Track) => {
  usePlayer.getState().playList([t], 0);
  toast("Starting radio…");
  if (!useLibrary.getState().settings.autoplay) usePlayer.getState().appendMany(await radioAfter(t, new Set([t.id])));
};

/** Apple-style ⋯ menu: a glass card that grows out of the button. */
export function TrackMenu({ track, onRemove, removeLabel = "Remove from Playlist" }: { track: Track; onRemove?: () => void; removeLabel?: string }) {
  const [open, setOpen] = useState<false | "main" | "library">(false);
  const [at, setAt] = useState({ left: 0, gap: 0, up: false }); // the menu grows out of its ⋯ button
  const liked = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  const saved = useLibrary((s) => s.songs.some((t) => t.id === track.id));
  const isDownloaded = useLibrary((s) => s.downloads.some((t) => t.id === track.id));
  const downloading = useDownloading(track.id);
  const guest = useParty((p) => p.status === "live" && p.role === "guest");
  const close = () => setOpen(false);
  const act = (fn: () => void) => () => (fn(), close());
  const item = "flex w-full items-center gap-3.5 px-5 py-2.5 text-left hover:bg-ink/10 active:bg-ink/10";

  return (
    <div className="relative">
      <button
        onClick={(e) => {
          // right-aligned to the button; upwards in the lower half of the screen
          const r = e.currentTarget.getBoundingClientRect();
          const up = r.top > innerHeight / 2;
          setAt({ left: Math.max(12, Math.min(r.right - 260, innerWidth - 272)), gap: up ? innerHeight - r.top + 4 : r.bottom + 4, up });
          setOpen("main");
        }}
        aria-label="More options" className="tap grid size-8 place-items-center text-ink/60 hover:text-ink">
        <Icon name="more" />
      </button>
      {/* Drawn at the top of the page, not inside the row: a swipeable row slides with a transform, and
          that pinned the "fixed" sheet to the row — it opened below the screen, behind the player bar. */}
      {open &&
        createPortal(
        <>
          <button aria-label="Close menu" className="fade-in fixed inset-0 z-[80] cursor-default bg-black/30 md:bg-transparent" onClick={close} />
          {/* the empty space beside the menu gives way first, so every option shows wherever the song is on screen */}
          <div style={{ left: at.left }} className={`pointer-events-none fixed inset-y-0 z-[81] flex w-[260px] pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] ${at.up ? "flex-col-reverse" : "flex-col"}`}>
          <div style={{ height: `calc(${at.gap}px - ${at.up ? "0.75rem" : "env(safe-area-inset-top) - 0.75rem"})` }} className="shrink-[9999]" />
          <div
            style={{ transformOrigin: at.up ? "bottom right" : "top right" }}
            className={`pop-in glass-thick no-scrollbar pointer-events-auto min-h-0 overflow-y-auto rounded-[26px] py-2 text-[16px] ${open === "library" ? "max-h-[60vh]" : ""}`}
          >
            {open === "main" ? (
              <>
                {/* party guests: the host picks the songs, so "Send to party" below replaces these */}
                {!guest && (
                  <>
                    <button className={item} onClick={act(() => queueSong(track, true))}><Icon name="queue" className="size-[22px] shrink-0" /> Play Next</button>
                    <button className={item} onClick={act(() => queueSong(track, false))}><Icon name="queueLast" className="size-[22px] shrink-0" /> Add to Queue</button>
                  </>
                )}
                <button className={item} onClick={() => setOpen("library")}>
                  <Icon name={saved ? "check" : "plus"} className="size-[22px] shrink-0" />
                  {saved ? "In Library" : "Add to Library"} <Icon name="right" className="ml-auto size-4" />
                </button>
                {guest && (
                  <button className={item} onClick={act(() => requestSong(track) && toast(`Sent “${track.title}” to the host`))}>
                    <Icon name="radio" className="size-[22px] shrink-0" />
                    Send to party
                  </button>
                )}
                <button className={item} onClick={act(() => useLibrary.getState().toggleLike(track))}>
                  <Icon name={liked ? "heart" : "heartOutline"} className="size-[22px] shrink-0" />
                  {liked ? "Unlove" : "Love"}
                </button>
                {canDownload() && (
                  <button
                    className={item}
                    disabled={downloading}
                    onClick={act(() => {
                      if (isDownloaded) return void (removeDownload(track), toast("Download removed"));
                      toast(`Downloading “${track.title}”…`);
                      download(track).then(
                        () => toast(`Downloaded “${track.title}” — plays offline`),
                        (e: Error) => toast(`Couldn't download: ${e.message}`),
                      );
                    })}
                  >
                    <Icon name={isDownloaded ? "check" : "download"} className="size-[22px] shrink-0" />
                    {downloading ? "Downloading…" : isDownloaded ? "Remove Download" : "Download"}
                  </button>
                )}
                {onRemove && <button className={`${item} text-danger`} onClick={act(onRemove)}><Icon name="trash" className="size-[22px] shrink-0" /> {removeLabel}</button>}
                <div className="mx-5 my-1.5 border-t border-ink/15" />
                {!guest && <button className={item} onClick={act(() => void startRadio(track))}><Icon name="radio" className="size-[22px] shrink-0" /> Start Radio</button>}
                <button className={item} onClick={act(() => void shareSong(track))}><Icon name="share" className="size-[22px] shrink-0" /> Share</button>
                {hasVersions(track) && <button className={item} onClick={act(() => openVersions(track))}><Icon name="video" className="size-[22px] shrink-0" /> Wrong Version?</button>}
                <button className={item} onClick={act(() => (useLibrary.getState().dislike(track), toast("Autoplay and radio will leave this song out")))}><Icon name="mute" className="size-[22px] shrink-0" /> Suggest Less</button>
                {track.albumId && <Link prefetch={false} className={item} href={`/album?id=${track.albumId}`} onClick={close}><Icon name="library" className="size-[22px] shrink-0" /> Go to Album</Link>}
                {track.artistId && <Link prefetch={false} className={item} href={`/artist?id=${track.artistId}`} onClick={close}><Icon name="mic" className="size-[22px] shrink-0" /> Go to Artist</Link>}
              </>
            ) : (
              <LibraryPicker track={track} row={item} onDone={close} />
            )}
          </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

/** A song's little cover; dancing bars on top while it's the one playing. */
export function SongArt({ track, big }: { track: Track; big?: boolean }) {
  const current = usePlayer((s) => s.queue[s.index]?.id === track.id);
  const playing = usePlayer((s) => s.playing);
  return (
    <span className={`relative block shrink-0 ${big ? "aspect-square w-full" : "size-12"}`}>
      <img src={track.art.replace("600x600", big ? "400x400" : "100x100").replace("maxresdefault", "mqdefault")} alt="" loading="lazy" draggable={false} className={`cover size-full bg-card object-cover ${big ? "rounded-xl" : "rounded-lg"}`} />
      {current && (
        <span className={`absolute inset-0 grid place-items-center bg-black/55 text-white ${big ? "rounded-xl" : "rounded-lg"}`}>
          <PlayingBars on={playing} />
        </span>
      )}
    </span>
  );
}

/** Song list row. `album` mode = numbered, no artwork (album page). */
export function TrackRow({
  track,
  n,
  onPlay,
  album,
  onRemove,
  removeLabel,
}: {
  track: Track;
  n: number;
  onPlay: () => void;
  album?: boolean;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const current = usePlayer((s) => s.queue[s.index]?.id === track.id);
  const playing = usePlayer((s) => s.playing);
  const liked = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  const playNextOnSwipe = useLibrary((s) => s.settings.swipePlayNext);

  return (
    <Swipe
      dir="right"
      label={playNextOnSwipe ? "Play next" : "Add to queue"}
      icon="queue"
      tone="note"
      onSwipe={() => queueSong(track, playNextOnSwipe)}
    >
    <div
      // long-press (Android sends it as a context menu) or right-click opens the ⋯ menu, like a native app
      onContextMenu={(e) => {
        const more = e.currentTarget.querySelector<HTMLButtonElement>('[aria-label="More options"]');
        if (!more) return;
        e.preventDefault();
        navigator.vibrate?.(10);
        more.click();
      }}
      className={`group grid items-center gap-3 [contain-intrinsic-size:auto_60px] [content-visibility:auto] rounded-lg py-1.5 hover:bg-ink/[0.05] md:px-2 ${album ? "grid-cols-[1.5rem_1fr_2.5rem_2rem] md:grid-cols-[2rem_1fr_2rem_3rem_2rem]" : "grid-cols-[1fr_2rem] md:grid-cols-[1fr_2rem_3rem_2rem] lg:grid-cols-[1fr_1fr_2rem_3rem_2rem]"}`}
    >
      {album && (
        <button onClick={onPlay} aria-label={`Play ${track.title}`} className="tap grid place-items-center text-sm tabular-nums text-ink/62">
          {current ? (
            <PlayingBars on={playing} />
          ) : (
            <>
              <span className="group-hover:hidden">{n}</span>
              <Icon name="play" className="hidden size-4 text-ink group-hover:block" />
            </>
          )}
        </button>
      )}
      <button onClick={onPlay} className="flex min-w-0 items-center gap-3 text-left">
        {!album && <SongArt track={track} />}
        <span className="min-w-0">
          <span className={`block truncate text-[16px] font-medium md:text-[15px] ${current ? "text-accent" : ""}`}>
            {track.title}
            {track.explicit && <Explicit />}
          </span>
          {(!album || track.artist) && <span className="block truncate text-[14px] text-ink/62 md:text-[13px]">{track.artist}</span>}
        </span>
      </button>
      {!album &&
        (track.albumId ? (
          <Link prefetch={false} href={`/album?id=${track.albumId}`} className="hidden truncate text-[13px] text-ink/62 hover:underline lg:block">
            {track.album}
          </Link>
        ) : (
          <span className="hidden truncate text-[13px] text-ink/62 lg:block">{track.album}</span>
        ))}
      {/* phones: Love is in the ⋯ menu; the length only shows on albums (no cover there), so titles get the room */}
      <button
        onClick={() => useLibrary.getState().toggleLike(track)}
        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
        aria-pressed={liked}
        className={`tap hidden size-8 place-items-center rounded-full transition active:scale-90 md:grid ${
          liked ? "text-accent" : "text-ink/30 hover:text-ink md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        }`}
      >
        <Icon name={liked ? "heart" : "heartOutline"} className="size-[18px]" />
      </button>
      <span className={`text-right text-[13px] tabular-nums text-ink/62 md:block md:text-xs ${album ? "" : "hidden"}`}>{fmt(track.duration)}</span>
      <TrackMenu track={track} onRemove={onRemove} removeLabel={removeLabel} />
    </div>
    </Swipe>
  );
}

export function TrackList({
  tracks,
  album,
  onRemove,
  removeLabel,
  single,
  onPick,
}: {
  tracks: Track[];
  album?: boolean;
  /** Search results: play just the tapped song (Autoplay lines up related ones), not every match */
  single?: boolean;
  onPick?: (t: Track) => void;
  onRemove?: (i: number) => void;
  removeLabel?: string;
}) {
  const playList = usePlayer((s) => s.playList);
  const { count, more } = useGrow(tracks.length);
  return (
    <>
    <div className={`rows ${album ? "[--inset:2.25rem]" : "[--inset:3.75rem]"}`}>
      {tracks.slice(0, count).map((t, i) => (
        <TrackRow
          key={`${t.id}:${i}`}
          track={t}
          n={t.n ?? i + 1}
          album={album}
          onPlay={() => (onPick?.(t), single ? playList([t], 0) : playList(tracks, i))}
          onRemove={onRemove && (() => onRemove(i))}
          removeLabel={removeLabel}
        />
      ))}
    </div>
    {more}
    </>
  );
}
