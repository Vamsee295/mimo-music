"use client";
// The cards that fill Home, Explore, Search and artist pages: music videos, playlists, themed playlists, similar
// artists and the coloured mood / genre tiles.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { findArtistId, type Video } from "@/lib/api";
import { artistPhotos } from "@/lib/artistPhoto";
import type { RGB } from "@/lib/artColor";
import type { DzPlaylist } from "@/lib/deezer";
import { THEMES } from "@/lib/themes";
import { useData } from "@/lib/useData";
import { ArtistAvatar } from "./ArtistAvatar";
import { toast } from "./Swipe";
import { Section, Shelf } from "./ui";
import { openVideo } from "./VideoPlayer";

export const compact = (n: number) => new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
/** Same lookup as ArtistAvatar, so a face is fetched once and then kept on the device. */
const useFace = (name: string) => useData(`photo:${name}`, () => artistPhotos(name)).data?.small;
const css = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.round(v * k)).join(" ")})`;

/** The colour at full brightness, a little towards white: readable on top of its own dark shade. */
const bright = (c: RGB) => c.map((v) => (v / Math.max(...c)) * 255 * 0.72 + 255 * 0.28) as RGB;

/** A mood or genre: its colour on the left, a photo in the same colour on the right. */
export function Tile({ href, title, color, face }: { href: string; title: string; color: RGB; face: string }) {
  const photo = useFace(face);
  return (
    <Link prefetch={false} href={href} style={{ backgroundColor: css(color) }} className="cover relative isolate flex h-[109px] overflow-hidden rounded-[18px] text-white transition-[scale] duration-200 active:scale-[0.97] md:h-32">
      {photo && <img src={photo} alt="" loading="lazy" decoding="async" className="fade-in absolute inset-y-0 right-0 -z-10 h-full w-[72%] object-cover object-[50%_22%] mix-blend-luminosity [mask-image:linear-gradient(to_right,transparent,#000_34%)]" />}
      <span aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(to right, ${css(color)} 24%, transparent 66%)` }} />
      <span className="p-3.5 text-[17px] font-semibold leading-tight tracking-tight [text-shadow:0_1px_10px_rgb(0_0_0/0.3)]">{title}</span>
    </Link>
  );
}

/** Cover for a themed playlist: a face, its colour rising from the bottom, the name in two tones. */
export function ThemeCover({ id }: { id: string }) {
  const { title, face, color } = THEMES[id];
  const photo = useFace(face);
  return (
    <span className="cover relative isolate flex aspect-square w-full items-end justify-center overflow-hidden rounded-xl text-center text-white" style={{ backgroundColor: css(color) }}>
      {photo && <img src={photo} alt="" loading="lazy" decoding="async" className="fade-in absolute inset-0 -z-10 size-full object-cover" />}
      <span aria-hidden className="absolute inset-0 -z-10" style={{ background: `linear-gradient(to top, ${css(color, 0.8)} 16%, ${css(color, 0.8).replace(")", " / 0.55)")} 38%, transparent 68%)` }} />
      {/* sized to the card, so the same cover works small on a shelf and big on its page */}
      <span className="w-full px-[6%] pb-[7%] text-[clamp(15px,4.4vw,30px)] font-bold leading-[1.05] tracking-tight [container-type:inline-size]">
        <span className="block text-[11cqw]">{title[0]}</span>
        <span className="block text-[11cqw]" style={{ color: css(bright(color)) }}>{title[1]}</span>
      </span>
    </span>
  );
}

function Card({ href, cover, title, sub }: { href: string; cover: React.ReactNode; title: string; sub: string }) {
  return (
    <Link prefetch={false} href={href} className="w-[150px] shrink-0 snap-start md:w-48">
      {cover}
      <span className="mt-2 block truncate text-[14px] font-medium leading-tight">{title}</span>
      <span className="block truncate text-[13px] text-ink/55">{sub}</span>
    </Link>
  );
}

export function ThemeShelf({ title, ids }: { title: string; ids: string[] }) {
  return (
    <Section title={title}>
      <Shelf>
        {ids.map((id) => (
          <Card key={id} href={`/mix?id=${id}`} cover={<ThemeCover id={id} />} title={THEMES[id].title.join(" ")} sub="Mimo playlist" />
        ))}
      </Shelf>
    </Section>
  );
}

