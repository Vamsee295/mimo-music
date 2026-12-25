"use client";
import { ProfileLink } from "./ProfileLink";
import Link from "next/link";
import { Children, type ReactNode } from "react";
import { useOnTouch } from "./Lazy";
import { getAlbum, topAlbums, type Album } from "@/lib/api";
import { useData } from "@/lib/useData";
import { usePlayer, type Track } from "@/lib/store";
import { Icon } from "./Icon";
import { SongArt, TrackMenu } from "./TrackRow";
import { PageTint } from "./PageTint";
import { pageTint, richer, useArtColor, type RGB } from "@/lib/artColor";

/** Page title with the profile button (phones) and optional round buttons beside it; `children` go underneath. */
export function PageHeader({ title, actions, children }: { title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6">
      <div className="flex min-h-10 items-center gap-2">
        <h1 className="min-w-0 flex-1 text-[34px] font-bold leading-tight tracking-tight md:text-[40px]">{title}</h1>
        {actions}
        {/* the account lives in one fixed place: top right on phones, the sidebar on laptops */}
        <ProfileLink />
      </div>
      {children && <div className="mt-4 flex items-center gap-3">{children}</div>}
    </header>
  );
}

export function Section({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3.5 text-[20px] font-semibold tracking-tight md:text-[24px]">
        {href ? (
          <Link prefetch={false} href={href} className="tap group inline-flex items-center gap-1">
            {title}
            <Icon name="right" className="size-5 text-ink/50 transition-transform group-hover:translate-x-1" />
          </Link>
        ) : (
          title
        )}
      </h2>
      {children}
    </section>
  );
}

export function Shelf({ children }: { children: ReactNode }) {
  const { all, wake } = useOnTouch();
  const cards = Children.toArray(children);
  return (
    <div {...wake} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3.5 overflow-x-auto px-4 md:-mx-8 md:scroll-px-8 md:px-8">{all ? cards : cards.slice(0, 8)}</div>
  );
}

export const Explicit = () => (
  <span
    aria-label="Explicit"
    className="ml-1.5 inline-grid size-3.5 place-items-center rounded-[3px] bg-ink align-middle tabular-nums text-[9px] font-bold text-paper"
  >
    E
  </span>
);

/** Album: the cover, then its name. Nothing around it. */
export function AlbumCard({ album }: { album: Album }) {
  const playList = usePlayer((s) => s.playList);
  return (
    <Link prefetch={false} href={`/album?id=${album.id}`} className="group block w-[150px] shrink-0 snap-start md:w-48">
      <div className="relative">
        <img src={album.art.replace("600x600", "400x400")} alt="" loading="lazy" decoding="async" className="cover aspect-square w-full rounded-xl bg-card object-cover" />
        {/* computers only: on a phone the cover opens the album */}
        <button
          aria-label={`Play ${album.title}`}
          onClick={async (e) => {
            e.preventDefault();
            const { tracks } = await getAlbum(album.id);
            playList(tracks, 0);
          }}
          className="absolute bottom-2 right-2 grid size-10 translate-y-1 place-items-center rounded-full bg-white text-black opacity-0 transition focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 max-md:hidden"
        >
          <Icon name="play" className="size-5" />
        </button>
      </div>
      <p className="mt-2 truncate text-[14px] font-medium leading-tight">{album.title}</p>
      <p className="truncate text-[13px] text-ink/62">{album.artist}</p>
    </Link>
  );
}

/** Tall card: the cover on top, melting into its own colour behind the name. */
export function BigAlbumCard({ album, label }: { album: Album; label?: string }) {
  const rgb = useArtColor(album.art);
  return (
    <Link
      prefetch={false}
      href={`/album?id=${album.id}`}
      style={{ backgroundColor: rgb ? `rgb(${pageTint(richer(rgb), true).join(" ")})` : "#1c1c1e" }}
      className="cover relative isolate flex aspect-[3/4] w-[252px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[22px] p-4 text-white transition-[background-color,scale] duration-300 md:w-[300px]"
    >
      <img src={album.art} alt="" decoding="async" className="absolute inset-x-0 top-0 -z-10 aspect-square w-full object-cover [mask-image:linear-gradient(#000_62%,transparent)]" />
      {label && <span className="text-[13px] font-medium text-white/70">{label}</span>}
      <span className="line-clamp-2 text-[20px] font-semibold leading-tight tracking-tight">{album.title}</span>
      <span className="truncate text-[15px] text-white/70">{album.artist}</span>
    </Link>
  );
}

