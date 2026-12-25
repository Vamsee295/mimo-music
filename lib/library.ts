import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appBooted, guardedStorage } from "./safeStorage";
import { canSignIn, useAccount } from "./account";
import { cleanKey, SERVER } from "./youtube";

let libLoaded = false; // flips once saved data has been read; blocks writes before that
import type { Track } from "./store";
import type { Album, Artist } from "./api";
import { dayOf, type PlayLog } from "./replay";
import { learn, type Taste } from "./taste";

/** Something you opened from Search, shown under the search box next time (newest first) */
export type Recent =
  | { kind: "song"; track: Track }
  | { kind: "artist"; id: string; name: string }
  | { kind: "album"; album: Album }
  | { kind: "query"; q: string };

export const recentKey = (r: Recent) =>
  r.kind === "song" ? `s:${r.track.id}` : r.kind === "artist" ? `ar:${r.id}` : r.kind === "album" ? `al:${r.album.id}` : `q:${r.q.toLowerCase()}`;

/** Pure (tested in recents.check.ts): newest first, opening it again moves it to the top, max 20 */
export const pushRecent = (list: Recent[], r: Recent) => [r, ...list.filter((x) => recentKey(x) !== recentKey(r))].slice(0, 20);

export type MonthStats = { seconds: number; artists: Record<string, number> };

/** Local calendar month, e.g. "2026-11". A new key each month = automatic monthly reset. */
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export type Playlist = { id: string; name: string; tracks: Track[]; created: number; desc?: string; cover?: string /* small JPEG data URL */ };
export type Settings = {
  theme: "editorial" | "dark";
  country: string;
  accent: string;
  explicit: boolean;
  reduceMotion: boolean;
  autoplay: boolean; // keep playing similar songs when the queue ends
  dataSaver: boolean; // keep the YouTube player small → YouTube streams low-res video (less data)
  ytKey: string; // user's own YouTube Data API key (falls back to NEXT_PUBLIC_YT_KEY)
  listenBrainzToken: string; // Settings → Connections; empty = no scrobbling
  spotifyId: string; // Spotify app credentials, for importing playlists (Settings → Connections)
  spotifySecret: string;
  crossfade: number; // seconds of fade between native songs (Android); 0 = off
  themeSystem: boolean; // follow the phone's light / dark setting (it then sets `theme`)
  smooth: boolean; // Android: the screen's fastest refresh rate while Mimo is open
  reduceBlur: boolean; // solid fills instead of frosted glass, no lyric blur
  syncedLyrics: boolean; // lyrics move with the song
  blurLyrics: boolean; // lines other than the current one are softly blurred
  swipePlayNext: boolean; // swiping a song right: play it next (on) or add it to the end of your queue (off)
  noRepeatAutoplay: boolean; // Autoplay never suggests a song already played or suggested since the app opened
  hideStatusBar: boolean; // Android: hide the clock / battery bar while Now Playing is open
  queueHistory: boolean; // Up Next also shows the last songs played (tap one to go back)
  translate: boolean; // lyrics: show a translation under each line
  translateTo: string; // …into this language (lib/translate.ts)
  lyricSize: "s" | "m" | "l";
  lyricFocus: boolean; // lyrics: the buttons fade away while the song plays
  lyricLine: boolean; // Now Playing: the line being sung, above the time bar
  playingFrom: boolean; // Now Playing: "Playing from …" at the top
  totalTime: boolean; // Now Playing: the song's length instead of the time left
  sleepFade: boolean; // sleep timer: fade out before it stops
  loudness: boolean; // even out volume between native songs (Android 9+)
  // which sections Home shows
  homeTopPicks: boolean;
  homeVideos: boolean;
  homePlaylists: boolean;
  homeFeatured: boolean;
  homeMadeForYou: boolean;
  homeMoods: boolean;
  homeRecent: boolean;
  homeCharts: boolean;
  homeGenres: boolean;
  sidebarWidth: number; // desktop sidebar, px
  sidebarCollapsed: boolean;
};

