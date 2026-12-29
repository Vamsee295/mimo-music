// Search → "Top result" (Spotify's big card): the one thing you most likely meant.
import type { Album, Artist } from "./api";
import type { Track } from "./store";
import { cleanTitle } from "./extras";
import { phonetic, scoreMatch } from "./fuzzySearch";

export type Top = { kind: "artist"; artist: Artist } | { kind: "song"; track: Track } | { kind: "album"; album: Album } | null;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// "Buttabomma (From "Ala Vaikunthapurramuloo")" = "butta bomma"
const same = (title: string, q: string) => norm(cleanTitle(title)).replace(/ /g, "").startsWith(q.replace(/ /g, ""));
const fuzzySame = (title: string, q: string) => {
  const pq = phonetic(q).replace(/ /g, "");
  const pt = phonetic(cleanTitle(title)).replace(/ /g, "");
  return (pq.length >= 4 && pt.startsWith(pq)) || scoreMatch(q, title) >= 88;
};
const film = (t: Track) => norm(t.album).split(" ")[0];

/** An artist whose name you typed (or started typing) wins, then the first song or album that starts with it, then the
 *  first song. Phonetic/fuzzy matching handles spelling differences ("alaka lova" -> "Alaakaa Loova", "radhima" -> "Radhimaa").
 *  null when nothing found has a word of what you typed: better no card than a wrong one. */
export function pickTop(q: string, r: { songs: Track[]; artists: Artist[]; albums: Album[] }, mine: string[] = []): Top {
  const n = norm(q);
  if (!n) return null;
  const artist =
    r.artists.find((a) => norm(a.name) === n || (n.length >= 3 && norm(a.name).startsWith(n))) ??
    (n.length >= 4 ? r.artists.find((a) => scoreMatch(n, a.name) >= 85) : undefined);
  if (artist) return { kind: "artist", artist };
  const song = r.songs.find((s) => same(s.title, n) || fuzzySame(s.title, n));
  if (song) {
    // the same film's song in several languages ("Srivalli"): the one you listen to (`mine`: your genres, most played first)
    const yours = mine.includes(song.genre ?? "") ? null : mine.map((g) => r.songs.find((s) => s.genre === g && (same(s.title, n) || fuzzySame(s.title, n)) && film(s) === film(song))).find(Boolean);
    return { kind: "song", track: yours ?? song };
  }
  const album = r.albums.find((a) => same(a.title, n) || fuzzySame(a.title, n));
  if (album) return { kind: "album", album };
  const first = r.songs[0];
  if (first) {
    const about = norm(`${first.title} ${first.artist} ${first.album}`);
    const typed = n.split(" ").filter((w) => w.length > 2);
    const matchesPrefix = !typed.length || typed.some((w) => ` ${about}`.includes(` ${w.slice(0, 3)}`));
    if (/^[\x20-\x7e]+$/.test(q) && !matchesPrefix && scoreMatch(q, first.title, first.artist, first.album) < 40) return null;
    return { kind: "song", track: first };
  }
  if (r.artists[0]) return { kind: "artist", artist: r.artists[0] };
  return null;
}
