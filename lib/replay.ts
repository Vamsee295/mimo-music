// Replay: your top songs and artists for a period, worked out from the play log (lib/library.ts → logPlay).
import type { Track } from "./store";

/** one entry per play that counted (30s+): [track id, day number, seconds listened, hour of the day 0-23]
 *  (older entries: no seconds, no hour) */
export type PlayLog = [string, number, number?, number?][];

/** days since 1970 in local time, so "this week" follows your clock, not UTC */
export const dayOf = (ms = Date.now()) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60_000) / 86_400_000);

// Calendar periods, like Account's "Listening time" (November = 1 Nov → today). They used to be the last 7/30/365
// days, so Replay's "Monthly" and Account's month were two different numbers.
export const RANGES = [
  ["week", "This week"],
  ["month", "This month"],
  ["year", "This year"],
  ["all", "Lifetime"],
] as const;
export type Range = (typeof RANGES)[number][0];

/** The calendar date of a day number (the other way round from dayOf). */
export const dayDate = (day: number) => new Date(1970, 0, 1 + day);

/** First day (dayOf) of the period that contains `now`. Weeks start on Monday. */
export function rangeStart(range: Range, now = new Date()): number {
  const today = dayOf(now.getTime());
  if (range === "week") return today - ((today + 3) % 7); // day 0 (1 Jan 1970) was a Thursday
  if (range === "month") return dayOf(new Date(now.getFullYear(), now.getMonth(), 1).getTime());
  if (range === "year") return dayOf(new Date(now.getFullYear(), 0, 1).getTime());
  return 0;
}

/** Seconds heard in the period from the monthly listening totals (lib/library `listening`: every second that played,
 *  skips included; the same numbers Account shows). Weeks aren't kept there → null. */
export function heardSeconds(listening: Record<string, { seconds: number }>, range: Range, now = new Date()): number | null {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const keys = Object.keys(listening);
  if (range === "week") return null;
  const pick = range === "month" ? keys.filter((k) => k === ym) : range === "year" ? keys.filter((k) => k.startsWith(`${now.getFullYear()}-`)) : keys;
  return pick.reduce((n, k) => n + listening[k].seconds, 0);
}

/** Minutes to show: every second heard when that's known, never less than the plays that counted add up to. */
export const listenedMinutes = (counted: { minutes: number }, heard: number | null) => Math.max(counted.minutes, Math.floor((heard ?? 0) / 60));

/** Minutes as people read them: "45 min" under an hour, then "7h 28m" (448 min was hard to picture). */
export const hm = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`);

/** Pure: 0 → "12 AM", 21 → "9 PM". */
export const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

const mainArtist = (a: string) => a.split(/,|&/)[0].trim();

/** Pure (tested in replay.check.ts): plays on or after `sinceDay`, most played first; ties keep the more recent. */
export function replay(log: PlayLog, meta: Record<string, Track>, sinceDay: number) {
  const songs = new Map<string, number>();
  const artists = new Map<string, number>();
  const songSec = new Map<string, number>();
  const artistSec = new Map<string, number>();
  const days = new Map<number, number>();
  const hours = Array<number>(24).fill(0);
  let plays = 0;
  let seconds = 0;
  for (const [id, day, sec = 0, hour] of log) {
    const t = meta[id];
    if (day < sinceDay || !t) continue;
    plays++;
    seconds += sec;
    days.set(day, (days.get(day) ?? 0) + 1);
    if (hour != null) hours[hour]++;
    songs.set(id, (songs.get(id) ?? 0) + 1);
    songSec.set(id, (songSec.get(id) ?? 0) + sec);
    const a = mainArtist(t.artist);
    artists.set(a, (artists.get(a) ?? 0) + 1);
    artistSec.set(a, (artistSec.get(a) ?? 0) + sec);
  }
  // Map keeps first-seen order and the log is oldest-first, so reverse before the stable sort: recent wins ties
  const top = <K,>(m: Map<K, number>) => [...m.entries()].reverse().sort((a, b) => b[1] - a[1]);
  return {
    plays,
    minutes: Math.round(seconds / 60),
    days: top(days), // [day number, plays], biggest day first
    hours, // plays per hour of the day (only plays recorded since hours are kept)
    songs: top(songs).map(([id, n]) => ({ track: meta[id], n, minutes: Math.round((songSec.get(id) ?? 0) / 60) })),
    artists: top(artists).map(([name, n]) => ({ name, n, minutes: Math.round((artistSec.get(name) ?? 0) / 60) })),
  };
}
