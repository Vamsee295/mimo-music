"use client";
// A playlist that isn't yours (yet): one of Mimo's themes (/mix?id=tolly-party) or one from Deezer (/mix?id=dz:123).
import { useSearchParams } from "next/navigation";
import { SaveAsPlaylist } from "@/components/AddToLibrary";
import { ThemeCover } from "@/components/Discover";
import { useSongTools } from "@/components/SongTools";
import { TrackList } from "@/components/TrackRow";
import { CoverHero, ErrorNote, PlayShuffle, Skeleton } from "@/components/ui";
import { getPlaylist } from "@/lib/deezer";
import { useLibrary } from "@/lib/library";
import { loadTheme, THEMES } from "@/lib/themes";
import { useData } from "@/lib/useData";

export default function MixPage() {
  const id = useSearchParams().get("id") ?? "";
  const theme = Object.hasOwn(THEMES, id) ? THEMES[id] : undefined;
  const dz = /^dz:\d+$/.test(id) ? id.slice(3) : "";
  const explicit = useLibrary((s) => s.settings.explicit);
  const { data, error } = useData(theme || dz ? `mix:${id}` : null, async () => (theme ? { title: theme.title.join(" "), art: "", desc: "", tracks: await loadTheme(id) } : getPlaylist(dz, explicit)));
  const songs = useSongTools(data?.tracks ?? []);

  if (!theme && !dz) return <p className="text-ink/50">Playlist not found.</p>;
  if (error && !theme) return <ErrorNote />;
  const tracks = data?.tracks ?? [];
  const minutes = Math.round(tracks.reduce((n, t) => n + t.duration, 0) / 60);
  const length = minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

  return (
    <>
      <CoverHero
        art={data?.art || undefined}
        color={theme?.color}
        cover={theme ? <ThemeCover id={id} /> : data?.art ? <img src={data.art} alt="" className="cover aspect-square w-full rounded-xl object-cover" /> : <Skeleton className="aspect-square w-full" />}
        title={theme ? theme.title.join(" ") : (data?.title ?? "Playlist")}
        sub={data?.desc ? <p className="mx-auto mt-1.5 line-clamp-2 max-w-sm text-[15px] leading-snug text-ink/75 md:mx-0">{data.desc}</p> : undefined}
        meta={tracks.length ? `Playlist · ${tracks.length} songs · ${length}` : error ? "Not available right now" : data ? "No songs" : "Loading songs…"}
      >
        <PlayShuffle tracks={songs.sorted}>
          <SaveAsPlaylist name={theme ? theme.title.join(" ") : (data?.title ?? "")} tracks={tracks} cover={data?.art} round />
        </PlayShuffle>
      </CoverHero>
      {songs.tools}
      {error ? <ErrorNote /> : songs.none || (data ? <TrackList tracks={songs.shown} /> : <Skeleton className="h-96 w-full" />)}
    </>
  );
}
