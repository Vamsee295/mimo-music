"use client";
import Link from "next/link";
import { useEffect } from "react";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { FEATURED, getArtist } from "@/lib/api";
import { loadForYou } from "@/lib/forYou";
import { dayOf, replay } from "@/lib/replay";
import { artistExtras } from "@/lib/deezer";
import { THEME_SHELVES } from "@/lib/themes";
import { chartVideos, yourVideos } from "@/lib/videos";
import { PlaylistShelf, ThemeShelf, VideoShelf } from "@/components/Discover";
import { useLibrary } from "@/lib/library";
import { useData } from "@/lib/useData";
import { newDay } from "@/lib/refresh";
import { SignInCard } from "@/components/GoogleSignIn";
import { PullToRefresh } from "@/components/PullToRefresh";
import { Lazy } from "@/components/Lazy";
import { MadeForYou } from "@/components/MadeForYou";
import { MoodCover } from "@/components/MoodPage";
import { MOODS, type MoodId } from "@/lib/moods";
import { BigAlbumCard, ErrorNote, GenreShelf, PageHeader, Section, Shelf, Skeleton, SongGrid, SongShelf } from "@/components/ui";

export default function Home() {
  // For You: new + trending from the artists you listen to, rebuilt once a day (lib/forYou.ts)
  useEffect(() => void newDay(), []);
  const forYou = useData("for-you", () => loadForYou(useLibrary.getState()));
  const albums = { data: forYou.data?.albums, error: forYou.error };
  const songs = { data: forYou.data?.trending, error: forYou.error };
  const fresh = forYou.data?.newForYou ?? [];
  const history = useLibrary((s) => s.history);
  const show = useLibrary((s) => s.settings); // Settings → Content: which sections Home shows
  const playLog = useLibrary((s) => s.playLog);
  const playMeta = useLibrary((s) => s.playMeta);
  // your top artists from real plays (30s+), then Featured ones to fill the row
  const yours = replay(playLog, playMeta, 0)
    .artists.slice(0, 8)
    .map((a) => ({ name: a.name, id: Object.values(playMeta).find((t) => t.artist.split(/,|&/)[0].trim() === a.name && t.artistId)?.artistId ?? "" }))
    .filter((a) => a.id);
  const artists = [...yours, ...FEATURED.filter((f) => !yours.some((a) => a.id === f.id))];

  const ids = yours.map((a) => a.id);
  const charts = useData(show.homeVideos ? "chart-videos" : null, chartVideos);
  const mine = useData(show.homeVideos && ids.length ? `your-videos:${ids.slice(0, 3)}` : null, () => yourVideos(ids));
  const lists = useData(show.homePlaylists ? `your-lists:${artists[0].name}` : null, async () => (await artistExtras(artists[0].name))?.playlists ?? []);
  // the themed rows take turns being first, so Home isn't the same every day
  const turn = dayOf() % THEME_SHELVES.length;
  const themes = show.country === "in" ? [...THEME_SHELVES.slice(turn), ...THEME_SHELVES.slice(0, turn)] : [];

  return (
    <>
      <PullToRefresh />
      <PageHeader title="Home" />
      <SignInCard />

      {show.homeTopPicks && !albums.error && (
        <Section title="Top Picks for You">
          {albums.data ? <Shelf>{albums.data.slice(0, 10).map((a) => <BigAlbumCard key={a.id} album={a} />)}</Shelf> : <Skeleton rows={3} className="aspect-[3/4] w-[252px]" />}
        </Section>
      )}

      {/* your listening first (Spotify / Apple Music): mixes, what you played, more from artists you love.
          Charts and genres follow. With no history yet these are empty and Home starts with the charts. */}
      {fresh.length > 0 && (
        <Section title="New for You">
          <SongShelf tracks={fresh} />
        </Section>
      )}

      {show.homeMoods && (
        <Section title="Find Your Mood">
          <Shelf>
            {(Object.keys(MOODS) as MoodId[]).map((id) => (
              <Link prefetch={false} key={id} href={`/library?tab=${id}`} className="w-[150px] shrink-0 snap-start md:w-48">
                <MoodCover id={id} />
                <span className="mt-2 block text-[15px] font-medium">{MOODS[id].title}</span>
              </Link>
            ))}
          </Shelf>
        </Section>
      )}

      {show.homeVideos && <Lazy h={230}><VideoShelf title="Music Videos" videos={charts.data} /></Lazy>}

      {show.homeMadeForYou && <Lazy h={260}><MadeForYou /></Lazy>}

      {show.homePlaylists && themes[0] && <Lazy h={250}><ThemeShelf title={themes[0][0]} ids={themes[0][1]} /></Lazy>}

      {show.homeRecent && history.length > 0 && (
        <Lazy h={310}>
        <Section title="Recently Played" href="/library?tab=recent">
          <SongGrid tracks={history.slice(0, 12)} />
        </Section>
        </Lazy>
      )}

      {show.homeFeatured && (
        <Lazy h={200}>
        <Section title={yours.length ? "Your Artists" : "Featured Artists"}>
          <Shelf>
            {artists.map((a) => (
              <Link prefetch={false} key={a.id} href={`/artist?id=${a.id}`} className="w-28 shrink-0 snap-start text-center">
                <ArtistAvatar name={a.name} className="cover size-28 bg-card text-ink" textClass="text-[34px] font-semibold" />
                <span className="mt-2 block truncate text-[14px] font-medium">{a.name}</span>
              </Link>
            ))}
          </Shelf>
        </Section>
        </Lazy>
      )}

      {show.homePlaylists && <Lazy h={250}><PlaylistShelf title="Playlists for You" lists={lists.data} /></Lazy>}

      {show.homeMadeForYou && yours.slice(0, 2).map((a) => <Lazy key={a.id} h={310}><BecauseYouLike id={a.id} name={a.name} /></Lazy>)}

      {show.homeCharts && (
        <Lazy h={310}>
        <Section title="Trending for You">
          {songs.error ? <ErrorNote /> : songs.data ? <SongGrid tracks={songs.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
        </Section>
        </Lazy>
      )}

      {show.homePlaylists && themes[1] && <Lazy h={250}><ThemeShelf title={themes[1][0]} ids={themes[1][1]} /></Lazy>}
      {show.homeVideos && <Lazy h={230}><VideoShelf title="Videos from Your Artists" videos={mine.data} /></Lazy>}

      {show.homeGenres && (
        <>
          <Lazy h={260}><GenreShelf genre={1262} title="Top 10 in India" look="ranked" /></Lazy>
          <Lazy h={260}><GenreShelf genre={14} title="Pop Mix" look="wide" /></Lazy>
          {show.homePlaylists && themes[2] && <Lazy h={250}><ThemeShelf title={themes[2][0]} ids={themes[2][1]} /></Lazy>}
          <Lazy h={260}><GenreShelf genre={18} title="Hip-Hop Mix" /></Lazy>
          <Lazy h={260}><GenreShelf genre={7} title="Electronic Mix" look="wide" /></Lazy>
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
