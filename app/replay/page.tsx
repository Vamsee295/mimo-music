"use client";
// Replay: your top songs and artists for the last week / month / year, or since you started (lib/replay.ts).
// The big card opens it as a story (components/ReplayStory); the lists below are the same numbers to browse.
import Link from "next/link";
import { useState } from "react";
import { useLibrary } from "@/lib/library";
import { RANGES, SKY, hm, listened, monthRows, type Range } from "@/lib/replay";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { Icon } from "@/components/Icon";
import { MonthCompare } from "@/components/MonthCompare";
import { PageTint } from "@/components/PageTint";
import { PageHeader, PlayShuffle } from "@/components/ui";
import { Segments } from "@/components/playerMotion";
import { ReplayStory } from "@/components/ReplayStory";
import { toast } from "@/components/Swipe";
import { usePlayer } from "@/lib/store";
import { shareImage } from "@/lib/native";
import { replayCard } from "@/lib/replayCard";

const SHORT: Record<Range, string> = { week: "Week", month: "Month", year: "Year", all: "All time" };
const plays = (n: number) => `${n} ${n === 1 ? "play" : "plays"}`;

export default function ReplayPage() {
  const lib = useLibrary();
  const meta = lib.playMeta;
  const [range, setRange] = useState<Range>("month");
  const [open, setOpen] = useState(false);
  const months = monthRows(lib);
  const [picked, setPicked] = useState<string | null>(null); // Month: an earlier one, "2026-11"; null = this month
  const at = Math.max(0, picked ? months.findIndex((m) => m.ym === picked) : months.length - 1);
  const past = range === "month" && !!picked && at < months.length - 1;
  const day = past ? new Date(Number(picked.slice(0, 4)), Number(picked.slice(5)) - 1, 15) : undefined;
  const data = listened(lib, range, day);
  const songs = data.songs.slice(0, 25);
  const artists = data.artists.slice(0, 10);
  const label = day ? day.toLocaleDateString(undefined, { month: "long", year: "numeric" }) : RANGES.find((r) => r[0] === range)![1];

  const share = async () => {
    try {
      await shareImage(`mimo-replay-${past ? picked : range}.png`, await replayCard(label, data), `My Mimo Replay · ${label}`);
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") toast("Couldn't share your Replay"); // AbortError = you closed the share sheet
    }
  };

  return (
    <div className="max-w-2xl">
      <PageTint color={SKY} bright />
      <PageHeader title="Replay" />
      <div className="mb-6">
        <Segments label="Period" value={range} options={RANGES.map(([id]) => [id, SHORT[id]] as const)} onChange={setRange} />
      </div>

      {range === "month" && months.length > 0 && <MonthCompare months={months} at={at} onPick={(i) => setPicked(months[i].ym)} />}

      {!data.plays ? (
        <p className="py-16 text-center text-ink/80">Nothing played in this period yet. Play some music and it shows up here.</p>
      ) : (
        <>
          <button onClick={() => setOpen(true)} className="cover relative mb-10 block aspect-[4/5] max-h-[460px] w-full overflow-hidden rounded-[28px] bg-[linear-gradient(200deg,#8cc8ff,#1d4f86)] text-left text-white">
            <span aria-hidden className="absolute inset-x-[-12%] top-[-8%] grid -rotate-6 grid-cols-3 gap-2.5 [mask-image:linear-gradient(#000_35%,transparent_85%)]">
              {Array.from({ length: 9 }, (_, i) => (
                <img key={i} src={songs[i % songs.length].track.art.replace("600x600", "300x300") || undefined} alt="" className="aspect-square w-full rounded-xl object-cover" />
              ))}
            </span>
            <span className="absolute inset-0 bg-gradient-to-t from-[#1c4d83] via-[#1c4d83]/45 to-transparent" />
            <span className="absolute inset-x-6 bottom-6 flex items-end gap-4">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-white/80">{label}</span>
                <span className="block text-[44px] font-bold leading-none tracking-[-0.03em]">{hm(data.minutes)}</span>
                <span className="mt-2 block text-[15px] text-white/80">{plays(data.plays)} · {data.artists.length} {data.artists.length === 1 ? "artist" : "artists"}</span>
              </span>
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-black">
                <Icon name="play" className="size-7" />
              </span>
            </span>
            <span className="sr-only">Watch your Replay</span>
          </button>

          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-[22px] font-bold tracking-tight">Top Songs</h2>
            <button onClick={share} aria-label="Share my Replay" className="grid size-10 shrink-0 place-items-center rounded-full bg-ink/10">
              <Icon name="share" className="size-5" />
            </button>
          </div>
          <div className="mb-3">
            <PlayShuffle tracks={songs.map((s) => s.track)} />
          </div>
          <ol className="rows mb-10">
            {songs.map(({ track, n, minutes }, i) => (
              <li key={track.id}>
                <button onClick={() => usePlayer.getState().playList(songs.map((s) => s.track), i)} className="flex w-full items-center gap-3 py-2 text-left">
                  <span className="w-6 shrink-0 text-center text-[15px] font-semibold tabular-nums text-ink/80">{i + 1}</span>
                  <img src={track.art.replace("600x600", "100x100") || undefined} alt="" loading="lazy" className="cover size-12 shrink-0 rounded-lg bg-card object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[16px]">{track.title}</span>
                    <span className="block truncate text-[14px] text-ink/80">{track.artist}</span>
                  </span>
                  <span className="shrink-0 text-right text-[13px] tabular-nums text-ink/80">
                    {plays(n)}
                    {minutes > 0 && <span className="block">{hm(minutes)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ol>

          <h2 className="mb-2 text-[22px] font-bold tracking-tight">Top Artists</h2>
          <ol className="rows">
            {artists.map(({ name, n, minutes }, i) => {
              const id = Object.values(meta).find((t) => t.artistId && t.artist.split(/,|&/)[0].trim() === name)?.artistId;
              const row = (
                <>
                  <span className="w-6 shrink-0 text-center text-[15px] font-semibold tabular-nums text-ink/80">{i + 1}</span>
                  <ArtistAvatar name={name} className="size-12 bg-card" textClass="font-semibold" />
                  <span className="min-w-0 flex-1 truncate text-[16px]">{name}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-ink/80">
                    {plays(n)}
                    {minutes > 0 && ` · ${hm(minutes)}`}
                  </span>
                </>
              );
              return <li key={name}>{id ? <Link prefetch={false} href={`/artist?id=${id}`} className="flex items-center gap-3 py-2">{row}</Link> : <div className="flex items-center gap-3 py-2">{row}</div>}</li>;
            })}
          </ol>
          {data.albums.length > 0 && (
            <>
              <h2 className="mb-2 mt-10 text-[22px] font-bold tracking-tight">Top Albums</h2>
              <ol className="rows">
                {data.albums.slice(0, 10).map(({ track: t, n }, i) => (
                  <li key={t.albumId}>
                    <Link prefetch={false} href={`/album?id=${t.albumId}`} className="flex items-center gap-3 py-2">
                      <span className="w-6 shrink-0 text-center text-[15px] font-semibold tabular-nums text-ink/80">{i + 1}</span>
                      <img src={t.art.replace("600x600", "100x100") || undefined} alt="" loading="lazy" className="cover size-12 shrink-0 rounded-lg bg-card object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px]">{t.album.replace(/\s*[([]Original.*$/i, "")}</span>
                        <span className="block truncate text-[14px] text-ink/80">{t.artist}</span>
                      </span>
                      <span className="shrink-0 text-[13px] tabular-nums text-ink/80">{plays(n)}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>
          )}
          {data.genres.length > 1 && (
            <>
              <h2 className="mb-3 mt-10 text-[22px] font-bold tracking-tight">Your Genres</h2>
              <ol className="space-y-3">
                {data.genres.slice(0, 6).map((g) => (
                  <li key={g.name}>
                    <span className="flex justify-between text-[15px]"><span>{g.name}</span><span className="tabular-nums text-ink/80">{Math.round((g.n / data.plays) * 100)}%</span></span>
                    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-ink/10"><span className="block h-full rounded-full bg-ink" style={{ width: `${(g.n / data.genres[0].n) * 100}%` }} /></span>
                  </li>
                ))}
              </ol>
            </>
          )}
          <Link prefetch={false} href="/history" className="mt-10 flex items-center justify-between rounded-[22px] bg-ink/10 px-5 py-4 text-[16px] font-semibold">
            Everything you&apos;ve played <Icon name="right" className="size-5 opacity-50" />
          </Link>
          {open && <ReplayStory data={data} range={range} when={day && `in ${day.toLocaleDateString(undefined, { month: "long" })}`} onClose={() => setOpen(false)} onShare={share} />}
        </>
      )}
    </div>
  );
}