type State = {
  name: string;
  liked: Track[];
  songs: Track[]; // "Add to Library" (Apple-style); loving a song also adds it
  albums: Album[];
  history: Track[]; // newest first
  recentSearches: Recent[];
  playlists: Playlist[];
  plays: Record<string, number>; // artist → play count, for Account stats
  /** listening time per calendar month ("2026-11"): total seconds + seconds per artist. Old months are kept. */
  listening: Record<string, MonthStats>;
  /** the same per day (day number, lib/replay dayOf) for the last two weeks: Replay's "This week" */
  listenDays: Record<string, MonthStats>;
  settings: Settings;
  /** Library items kept at the top (keys like "playlist:<id>", "album:<id>", "artist:<id>") */
  pinned: string[];
  /** artists removed from the Library's Artists list (it's built from your saved songs otherwise) */
  hiddenArtists: string[];
  /** songs downloaded into the app (Android), newest first; the files live in the app (lib/downloads.ts) */
  downloads: Track[];
  /** Replay: every song started, oldest first ([track id, day]), and those songs' details. Last 4000 plays. */
  playLog: PlayLog;
  playMeta: Record<string, Track>;
  /** lyrics timing you set yourself: song id → seconds later (+) or earlier (-) */
  lyricShift: Record<string, number>;
  /** artists you follow: their new songs come first on Home */
  followed: Artist[];
  /** Smarter Autoplay: skips vs listens per song and artist (lib/taste.ts) */
  taste: Taste;
};

type Actions = {
  toggleLike: (t: Track) => void;
  toggleSong: (t: Track) => void;
  toggleAlbum: (a: Album) => void;
  logPlay: (t: Track, seconds?: number) => void;
  addPlaySeconds: (id: string, seconds: number) => void;
  learnTaste: (t: Track, how: "skip" | "done") => void;
  addListening: (seconds: number, artist: string) => void;
  setLyricShift: (id: string, seconds: number) => void;
  dislike: (t: Track) => void;
  removePlay: (at: number) => void;
  toggleFollow: (a: Artist) => void;
  createPlaylist: (name: string, first?: Track) => string;
  addToPlaylist: (id: string, t: Track) => void;
  removeFromPlaylist: (id: string, index: number) => void;
  editPlaylist: (id: string, patch: Partial<Pick<Playlist, "name" | "desc" | "cover">>) => void;
  deletePlaylist: (id: string) => void;
  togglePin: (key: string) => void;
  hideArtist: (id: string) => void;
  setSettings: (s: Partial<Settings>) => void;
  setName: (n: string) => void;
  clearHistory: () => void;
  addRecent: (r: Recent) => void;
  removeRecent: (key: string) => void;
  clearRecents: () => void;
  resetAll: () => void;
  setDownloaded: (t: Track, on: boolean) => void;
};

const initial: State = {
  name: "",
  liked: [],
  songs: [],
  albums: [],
  history: [],
  recentSearches: [],
  playlists: [],
  plays: {},
  listening: {},
  pinned: [],
  hiddenArtists: [],
  downloads: [],
  playLog: [],
  listenDays: {},
  lyricShift: {},
  followed: [],
  playMeta: {},
  taste: { songs: {}, artists: {} },
  settings: { theme: "dark", country: "in", accent: "#ffffff", explicit: true, reduceMotion: false, autoplay: true, dataSaver: true, ytKey: "", listenBrainzToken: "", spotifyId: "", spotifySecret: "", crossfade: 0, themeSystem: false, smooth: true, reduceBlur: false, syncedLyrics: true, blurLyrics: true, swipePlayNext: false, noRepeatAutoplay: false, hideStatusBar: false, queueHistory: true, loudness: false, translate: false, translateTo: "en", lyricSize: "m", lyricFocus: true, lyricLine: true, playingFrom: true, totalTime: false, sleepFade: true, homeTopPicks: true, homeVideos: true, homePlaylists: true, homeFeatured: true, homeMadeForYou: true, homeMoods: true, homeRecent: true, homeCharts: true, homeGenres: true, sidebarWidth: 240, sidebarCollapsed: false },
};

const logHistory = (s: State, t: Track) => ({
  history: [t, ...s.history.filter((x) => x.id !== t.id)].slice(0, 100),
          plays: (({ plays }, a) => ({ ...plays, [a]: (plays[a] ?? 0) + 1 }))(s, t.artist.split(/,|&/)[0].trim()), // main artist only
});