/** Compact song tiles, 4 rows, scrolls sideways. */
export function SongGrid({ tracks }: { tracks: Track[] }) {
  const playList = usePlayer((s) => s.playList);
  const current = usePlayer((s) => s.queue[s.index]?.id);
  const { all, wake } = useOnTouch();
  return (
    <div {...wake} className="no-scrollbar -mx-4 grid snap-x scroll-px-4 auto-cols-[85%] grid-flow-col grid-rows-4 gap-x-8 overflow-x-auto px-4 sm:auto-cols-[45%] md:-mx-8 md:scroll-px-8 md:px-8 lg:auto-cols-[31%]">
      {(all ? tracks : tracks.slice(0, 16)).map((t, i) => (
        <div key={t.id} className="flex snap-start items-center gap-3 py-1.5">
          <button onClick={() => playList(tracks, i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <SongArt track={t} />
            <span className="min-w-0">
              <span className={`block truncate text-[15px] font-medium ${current === t.id ? "text-accent" : ""}`}>
                {t.title}
                {t.explicit && <Explicit />}
              </span>
              <span className="block truncate text-[13px] text-ink/62">{t.artist}</span>
            </span>
          </button>
          <TrackMenu track={t} />
        </div>
      ))}
    </div>
  );
}

/** Pills: the main action is white on black (black on white in light), the second one grey. */
export const btnPrimary =
  "font-semibold inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[15px] text-paper disabled:pointer-events-none disabled:opacity-40";
export const btnSecondary =
  "font-semibold inline-flex h-11 items-center gap-2 rounded-full bg-card px-6 text-[15px] text-ink disabled:pointer-events-none disabled:opacity-40";

/** Round button beside Play. */
export const btnRound = "grid size-[50px] shrink-0 place-items-center rounded-full bg-ink/[0.13] text-ink disabled:pointer-events-none disabled:opacity-40";

/** Shuffle · Play · whatever the page adds (Add to Library, Edit). */
export function PlayShuffle({ tracks, children }: { tracks: Track[]; children?: ReactNode }) {
  const playList = usePlayer((s) => s.playList);
  return (
    <div className="flex items-center gap-3.5">
      <button disabled={!tracks.length} onClick={() => playList(tracks, -1, true)} aria-label="Shuffle" className={btnRound}>
        <Icon name="shuffle" className="size-[22px]" />
      </button>
      <button
        disabled={!tracks.length}
        onClick={() => playList(tracks, -1, false)}
        className="flex h-[50px] min-w-36 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-8 text-[17px] font-semibold text-paper disabled:pointer-events-none disabled:opacity-40"
      >
        <Icon name="play" className="size-5" /> Play
      </button>
      {children}
    </div>
  );
}

/** Top of an album / playlist: the cover, its name, one line about it, the buttons. The page takes the cover's colour. */
export function CoverHero({ art, color, cover, flat, title, sub, meta, children }: { art?: string; color?: RGB; cover: ReactNode; flat?: boolean; title: ReactNode; sub?: ReactNode; meta: string; children: ReactNode }) {
  return (
    <>
      <PageTint art={art} color={color} />
      <div className="mb-7 flex flex-col items-center gap-5 text-center md:flex-row md:items-end md:gap-7 md:text-left">
        <div className={`w-[min(66vw,280px)] shrink-0 md:w-72 ${flat ? "" : "rounded-xl shadow-[0_18px_50px_rgb(0_0_0/0.45)]"}`}>{cover}</div>
        <div className="w-full min-w-0 max-w-[420px] md:max-w-none">
          <h1 className="break-words text-[24px] font-bold leading-tight tracking-tight md:text-[40px]">{title}</h1>
          {sub}
          <p className="mt-1.5 text-[14px] text-ink/60">{meta}</p>
          <div className="mt-5 md:max-w-[420px]">{children}</div>
        </div>
      </div>
    </>
  );
}

export function Skeleton({ rows = 1, className = "h-44" }: { rows?: number; className?: string }) {
  return (
    <div className="flex gap-3.5 overflow-hidden">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`shrink-0 animate-pulse rounded-xl bg-card ${className}`} />
      ))}
    </div>
  );
}

export const ErrorNote = () => <p className="text-[14px] text-ink/62">Couldn&apos;t load this. Check your connection and try again.</p>;

