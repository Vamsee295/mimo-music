"use client";
import { useSearchParams } from "next/navigation";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { useState } from "react";
import { getArtist, getDiscography } from "@/lib/api";
import { aboutMusician, artistPhotos } from "@/lib/artistPhoto";
import { getBio } from "@/lib/extras";
import { useData } from "@/lib/useData";
import { TrackList } from "@/components/TrackRow";
import { AlbumCard, ErrorNote, PlayShuffle, Section, Shelf, Skeleton } from "@/components/ui";
import { useLibrary } from "@/lib/library";
import { toast } from "@/components/Swipe";
import { Icon } from "@/components/Icon";
import { useRouter } from "next/navigation";
import { usePlayer, type Track } from "@/lib/store";

export default function ArtistPage() {
  const id = useSearchParams().get("id") ?? "";
  const { data, error } = useData(id ? `artist:${id}` : null, () => getArtist(id));
  const name = data?.artist.name ?? "";
  const { data: photo } = useData(name ? `photo:${name}` : null, () => artistPhotos(name)); // same key as ArtistAvatar: one lookup
  const dataSaver = useLibrary((s) => s.settings.dataSaver);

  if (error) return <ErrorNote />;
  if (!data) return <Skeleton className="h-72 w-full" />;
  const { artist, songs, albums } = data;
  const full = albums.filter((a) => !/ - (Single|EP)$/.test(a.title));
  const singles = albums.filter((a) => / - (Single|EP)$/.test(a.title));
  const cover = albums[0]?.art ?? songs[0]?.art;

  return (
    <>
      {/* no artist photos in the free API → hero built from their latest artwork */}
      {/* With a photo (Apple Music / Spotify): it fills the header, name over it. Without one: the blurred latest
          artwork, the round monogram beside the name, compact so Top Songs show on the first screen.
          One row of round buttons on phones; wide screens keep the poster layout. */}
      <div
        className={`theme-dark relative -mx-4 -mt-5 mb-8 flex flex-col justify-end overflow-hidden border-b-[2.4px] border-[var(--ink)] bg-paper text-ink md:-mx-8 md:-mt-8 md:mb-10 md:min-h-96 ${
          photo ? "max-md:min-h-[min(92vw,440px)]" : ""
        }`}
      >
        {photo ? (
          <img src={dataSaver ? photo.small : photo.large} alt="" className="absolute inset-0 size-full object-cover object-[50%_25%]" />
        ) : (
          cover && <img src={cover} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-xl brightness-50" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
        <div className="relative mx-4 mb-5 mt-16 flex flex-wrap items-end justify-between gap-4 md:mx-8 md:mb-6">
          <div className="flex min-w-0 items-end gap-4 md:block">
            <ArtistAvatar
              name={artist.name}
              className={`size-20 shrink-0 border-[2.4px] border-[var(--ink)] bg-accent text-paper shadow-[4px_5px_0_var(--hard)] md:mb-4 md:size-32 ${photo ? "max-md:hidden" : ""}`}
              textClass="display text-4xl md:text-5xl"
            />
            <div className="min-w-0">
              <p className="eyebrow mb-1.5 md:mb-2">{artist.genre} · artist</p>
              <h1 className="display break-words text-[clamp(26px,8vw,40px)] md:text-[clamp(56px,6.5vw,96px)]">
                <span className="hl">{artist.name}</span>
              </h1>
            </div>
          </div>
          <div className="hidden flex-wrap items-center gap-2 md:flex">
            <HeroSave artistId={id} name={artist.name} top={songs} />
            <PlayShuffle tracks={songs} />
          </div>
          <PhoneActions artistId={id} name={artist.name} top={songs} />
        </div>
      </div>

      <Section title="Top Songs">
        <TrackList tracks={songs.slice(0, 10)} />
      </Section>
      {full.length > 0 && (
        <Section title="Albums">
          <Shelf>{full.map((a) => <AlbumCard key={a.id} album={a} />)}</Shelf>
        </Section>
      )}
      {singles.length > 0 && (
        <Section title="Singles & EPs">
          <Shelf>{singles.map((a) => <AlbumCard key={a.id} album={a} />)}</Shelf>
        </Section>
      )}
      <About name={artist.name} />
      <AllSongs artistId={id} name={artist.name} />
    </>
  );
}

/** Spotify's "About": the artist's Wikipedia summary, only when that page is clearly about a musician. */
function About({ name }: { name: string }) {
  const { data: bio } = useData(`bio:${name}`, () => getBio(name));
  const [open, setOpen] = useState(false);
  if (!bio || !aboutMusician(bio.extract)) return null;
  return (
    <Section title="About">
      <div className="brut rounded-2xl bg-card p-5 md:max-w-2xl">
        <button onClick={() => setOpen((o) => !o)} className="block text-left" aria-expanded={open}>
          <p className={`text-[15px] leading-relaxed text-ink/80 ${open ? "" : "line-clamp-4"}`}>{bio.extract}</p>
          <span className="label-cond mt-2 block text-[15px] text-accent">{open ? "Show less" : "Read more"}</span>
        </button>
        <a href={bio.url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13px] text-ink/50 underline-offset-2 hover:underline">
          From Wikipedia ↗
        </a>
      </div>
    </Section>
  );
}

const LANGS = ["All", "Tamil", "Telugu", "Other"] as const;

/** Full discography with a language filter (Apple tags Indian songs by language as genre). */
function AllSongs({ artistId, name }: { artistId: string; name: string }) {
  const { data, error } = useData(`discography:${artistId}`, () => getDiscography(artistId));
  const [lang, setLang] = useState<(typeof LANGS)[number]>("All");
  const [shown, setShown] = useState(100);

  if (error) return <ErrorNote />;
  if (!data) return <Section title="All Songs"><Skeleton className="h-64 w-full" /></Section>;

  const pick = (l: string) => data.filter((t) => (l === "Other" ? t.genre !== "Tamil" && t.genre !== "Telugu" : t.genre === l));
  const tracks = lang === "All" ? data : pick(lang);

  return (
    <Section title={`All Songs · ${data.length}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {LANGS.map((l) => {
            const n = l === "All" ? data.length : pick(l).length;
            return n ? (
              <button
                key={l}
                onClick={() => (setLang(l), setShown(100))}
                className={`label-cond shrink-0 rounded-full px-4 py-1.5 text-[15px] ${lang === l ? "border-2 border-[var(--ink)] bg-ink text-paper" : "border-2 border-[var(--line)] text-ink/70 hover:bg-ink/[0.06]"}`}
              >
                {l} <span className="opacity-60">{n}</span>
              </button>
            ) : null;
          })}
        </div>
        <div className="flex items-center gap-2">
          <SaveAsPlaylist name={`All ${name} songs${lang === "All" ? "" : ` · ${lang}`}`} tracks={tracks} />
          <PlayShuffle tracks={tracks} />
        </div>
      </div>
      {/* ponytail: render in pages of 100 instead of virtualising; fine up to a few thousand rows */}
      <TrackList tracks={tracks.slice(0, shown)} />
      {shown < tracks.length && (
        <button onClick={() => setShown((n) => n + 100)} className="mt-4 w-full rounded-lg bg-ink/10 py-2.5 text-sm font-medium hover:bg-ink/15">
          Show more ({tracks.length - shown} left)
        </button>
      )}
    </Section>
  );
}

/** "Add to Library" for a whole artist: a playlist with all their songs (the language filter applies). Saving
 *  again refreshes that playlist with the latest songs instead of making a copy. */
function SaveAsPlaylist({ name, tracks, round }: { name: string; tracks: Track[]; round?: boolean }) {
  const router = useRouter();
  const save = () => {
    const lib = useLibrary.getState();
    const old = lib.playlists.find((p) => p.name === name);
    if (old) lib.deletePlaylist(old.id);
    const id = lib.createPlaylist(name);
    tracks.forEach((t) => useLibrary.getState().addToPlaylist(id, t));
    toast(old ? `Updated “${name}” · ${tracks.length} songs` : `Saved “${name}” to your Library · ${tracks.length} songs`);
    router.push(`/playlist?id=${id}`);
  };
  if (round)
    return (
      <button onClick={save} disabled={!tracks.length} aria-label="Add to Library" className={ROUND}>
        <Icon name="plus" className="size-5" />
      </button>
    );
  return (
    <button
      onClick={save}
      disabled={!tracks.length}
      className="label-cond flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-[var(--line)] px-4 text-[15px] hover:bg-ink/[0.06] disabled:opacity-40"
    >
      <Icon name="plus" className="size-4" /> Add to Library
    </button>
  );
}

const ROUND = "grid size-11 shrink-0 place-items-center rounded-full border-2 border-[var(--line)] hover:bg-ink/[0.08] disabled:opacity-40";

/** Phones, Spotify's row: Add to Library and Shuffle as round icons, a big Play on the right. */
function PhoneActions({ artistId, name, top }: { artistId: string; name: string; top: Track[] }) {
  const playList = usePlayer((s) => s.playList);
  return (
    <div className="flex w-full items-center gap-2.5 md:hidden">
      <HeroSave artistId={artistId} name={name} top={top} round />
      <button disabled={!top.length} onClick={() => playList(top, -1, true)} aria-label="Shuffle" className={ROUND}>
        <Icon name="shuffle" className="size-5" />
      </button>
      <button
        disabled={!top.length}
        onClick={() => playList(top, -1, false)}
        aria-label={`Play ${name}`}
        className="brut brut-press ml-auto grid size-14 place-items-center rounded-full bg-accent text-paper disabled:opacity-50"
      >
        <Icon name="play" className="size-7" />
      </button>
    </div>
  );
}

/** The hero's "Add to Library": all of the artist's songs (their full list once it has loaded, top songs till then). */
function HeroSave({ artistId, name, top, round }: { artistId: string; name: string; top: Track[]; round?: boolean }) {
  const { data } = useData(`discography:${artistId}`, () => getDiscography(artistId));
  return <SaveAsPlaylist name={`All ${name} songs`} tracks={data ?? top} round={round} />;
}
