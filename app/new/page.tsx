"use client";
// Explore: a wall of moods and genres to jump into, then what's new and what's charting.
import { Tile, VideoShelf } from "@/components/Discover";
import { BigAlbumCard, ErrorNote, GenreShelf, PageHeader, Section, Shelf, Skeleton, SongGrid } from "@/components/ui";
import { Lazy } from "@/components/Lazy";
import { GENRES, topAlbums, topSongs } from "@/lib/api";
import { MOODS, type MoodId } from "@/lib/moods";
import { useData } from "@/lib/useData";
import { chartVideos } from "@/lib/videos";

export default function ExplorePage() {
  const hero = useData("new-hero", () => topAlbums(undefined, 6));
  const hot = useData("new-hot", () => topSongs(undefined, 40));
  const trending = useData("new-trending", () => topSongs(18, 20));
  const videos = useData("chart-videos", chartVideos);

  return (
    <>
      <PageHeader title="Explore" />

      <div className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {(Object.keys(MOODS) as MoodId[]).map((id) => <Tile key={id} href={`/library?tab=${id}`} title={MOODS[id].title} color={MOODS[id].color} face={MOODS[id].face} />)}
        {GENRES.map((g) => <Tile key={g.id} href={`/genre?id=${g.id}`} title={g.name} color={[...g.rgb]} face={g.face} />)}
      </div>

      <Lazy h={400}>
        <Section title="New and Big Right Now">
          <Shelf>
            {hero.data?.map((a, i) => <BigAlbumCard key={a.id} album={a} label={i === 0 ? "#1 this week" : "Top album"} />) ?? <Skeleton rows={3} className="aspect-[3/4] w-[252px]" />}
          </Shelf>
        </Section>
      </Lazy>
      <Lazy h={310}>
        <Section title="Hot Tracks" href="/genre?id=0">
          {hot.error ? <ErrorNote /> : hot.data ? <SongGrid tracks={hot.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
        </Section>
      </Lazy>
      <Lazy h={260}>
        <VideoShelf title="Trending Videos" videos={videos.data} />
      </Lazy>
      <Lazy h={260}>
        <GenreShelf title="Top 10 Albums" look="ranked" />
      </Lazy>
      <Lazy h={260}>
        <GenreShelf genre={1262} title="Indian" look="wide" />
      </Lazy>
      <Lazy h={260}>
        <GenreShelf genre={14} title="Pop" />
      </Lazy>
      <Lazy h={310}>
        <Section title="Trending Hip-Hop Songs" href="/genre?id=18">
          {trending.data ? <SongGrid tracks={trending.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
        </Section>
      </Lazy>
      <Lazy h={260}>
        <GenreShelf genre={51} title="K-Pop" look="wide" />
      </Lazy>
      <Lazy h={260}>
        <GenreShelf genre={20} title="Alternative" />
      </Lazy>
      <Lazy h={260}>
        <GenreShelf genre={12} title="Latin" />
      </Lazy>
    </>
  );
}