const by = (p: DzPlaylist) => [p.official ? "Deezer editors" : "Playlist", p.count && `${p.count} songs`].filter(Boolean).join(" · ");

export function PlaylistShelf({ title, lists }: { title: string; lists?: DzPlaylist[] }) {
  if (!lists?.length) return null;
  return (
    <Section title={title}>
      <Shelf>
        {lists.map((p) => (
          <Card key={p.id} href={`/mix?id=dz:${p.id}`} title={p.title} sub={by(p)} cover={<img src={p.art.replace("600x600", "400x400")} alt="" loading="lazy" decoding="async" className="cover aspect-square w-full rounded-xl bg-card object-cover" />} />
        ))}
      </Shelf>
    </Section>
  );
}

/** Playlists as rows (Search → Playlists). */
export function PlaylistRows({ lists }: { lists: DzPlaylist[] }) {
  return (
    <ul className="rows [--inset:4.75rem]">
      {lists.map((p) => (
        <li key={p.id}>
          <Link prefetch={false} href={`/mix?id=dz:${p.id}`} className="flex items-center gap-3 py-2">
            <img src={p.art.replace("600x600", "120x120")} alt="" loading="lazy" className="cover size-16 shrink-0 rounded-lg bg-card object-cover" />
            <span className="min-w-0">
              <span className="block truncate text-[16px] font-medium">{p.title}</span>
              <span className="block truncate text-[14px] text-ink/55">{by(p)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const about = (v: Video) => [v.artist, v.views && `${compact(v.views)} views`].filter(Boolean).join(" · ");

export function VideoShelf({ title, videos }: { title: string; videos?: Video[] }) {
  if (!videos?.length) return null;
  return (
    <Section title={title}>
      <Shelf>
        {videos.map((v) => (
          <button key={v.id} onClick={() => openVideo(v, videos)} aria-label={`Watch ${v.title}`} className="w-[248px] shrink-0 snap-start text-left md:w-72">
            <img src={v.art} alt="" loading="lazy" decoding="async" className="cover aspect-video w-full rounded-[14px] bg-card object-cover" />
            <span className="mt-2 block truncate text-[14px] font-medium leading-tight">{v.title}</span>
            <span className="block truncate text-[13px] text-ink/55">{about(v)}</span>
          </button>
        ))}
      </Shelf>
    </Section>
  );
}

export function VideoRows({ videos }: { videos: Video[] }) {
  return (
    <ul className="rows [--inset:8rem]">
      {videos.map((v) => (
        <li key={v.id}>
          <button onClick={() => openVideo(v, videos)} aria-label={`Watch ${v.title}`} className="flex w-full items-center gap-3 py-2 text-left">
            <img src={v.art} alt="" loading="lazy" className="cover aspect-video w-[116px] shrink-0 rounded-lg bg-card object-cover" />
            <span className="min-w-0">
              <span className="line-clamp-2 text-[15px] font-medium leading-snug">{v.title}</span>
              <span className="block truncate text-[13px] text-ink/55">{about(v)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Similar artists. Deezer only gives names, so their page here is looked up when you tap one. */
export function ArtistShelf({ title, names }: { title: string; names?: string[] }) {
  const router = useRouter();
  const [going, setGoing] = useState("");
  if (!names?.length) return null;
  const open = async (name: string) => {
    setGoing(name);
    const id = await findArtistId(name).catch(() => null);
    setGoing("");
    if (id) router.push(`/artist?id=${id}`);
    else toast(`Couldn't open ${name}`);
  };
  return (
    <Section title={title}>
      <Shelf>
        {names.map((n) => (
          <button key={n} onClick={() => open(n)} aria-busy={going === n} className={`w-[132px] shrink-0 snap-start text-center transition-opacity ${going === n ? "opacity-50" : ""}`}>
            <ArtistAvatar name={n} className="cover size-[132px] bg-ink/10" textClass="text-[38px] font-semibold" />
            <span className="mt-2 block truncate text-[14px] font-medium">{n}</span>
          </button>
        ))}
      </Shelf>
    </Section>
  );
}
