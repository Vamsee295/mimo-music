// Search → "Top result" (Spotify's big card): the one thing you most likely meant.
import type { Album, Artist } from "./api";
import type { Track } from "./store";
import { cleanTitle } from "./extras";

export type Top = { kind: "artist"; artist: Artist } | { kind: "song"; track: Track } | { kind: "album"; album: Album } | null;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// "Buttabomma (From "Ala Vaikunthapurramuloo")" = "butta bomma"
const same = (title: string, q: string) => norm(cleanTitle(title)).replace(/ /g, "").startsWith(q.replace(/ /g, ""));
const film = (t: Track) => norm(t.album).split(" ")[0];

/** An artist whose name you typed (or started typing) wins, then the first song or album that starts with it, then the
 *  first song. The catalogue's own order puts the original before its covers and remixes, so it decides between songs
 *  of the same name (looking for the title letter by letter used to pick a cover called exactly "Butta Bomma").
 *  null when nothing found has a word of what you typed (an actor's name, say): better no card than a wrong one. */
export function pickTop(q: string, r: { songs: Track[]; artists: Artist[]; albums: Album[] }, mine: string[] = []): Top {
  const n = norm(q);
  if (!n) return null;
  // first match in result order (the catalog ranks by relevance): "anirudh" → Anirudh Ravichander, not a lesser
  // artist named just "Anirudh" further down
  const artist = r.artists.find((a) => norm(a.name) === n || (n.length >= 3 && norm(a.name).startsWith(n)));
  if (artist) return { kind: "artist", artist };
  const song = r.songs.find((s) => same(s.title, n));
  if (song) {
    // the same film's song in several languages ("Srivalli"): the one you listen to (`mine`: your genres, most played first)
    const yours = mine.includes(song.genre ?? "") ? null : mine.map((g) => r.songs.find((s) => s.genre === g && same(s.title, n) && film(s) === film(song))).find(Boolean);
    return { kind: "song", track: yours ?? song };
  }
  const album = r.albums.find((a) => same(a.title, n));
  if (album) return { kind: "album", album };
  const first = r.songs[0];
  if (first) {
    const about = norm(`${first.title} ${first.artist} ${first.album}`);
    // (only for searches in English letters: a Telugu search finds titles written in English)
    const typed = n.split(" ").filter((w) => w.length > 2);
    if (/^[\x20-\x7e]+$/.test(q) && typed.length && !typed.some((w) => ` ${about}`.includes(` ${w.slice(0, 3)}`))) return null; // the first letters are enough: "buta boma"
    return { kind: "song", track: first };
  }
  if (r.artists[0]) return { kind: "artist", artist: r.artists[0] };
  return null;
}
