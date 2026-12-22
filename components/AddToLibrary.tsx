"use client";
// "Add to Library" → choose where the song goes: your Library's Songs, Liked Songs, or one of your playlists
// (or a new one). Each row shows ✓ when the song is already there; tapping toggles it. Used by every song's ⋯
// menu and by Now Playing's menu, each with its own row style.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLibrary } from "@/lib/library";
import type { Track } from "@/lib/store";
import { Icon } from "./Icon";
import { askText } from "./Ask";
import { toast } from "./Swipe";
import { btnRound } from "./ui";

export function LibraryPicker({ track, row, onDone }: { track: Track; row: string; onDone: () => void }) {
  const lib = useLibrary();
  const has = (ts: Track[]) => ts.some((t) => t.id === track.id);
  const mark = (on: boolean) => <Icon name={on ? "check" : "plus"} className="ml-auto size-4 shrink-0 opacity-80" />;
  const done = (msg: string) => (toast(msg), onDone());

  return (
    <>
      <p className="px-4 pb-1 pt-2 text-[12px] uppercase tracking-wider opacity-60">Add “{track.title}” to</p>
      <button
        className={row}
        onClick={() => {
          const on = has(lib.songs);
          lib.toggleSong(track);
          done(on ? "Removed from Library Songs" : "Added to Library Songs");
        }}
      >
        <Icon name="library" className="size-[22px] shrink-0" /> Library Songs {mark(has(lib.songs))}
      </button>
      <button
        className={row}
        onClick={() => {
          const on = has(lib.liked);
          lib.toggleLike(track);
          done(on ? "Removed from Liked Songs" : "Added to Liked Songs");
        }}
      >
        <Icon name="heart" className="size-[22px] shrink-0" /> Liked Songs {mark(has(lib.liked))}
      </button>
      {lib.playlists.map((p) => (
        <button
          key={p.id}
          className={row}
          onClick={() => {
            const at = p.tracks.findIndex((t) => t.id === track.id);
            if (at >= 0) {
              lib.removeFromPlaylist(p.id, at);
              done(`Removed from “${p.name}”`);
            } else {
              lib.addToPlaylist(p.id, track);
              done(`Added to “${p.name}”`);
            }
          }}
        >
          <Icon name="note" className="size-[22px] shrink-0" /> <span className="min-w-0 truncate">{p.name}</span> {mark(has(p.tracks))}
        </button>
      ))}
      <button
        className={row}
        onClick={async () => {
          const n = await askText("New playlist", "My Playlist", "Create");
          if (n) {
            lib.createPlaylist(n, track);
            done(`Added to “${n}”`);
          }
        }}
      >
        <Icon name="plus" className="size-[22px] shrink-0" /> New playlist…
      </button>
    </>
  );
}

/** "Add to Library" for a whole list (an artist's songs, a Deezer or themed playlist): it becomes your playlist. Saving
 *  again refreshes that playlist with the latest songs instead of making a copy. */
/** `load`: fetches the full list when tapped (`tracks` is what is saved if that fails). */
export function SaveAsPlaylist({ name, tracks: shown, cover, round, load }: { name: string; tracks: Track[]; cover?: string; round?: boolean; load?: () => Promise<Track[]> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const tracks = load ? await load().catch(() => shown) : shown;
    setBusy(false);
    const lib = useLibrary.getState();
    const old = lib.playlists.find((p) => p.name === name);
    if (old) lib.deletePlaylist(old.id);
    const id = lib.createPlaylist(name);
    if (cover) lib.editPlaylist(id, { cover });
    tracks.forEach((t) => useLibrary.getState().addToPlaylist(id, t));
    toast(old ? `Updated “${name}” · ${tracks.length} songs` : `Saved “${name}” to your Library · ${tracks.length} songs`);
    router.push(`/playlist?id=${id}`);
  };
  if (round)
    return (
      <button onClick={save} disabled={busy || !shown.length} aria-label="Add to Library" className={btnRound}>
        <Icon name="plus" className="size-6" />
      </button>
    );
  return (
    <button
      onClick={save}
      disabled={busy || !shown.length}
      className="font-semibold flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink/10 px-4 text-[14px] hover:bg-ink/[0.06] disabled:opacity-40"
    >
      <Icon name="plus" className="size-4" /> Add to Library
    </button>
  );
}

/** Several songs at once → one of your playlists, or a new one. Songs already in it are left alone. */
export function PlaylistPicker({ tracks, row, onDone }: { tracks: Track[]; row: string; onDone: () => void }) {
  const playlists = useLibrary((s) => s.playlists);
  const add = (id: string, name: string) => {
    const lib = useLibrary.getState();
    const have = new Set(lib.playlists.find((p) => p.id === id)?.tracks.map((t) => t.id));
    const fresh = tracks.filter((t) => !have.has(t.id) && !!have.add(t.id));
    fresh.forEach((t) => lib.addToPlaylist(id, t));
    toast(fresh.length ? `Added ${fresh.length} ${fresh.length === 1 ? "song" : "songs"} to “${name}”` : `Already in “${name}”`);
    onDone();
  };
  return (
    <>
      <p className="px-5 pb-1 pt-2 text-[13px] opacity-60">Add {tracks.length} {tracks.length === 1 ? "song" : "songs"} to</p>
      {playlists.map((p) => (
        <button key={p.id} className={row} onClick={() => add(p.id, p.name)}>
          <Icon name="note" className="size-[22px] shrink-0" /> <span className="min-w-0 truncate">{p.name}</span>
        </button>
      ))}
      <button
        className={row}
        onClick={async () => {
          const name = await askText("New playlist", "My Playlist", "Create");
          if (name) add(useLibrary.getState().createPlaylist(name), name);
        }}
      >
        <Icon name="plus" className="size-[22px] shrink-0" /> New playlist
      </button>
    </>
  );
}
