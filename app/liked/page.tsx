"use client";
import Link from "next/link";
import { useLibrary } from "@/lib/library";
import { TrackList } from "@/components/TrackRow";
import { useSongTools } from "@/components/SongTools";
import { Icon } from "@/components/Icon";
import { CoverHero, PlayShuffle } from "@/components/ui";

/** Every song you ♥ — newest first, like Spotify's Liked Songs / Apple's Favourite Songs. */
export default function LikedPage() {
  const liked = useLibrary((s) => s.liked);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const songs = useSongTools(liked);
  const minutes = Math.round(liked.reduce((n, t) => n + t.duration, 0) / 60);

  return (
    <>
      <CoverHero
        art={liked[0]?.art}
        cover={
          <div className="cover grid aspect-square w-full place-items-center rounded-xl bg-gradient-to-br from-[#ff6b5e] to-[#c3123f] text-white">
            <Icon name="heart" className="size-28" />
          </div>
        }
        title="Liked Songs"
        meta={`Playlist · ${liked.length} ${liked.length === 1 ? "song" : "songs"} · ${minutes} min`}
      >
        <PlayShuffle tracks={songs.sorted} />
      </CoverHero>

      {liked.length ? (
        <>
          {songs.tools}
          {songs.none || <TrackList tracks={songs.shown} onRemove={(i) => toggleLike(songs.shown[i])} removeLabel="Remove from Liked Songs" />}
        </>
      ) : (
        <div className="py-16 text-center">
          <p className="text-[14px] text-ink/50 mb-4">Tap ⋯ → Love on any song and it lands here.</p>
          <Link prefetch={false} href="/" className="font-semibold text-accent underline underline-offset-4">
            Find something to love →
          </Link>
        </div>
      )}
    </>
  );
}
