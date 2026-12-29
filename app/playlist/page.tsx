"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLibrary, type Playlist } from "@/lib/library";
import { reorderList } from "@/lib/arrange";
import { search } from "@/lib/api";
import { useData } from "@/lib/useData";
import { cropPhoto } from "@/components/CropPhoto";
import { PhotoPick } from "@/components/PhotoPick";
import { TrackList } from "@/components/TrackRow";
import { useSongTools } from "@/components/SongTools";
import { useDragReorder } from "@/components/useDragReorder";
import { Icon } from "@/components/Icon";
import { askConfirm } from "@/components/Ask";
import { toast } from "@/components/Swipe";
import { PlaylistCover } from "@/components/LibraryGrid";
import { btnRound, CoverHero, PlayShuffle } from "@/components/ui";

export default function PlaylistPage() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const router = useRouter();
  const p = useLibrary((s) => s.playlists.find((x) => x.id === id));
  const { deletePlaylist, removeFromPlaylist } = useLibrary.getState();
  // a new, empty playlist opens with the song finder; it stays open while you add
  const [adding, setAdding] = useState(() => !useLibrary.getState().playlists.find((x) => x.id === id)?.tracks.length);
  const wantEdit = params.get("edit") === "1";
  const [editing, setEditing] = useState(false); // "Edit playlist" button on this page
  const showEdit = editing || wantEdit;

  const closeEdit = () => {
    setEditing(false);
    if (wantEdit) router.replace(`/playlist?id=${id}`, { scroll: false });
  };

  const songs = useSongTools(p?.tracks ?? []);

  if (!p) return <p className="text-ink/62">Playlist not found.</p>;
  const minutes = Math.round(p.tracks.reduce((n, t) => n + t.duration, 0) / 60);

  return (
    <>
      <CoverHero
        art={p.cover ?? p.tracks[0]?.art}
        cover={
          <PhotoPick label="Choose a cover from your gallery" size={480} onPick={(cover) => (useLibrary.getState().editPlaylist(p.id, { cover }), toast("Cover changed"))} className="[&>label]:bottom-3 [&>label]:right-3">
            <button onClick={() => setEditing(true)} aria-label="Edit details" className="block w-full">
              <PlaylistCover p={p} />
            </button>
          </PhotoPick>
        }
        title={p.name}
        sub={p.desc && <p className="mt-1 text-[15px] text-ink/70">{p.desc}</p>}
        meta={`Playlist · ${p.tracks.length} ${p.tracks.length === 1 ? "song" : "songs"}${p.tracks.length ? ` · ${minutes} min` : ""}`}
      >
        <PlayShuffle tracks={songs.sorted}>
          <button onClick={() => setAdding(true)} aria-label="Add songs" className={btnRound}>
            <Icon name="plus" className="size-6" />
          </button>
        </PlayShuffle>
        <div className="mt-3 flex justify-center gap-6 text-[14px] text-ink/70 md:justify-start">
          <button onClick={() => setEditing(true)} className="tap flex items-center gap-1.5 py-1">
            <Icon name="pencil" className="size-[18px]" /> Edit playlist
          </button>
          <button
            className="tap flex items-center gap-1.5 py-1"
            onClick={async () => {
              if (await askConfirm(`Delete “${p.name}”?`)) {
                deletePlaylist(p.id);
                router.push("/library?tab=library");
              }
            }}
          >
            <Icon name="trash" className="size-[18px]" /> Delete
          </button>
        </div>
      </CoverHero>

      {songs.tools}
      {songs.none || (!!p.tracks.length && <TrackList tracks={songs.shown} onRemove={(i) => removeFromPlaylist(p.id, songs.at(i))} />)}
      {adding && <Finder p={p} onClose={() => setAdding(false)} />}
      {showEdit && <DetailsDialog p={p} onClose={closeEdit} />}
    </>
  );
}

