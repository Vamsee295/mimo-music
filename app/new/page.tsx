"use client";
import { topAlbums, topSongs } from "@/lib/api";
import { useData } from "@/lib/useData";
import { BigAlbumCard, ErrorNote, GenreShelf, PageHeader, Section, Shelf, Skeleton, SongGrid } from "@/components/ui";

export default function NewPage() {
  const hero = useData("new-hero", () => topAlbums(undefined, 6));
  const hot = useData("new-hot", () => topSongs(undefined, 40));
  const trending = useData("new-trending", () => topSongs(18, 20));

  return (
    <>
      <PageHeader title="New" />

      <div className="mb-10">
        <Shelf>
          {hero.data?.map((a, i) => <BigAlbumCard key={a.id} album={a} label={i === 0 ? "#1 this week" : "Top album"} />) ?? <Skeleton rows={3} className="aspect-[3/4] w-[252px]" />}
        </Shelf>
      </div>

      <Section title="Hot Tracks" href="/genre?id=0">
        {hot.error ? <ErrorNote /> : hot.data ? <SongGrid tracks={hot.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
      </Section>

      <GenreShelf title="Top 10 Albums" look="ranked" />
      <GenreShelf genre={1262} title="Indian" look="wide" />
      <GenreShelf genre={14} title="Pop" />

      <Section title="Trending Hip-Hop Songs" href="/genre?id=18">
        {trending.data ? <SongGrid tracks={trending.data} /> : <Skeleton rows={3} className="h-56 w-[30%]" />}
      </Section>

      <GenreShelf genre={51} title="K-Pop" look="wide" />
      <GenreShelf genre={20} title="Alternative" />
      <GenreShelf genre={12} title="Latin" />
    </>
  );
}
