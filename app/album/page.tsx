"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getAlbum, getArtist } from "@/lib/api";
import { useLibrary } from "@/lib/library";
import { useData } from "@/lib/useData";
import { TrackList } from "@/components/TrackRow";
import { useSongTools } from "@/components/SongTools";
import { Icon } from "@/components/Icon";
import { AlbumCard, btnRound, CoverHero, ErrorNote, Explicit, PlayShuffle, Section, Shelf, Skeleton } from "@/components/ui";

export default function AlbumPage() {
  const id = useSearchParams().get("id") ?? "";
  const { data, error } = useData(id ? `album:${id}` : null, () => getAlbum(id));
  const more = useData(data ? `artist:${data.album.artistId}` : null, () => getArtist(data!.album.artistId));
  const saved = useLibrary((s) => s.albums.some((a) => a.id === id));

  const songs = useSongTools(data?.tracks ?? []);

  if (error) return <ErrorNote />;
  if (!data) return <Skeleton className="h-72 w-72" />;
  const { album, tracks } = data;
  const minutes = Math.max(1, Math.round(tracks.reduce((n, t) => n + t.duration, 0) / 60));

  return (
    <>
      <CoverHero
        art={album.art}
        cover={<img src={album.art} alt="" className="cover aspect-square w-full rounded-xl object-cover" />}
        title={
          <>
            {album.title}
            {album.explicit && <Explicit />}
          </>
        }
        sub={
          <Link prefetch={false} href={`/artist?id=${album.artistId}`} className="tap mt-1 inline-block text-[18px] text-ink/80 hover:underline">
            {album.artist}
          </Link>
        }
        meta={[album.genre, album.year, `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`, `${minutes} min`].filter(Boolean).join(" · ")}
      >
        <PlayShuffle tracks={songs.sorted}>
          <button onClick={() => useLibrary.getState().toggleAlbum(album)} aria-label={saved ? "Remove from Library" : "Add to Library"} aria-pressed={saved} className={btnRound}>
            <Icon key={String(saved)} name={saved ? "check" : "plus"} className="pop-in size-6 !origin-center" />
          </button>
        </PlayShuffle>
      </CoverHero>

      {songs.tools}
      {songs.none || <TrackList tracks={songs.shown} album />}
      <p className="mb-12 mt-5 tabular-nums text-xs leading-relaxed text-ink/62">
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
