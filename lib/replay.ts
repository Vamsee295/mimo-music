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

type Heard = { seconds: number; artists: Record<string, number> };

/** Every second heard in the period, skips included: from the monthly totals (lib/library `listening`), and for the
 *  week from the daily ones (`listenDays`, kept since December 2026). */
export function heardIn(listening: Record<string, Heard>, days: Record<string, Heard>, range: Range, now = new Date()): Heard {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const from = rangeStart("week", now);
  const parts =
    range === "week"
      ? Object.keys(days).filter((d) => Number(d) >= from).map((d) => days[d])
      : Object.keys(listening).filter((k) => range === "all" || (range === "month" ? k === ym : k.startsWith(`${now.getFullYear()}-`))).map((k) => listening[k]);
  const artists: Record<string, number> = {};
  for (const p of parts) for (const [a, s] of Object.entries(p.artists)) artists[a] = (artists[a] ?? 0) + s;
  return { seconds: parts.reduce((n, p) => n + p.seconds, 0), artists };
}

/** What Replay, Library's cards and Account all show, worked out in one place so they always agree: plays from the
 *  play log, time from every second heard. */
export function listened(lib: { playLog: PlayLog; playMeta: Record<string, Track>; listening: Record<string, Heard>; listenDays: Record<string, Heard> }, range: Range, now = new Date()) {
  const d = replay(lib.playLog, lib.playMeta, rangeStart(range, now));
  const heard = heardIn(lib.listening, lib.listenDays, range, now);
  return { ...d, minutes: listenedMinutes(d, heard.seconds), artists: d.artists.map((a) => ({ ...a, minutes: listenedMinutes(a, heard.artists[a.name] ?? 0) })) };
}

/** Minutes to show: every second heard when that's known, never less than the plays that counted add up to. */
export const listenedMinutes = (counted: { minutes: number }, heard: number) => Math.max(counted.minutes, Math.floor(heard / 60));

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
  const albums = new Map<string, { n: number; track: Track }>();
  const genres = new Map<string, number>();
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
    // an album is more than one song; a single would only repeat Top Songs
    if (t.albumId && !/ - Single$/.test(t.album)) albums.set(t.albumId, { n: (albums.get(t.albumId)?.n ?? 0) + 1, track: t });
    if (t.genre) genres.set(t.genre, (genres.get(t.genre) ?? 0) + 1);
    const a = mainArtist(t.artist);
    artists.set(a, (artists.get(a) ?? 0) + 1);
    artistSec.set(a, (artistSec.get(a) ?? 0) + sec);
  }
  // Map keeps first-seen order and the log is oldest-first, so reverse before the stable sort: recent wins ties
  const top = <K,>(m: Map<K, number>) => [...m.entries()].reverse().sort((a, b) => b[1] - a[1]);
  return {
    plays,
    minutes: Math.floor(seconds / 60), // whole minutes, rounded down everywhere (Account does too)
    days: top(days), // [day number, plays], biggest day first
    hours, // plays per hour of the day (only plays recorded since hours are kept)
    albums: [...albums.values()].reverse().sort((a, b) => b.n - a.n), // `track`: one of its songs, for the name and cover
    genres: top(genres).map(([name, n]) => ({ name, n })),
    songs: top(songs).map(([id, n]) => ({ track: meta[id], n, minutes: Math.floor((songSec.get(id) ?? 0) / 60) })),
    artists: top(artists).map(([name, n]) => ({ name, n, minutes: Math.floor((artistSec.get(name) ?? 0) / 60) })),
  };
}
