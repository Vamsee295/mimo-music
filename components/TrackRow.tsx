"use client";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLibrary } from "@/lib/library";
import { usePlayer, type Track } from "@/lib/store";
import { Icon } from "./Icon";
import { Explicit } from "./ui";
import { Swipe, toast } from "./Swipe";
import { LibraryPicker } from "./AddToLibrary";
import { canDownload, download, removeDownload, useDownloading } from "@/lib/downloads";
import { requestSong, useParty } from "@/lib/party";

export const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Apple-style ⋯ menu. Desktop: popover. Phone: bottom sheet. */
export function TrackMenu({ track, onRemove, removeLabel = "Remove from Playlist" }: { track: Track; onRemove?: () => void; removeLabel?: string }) {
  const [open, setOpen] = useState<false | "main" | "library">(false);
  const [at, setAt] = useState({ x: 0, y: 0 }); // computer: the menu opens by the ⋯ button
  const liked = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  const saved = useLibrary((s) => s.songs.some((t) => t.id === track.id));
  const isDownloaded = useLibrary((s) => s.downloads.some((t) => t.id === track.id));
  const downloading = useDownloading(track.id);
  const guest = useParty((p) => p.status === "live" && p.role === "guest");
  const close = () => setOpen(false);
  const act = (fn: () => void) => () => (fn(), close());
  const item = "flex w-full items-center gap-3 px-4 py-3 text-left font-medium hover:bg-accent hover:text-paper md:py-2";

  return (
    <div className="relative">
      <button
        onClick={(e) => {
          // kept inside the window: right-aligned to the button, flipped up when there's no room below
          const r = e.currentTarget.getBoundingClientRect();
          setAt({ x: Math.max(8, Math.min(r.right - 224, innerWidth - 232)), y: r.bottom + 360 > innerHeight ? Math.max(8, r.top - 368) : r.bottom + 4 });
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
          <button aria-label="Close menu" className="fixed inset-0 z-[80] cursor-default bg-black/40 md:bg-transparent" onClick={close} />
          <div
            style={{ "--x": `${at.x}px`, "--y": `${at.y}px` } as CSSProperties}
            className="pop-in sheet brut fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[81] max-h-[80vh] overflow-y-auto rounded-2xl bg-card py-1 text-[15px] md:inset-x-auto md:bottom-auto md:left-[var(--x)] md:top-[var(--y)] md:w-56 md:rounded-xl md:text-sm"
          >
            <div className="flex items-center gap-3 border-b border-ink/10 px-4 py-3 md:hidden">
              <img src={track.art} alt="" className="size-10 rounded" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{track.title}</span>
                <span className="block truncate text-sm text-ink/50">{track.artist}</span>
              </span>
            </div>
            {open === "main" ? (
              <>
                {/* party guests: the host picks the songs, so "Send to party" below replaces these */}
                {!guest && (
                  <>
                    <button className={item} onClick={act(() => (usePlayer.getState().playNext(track), toast(`“${track.title}” plays next`)))}>Play Next</button>
                    <button className={item} onClick={act(() => (usePlayer.getState().addToQueue(track), toast(`Added “${track.title}” to queue`)))}>Add to Queue</button>
                  </>
                )}
                <button className={item} onClick={() => setOpen("library")}>
                  <Icon name={saved ? "check" : "plus"} className="size-4 text-[var(--accent)]" />
                  {saved ? "In Library" : "Add to Library"} <Icon name="right" className="ml-auto size-4" />
                </button>
                {guest && (
                  <button className={item} onClick={act(() => requestSong(track) && toast(`Sent “${track.title}” to the host`))}>
                    <Icon name="radio" className="size-4 text-[var(--accent)]" />
                    Send to party
                  </button>
                )}
                <button className={item} onClick={act(() => useLibrary.getState().toggleLike(track))}>
                  <Icon name={liked ? "heart" : "heartOutline"} className="size-4 text-[var(--accent)]" />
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
                    <Icon name={isDownloaded ? "check" : "down"} className="size-4 text-[var(--accent)]" />
                    {downloading ? "Downloading…" : isDownloaded ? "Remove Download" : "Download"}
                  </button>
                )}
                {onRemove && <button className={item} onClick={act(onRemove)}>{removeLabel}</button>}
                <div className="my-1 border-t border-ink/10" />
                {track.albumId && <Link prefetch={false} className={item} href={`/album?id=${track.albumId}`} onClick={close}>Go to Album</Link>}
                {track.artistId && <Link prefetch={false} className={item} href={`/artist?id=${track.artistId}`} onClick={close}>Go to Artist</Link>}
              </>
            ) : (
              <LibraryPicker track={track} row={item} onDone={close} />
            )}
          </div>
        </>,
        document.body,
      )}
    </div>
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
      onSwipe={() => {
        if (playNextOnSwipe) {
          usePlayer.getState().playNext(track);
          toast(`“${track.title}” plays next`);
        } else {
          usePlayer.getState().addToQueue(track);
          toast(`Added “${track.title}” to queue`);
        }
      }}
    >
    <div
      className={`group grid items-center gap-3 border-b-2 border-dashed border-ink/12 px-2 py-2 hover:bg-ink/[0.05] ${album ? "grid-cols-[2rem_1fr_2rem_3rem_2rem]" : "grid-cols-[1fr_2rem_3rem_2rem] lg:grid-cols-[1fr_1fr_2rem_3rem_2rem]"}`}
    >
      {album && (
        <button onClick={onPlay} aria-label={`Play ${track.title}`} className="grid place-items-center font-mono text-xs tabular-nums text-ink/45">
          {current ? (
            <Icon name={playing ? "volume" : "play"} className="size-4 text-[var(--accent)]" />
          ) : (
            <>
              <span className="group-hover:hidden">{String(n).padStart(2, "0")}</span>
              <Icon name="play" className="hidden size-4 text-ink group-hover:block" />
            </>
          )}
        </button>
      )}
      <button onClick={onPlay} className="flex min-w-0 items-center gap-3 text-left">
        {!album && <img src={track.art.replace("600x600", "100x100")} alt="" loading="lazy" draggable={false} className="size-11 shrink-0 rounded-lg border-2 border-[var(--line)] bg-ink/5" />}
        <span className="min-w-0">
          <span className={`block truncate text-[15px] font-medium ${current ? "text-accent" : ""}`}>
            {track.title}
            {track.explicit && <Explicit />}
          </span>
          {(!album || track.artist) && <span className="block truncate text-[13px] text-ink/50">{track.artist}</span>}
        </span>
      </button>
      {!album &&
        (track.albumId ? (
          <Link prefetch={false} href={`/album?id=${track.albumId}`} className="hidden truncate text-[13px] text-ink/50 hover:underline lg:block">
            {track.album}
          </Link>
        ) : (
          <span className="hidden truncate text-[13px] text-ink/50 lg:block">{track.album}</span>
        ))}
      <button
        onClick={() => useLibrary.getState().toggleLike(track)}
        aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
        aria-pressed={liked}
        className={`tap grid size-8 place-items-center rounded-full transition active:scale-90 ${
          liked ? "text-accent" : "text-ink/30 hover:text-ink md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        }`}
      >
        <Icon name={liked ? "heart" : "heartOutline"} className="size-[18px]" />
      </button>
      <span className="text-right font-mono text-xs tabular-nums text-ink/50">{fmt(track.duration)}</span>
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
  return (
    <div>
      {tracks.map((t, i) => (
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
  );
}