/** Wide card: the cover on the left, its colour all around. */
function WideAlbumCard({ album }: { album: Album }) {
  const rgb = useArtColor(album.art);
  return (
    <Link
      prefetch={false}
      href={`/album?id=${album.id}`}
      style={{ backgroundColor: rgb ? `rgb(${pageTint(richer(rgb), true, 60).join(" ")})` : "#1c1c1e" }}
      className="cover flex w-[300px] shrink-0 snap-start items-center gap-3.5 rounded-[20px] p-2.5 text-white transition-[background-color,scale] duration-300"
    >
      <img src={album.art.replace("600x600", "300x300")} alt="" loading="lazy" className="cover size-[104px] shrink-0 rounded-xl object-cover" />
      <span className="min-w-0 pr-2">
        <span className="block text-[13px] text-white/65">{album.genre}{album.year && ` · ${album.year}`}</span>
        <span className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-snug">{album.title}</span>
        <span className="mt-0.5 block truncate text-[14px] text-white/70">{album.artist}</span>
      </span>
    </Link>
  );
}

/** Chart card: a big number tucked behind the cover. */
function RankAlbumCard({ album, n }: { album: Album; n: number }) {
  return (
    <Link prefetch={false} href={`/album?id=${album.id}`} className="flex shrink-0 snap-start items-end">
      <span className={`mb-[46px] text-[120px] font-bold leading-[0.74] tracking-[-0.08em] text-ink/30 ${n > 9 ? "-mr-1" : "-mr-2"}`}>{n}</span>
      <span className="relative w-32">
        <img src={album.art.replace("600x600", "300x300")} alt="" loading="lazy" className="cover aspect-square w-full rounded-xl object-cover shadow-[-8px_0_20px_rgb(0_0_0/0.4)]" />
        <span className="mt-2 block truncate text-[14px] font-medium leading-tight">{album.title}</span>
        <span className="block truncate text-[13px] text-ink/62">{album.artist}</span>
      </span>
    </Link>
  );
}

/** Songs as covers in a row; tap one to play from there. */
export function SongShelf({ tracks }: { tracks: Track[] }) {
  const playList = usePlayer((s) => s.playList);
  return (
    <Shelf>
      {tracks.map((t, i) => (
        <div key={t.id} className="w-[150px] shrink-0 snap-start md:w-48">
          <button onClick={() => playList(tracks, i)} aria-label={`Play ${t.title}`} className="block w-full">
            <SongArt track={t} big />
          </button>
          <div className="mt-2 flex items-start gap-1">
            <button onClick={() => playList(tracks, i)} tabIndex={-1} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[14px] font-medium leading-tight">{t.title}</span>
              <span className="block truncate text-[13px] text-ink/62">{t.artist}</span>
            </button>
            <TrackMenu track={t} />
          </div>
        </div>
      ))}
    </Shelf>
  );
}

/** Album row for one Apple genre chart. `look` keeps a page of these from being the same row again and again. */
export function GenreShelf({ genre, title, look = "covers", more = true }: { genre?: number; title: string; look?: "covers" | "wide" | "ranked"; more?: boolean }) {
  const { data, error } = useData(`albums:${genre}`, () => topAlbums(genre, 20));
  return (
    <Section title={title} href={more && genre ? `/genre?id=${genre}` : undefined}>
      {error ? (
        <ErrorNote />
      ) : data ? (
        <Shelf>
          {look === "wide"
            ? data.map((a) => <WideAlbumCard key={a.id} album={a} />)
            : look === "ranked"
              ? data.slice(0, 10).map((a, i) => <RankAlbumCard key={a.id} album={a} n={i + 1} />)
              : data.map((a) => <AlbumCard key={a.id} album={a} />)}
        </Shelf>
      ) : (
        <Skeleton rows={6} className="h-52 w-36 md:w-44" />
      )}
    </Section>
  );
}

/** Playlist cover: 2×2 grid of the first four artworks. */
export function Mosaic({ arts, className = "" }: { arts: string[]; className?: string }) {
  const a = arts.slice(0, 4);
  if (a.length < 4)
    return a[0] ? (
      <img src={a[0]} alt="" className={`aspect-square w-full rounded-xl object-cover ${className}`} />
    ) : (
      <div className={`aspect-square w-full rounded-xl bg-card ${className}`} />
    );
  return (
    <div className={`grid aspect-square w-full grid-cols-2 overflow-hidden rounded-xl ${className}`}>
      {a.map((src, i) => (
        <img key={i} src={src.replace("600x600", "300x300")} alt="" className="size-full object-cover" />
      ))}
    </div>
  );
}
