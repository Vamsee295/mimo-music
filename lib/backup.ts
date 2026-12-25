// Library backup: export to a JSON file and import it back (new phone, reinstall, cleared storage).
// There's no account/server, so this file is the only way to move or rescue a library.
import type { Track } from "./store";
import type { Album, Artist } from "./api";
import type { MonthStats, Playlist, Settings } from "./library";
import { isPicture } from "./picture";
import type { PlayLog } from "./replay";

export type Backup = {
  app: "mimo";
  version: 1;
  exported: string;
  name: string;
  photo?: string;
  liked: Track[];
  songs: Track[];
  albums: Album[];
  playlists: Playlist[];
  history: Track[];
  listening: Record<string, MonthStats>;
  settings: Partial<Settings>;
  /** what Replay is made of (files from before December 2026 don't have it) */
  playLog?: PlayLog;
  playMeta?: Record<string, Track>;
  listenDays?: Record<string, MonthStats>;
  followed?: Artist[];
  lyricShift?: Record<string, number>;
};

type LibraryLike = Omit<Backup, "app" | "version" | "exported" | "settings"> & { settings: Settings };

/** Everything worth keeping, minus the API keys and tokens (backups get shared and stored in odd places). */
export function makeBackup(lib: LibraryLike): Backup {
  // keys and tokens never go in a file that gets shared and stored in odd places
  const { ytKey: _k, listenBrainzToken: _l, spotifyId: _i, spotifySecret: _s, ...settings } = lib.settings; // eslint-disable-line @typescript-eslint/no-unused-vars
  return {
    app: "mimo",
    version: 1,
    exported: new Date().toISOString(),
    name: lib.name,
    photo: lib.photo,
    liked: lib.liked,
    songs: lib.songs,
    albums: lib.albums,
    playlists: lib.playlists,
    history: lib.history,
    listening: lib.listening,
    playLog: lib.playLog,
    playMeta: lib.playMeta,
    listenDays: lib.listenDays,
    followed: lib.followed,
    lyricShift: lib.lyricShift,
    settings,
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const isTrack = (t: unknown): t is Track =>
  isObj(t) && str(t.id) && str(t.title) && str(t.artist) && typeof t.duration === "number";
const isAlbum = (a: unknown): a is Album => isObj(a) && str(a.id) && str(a.title) && str(a.artist);
const isPlaylist = (p: unknown): p is Playlist =>
  isObj(p) && str(p.id) && str(p.name) && Array.isArray(p.tracks) && typeof p.created === "number";
const tracks = (v: unknown) => (Array.isArray(v) ? v.filter(isTrack) : []);

/** Settings a backup may restore, with the type each must have (the API key is never in a backup). */
const SETTING_TYPES = {
  theme: "string",
  country: "string",
  explicit: "boolean",
  reduceMotion: "boolean",
  autoplay: "boolean",
  crossfade: "number",
  themeSystem: "boolean",
  reduceBlur: "boolean",
  smooth: "boolean",
  syncedLyrics: "boolean",
  blurLyrics: "boolean",
  swipePlayNext: "boolean",
  noRepeatAutoplay: "boolean",
  hideStatusBar: "boolean",
  queueHistory: "boolean",
  loudness: "boolean",
  homeFeatured: "boolean",
  homeMadeForYou: "boolean",
  homeMoods: "boolean",
  homeRecent: "boolean",
  homeCharts: "boolean",
  homeGenres: "boolean",
  dataSaver: "boolean",
  sidebarWidth: "number",
  sidebarCollapsed: "boolean",
} as const;

/**
 * Reads a backup file. Throws a human message if it isn't a Mimo backup. Malformed entries are dropped
 * one by one rather than failing the whole import, and nothing outside the known fields gets through
 * (a hand-edited file can't inject unexpected keys into the store). Older exports without `app`/`songs`
 * (they predate this format) still import.
 */
export function readBackup(text: string): Omit<Backup, "app" | "version" | "exported"> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Mimo backup (it isn't valid JSON).");
  }
  if (!isObj(raw) || (raw.app !== undefined && raw.app !== "mimo") || !Array.isArray(raw.liked) || !Array.isArray(raw.playlists)) {
    throw new Error("That file isn't a Mimo backup. Use the file made by “Export my library”.");
  }
  const settings: Partial<Settings> = {};
  if (isObj(raw.settings)) {
    for (const [k, type] of Object.entries(SETTING_TYPES)) {
      const v = raw.settings[k];
      if (typeof v === type) (settings as Record<string, unknown>)[k] = v;
    }
  }
  const stats = (v: unknown, key: RegExp) => {
    const out: Record<string, MonthStats> = {};
    for (const [k, m] of Object.entries(isObj(v) ? v : {})) {
      if (key.test(k) && isObj(m) && typeof m.seconds === "number" && isObj(m.artists)) {
        const artists = Object.fromEntries(Object.entries(m.artists).filter(([, s]) => typeof s === "number")) as Record<string, number>;
        out[k] = { seconds: m.seconds, artists };
      }
    }
    return out;
  };
  const listening = stats(raw.listening, /^\d{4}-\d{2}$/);
  // Replay's plays: only entries whose song came along too
  const playMeta = Object.fromEntries(tracks(isObj(raw.playMeta) ? Object.values(raw.playMeta) : []).map((t) => [t.id, t]));
  const playLog = (Array.isArray(raw.playLog) ? raw.playLog : []).filter((e): e is PlayLog[number] => Array.isArray(e) && str(e[0]) && Object.hasOwn(playMeta, e[0]) && e.length > 1 && e.length < 5 && e.slice(1).every((n) => Number.isFinite(n))).slice(-4000);
  const playlists = raw.playlists.filter(isPlaylist).map((p) => ({
    id: p.id,
    name: p.name,
    created: p.created,
    tracks: tracks(p.tracks),
    ...(str(p.desc) ? { desc: p.desc } : {}),
    ...(isPicture(p.cover) ? { cover: p.cover } : {}),
  }));
  return {
    name: str(raw.name) ? raw.name.slice(0, 60) : "",
    photo: isPicture(raw.photo) ? raw.photo : "",
    liked: tracks(raw.liked),
    songs: tracks(raw.songs),
    albums: Array.isArray(raw.albums) ? raw.albums.filter(isAlbum) : [],
    playlists,
    history: tracks(raw.history).slice(0, 100),
    listening,
    settings,
    ...(Array.isArray(raw.playLog) ? { playLog, playMeta, listenDays: stats(raw.listenDays, /^\d+$/) } : {}),
    ...(Array.isArray(raw.followed) ? { followed: raw.followed.filter((a): a is Artist => isObj(a) && str(a.id) && str(a.name) && str(a.genre)) } : {}),
    ...(isObj(raw.lyricShift) ? { lyricShift: Object.fromEntries(Object.entries(raw.lyricShift).filter((e): e is [string, number] => Number.isFinite(e[1]))) } : {}),
  };
}
