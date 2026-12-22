"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getAlbum, getArtist } from "@/lib/api";
import { useLibrary } from "@/lib/library";
import { useData } from "@/lib/useData";
import { TrackList } from "@/components/TrackRow";
import { Icon } from "@/components/Icon";
import { AlbumCard, ErrorNote, Explicit, PlayShuffle, Section, Shelf, Skeleton } from "@/components/ui";

export default function AlbumPage() {
  const id = useSearchParams().get("id") ?? "";
  const { data, error } = useData(id ? `album:${id}` : null, () => getAlbum(id));
  const more = useData(data ? `artist:${data.album.artistId}` : null, () => getArtist(data!.album.artistId));
  const saved = useLibrary((s) => s.albums.some((a) => a.id === id));

  if (error) return <ErrorNote />;
  if (!data) return <Skeleton className="h-72 w-72" />;
  const { album, tracks } = data;
  const minutes = Math.max(1, Math.round(tracks.reduce((n, t) => n + t.duration, 0) / 60));

  return (
    <>
      <div className="mb-8 flex flex-col items-center gap-6 text-center md:flex-row md:items-end md:text-left">
        <img src={album.art} alt="" className="aspect-square w-64 rounded-2xl object-cover md:w-72" />
        <div className="min-w-0">
          <h1 className="font-bold tracking-tight text-[26px] md:text-[40px]">
            {album.title}
            {album.explicit && <Explicit />}
          </h1>
          <Link prefetch={false} href={`/artist?id=${album.artistId}`} className="font-semibold mt-2 inline-block text-[17px] text-ink/70 hover:underline">
            {album.artist}
          </Link>
          <p className="text-[13px] text-ink/50 mt-1">
            {album.genre} · {album.year}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3 md:justify-start">
            <PlayShuffle tracks={tracks} />
            <button
              onClick={() => useLibrary.getState().toggleAlbum(album)}
              aria-label={saved ? "Remove from Library" : "Add to Library"}
              className="grid size-11 place-items-center rounded-full bg-card text-ink"
            >
              <Icon name={saved ? "check" : "plus"} />
            </button>
          </div>
        </div>
      </div>

      <TrackList tracks={tracks} album />
      <p className="mb-12 mt-5 tabular-nums text-xs leading-relaxed text-ink/50">
        {album.year && <>Released {album.year}<br /></>}
        {tracks.length} {tracks.length === 1 ? "song" : "songs"}, {minutes} {minutes === 1 ? "minute" : "minutes"}
        <br />
        {album.copyright}
      </p>

      {more.data && more.data.albums.filter((a) => a.id !== id).length > 0 && (
        <Section title={`More by ${album.artist}`} href={`/artist?id=${album.artistId}`}>
          <Shelf>
            {more.data.albums
              .filter((a) => a.id !== id)
              .slice(0, 15)
              .map((a) => (
                <AlbumCard key={a.id} album={a} />
              ))}
          </Shelf>
        </Section>
      )}
    </>
  );
}
