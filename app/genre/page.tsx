"use client";
import { useSearchParams } from "next/navigation";
import { GENRES, topAlbums, topSongs } from "@/lib/api";
import type { RGB } from "@/lib/artColor";
import { useData } from "@/lib/useData";
import { TrackList } from "@/components/TrackRow";
import { CoverHero, ErrorNote, GenreShelf, PlayShuffle, Section, Skeleton } from "@/components/ui";

const TOP: RGB = [214, 40, 74]; // all genres together

/** The genre's three biggest albums, fanned out like records in your hand. */
function Fan({ arts }: { arts: string[] }) {
  return (
    <div aria-hidden className="relative aspect-square w-full">
      {[1, 2, 0].map((i) => (
        <span key={i} className={`absolute inset-[10%] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${arts.length ? ["", "-translate-x-[27%] -rotate-[10deg] scale-90", "translate-x-[27%] rotate-[10deg] scale-90"][i] : ""}`}>
          {arts[i] ? <img src={arts[i]} alt="" className="cover size-full rounded-2xl object-cover shadow-[0_14px_40px_rgb(0_0_0/0.45)]" /> : <span className="block size-full rounded-2xl bg-ink/10" />}
        </span>
      ))}
    </div>
  );
}

export default function GenrePage() {
  const id = Number(useSearchParams().get("id") ?? 0);
  const genre = GENRES.find((g) => g.id === id);
  const songs = useData(`genre-songs:${id}`, () => topSongs(id || undefined, 50));
  const albums = useData(`albums:${id || undefined}`, () => topAlbums(id || undefined, 20)); // same list as the shelf below

  return (
    <>
      <CoverHero
        color={genre ? [...genre.rgb] : TOP}
        flat // the covers bring their own shadows
        cover={<Fan arts={(albums.data ?? []).slice(0, 3).map((a) => a.art)} />}
        title={genre ? genre.name : "Top Songs"}
        meta={songs.data ? `Top ${songs.data.length} songs right now` : songs.error ? "Not available right now" : "Loading…"}
      >
        <PlayShuffle tracks={songs.data ?? []} />
      </CoverHero>
      <GenreShelf genre={id || undefined} title="Top 10 Albums" look="ranked" more={false} />
      <Section title="Top Songs">
        {songs.error ? <ErrorNote /> : songs.data ? <TrackList tracks={songs.data} /> : <Skeleton className="h-96 w-full" />}
      </Section>
    </>
  );
}
