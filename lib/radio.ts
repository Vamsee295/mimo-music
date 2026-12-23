// Autoplay ("radio"): when the queue runs out, keep the music going with songs that fit — like
// Spotify's Autoplay / Apple Music's "Continue playing similar music". Built around the music director
// (the song's first credited artist): more from the same soundtrack, then more of their work.
import { getAlbum, getArtist, searchSongs, topSongs } from "./api";
import { useLibrary } from "./library";
import type { PlayLog } from "./replay";
import type { Track } from "./store";
import { fromYouTube, twinOf } from "./twin";

const shuffle = <T,>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/** "Veera Veera (From "OM Chapter 1")" → "veera veera": versions of one song share this */
export const baseTitle = (t: string) => t.toLowerCase().replace(/[([].*$/, "").replace(/[^\p{L}\p{N} ]/gu, "").trim();

/** The music director: the first credited name ("Sai Abhyankkar, Ritesh G Rao & Kasarla Shyam" → "Sai Abhyankkar") */
export const director = (artist: string) => artist.split(/\s*(?:,|&| and | x | feat\.? )\s*/i)[0].trim();

/** Pure mixing step (tested in radio.check.ts): up to 2 more from the same soundtrack, the rest by the same
 *  director, charts only to fill a gap. Nothing already queued/played, and no second version of one song. */
export function mixRadio(
  seed: Track,
  sameAlbum: Track[],
  byDirector: Track[],
  chart: Track[],
  exclude: Set<string>,
  n = 10,
  rand = shuffle,
): Track[] {
  const seen = new Set(exclude);
  const titles = new Set([baseTitle(seed.title)]);
  const out: Track[] = [];
  const take = (list: Track[], k: number) => {
    for (const t of rand(list)) {
      if (out.length >= n || k <= 0) return;
      const b = baseTitle(t.title);
      if (seen.has(t.id) || titles.has(b)) continue;
      seen.add(t.id);
      titles.add(b);
      out.push(t);
      k--;
    }
  };
  take(sameAlbum, 2);
  take(byDirector, n);
  take(chart, n);
  return out;
}

/** Pure (radio.check.ts): the artists you've played most in this song's language / genre, not counting its own. */
export function yourArtists(lib: { playLog: PlayLog; playMeta: Record<string, Track> }, seed: Track, n = 4): string[] {
  const count = new Map<string, number>();
  for (const [id] of lib.playLog) {
    const t = lib.playMeta[id];
    if (t?.artistId && t.genre === seed.genre && t.artistId !== seed.artistId) count.set(t.artistId, (count.get(t.artistId) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id]) => id);
}

/** Songs to play after `seed` once the queue ends. Network failures just mean fewer (or no) songs. */
export async function radioAfter(seed: Track, exclude: Set<string>, n = 10): Promise<Track[]> {
  if (fromYouTube(seed)) {
    // from YouTube search: it has no artist or album of its own here, so follow the same song in the catalogue
    seed = (await twinOf(seed)) ?? seed;
  }
  const none = () => [] as Track[];
  const page = seed.artistId ? getArtist(seed.artistId).catch(() => null) : Promise.resolve(null);
  const [album, catalog, found] = await Promise.all([
    seed.albumId ? getAlbum(seed.albumId).then((a) => a.tracks, none) : none(),
    page.then((a) => a?.songs ?? []),
    page.then((a) => {
      const name = a?.artist.name || director(seed.artist); // the artist page knows a duo's whole name: "Vishal & Shekhar", not "Vishal"
      return name ? searchSongs(name, 50).then((ts) => ts.filter((t) => t.artist.toLowerCase().includes(name.toLowerCase())), none) : none();
    }),
  ]);
  // charts only fill a gap, and only with songs in the seed's language/genre (Apple tags Indian songs "Tamil",
  // "Telugu", "Hindi", …): the India chart also carries unrelated hits that broke the mood
  const fits = (t: Track) => !seed.genre || t.genre === seed.genre;
  // the same language first; the director's work in others only when that runs out
  const all = [...catalog, ...found];
  const byDirector = all.filter(fits);
  // not enough of them (a Hindi duo's one Telugu film): artists you play in this language, and its songs in the charts
  const chart =
    byDirector.length >= n
      ? []
      : (await Promise.all([topSongs(undefined, 100).catch(none), ...yourArtists(useLibrary.getState(), seed).map((id) => getArtist(id).then((a) => a.songs, none))])).flat().filter(fits);
  const out = mixRadio(seed, album, byDirector, chart, exclude, n);
  return out.length >= n ? out : [...out, ...mixRadio(seed, [], all, [], new Set([...exclude, ...out.map((t) => t.id)]), n - out.length)];
}
