"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArtistAvatar } from "@/components/ArtistAvatar";
import { useState } from "react";
import { artistVideos, getArtist, getDiscography } from "@/lib/api";
import { aboutMusician, artistPhotos } from "@/lib/artistPhoto";
import { getBio } from "@/lib/extras";
import { useData } from "@/lib/useData";
import { TrackList } from "@/components/TrackRow";
import { AlbumCard, btnRound, ErrorNote, PlayShuffle, Section, Shelf, Skeleton, SongGrid } from "@/components/ui";
import { useLibrary } from "@/lib/library";
import { SaveAsPlaylist } from "@/components/AddToLibrary";
import { ArtistShelf, compact, PlaylistShelf, VideoShelf } from "@/components/Discover";
import { artistExtras } from "@/lib/deezer";
import { Icon } from "@/components/Icon";
import { PageTint } from "@/components/PageTint";
import { Lazy } from "@/components/Lazy";
import { toast } from "@/components/Swipe";
import { usePlayer, type Track } from "@/lib/store";

export default function ArtistPage() {
  const id = useSearchParams().get("id") ?? "";
  const { data, error } = useData(id ? `artist:${id}` : null, () => getArtist(id));
  const name = data?.artist.name ?? "";
  const { data: photo } = useData(name ? `photo:${name}` : null, () => artistPhotos(name)); // same key as ArtistAvatar: one lookup
  const videos = useData(id ? `videos:${id}` : null, () => artistVideos(id));
  const extras = useData(name ? `extras:${name}` : null, () => artistExtras(name)); // fans, similar artists, playlists
  const dataSaver = useLibrary((s) => s.settings.dataSaver);
  const playList = usePlayer((s) => s.playList);
  const follows = useLibrary((s) => s.followed.some((a) => a.id === id));

  if (error) return <ErrorNote />;
  if (!data) return <Skeleton className="h-72 w-full" />;
  const { artist, songs, albums } = data;
  const full = albums.filter((a) => !/ - (Single|EP)$/.test(a.title));
  const singles = albums.filter((a) => / - (Single|EP)$/.test(a.title));
  const latest = albums.reduce<(typeof albums)[number] | undefined>((a, b) => (a && a.year >= b.year ? a : b), undefined);
  const cover = albums[0]?.art ?? songs[0]?.art;

  return (
    <>
      <PageTint art={photo?.small ?? cover} fallback={cover} glow={!photo} />
      {/* The photo fills the top and melts into the page, which has its colour. Without a photo: a round monogram. */}
      <div className={`relative -mx-4 -mt-[var(--pt)] mb-8 flex flex-col items-center justify-end px-6 text-center md:-mx-8 md:-mt-8 ${photo ? "min-h-[min(122vw,540px)]" : "pt-[calc(var(--pt)+3.5rem)]"}`}>
        {photo ? (
          <img
            src={dataSaver ? photo.small : photo.large}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover object-[50%_25%] [mask-image:linear-gradient(#000_45%,rgb(0_0_0/0.72)_62%,rgb(0_0_0/0.25)_80%,transparent_94%)] [.theme-editorial_&]:[mask-image:linear-gradient(#000_34%,rgb(0_0_0/0.35)_54%,rgb(0_0_0/0.14)_66%,transparent_88%)]"
          />
        ) : (
          <ArtistAvatar name={artist.name} className="mb-5 size-36 bg-ink/[0.13] text-ink" textClass="font-bold tracking-tight text-5xl" />
        )}
        <h1 className="break-words text-[clamp(30px,9vw,44px)] font-bold leading-tight tracking-tight md:text-[56px]">{artist.name}</h1>
        <p className="mt-1 text-[15px] text-ink/70">{artist.genre}</p>
        <div className="mt-5 flex items-center gap-6">
          <button disabled={!songs.length} onClick={() => playList(songs, -1, true)} aria-label="Shuffle" className={btnRound}>
            <Icon name="shuffle" className="size-[22px]" />
          </button>
          <button disabled={!songs.length} onClick={() => playList(songs, -1, false)} aria-label={`Play ${artist.name}`} className="grid size-[70px] place-items-center rounded-full bg-ink text-[var(--page)] disabled:opacity-50">
            <Icon name="play" className="size-9" />
          </button>
          <HeroSave artistId={id} name={artist.name} top={songs} />
        </div>
        <button
          onClick={() => (useLibrary.getState().toggleFollow(artist), toast(follows ? `Unfollowed ${artist.name}` : `Following ${artist.name}. New songs show up on Home`))}
          aria-pressed={follows}
          className={`mt-5 h-10 rounded-full px-6 text-[15px] font-semibold ${follows ? "bg-ink text-[var(--page)]" : "bg-ink/[0.13]"}`}
        >
          {follows ? "Following" : "Follow"}
        </button>
      </div>

      {latest && (
        <Link prefetch={false} href={`/album?id=${latest.id}`} className="mb-9 flex items-center gap-4 rounded-[22px] bg-ink/[0.09] p-3 md:max-w-xl">
          <img src={latest.art.replace("600x600", "300x300")} alt="" className="cover size-24 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0">
            <span className="block text-[13px] text-ink/70">Latest release · {latest.year}</span>
            <span className="mt-0.5 line-clamp-2 text-[17px] font-semibold leading-snug">{latest.title}</span>
          </span>
          <Icon name="right" className="ml-auto size-5 shrink-0 text-ink/40" />
        </Link>
      )}

      <Section title="Top Songs">
        <SongGrid tracks={songs.slice(0, 20)} />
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
      <Lazy h={250}>
        <VideoShelf title="Videos" videos={videos.data} />
      </Lazy>
      <Lazy h={260}>
        <PlaylistShelf title="Featured On" lists={extras.data?.playlists} />
      </Lazy>
      <Lazy h={240}>
        <ArtistShelf title="Fans Might Also Like" names={extras.data?.related} />
      </Lazy>
      <Lazy h={260}>
        <About name={artist.name} fans={extras.data?.fans} />
      </Lazy>
      <Lazy h={900}>
        <AllSongs artistId={id} name={artist.name} />
      </Lazy>
    </>
  );
}

/** Spotify's "About": the artist's Wikipedia summary, only when that page is clearly about a musician. */
function About({ name, fans }: { name: string; fans?: number }) {
  const { data: bio } = useData(`bio:${name}`, () => getBio(name));
  const [open, setOpen] = useState(false);
  if (!bio || !aboutMusician(bio.extract)) return null;
  return (
    <Section title="About">
      <div className="rounded-2xl bg-card p-5 md:max-w-2xl">
        <button onClick={() => setOpen((o) => !o)} className="block text-left" aria-expanded={open}>
          <p className={`text-[15px] leading-relaxed text-ink/80 ${open ? "" : "line-clamp-4"}`}>{bio.extract}</p>
          <span className="font-semibold mt-2 block text-[14px] text-accent">{open ? "Show less" : "Read more"}</span>
        </button>
        <a href={bio.url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-[13px] text-ink/62 underline-offset-2 hover:underline">
          From Wikipedia ↗
        </a>
        {!!fans && (
          <p className="mt-4 flex w-fit items-center gap-2 rounded-full bg-ink/10 px-3.5 py-2 text-[14px]">
            <Icon name="people" className="size-[18px]" /> {compact(fans)} fans on Deezer
          </p>
        )}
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
                className={`font-semibold shrink-0 rounded-full px-4 py-1.5 text-[14px] ${lang === l ? "bg-ink text-paper" : "bg-ink/10 text-ink/75"}`}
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

/** The hero's "Add to Library": all of the artist's songs, fetched when you tap (hundreds of songs: too much to load on every visit). */
function HeroSave({ artistId, name, top }: { artistId: string; name: string; top: Track[] }) {
  return <SaveAsPlaylist name={`All ${name} songs`} tracks={top} load={() => getDiscography(artistId)} round />;
}
