"use client";
import Link from "next/link";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GENRES, search, searchVideos, topAlbums } from "@/lib/api";
import { searchPlaylists } from "@/lib/deezer";
import { PlaylistRows, PlaylistShelf, VideoRows, VideoShelf } from "@/components/Discover";
import { useData } from "@/lib/useData";
import { recentKey, useLibrary, ytKey, type Recent } from "@/lib/library";
import { searchYouTube } from "@/lib/youtube";
import { hasIndic, romanize } from "@/lib/romanize";
import { arrange } from "@/lib/arrange";
import { PlaylistCover } from "@/components/LibraryGrid";
import { usePlayer } from "@/lib/store";
import { pickTop, type Top } from "@/lib/topResult";
import { pickGenres } from "@/lib/forYou";
import { TrackList } from "@/components/TrackRow";
import { Icon } from "@/components/Icon";
import { Swipe, queueSong } from "@/components/Swipe";
import { AlbumCard, ErrorNote, PageHeader, Section, Shelf, Skeleton } from "@/components/ui";

export default function SearchPage() {
  const playNextOnSwipe = useLibrary((s) => s.settings.swipePlayNext);
  const router = useRouter();
  const urlQ = useSearchParams().get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const [debounced, setDebounced] = useState(urlQ);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(q.trim());
      router.replace(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search", { scroll: false });
    }, 300);
    return () => clearTimeout(id);
  }, [q, router]);

  const res = useData(debounced ? `search:${debounced}` : null, () => search(debounced));
  const remember = useLibrary((s) => s.addRecent);
  const [filter, setFilter] = useState<Filter>("all");
  const all = filter === "all";
  // only once you've stopped typing: every pause would otherwise cost an extra request
  const [settled, setSettled] = useState(debounced);
  useEffect(() => {
    const id = setTimeout(() => setSettled(debounced), 700);
    return () => clearTimeout(id);
  }, [debounced]);
  const want = (f: Filter) => !!settled && settled === debounced && (all || filter === f);
  const videos = useData(want("videos") ? `search-videos:${settled}` : null, () => searchVideos(settled));
  const lists = useData(want("playlists") ? `search-lists:${settled}` : null, () => searchPlaylists(settled, 40));
  // YouTube costs 1 of the day's ~100 searches, so it only runs when you ask: the chip, Enter, or the button
  const key = ytKey();
  const [ytQ, setYtQ] = useState("");
  const yt = useData(filter === "youtube" && ytQ && key ? `search-yt:${ytQ}` : null, () => searchYouTube(ytQ, key));
  const askYouTube = () => (setFilter("youtube"), setYtQ(q.trim()));
  const top = res.data && all ? pickTop(hasIndic(debounced) ? romanize(debounced) : debounced, res.data, pickGenres(useLibrary.getState())) : null;

  const catalogue = !["library", "videos", "playlists", "youtube"].includes(filter);

  return (
    <>
      <PageHeader title="Search" />
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 mb-4 bg-paper px-4 pb-4 pt-2 md:-top-8 md:-mx-8 md:px-8 md:pt-8">
      <label className="flex items-center gap-3 rounded-full bg-card px-4 py-3">
        <Icon name="search" className="size-5 text-ink/50" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Songs, Artists, Videos and More"
          enterKeyHint="search"
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim()) {
              remember({ kind: "query", q: q.trim() });
              if (filter === "youtube") setYtQ(q.trim());
              e.currentTarget.blur(); // hide the phone keyboard to show results
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink/62"
        />
        {q && (
          <button onClick={() => setQ("")} aria-label="Clear search" className="tap tap-lg text-ink/62">
            <Icon name="close" className="size-4" />
          </button>
        )}
      </label>
      {/* filter chips, once you search */}
      {debounced && (
        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 max-md:pr-8 max-md:[mask-image:linear-gradient(to_right,#000_88%,transparent)] md:mx-0 md:px-0">
          {FILTERS.filter(([id]) => id !== "youtube" || key).map(([id, label]) => (
            <button
              key={id}
              onClick={(e) => (id === "youtube" ? askYouTube() : setFilter(id), e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }))}
              aria-pressed={filter === id}
              ref={(el) => void (id === "youtube" && filter === id && el?.scrollIntoView({ inline: "center", block: "nearest" }))}
              className={`font-semibold shrink-0 rounded-full border px-4 py-1.5 text-[14px] ${
                filter === id ? "border-transparent bg-ink text-paper" : "border-[var(--line)] text-ink/70 hover:bg-ink/[0.06]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      </div>

      {!debounced && <RecentSearches onQuery={setQ} />}

      {!debounced && (
        <Section title="Browse Categories">
          {/* mixed sizes: one 2×2 lead tile, one wide tile, the rest single — 16 cells, fills 2- and 4-column grids exactly */}
          <div className="grid grid-flow-dense auto-rows-[9.5rem] grid-cols-2 gap-3 sm:grid-cols-3 md:auto-rows-[11rem] lg:grid-cols-4">
            {GENRES.map((g, i) => (
              <GenreTile key={g.id} genre={g} index={i} size={i === 0 ? "lead" : i === 1 ? "wide" : "one"} />
            ))}
          </div>
        </Section>
      )}

      {debounced && filter === "youtube" && ytQ !== debounced && <AskYouTube q={debounced} onAsk={askYouTube} />}
      {filter === "youtube" && ytQ === debounced && ytQ && (
        <>
          {yt.error ? (
            <p className="text-ink/60">YouTube didn&apos;t answer. Check your connection, or today&apos;s free searches may be used up (they come back at 1:30 PM).</p>
          ) : (
            <Found state={yt} what="YouTube songs" q={ytQ}>{(t) => <TrackList tracks={t} single onPick={(track) => remember({ kind: "song", track })} />}</Found>
          )}
        </>
      )}
      {debounced && filter === "library" && <InLibrary q={debounced} />}
      {debounced && filter === "videos" && <Found state={videos} what="videos" q={debounced}>{(v) => <VideoRows videos={v} />}</Found>}
      {debounced && filter === "playlists" && <Found state={lists} what="playlists" q={debounced}>{(l) => <PlaylistRows lists={l} />}</Found>}
      {debounced && catalogue && res.loading && <Skeleton className="h-96 w-full" />}
      {catalogue && res.error && <ErrorNote />}
      {catalogue && res.data && !res.data.songs.length && !res.data.albums.length && <p className="text-ink/62">No results for “{debounced}”.</p>}

      {res.data && (
        <>
          {top && <TopResult top={top} onOpen={remember} />}
          {all && !top && key && <AskYouTube q={debounced} onAsk={askYouTube} />}
          {all && res.data.artists.length > 0 && (
            <Section title="Artists">
              <Shelf>
                {res.data.artists.map((a) => (
                  <Link prefetch={false}
                    key={a.id}
                    href={`/artist?id=${a.id}`}
                    onClick={() => remember({ kind: "artist", id: a.id, name: a.name })}
                    className="flex w-28 shrink-0 snap-start flex-col items-center gap-2 text-center">
                    <ArtistAvatar name={a.name} className="size-24 bg-gradient-to-br from-ink/20 to-ink/5" textClass="text-3xl font-bold" />
                    <span className="w-full truncate text-[13px]">{a.name}</span>
                    <span className="-mt-2 w-full truncate text-[11px] text-ink/62">{a.genre}</span>
                  </Link>
                ))}
              </Shelf>
            </Section>
          )}
          {(all || filter === "songs") && res.data.songs.length > 0 && (
            <Section title="Songs">
              <p className="-mt-2 mb-2 text-[13px] text-ink/62 md:hidden">{playNextOnSwipe ? "Swipe a song right to play it next →" : "Swipe a song right to add it to your queue →"}</p>
              {/* All: the first few, like Spotify; the Songs chip shows every one */}
              <TrackList tracks={all ? res.data.songs.slice(0, 5) : res.data.songs} single onPick={(track) => remember({ kind: "song", track })} />
              {all && res.data.songs.length > 5 && (
                <button onClick={() => setFilter("songs")} className="font-semibold mt-2 text-[14px] text-accent hover:underline">
                  See all {res.data.songs.length} songs →
                </button>
              )}
            </Section>
          )}
          {filter === "artists" && (
            <ul className="mt-2">
              {res.data.artists.map((a) => (
                <li key={a.id}>
                  <Link
                    prefetch={false}
                    href={`/artist?id=${a.id}`}
                    onClick={() => remember({ kind: "artist", id: a.id, name: a.name })}
                    className="tap flex items-center gap-3 py-2"
                  >
                    <ArtistAvatar name={a.name} className="size-14 shrink-0 bg-gradient-to-br from-ink/20 to-ink/5" textClass="text-xl font-bold" />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px]">{a.name}</span>
                      <span className="block truncate text-[13px] text-ink/62">Artist{a.genre ? ` · ${a.genre}` : ""}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {all && <VideoShelf title="Videos" videos={videos.data?.slice(0, 12)} />}
          {(all || filter === "albums") && res.data.albums.length > 0 && (
            <Section title="Albums">
              {all ? (
                <Shelf>
                  {res.data.albums.map((a) => (
                    <div key={a.id} onClickCapture={() => remember({ kind: "album", album: a })}>
                      <AlbumCard album={a} />
                    </div>
                  ))}
                </Shelf>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&_a]:w-full">
                  {res.data.albums.map((a) => (
                    <div key={a.id} onClickCapture={() => remember({ kind: "album", album: a })}>
                      <AlbumCard album={a} />
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}
          {all && <PlaylistShelf title="Playlists" lists={lists.data?.slice(0, 12)} />}
          {all && top && key && <AskYouTube q={debounced} onAsk={askYouTube} />}
        </>
      )}
    </>
  );
}

const FILTERS = [
  ["all", "All"],
  ["songs", "Songs"],
  ["videos", "Videos"],
  ["albums", "Albums"],
  ["artists", "Artists"],
  ["playlists", "Playlists"],
  ["youtube", "YouTube"],
  ["library", "Library"],
] as const;
type Filter = (typeof FILTERS)[number][0];

/** For what the catalogue can't find: an actor's songs, a new upload, a live version. */
function AskYouTube({ q, onAsk }: { q: string; onAsk: () => void }) {
  return (
    <button onClick={onAsk} className="mb-8 flex w-full items-center gap-4 rounded-[22px] bg-card p-4 text-left active:scale-[0.99] md:max-w-md">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink/10">
        <Icon name="video" className="size-6" />
      </span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold">Not what you wanted?</span>
        <span className="block truncate text-[14px] text-ink/60">Search YouTube for “{q}”</span>
      </span>
      <Icon name="right" className="ml-auto size-5 shrink-0 text-ink/40" />
    </button>
  );
}

/** Spotify's big "Top result" card: an artist opens, a song plays, an album opens (lib/topResult.ts picks it). */
function TopResult({ top, onOpen }: { top: NonNullable<Top>; onOpen: (r: Recent) => void }) {
  const router = useRouter();
  const playList = usePlayer((s) => s.playList);
  const [title, sub, art] =
    top.kind === "artist"
      ? [top.artist.name, "Artist", ""]
      : top.kind === "song"
        ? [top.track.title, `Song · ${top.track.artist}`, top.track.art]
        : [top.album.title, `Album · ${top.album.artist}`, top.album.art];

  const open = () => {
    if (top.kind === "artist") {
      onOpen({ kind: "artist", id: top.artist.id, name: top.artist.name });
      router.push(`/artist?id=${top.artist.id}`);
    } else if (top.kind === "song") {
      onOpen({ kind: "song", track: top.track });
      playList([top.track], 0); // Autoplay lines up related songs
    } else {
      onOpen({ kind: "album", album: top.album });
      router.push(`/album?id=${top.album.id}`);
    }
  };

  return (
    <Section title="Top result">
      <button onClick={open} className="relative flex w-full flex-col items-start gap-4 rounded-2xl bg-card p-4 text-left md:max-w-md">
        {art ? (
          <img src={art.replace("600x600", "300x300")} alt="" className="size-24 rounded-xl border border-[var(--line)] object-cover" />
        ) : (
          <ArtistAvatar name={title} className="size-24 bg-gradient-to-br from-ink/20 to-ink/5" textClass="font-bold tracking-tight text-[28px]" />
        )}
        <span className="min-w-0 max-w-full pr-14">
          <span className="font-bold tracking-tight line-clamp-2 text-[20px] leading-none">{title}</span>
          <span className="font-semibold mt-1.5 block truncate text-[14px] text-ink/60">{sub}</span>
        </span>
        <span
          aria-hidden
          className="absolute bottom-4 right-4 grid size-12 place-items-center rounded-full border border-transparent bg-accent text-paper"
        >
          <Icon name={top.kind === "song" ? "play" : "right"} className="size-6" />
        </span>
      </button>
    </Section>
  );
}

/** One filter's results: loading, nothing found, or the list. */
function Found<T>({ state, what, q, children }: { state: { data?: T[]; error?: boolean }; what: string; q: string; children: (list: T[]) => React.ReactNode }) {
  if (state.error) return <ErrorNote />;
  if (!state.data) return <Skeleton className="h-96 w-full" />;
  if (!state.data.length) return <p className="py-10 text-center text-[15px] text-ink/60">No {what} for “{q}”.</p>;
  return children(state.data);
}

const FEW = 3; // the genre tiles below stay in sight

/** What you opened from Search before: tap to open it again (a song plays straight away), X to forget it. */
function RecentSearches({ onQuery }: { onQuery: (q: string) => void }) {
  const recents = useLibrary((s) => s.recentSearches);
  const playNextOnSwipe = useLibrary((s) => s.settings.swipePlayNext);
  const { addRecent, removeRecent, clearRecents } = useLibrary.getState();
  const router = useRouter();
  const [more, setMore] = useState(false);
  if (!recents.length) return null;

  const open = (r: Recent) => {
    addRecent(r); // back to the top
    if (r.kind === "song") usePlayer.getState().playList([r.track], 0); // Autoplay lines up related songs
    else if (r.kind === "artist") router.push(`/artist?id=${r.id}`);
    else if (r.kind === "album") router.push(`/album?id=${r.album.id}`);
    else onQuery(r.q);
  };

  return (
    <section className="mb-9">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-[20px] font-semibold tracking-tight md:text-[24px]">Recent Searches</h2>
        <button onClick={clearRecents} className="tap tap-lg text-[15px] text-ink/60 hover:text-ink">
          Clear
        </button>
      </div>
      <ul>
        {(more ? recents : recents.slice(0, FEW)).map((r) => {
          const key = recentKey(r);
          const [title, sub] =
            r.kind === "song"
              ? [r.track.title, `Song · ${r.track.artist}`]
              : r.kind === "artist"
                ? [r.name, "Artist"]
                : r.kind === "album"
                  ? [r.album.title, `Album · ${r.album.artist}`]
                  : [r.q, "Search"];
          const art = r.kind === "song" ? r.track.art : r.kind === "album" ? r.album.art : "";
          const row = (
            <div className="flex items-center gap-1 bg-paper">
              <button onClick={() => open(r)} className="tap flex min-w-0 flex-1 items-center gap-3 py-2 text-left">
                {art ? (
                  <img src={art.replace("600x600", "120x120")} alt="" className="size-12 shrink-0 rounded-lg bg-ink/5 object-cover" />
                ) : r.kind === "artist" ? (
                  <ArtistAvatar name={r.name} className="size-12 shrink-0 bg-gradient-to-br from-ink/20 to-ink/5" textClass="text-lg font-bold" />
                ) : (
                  <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-ink/5 text-ink/62">
                    <Icon name="search" className="size-5" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[15px]">{title}</span>
                  <span className="block truncate text-[13px] text-ink/62">{sub}</span>
                </span>
              </button>
              <button onClick={() => removeRecent(key)} aria-label={`Remove ${title} from recent searches`} className="tap tap-lg grid size-10 shrink-0 place-items-center text-ink/62 hover:text-ink">
                <Icon name="close" className="size-4" />
              </button>
            </div>
          );
          // songs: swipe right to add to the queue, same as search results
          return (
            <li key={key}>
              {r.kind === "song" ? (
                <Swipe
                  dir="right"
                  label={playNextOnSwipe ? "Play next" : "Add to queue"}
                  icon="queue"
                  tone="note"
                  onSwipe={() => queueSong(r.track, playNextOnSwipe)}
                >
                  {row}
                </Swipe>
              ) : (
                row
              )}
            </li>
          );
        })}
      </ul>
      {recents.length > FEW && (
        <button onClick={() => setMore(!more)} aria-expanded={more} className="tap mt-1 flex items-center gap-1 py-1.5 text-[15px] font-medium text-ink/70">
          {more ? "Show less" : `Show all ${recents.length}`}
          <Icon name="down" className={`size-4 transition-transform ${more ? "rotate-180" : ""}`} />
        </button>
      )}
    </section>
  );
}

/** What you already have that matches: your playlists and the songs you saved, loved, downloaded or put in one. */
function InLibrary({ q }: { q: string }) {
  const lib = useLibrary();
  const mine = new Map([...lib.liked, ...lib.songs, ...lib.downloads, ...lib.playlists.flatMap((p) => p.tracks)].map((t) => [t.id, t]));
  const songs = arrange([...mine.values()], "default", q).map((x) => x.track);
  const lists = lib.playlists.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  if (!songs.length && !lists.length) return <p className="py-10 text-center text-[15px] text-ink/60">Nothing in your library matches “{q}”.</p>;
  return (
    <>
      {lists.length > 0 && (
        <Section title="Playlists">
          <Shelf>
            {lists.map((p) => (
              <Link prefetch={false} key={p.id} href={`/playlist?id=${p.id}`} className="w-[150px] shrink-0 snap-start md:w-48">
                <PlaylistCover p={p} />
                <span className="mt-2 block truncate text-[14px] font-medium leading-tight">{p.name}</span>
                <span className="block text-[13px] text-ink/62">{p.tracks.length} {p.tracks.length === 1 ? "song" : "songs"}</span>
              </Link>
            ))}
          </Shelf>
        </Section>
      )}
      {songs.length > 0 && (
        <Section title="Songs">
          <TrackList tracks={songs} />
        </Section>
      )}
    </>
  );
}

/** Full-bleed category tile: the genre's top 4 albums crossfade with a slow zoom,
 *  tinted in the genre colour, title on a dark scrim. Static on reduced motion. */
function GenreTile({ genre, index, size }: { genre: (typeof GENRES)[number]; index: number; size: "lead" | "wide" | "one" }) {
  const { data } = useData(`tile4:${genre.id}`, () => topAlbums(genre.id, 4));
  const reduce = useLibrary((s) => s.settings.reduceMotion);
  const [frame, setFrame] = useState(0);
  const albums = data ?? [];
  const px = size === "lead" ? "600x600" : "400x400";

  useEffect(() => {
    if (reduce || albums.length < 2) return;
    // stagger tiles so they don't all change at once
    const id = setInterval(() => setFrame((f) => f + 1), 6000 + index * 450);
    return () => clearInterval(id);
  }, [reduce, albums.length, index]);

  const cur = albums.length ? frame % albums.length : 0;
  const top = albums[cur];

  return (
    <Link prefetch={false}
      href={`/genre?id=${genre.id}`}
      className={`theme-dark group relative isolate overflow-hidden rounded-2xl bg-paper text-ink ${
        size === "lead" ? "col-span-2 row-span-2" : size === "wide" ? "col-span-2" : ""
      }`}
    >
      {/* only the one on show and the one before it: four big covers per tile is a lot to keep drawn */}
      {albums.map((a, k) => (k === cur || k === (cur + albums.length - 1) % albums.length) && (
        <img
          key={a.id}
          src={a.art.replace("600x600", px)}
          alt=""
          loading={k === 0 ? "eager" : "lazy"}
          className="absolute inset-0 -z-10 size-full object-cover group-hover:!scale-110"
          style={{
            opacity: k === cur ? 1 : 0,
            transform: `scale(${k === cur && !reduce ? 1.08 : 1})`,
            transition: "opacity 1.2s ease, transform 7s cubic-bezier(0.2, 0.6, 0.2, 1)",
          }}
        />
      ))}
      {/* genre tint + legibility scrim */}
      <div className={`absolute inset-0 -z-10 bg-gradient-to-br ${genre.color} opacity-35`} />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/25 to-black/0" />

      <div className="absolute inset-x-0 bottom-0 p-4 md:p-5">
        <p className={`font-bold tracking-tight drop-shadow-sm ${size === "lead" ? "text-3xl md:text-4xl" : "text-xl md:text-2xl"}`}>{genre.name}</p>
        {top && (
          <p key={top.id} className="fade-in mt-0.5 truncate text-xs font-medium text-ink/70 md:text-[13px]">
            <span className="text-ink/90">#{cur + 1}</span> · {top.title} — {top.artist}
          </p>
        )}
      </div>
    </Link>
  );
}
