// What an account's online copy holds, and how a phone's changes and another phone's changes become one (pure, tested in
// sync.check.ts; lib/cloud.ts does the talking). Three versions meet: `base` (what both last agreed on), `mine` (this
// phone now) and `theirs` (the online copy now). Added on either side = kept; removed on either side = gone; numbers that
// only grow (plays, minutes) get both sides' growth, so nothing is lost or counted twice.
import type { Album, Artist } from "./api";
import { recentKey, type MonthStats, type Playlist, type Recent, type Settings } from "./library";
import type { PlayLog } from "./replay";
import type { Track } from "./store";
import type { Taste } from "./taste";

/** On this device only: keys and tokens, and the shape of a laptop's sidebar. */
const PRIVATE = ["ytKey", "listenBrainzToken", "spotifyId", "spotifySecret", "sidebarWidth", "sidebarCollapsed"] as const;

export type Playing = { queue: Track[]; index: number; manual: number; shuffle: boolean; repeat: string; pos?: { id: string; t: number } | null };
export type Portable = {
  name: string;
  photo: string;
  liked: Track[];
  songs: Track[];
  albums: Album[];
  history: Track[];
  recentSearches: Recent[];
  playlists: Playlist[];
  plays: Record<string, number>;
  listening: Record<string, MonthStats>;
  listenDays: Record<string, MonthStats>;
  pinned: string[];
  hiddenArtists: string[];
  playLog: PlayLog;
  playMeta: Record<string, Track>;
  lyricShift: Record<string, number>;
  followed: Artist[];
  taste: Taste;
  settings: Partial<Settings>;
  player: Playing;
};

export function portable(lib: Omit<Portable, "settings" | "player"> & { settings: Settings }, player: Playing): Portable {
  const { name, photo, liked, songs, albums, history, recentSearches, playlists, plays, listening, listenDays, pinned, hiddenArtists, playLog, playMeta, lyricShift, followed, taste } = lib;
  const settings: Partial<Settings> = { ...lib.settings };
  for (const k of PRIVATE) delete settings[k];
  return { name, photo, liked, songs, albums, history, recentSearches, playlists, plays, listening, listenDays, pinned, hiddenArtists, playLog, playMeta, lyricShift, followed, taste, settings, player };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
/** Same content, whatever order the keys are in (the database sorts them). */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => same(a[k], b[k]));
};

/** A list of things with a name each: this phone's order, minus what the other removed, plus what the other added. */
function lists<T>(base: T[], mine: T[], theirs: T[], key: (x: T) => string, newest: "first" | "last"): T[] {
  const keys = (l: T[]) => new Set(l.map(key));
  const [b, m, t] = [keys(base), keys(mine), keys(theirs)];
  const kept = mine.filter((x) => t.has(key(x)) || !b.has(key(x)));
  const added = theirs.filter((x) => !m.has(key(x)) && !b.has(key(x)));
  return newest === "first" ? [...added, ...kept] : [...kept, ...added];
}

/** Counters, however deep. First time together (no base): the larger one, as they may be counting the same plays. */
function counts(base: unknown, mine: unknown, theirs: unknown, first: boolean): unknown {
  if (isObj(mine) || isObj(theirs)) {
    const [b, m, t] = [base, mine, theirs].map((v) => (isObj(v) ? v : {}));
    const out: Obj = {};
    for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
      const v = counts(b[k], m[k], t[k], first);
      // nothing left of something one side removed: gone. A zero that both simply have stays
      const removed = k in b && (!(k in m) || !(k in t));
      if (!removed || (isObj(v) ? Object.keys(v).length : v)) out[k] = v;
    }
    return out;
  }
  const [b, m, t] = [base, mine, theirs].map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 0));
  return first ? Math.max(m, t) : Math.max(0, t + m - b);
}

