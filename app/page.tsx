"use client";
import Link from "next/link";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { FEATURED, getArtist } from "@/lib/api";
import { loadForYou } from "@/lib/forYou";
import { replay } from "@/lib/replay";
import { useLibrary } from "@/lib/library";
import { useData } from "@/lib/useData";
import { MadeForYou } from "@/components/MadeForYou";
import { MoodCover } from "@/components/MoodPage";
import { MOODS, type MoodId } from "@/lib/moods";
import { BigAlbumCard, ErrorNote, GenreShelf, PageHeader, Section, Shelf, Skeleton, SongGrid } from "@/components/ui";

export default function Home() {
  // For You: new + trending from the artists you listen to, rebuilt once a day (lib/forYou.ts)
  const forYou = useData("for-you", () => loadForYou(useLibrary.getState()));
  const albums = { data: forYou.data?.albums, error: forYou.error };
  const songs = { data: forYou.data?.trending, error: forYou.error };
  const fresh = forYou.data?.newForYou ?? [];
  const history = useLibrary((s) => s.history);
  const show = useLibrary((s) => s.settings); // Settings → Content: which sections Home shows
  const playLog = useLibrary((s) => s.playLog);
  const playMeta = useLibrary((s) => s.playMeta);
  // your top 2 artists from real plays (30s+), for the "Because you like" rows
  const topArtists = replay(playLog, playMeta, 0)
    .artists.slice(0, 2)
    .map((a) => ({ name: a.name, id: Object.values(playMeta).find((t) => t.artist.split(/,|&/)[0].trim() === a.name && t.artistId)?.artistId }))
    .filter((a): a is { name: string; id: string } => !!a.id);

  return (
    <>
      <PageHeader title="Home" />

      {!albums.error && (
        <Section title="Top Picks for You">
          {albums.data ? <Shelf>{albums.data.slice(0, 10).map((a) => <BigAlbumCard key={a.id} album={a} />)}</Shelf> : <Skeleton rows={3} className="aspect-[3/4] w-[252px]" />}
        </Section>
      )}

      {/* your listening first (Spotify / Apple Music): mixes, what you played, more from artists you love.
          Charts and genres follow. With no history yet these are empty and Home starts with the charts. */}
      {fresh.length > 0 && (
        <Section title="New for You">
          <SongGrid tracks={fresh} />
        </Section>
      )}

      {show.homeMadeForYou && <MadeForYou />}

      {show.homeRecent && history.length > 0 && (
        <Section title="Recently Played" href="/library?tab=recent">
          <SongGrid tracks={history.slice(0, 12)} />
        </Section>
      )}

      {show.homeMadeForYou && topArtists.map((a) => <BecauseYouLike key={a.id} id={a.id} name={a.name} />)}


      {show.homeFeatured && (
      <Section title="Featured Artists">
        <Shelf>
          {FEATURED.map((a) => (
            <Link prefetch={false} key={a.id} href={`/artist?id=${a.id}`} className="w-28 shrink-0 snap-start text-center">
              <ArtistAvatar name={a.name} className="size-28 bg-card text-ink" textClass="text-[34px] font-semibold" />
              <span className="mt-2 block truncate text-[14px] font-medium">{a.name}</span>
              <span className="block truncate text-[13px] text-ink/55">{a.genre}</span>
            </Link>
          ))}
        </Shelf>
      </Section>
      )}

      {show.homeMoods && (
      <Section title="Study & Sleep">
        <div className="grid gap-4 sm:grid-cols-2">
          {(Object.keys(MOODS) as MoodId[]).map((id) => (
            <Link prefetch={false} key={id} href={`/library?tab=${id}`} className="flex items-center gap-4 rounded-2xl bg-card p-3 pr-5">
              <span className="w-24 shrink-0 md:w-28">
                <MoodCover id={id} />
              </span>
              <span className="min-w-0">
                <span className="font-bold tracking-tight block text-[17px]">
                  {MOODS[id].title}
                </span>
                <span className="mt-1 line-clamp-2 block text-[13px] text-ink/60">{MOODS[id].blurb}</span>
              </span>
            </Link>
          ))}
        </div>
      </Section>
      )}

      {show.homeCharts && (
        <Section title="Trending for You">
          {songs.error ? <ErrorNote /> : songs.data ? <SongGrid tracks={songs.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
        </Section>
      )}

      {show.homeGenres && (
        <>
          <GenreShelf genre={1262} title="Indian Hits" />
          <GenreShelf genre={14} title="Pop Mix" />
          <GenreShelf genre={18} title="Hip-Hop Mix" />
          <GenreShelf genre={7} title="Electronic Mix" />
        </>
      )}
    </>
  );
}

/** "Because you like {artist}": that artist's top songs, from your listening. */
function BecauseYouLike({ id, name }: { id: string; name: string }) {
  const { data } = useData(`artist:${id}`, () => getArtist(id));
  if (!data?.songs.length) return null;
  return (
    <Section title={`Because you like ${name}`} href={`/artist?id=${id}`}>
      <SongGrid tracks={data.songs.slice(0, 12)} />
    </Section>
  );
}
