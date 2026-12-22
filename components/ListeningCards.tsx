"use client";
// Library: your listening in a few cards, the same numbers as Replay (all time). Each one opens Replay.
import Link from "next/link";
import type { ReactNode } from "react";
import { pageTint, richer, useArtColor, type RGB } from "@/lib/artColor";
import { useData } from "@/lib/useData";
import { artistPhotos } from "@/lib/artistPhoto";
import { useLibrary } from "@/lib/library";
import { dayDate, heardSeconds, hm, listenedMinutes, rangeStart, replay } from "@/lib/replay";
import { cleanTitle } from "@/lib/extras";
import { Shelf } from "./ui";

const CRIMSON: RGB = [196, 24, 52];
const plays = (n: number) => `${n} ${n === 1 ? "play" : "plays"}`;

function Card({ label, value, sub, art, corner }: { label: string; value: string; sub: string; art?: string; corner?: ReactNode }) {
  const cover = useArtColor(art);
  const rgb = (cover && richer(cover)) ?? CRIMSON;
  const [deep, glow] = [pageTint(rgb, true, 24), pageTint(rgb, true, 84)].map((c) => `rgb(${c.join(" ")})`);
  return (
    <Link
      prefetch={false}
      href="/replay"
      style={{ background: `radial-gradient(120% 130% at 85% 0%, ${glow}, ${deep} 72%)` }}
      className="cover relative flex h-[172px] w-[min(76vw,300px)] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-[22px] p-5 text-white transition-[scale] duration-200 active:scale-[0.98]"
    >
      {art && <img src={art.replace("600x600", "400x400")} alt="" loading="lazy" className="absolute inset-y-0 right-0 aspect-square h-full object-cover" />}
      {/* the words stay readable over any cover, and its left edge is hidden (cheaper than masking the picture) */}
      {art && <span aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(to right, ${deep} 44%, transparent 95%)` }} />}
      <span className="relative flex items-start justify-between text-[14px] font-medium text-white/80">
        {label}
        {corner}
      </span>
      <span className="relative max-w-[78%]">
        <span className="line-clamp-2 text-[26px] font-bold leading-[1.08] tracking-tight">{value}</span>
        <span className="mt-1.5 block truncate text-[14px] text-white/75">{sub}</span>
      </span>
    </Link>
  );
}

export function ListeningCards() {
  const log = useLibrary((s) => s.playLog);
  const meta = useLibrary((s) => s.playMeta);
  const listening = useLibrary((s) => s.listening);
  const all = replay(log, meta, 0);
  const month = replay(log, meta, rangeStart("month"));
  const artist = all.artists[0];
  const photo = useData(artist ? `photo:${artist.name}` : null, () => artistPhotos(artist.name)).data;
  if (!all.plays) return null;
  const song = all.songs[0];
  const since = dayDate(log[0][1]).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return (
    <section aria-label="Your listening" className="mb-6">
      <Shelf>
        <Card label="Time listened" value={hm(listenedMinutes(all, heardSeconds(listening, "all")))} sub={`Since ${since}`} corner={/* a picture, not the vector: drawing its curves for the first time froze a phone for 0.13 s */ <img src="/mark.png" alt="" className="size-8" />} />
        <Card label="Your top song" value={cleanTitle(song.track.title)} sub={`${song.track.artist} · ${plays(song.n)}`} art={song.track.art} />
        <Card label="Your top artist" value={artist.name} sub={plays(artist.n)} art={photo?.small ?? all.songs.find((s) => s.track.artist.startsWith(artist.name))?.track.art} />
        {month.plays > 0 && <Card label="This month" value={hm(listenedMinutes(month, heardSeconds(listening, "month")))} sub={`${plays(month.plays)} · ${month.artists.length} ${month.artists.length === 1 ? "artist" : "artists"}`} art={month.songs[0].track.art} />}
      </Shelf>
    </section>
  );
}