const editPlaylist = (ps: Playlist[], id: string, fn: (p: Playlist) => Playlist) => ps.map((p) => (p.id === id ? fn(p) : p));

/** How to ask YouTube: your own key first (your own 100 searches a day), else Mimo's server when you're signed in. */
export const ytKey = () => cleanKey(useLibrary.getState().settings.ytKey || process.env.NEXT_PUBLIC_YT_KEY || "") || (canSignIn && useAccount.getState().user ? SERVER : ""); // cleanKey also repairs keys saved before cleaning existed

export const useLibrary = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...initial,

      toggleLike: (t) =>
        set((s) => {
          if (s.liked.some((x) => x.id === t.id)) return { liked: s.liked.filter((x) => x.id !== t.id) };
          // a loved song lives in Liked Songs only (it used to be copied into Library → Songs as well, which showed
          // it twice); "Add to Library" is a separate, deliberate action
          return { liked: [t, ...s.liked] };
        }),

      toggleSong: (t) =>
        set((s) => ({
          songs: s.songs.some((x) => x.id === t.id) ? s.songs.filter((x) => x.id !== t.id) : [...s.songs, t], // first added stays first
          hiddenArtists: s.hiddenArtists.filter((a) => a !== t.artistId), // saving a song by them brings them back
        })),

      toggleAlbum: (a) =>
        set((s) => ({
          albums: s.albums.some((x) => x.id === a.id) ? s.albums.filter((x) => x.id !== a.id) : [{ ...a, added: Date.now() }, ...s.albums],
          pinned: s.pinned.filter((k) => k !== `album:${a.id}`),
        })),

      logPlay: (t, seconds = 0) =>
        set((s) => {
          const playLog: PlayLog = [...s.playLog, [t.id, dayOf(), Math.round(seconds), new Date().getHours()] as PlayLog[number]].slice(-4000);
          const kept = new Set(playLog.map(([id]) => id));
          const playMeta = Object.fromEntries(Object.entries({ ...s.playMeta, [t.id]: t }).filter(([id]) => kept.has(id)));
          return { playLog, playMeta, ...logHistory(s, t) };
        }),

      clearHistory: () => set({ history: [], plays: {}, playLog: [], playMeta: {}, taste: { songs: {}, artists: {} } }),

      learnTaste: (t, how) => set((s) => ({ taste: learn(s.taste ?? { songs: {}, artists: {} }, t, how) })),

      setLyricShift: (id, seconds) =>
        set((s) => {
          const { [id]: _old, ...rest } = s.lyricShift; // eslint-disable-line @typescript-eslint/no-unused-vars
          return { lyricShift: seconds ? { ...rest, [id]: seconds } : rest };
        }),
      // "Suggest less": Autoplay and radio leave the song out for good, and its artist comes up less
      dislike: (t) =>
        set((s) => {
          const taste = learn(s.taste ?? { songs: {}, artists: {} }, t, "skip");
          return { taste: { ...taste, songs: { ...taste.songs, [t.id]: { skip: 99, done: 0 } } } };
        }),
      removePlay: (at) =>
        set((s) => {
          const id = s.playLog[at]?.[0];
          const playLog = s.playLog.filter((_, i) => i !== at);
          return { playLog, history: playLog.some(([x]) => x === id) ? s.history : s.history.filter((t) => t.id !== id) };
        }),
      toggleFollow: (a) => set((s) => ({ followed: s.followed.some((x) => x.id === a.id) ? s.followed.filter((x) => x.id !== a.id) : [a, ...s.followed] })),

      // keep adding listening time to the play it belongs to (the last entry for that song)
      addPlaySeconds: (id, sec) =>
        set((s) => {
          const at = s.playLog.findLastIndex(([x]) => x === id);
          if (at < 0 || sec <= 0) return {};
          const playLog = [...s.playLog];
          const [x, day, old = 0, hour] = playLog[at];
          playLog[at] = hour == null ? [x, day, old + Math.round(sec)] : [x, day, old + Math.round(sec), hour];
          return { playLog };
        }),

      createPlaylist: (name, first) => {
        const id = crypto.randomUUID();
        set((s) => ({ playlists: [...s.playlists, { id, name, tracks: first ? [first] : [], created: Date.now() }] }));
        return id;
      },
      addToPlaylist: (id, t) => set((s) => ({ playlists: editPlaylist(s.playlists, id, (p) => ({ ...p, tracks: [...p.tracks, t] })) })),
      removeFromPlaylist: (id, i) =>
        set((s) => ({ playlists: editPlaylist(s.playlists, id, (p) => ({ ...p, tracks: p.tracks.filter((_, j) => j !== i) })) })),
      editPlaylist: (id, patch) => set((s) => ({ playlists: editPlaylist(s.playlists, id, (p) => ({ ...p, ...patch })) })),
      deletePlaylist: (id) => set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id), pinned: s.pinned.filter((k) => k !== `playlist:${id}`) })),
      togglePin: (key) => set((s) => ({ pinned: s.pinned.includes(key) ? s.pinned.filter((k) => k !== key) : [key, ...s.pinned] })),
      hideArtist: (id) => set((s) => ({ hiddenArtists: [...s.hiddenArtists, id], pinned: s.pinned.filter((k) => k !== `artist:${id}`) })),

      setSettings: (p) => set({ settings: { ...get().settings, ...p } }),
      setName: (name) => set({ name }),
      addRecent: (r) => set((s) => ({ recentSearches: pushRecent(s.recentSearches, r) })),
      removeRecent: (key) => set((s) => ({ recentSearches: s.recentSearches.filter((x) => recentKey(x) !== key) })),
      clearRecents: () => set({ recentSearches: [] }),

      addListening: (sec, artist) =>
        set((s) => {
          const plus = (m: MonthStats = { seconds: 0, artists: {} }) => ({ seconds: m.seconds + sec, artists: { ...m.artists, [artist]: (m.artists[artist] ?? 0) + sec } });
          const k = monthKey();
          const day = dayOf();
          const recent = Object.fromEntries(Object.entries(s.listenDays).filter(([d]) => Number(d) > day - 14));
          return { listening: { ...s.listening, [k]: plus(s.listening[k]) }, listenDays: { ...recent, [day]: plus(recent[day]) } };
        }),
      resetAll: () => set(initial),

      setDownloaded: (t, on) =>
        set((s) => ({ downloads: on ? [t, ...s.downloads.filter((x) => x.id !== t.id)] : s.downloads.filter((x) => x.id !== t.id) })),
    }),
    {
      name: "library",
      skipHydration: true,
      storage: guardedStorage(() => libLoaded),
      onRehydrateStorage: () => () => {
        libLoaded = true; // saved data is in memory now → writes are safe
      },
      // older saves lack new settings keys → fill them from defaults
      version: 8,
      // v2 = editorial redesign: old Apple pink default → rust.
      migrate: (saved, v) => {
        const s = saved as Partial<State>;
        if (v < 2 && s.settings?.accent === "#fa2d48") s.settings.accent = "#c8603a";
        // (v3 used to reset black → rust; black is supported again via readableAccent, so it's left as chosen)
        if (v < 4) s.songs = [...(s.liked ?? [])]; // v4: Library songs start with everything already loved
        if (v < 5) s.songs = [...(s.songs ?? [])].reverse(); // v5: songs listed in the order you added them (was newest first)
        // v7: loved songs were also copied into Library → Songs; keep them in Liked Songs only
        if (v < 7) s.songs = (s.songs ?? []).filter((t) => !(s.liked ?? []).some((l) => l.id === t.id));
        if (v < 6 && s.settings?.crossfade) s.settings.crossfade = Math.min(8, Math.max(5, s.settings.crossfade)); // v6: 5–8 s only
        // v8: the cream print look is gone; everyone starts on the dark one (Settings → Appearance still has Light)
        if (v < 8 && s.settings) {
          s.settings.theme = "dark";
          if (["#c8603a", "#191614"].includes(s.settings.accent)) s.settings.accent = "#ffffff";
        }
        return s as State & Actions;
      },
      merge: (saved, cur) => {
        const s = saved as Partial<State>;
        return { ...cur, ...s, settings: { ...cur.settings, ...s.settings } };
      },
    },
  ),
);

// dev hot-reload re-creates this module with default state: reload saved data instead of overwriting it
if (appBooted()) useLibrary.persist.rehydrate();
