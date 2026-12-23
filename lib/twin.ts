// A song picked from YouTube search has a label for an artist ("Aditya Music") and no album. Its twin is the same song
// in the catalogue, which lyrics and radio need.
import { searchSongs } from "./api";
import { getLyrics, type Lyrics } from "./extras";
import type { Track } from "./store";
import { lengthClose, titleMatch } from "./youtube";

export const fromYouTube = (t: Track) => t.id.startsWith("yt:");

/** Pure (twin.check.ts): the first result with this name, one of about the same length if there is one. */
export function pickTwin(t: Track, found: Track[]): Track | null {
  const named = found.filter((f) => titleMatch(f.title, t.title) === 1 && titleMatch(t.title, f.title) >= 0.6);
  return named.find((f) => lengthClose(t.duration, f.duration)) ?? named[0] ?? null;
}

export const twinOf = async (t: Track) => pickTwin(t, await searchSongs(t.title, 15).catch(() => []));

export async function lyricsFor(t: Track): Promise<Lyrics | null> {
  return getLyrics((fromYouTube(t) && (await twinOf(t))) || t);
}
