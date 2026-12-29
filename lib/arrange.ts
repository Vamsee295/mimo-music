// Sorting and searching inside one list of songs (album, playlist, Liked Songs).
import type { Track } from "./store";

export const SORTS = [
  ["default", "Original order"],
  ["az", "Title (A to Z)"],
  ["za", "Title (Z to A)"],
  ["short", "Shortest first"],
  ["long", "Longest first"],
] as const;
export type Sort = (typeof SORTS)[number][0];

/** Pure (arrange.check.ts): the songs to show, each with its place in the original list (`i`), so removing one from a
 *  sorted or searched list removes the right song. Album names aren't searched: inside an album they match every song. */
export function arrange(tracks: Track[], sort: Sort, q = ""): { track: Track; i: number }[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = tracks
    .map((track, i) => ({ track, i }))
    .filter(({ track }) => words.every((w) => `${track.title} ${track.artist}`.toLowerCase().includes(w)));
  if (sort === "default") return list;
  const by = (a: Track, b: Track) => (sort === "short" || sort === "long" ? a.duration - b.duration : a.title.localeCompare(b.title, undefined, { numeric: true }));
  const way = sort === "za" || sort === "long" ? -1 : 1;
  return list.sort((a, b) => way * by(a.track, b.track));
}

/** Move one item from `from` to `to` without mutating the source array. */
export function reorderList<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
