// Search → "Top result" (Spotify's big card): the one thing you most likely meant.
import type { Album, Artist } from "./api";
import type { Track } from "./store";

export type Top = { kind: "artist"; artist: Artist } | { kind: "song"; track: Track } | { kind: "album"; album: Album } | null;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** An artist whose name you typed (or started typing) wins, then a song or album with exactly that title,
 *  then the first song. ponytail: plain name matching, no popularity data in the free catalog. */
export function pickTop(q: string, r: { songs: Track[]; artists: Artist[]; albums: Album[] }): Top {
  const n = norm(q);
  if (!n) return null;
  // first match in result order (the catalog ranks by relevance): "anirudh" → Anirudh Ravichander, not a lesser
  // artist named just "Anirudh" further down
  const artist = r.artists.find((a) => norm(a.name) === n || (n.length >= 3 && norm(a.name).startsWith(n)));
  if (artist) return { kind: "artist", artist };
  const song = r.songs.find((s) => norm(s.title) === n);
  if (song) return { kind: "song", track: song };
  const album = r.albums.find((a) => norm(a.title) === n);
  if (album) return { kind: "album", album };
  if (r.songs[0]) return { kind: "song", track: r.songs[0] };
  if (r.artists[0]) return { kind: "artist", artist: r.artists[0] };
  return null;
}