/** One value that isn't a list or a counter: whoever changed it; this phone if both did. */
const pick = <T>(base: T | undefined, mine: T, theirs: T): T => (same(mine, base) ? theirs : mine);
const fields = <T extends object>(base: Partial<T>, mine: T, theirs: T, first: boolean): T => {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)]) as Set<keyof T & string>) {
    const v = first ? (theirs[k] ?? mine[k]) : pick(base[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out as T;
};

/** Plays have no name of their own: the same song on the same day at the same hour counts as many times as it happened. */
function plays(base: PlayLog, mine: PlayLog, theirs: PlayLog, first: boolean): PlayLog {
  const name = (e: PlayLog[number]) => `${e[0]}|${e[1]}|${e[3] ?? ""}`;
  const group = (log: PlayLog) => {
    const g = new Map<string, PlayLog>();
    for (const e of log) g.set(name(e), [...(g.get(name(e)) ?? []), e]);
    return g;
  };
  const [b, m, t] = [base, mine, theirs].map(group);
  // how each song-and-hour comes out …
  const result = new Map<string, PlayLog>();
  for (const k of new Set([...t.keys(), ...m.keys()])) {
    const [x, y, z] = [b.get(k) ?? [], m.get(k) ?? [], t.get(k) ?? []];
    const both = Math.min(y.length, z.length);
    // an entry both have is one play, heard for as long as the longer of the two says
    const pool = [...Array.from({ length: both }, (_, i) => ((y[i][2] ?? 0) >= (z[i][2] ?? 0) ? y[i] : z[i])), ...y.slice(both), ...z.slice(both)];
    const n = Math.max(0, first ? pool.length : z.length + y.length - x.length);
    const more = Math.max(0, n - pool.length); // both played it again
    result.set(k, [...pool.slice(0, n), ...(more ? y.slice(-more) : [])]);
  }
  // … in the order they were played: the online copy's, then what this phone adds, each on its own day
  const out: PlayLog = [];
  for (const e of [...theirs, ...mine]) {
    const next = result.get(name(e))?.shift();
    if (next) out.push(next);
  }
  return out.map((e, i) => [e, i] as const).sort(([p, i], [q, j]) => p[1] - q[1] || (p[3] ?? 0) - (q[3] ?? 0) || i - j).map(([e]) => e).slice(-4000);
}

const EMPTY: Portable = {
  name: "", photo: "", liked: [], songs: [], albums: [], history: [], recentSearches: [], playlists: [], plays: {}, listening: {}, listenDays: {}, pinned: [], hiddenArtists: [], playLog: [], playMeta: {}, lyricShift: {}, followed: [], taste: { songs: {}, artists: {} }, settings: {}, player: { queue: [], index: -1, manual: 0, shuffle: false, repeat: "off" },
};
/** Whatever came from outside, with every part present and of the right kind. A part that is missing or damaged counts as
 *  `otherwise`: given what both sides last agreed on, that reads as "unchanged", never as "everything was removed". */
export function whole(v: unknown, otherwise: Portable = EMPTY): Portable {
  const o = isObj(v) ? v : {};
  const out: Obj = {};
  for (const [k, d] of Object.entries(EMPTY)) {
    const right = Array.isArray(d) ? Array.isArray(o[k]) : isObj(d) ? isObj(o[k]) : typeof o[k] === typeof d;
    out[k] = !right ? otherwise[k as keyof Portable] : isObj(d) ? { ...d, ...(o[k] as Obj) } : o[k];
  }
  const p = out as Portable;
  if (!Array.isArray(p.player.queue) || !p.player.queue[p.player.index]) p.player = EMPTY.player;
  return p;
}

/** Every score has both its numbers: lib/taste.ts adds to them. */
const scores = (t: Partial<Taste>): Taste => {
  const full = (m: Taste["songs"] = {}) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { skip: v.skip ?? 0, done: v.done ?? 0 }]));
  return { songs: full(t.songs), artists: full(t.artists) };
};

/** base null = this phone's library and the account's have never met. */
export function merge(base: Portable | null, mine: Portable, theirs: Portable): Portable {
  const first = !base;
  const b = base ?? EMPTY;
  const id = (x: { id: string }) => x.id;
  const self = (x: string) => x;
  const list = <K extends keyof Portable>(k: K, key: (x: never) => string, newest: "first" | "last" = "first") => lists(b[k] as never[], mine[k] as never[], theirs[k] as never[], key, newest) as unknown as Portable[K];
  const count = <K extends keyof Portable>(k: K) => counts(b[k], mine[k], theirs[k], first) as Portable[K];
  const log = plays(b.playLog, mine.playLog, theirs.playLog, first);
  const heard = new Set(log.map(([x]) => x));
  const one = (l: Playlist[], p: Playlist) => l.find((x) => x.id === p.id);
  return {
    name: first ? theirs.name || mine.name : pick(b.name, mine.name, theirs.name),
    photo: first ? theirs.photo || mine.photo : pick(b.photo, mine.photo, theirs.photo),
    liked: list("liked", id),
    songs: list("songs", id, "last"),
    albums: list("albums", id),
    history: list("history", id).slice(0, 100),
    recentSearches: list("recentSearches", recentKey as never).slice(0, 20),
    playlists: list("playlists", id, "last").map((p) => {
      const t = one(theirs.playlists, p);
      const m = one(mine.playlists, p);
      const o = one(b.playlists, p);
      if (!t || !m) return p;
      const { tracks: mt, ...ms } = m;
      const { tracks: tt, ...ts } = t;
      const tracks = same(mt, o?.tracks) ? tt : same(tt, o?.tracks) ? mt : lists(o?.tracks ?? [], mt, tt, id, "last");
      return { ...fields(o ?? {}, ms as Playlist, ts as Playlist, !o), tracks };
    }),
    plays: count("plays"),
    listening: count("listening"),
    listenDays: count("listenDays"),
    pinned: list("pinned", self as never),
    hiddenArtists: list("hiddenArtists", self as never, "last"),
    playLog: log,
    playMeta: Object.fromEntries(Object.entries({ ...theirs.playMeta, ...mine.playMeta }).filter(([k]) => heard.has(k))),
    lyricShift: fields(b.lyricShift, mine.lyricShift, theirs.lyricShift, first),
    followed: list("followed", id),
    taste: scores(count("taste")),
    settings: fields(b.settings, mine.settings, theirs.settings, first),
    player: first ? (mine.player.queue.length ? mine.player : theirs.player) : pick(b.player, mine.player, theirs.player),
  };
}