/** "Let's find something for your playlist": search the catalog and add songs in place. */
function Finder({ p, onClose }: { p: Playlist; onClose?: () => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const res = useData(debounced ? `search:${debounced}` : null, () => search(debounced));
  const inList = new Set(p.tracks.map((t) => t.id));

  return (
    <section className="mt-8 border-t border-ink/15 pt-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 className="font-bold tracking-tight text-[20px] md:text-[24px]">Let&apos;s find something for your playlist</h2>
        {onClose && (
          <button onClick={onClose} aria-label="Close search" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/[0.06]">
            <Icon name="close" className="size-5" />
          </button>
        )}
      </div>
      <label className="mb-4 flex h-12 max-w-xl items-center gap-3 rounded-xl border border-[var(--line)] bg-card px-4 focus-within:border-[var(--accent)]">
        <Icon name="search" className="size-5 text-ink/45" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for songs" className="w-full bg-transparent text-base outline-none" />
      </label>
      {res.error && <p className="text-sm text-ink/62">Couldn&apos;t search. Check your connection.</p>}
      {res.loading && <p className="text-sm text-ink/62">Searching…</p>}
      {res.data && !res.data.songs.length && <p className="text-sm text-ink/62">No songs found for “{debounced}”.</p>}
      <ul>
        {res.data?.songs.slice(0, 12).map((t) => {
          const added = inList.has(t.id);
          return (
            <li key={t.id} className="flex items-center gap-3 border-b border-ink/10 px-1 py-2">
              <img src={t.art.replace("600x600", "100x100")} alt="" className="size-11 shrink-0 rounded-lg border border-[var(--line)]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{t.title}</span>
                <span className="block truncate text-[13px] text-ink/62">
                  {t.artist} · {t.album}
                </span>
              </span>
              <button
                disabled={added}
                onClick={() => {
                  useLibrary.getState().addToPlaylist(p.id, t);
                  toast(`Added to “${p.name}”`);
                }}
                className="font-semibold h-9 shrink-0 rounded-full border border-transparent px-4 text-[14px] hover:bg-ink/10 disabled:border-[var(--line)] disabled:text-ink/62 disabled:hover:bg-transparent"
              >
                {added ? "Added" : "Add"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Spotify/Apple-style "Edit playlist": cover photo, name, description, and drag-to-reorder songs. */
function DetailsDialog({ p, onClose }: { p: Playlist; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState(p.cover);
  const [tracks, setTracks] = useState(p.tracks);
  const [problem, setProblem] = useState(""); // a toast would be hidden under this dialog
  useEffect(() => ref.current?.showModal(), []);

  const drag = useDragReorder({
    last: tracks.length - 1,
    onMove: (from, to) => setTracks((prev) => reorderList(prev, from, to)),
    scrollRef,
  });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      className="ask m-auto w-[min(94vw,560px)] overflow-hidden rounded-2xl bg-card p-0 text-ink backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      <form
        className="flex max-h-[88dvh] flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const name = String(f.get("name") ?? "").trim();
          useLibrary.getState().editPlaylist(p.id, { name: name || p.name, desc: String(f.get("desc") ?? "").trim(), cover, tracks });
          ref.current?.close();
          toast("Playlist updated");
        }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <p className="font-bold tracking-tight text-xl md:text-2xl">Edit playlist</p>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-ink/[0.06]">
            <Icon name="close" className="size-5" />
          </button>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-4">
          <div className="grid gap-4 sm:grid-cols-[148px_1fr]">
            <label className="group relative mx-auto block w-36 cursor-pointer sm:w-full" title="Choose photo">
              <PlaylistCover p={{ cover, tracks }} />
              <span className="absolute inset-0 grid place-items-center rounded-2xl bg-black/55 text-sm font-medium text-white opacity-0 transition group-hover:opacity-100 max-md:opacity-100">
                <span className="flex flex-col items-center gap-1">
                  <Icon name="camera" className="size-6" />
                  Choose photo
                </span>
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) await cropPhoto(file, 480).then((url) => (url && setCover(url), setProblem("")), (err: Error) => setProblem(err.message));
                }}
              />
            </label>
            <div className="flex flex-col gap-3">
              <input
                name="name"
                defaultValue={p.name}
                maxLength={80}
                aria-label="Name"
                className="w-full rounded-xl border border-[var(--line)] bg-paper px-3.5 py-2.5 text-base font-semibold outline-none focus:border-[var(--accent)]"
              />
              <textarea
                name="desc"
                defaultValue={p.desc}
                maxLength={300}
                rows={3}
                placeholder="Add an optional description"
                aria-label="Description"
                className="w-full flex-1 resize-none rounded-xl border border-[var(--line)] bg-paper px-3.5 py-2.5 text-[15px] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <p role="status" className="text-[13px] font-medium text-danger not-empty:mt-3">{problem}</p>

          <div className="mt-5 border-t border-[var(--line)] pt-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink/65">
                Songs · {tracks.length}
              </span>
              {tracks.length > 1 && <span className="text-xs text-ink/55">Drag handle up or down to reorder</span>}
            </div>
            {tracks.length ? (
              <ul className="select-none" onDragStart={(e) => e.preventDefault()}>
                {tracks.map((t, i) => (
                  <li key={`${t.id}:${i}`} className={drag.rowClass(i)} style={drag.rowStyle(i)}>
                    <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 hover:bg-ink/[0.04]">
                      <img src={t.art.replace("600x600", "100x100")} alt="" draggable={false} className="cover size-10 shrink-0 rounded-lg object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium">{t.title}</p>
                        <p className="truncate text-[12px] text-ink/62">{t.artist}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTracks((prev) => prev.filter((_, idx) => idx !== i))}
                        aria-label={`Remove ${t.title} from playlist`}
                        title="Remove from playlist"
                        className="tap grid size-8 shrink-0 place-items-center rounded-full text-ink/45 hover:bg-ink/10 hover:text-danger"
                      >
                        <Icon name="close" className="size-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Reorder ${t.title}`}
                        title="Drag up or down to reorder"
                        data-drag-handle={i}
                        className="grid size-9 shrink-0 cursor-grab touch-none select-none place-items-center rounded-lg text-ink/60 hover:bg-ink/10 hover:text-ink active:cursor-grabbing"
                        {...drag.handleProps(i)}
                      >
                        <Icon name="drag" className="size-5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-center text-sm text-ink/55">No songs in this playlist.</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--line)] px-5 py-3.5">
          {cover ? (
            <button type="button" onClick={() => setCover(undefined)} className="tap tap-lg text-sm text-ink/75 underline-offset-2 hover:underline">
              Remove photo
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => ref.current?.close()} className="h-10 rounded-full px-4 text-sm font-medium text-ink/70 hover:bg-ink/[0.06]">
              Cancel
            </button>
            <button type="submit" className="font-semibold h-10 rounded-full border border-transparent bg-accent px-6 text-[15px] text-paper">
              Save
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
