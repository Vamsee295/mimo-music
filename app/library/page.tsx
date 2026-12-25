"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLibrary } from "@/lib/library";
import { TrackList } from "@/components/TrackRow";
import { YourMusic } from "@/components/YourMusic";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Swipe";
import { LibraryGrid } from "@/components/LibraryGrid";
import { ListeningCards } from "@/components/ListeningCards";
import { PageHeader, PlayShuffle } from "@/components/ui";
import { MoodPage } from "@/components/MoodPage";
import { MOODS, type MoodId } from "@/lib/moods";
import { canDownload, removeDownload } from "@/lib/downloads";
import { PlaylistImport } from "@/components/PlaylistImport";
import { useState } from "react";

const TABS = [
  ["library", "Library"],
  ["downloads", "Downloads"],
  ["recent", "Recently Played"],
  ["songs", "Liked Songs"],
  ["artists", "Artists"],
] as const;

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-16 text-center text-ink/62">{children}</p>;

export default function LibraryPage() {
  const raw = useSearchParams().get("tab") ?? "library";
  const tab = raw === "device" ? "library" : raw; // "Your Music" is part of the Library tab now (old links land there)
  const lib = useLibrary();
  const router = useRouter();
  const [importing, setImporting] = useState(false);

  // Spotify-style "+ Create": make it right away, then land on it to add songs and set Name & details
  const create = () => {
    const id = lib.createPlaylist(`My Playlist #${lib.playlists.length + 1}`);
    toast("Added to Your Library");
    router.push(`/playlist?id=${id}`);
  };

  // Artists = everyone you've loved, saved or played (Apple derives it from your library the same way)
  const artists = new Map<string, string>();
  [...lib.songs, ...lib.liked, ...lib.history].forEach((t) => artists.set(t.artistId, t.artist));
  lib.albums.forEach((a) => artists.set(a.artistId, a.artist));

  if (tab in MOODS) return <MoodPage key={tab} id={tab as MoodId} />;

  return (
    <>
      {tab !== "library" && (
        <Link prefetch={false} href="/library" className="tap mb-2 hidden items-center gap-1 text-[14px] font-medium text-ink/60 hover:text-ink md:inline-flex">
          <Icon name="left" className="size-5" /> Library
        </Link>
      )}
      <PageHeader
        title={TABS.find(([k]) => k === tab)?.[1] ?? "Library"}
        actions={
          <>
            <button onClick={() => setImporting(true)} aria-label="Import a playlist" title="Import a playlist" className="grid size-10 shrink-0 place-items-center rounded-full bg-card">
              <Icon name="upload" className="size-5" />
            </button>
            <button onClick={create} aria-label="Create a playlist" title="Create a playlist" className="grid size-10 shrink-0 place-items-center rounded-full bg-card">
              <Icon name="plus" className="size-5" />
            </button>
          </>
        }
      />

      {tab === "library" && (
        <>
          <ListeningCards />
          <LibraryGrid />
          <YourMusic />
        </>
      )}

      {tab === "downloads" &&
        (lib.downloads.length ? (
          <>
            <div className="mb-4 flex items-center gap-3">
              <PlayShuffle tracks={lib.downloads} />
              <span className="tabular-nums text-xs text-ink/62">{lib.downloads.length} songs · play with no internet</span>
            </div>
            <TrackList tracks={lib.downloads} onRemove={(i) => removeDownload(lib.downloads[i])} removeLabel="Remove Download" />
          </>
        ) : (
          <Empty>{canDownload() ? "Tap ⋯ → Download on any song to keep it in the app and play it with no internet." : "New downloads are off for now: YouTube songs play through YouTube's own player, which can't save them."}</Empty>
        ))}

      {tab === "recent" &&
        (lib.history.length ? <TrackList tracks={lib.history} /> : <Empty>Songs you play show up here.</Empty>)}

      {tab === "songs" &&
        (lib.liked.length ? (
          <>
            <div className="mb-4">
              <PlayShuffle tracks={lib.liked} />
            </div>
            <TrackList tracks={lib.liked} />
          </>
        ) : (
          <Empty>Tap ⋯ → Love on any song to save it here.</Empty>
        ))}

      {tab === "artists" &&
        (artists.size ? (
          <ul>
            {[...artists].filter(([id]) => id).map(([id, name]) => (
              <li key={id}>
                <Link prefetch={false} href={`/artist?id=${id}`} className="flex items-center gap-3 border-b border-ink/[0.06] py-2.5 hover:text-[var(--accent)]">
                  <span className="grid size-11 place-items-center rounded-full bg-ink/10 font-bold">{name[0]}</span>
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Artists you listen to show up here.</Empty>
        ))}

      {importing && <PlaylistImport onClose={() => setImporting(false)} />}
    </>
  );
}
