// Small bridge between the website and the Android app (Capacitor). Everything here is a no-op or a
// plain web fallback in a normal browser; inside the APK it uses native plugins.
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { setBackground } from "./appState";

export const isNative = () => Capacitor.isNativePlatform();

/** Save a text file the user can keep: a download on the web; on Android, write it to the app's
 *  cache and open the share sheet (a WebView can't download blob: links). */
export async function saveTextFile(name: string, text: string, mime = "application/json") {
  if (isNative()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: uri, dialogTitle: "Save your Mimo backup" }).catch(ignoreCancel);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Android back button: listeners call preventDefault() on this event when they handled it
 *  (e.g. PlayerBar closing Now Playing). */
export const BACK_EVENT = "mimo:back";

const PLACE = "mimo-place";
type Start = { restored(): boolean; ready(): void }; // MainActivity.java
const startOf = () => (typeof window === "undefined" ? undefined : (window as { MimoStart?: Start }).MimoStart);
/** Is this Mimo coming back after Android closed it? (Not a normal opening, and not after you closed it yourself.) */
export const cameBack = () => !!startOf()?.restored();
/** Android closed Mimo behind another app to free memory, and you've come back: open the page you were on. */
export function comeBack(open: (path: string) => void) {
  const start = startOf();
  if (!start?.restored()) return;
  const place = localStorage.getItem(PLACE) ?? "/";
  const there = () => location.pathname + location.search === place;
  if (/^\/(?!\/)/.test(place) && !there()) open(place);
  const since = Date.now();
  // Android's launch screen stays until that page is drawn (two frames), or 1.5 s
  const wait = () => (there() || Date.now() - since > 1500 ? requestAnimationFrame(() => requestAnimationFrame(() => start.ready())) : void setTimeout(wait, 30));
  wait();
}

/**
 * Wires the APK's app-level pieces. Called once from <Boot>.
 *   - background state: screen off / another app → pause decorative work (lib/appState.ts)
 *   - back button: close a dialog → let the app handle it (Now Playing) → go back → minimise (keeps playing)
 *   - status bar: matches the theme
 */
export async function initNative() {
  if (!isNative()) return null;
  const [{ App }, { StatusBar, Style }] = await Promise.all([import("@capacitor/app"), import("@capacitor/status-bar")]);

  // screen off / app in background → pause decorative work (the WebView itself never reports hidden)
  App.addListener("appStateChange", ({ isActive }) => {
    setBackground(!isActive);
    if (!isActive) localStorage.setItem(PLACE, location.pathname + location.search); // for comeBack()
  });

  App.addListener("backButton", () => {
    const dialog = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1); // the one on top
    if (dialog) return dialog.close();
    const ev = new CustomEvent(BACK_EVENT, { cancelable: true });
    window.dispatchEvent(ev);
    if (ev.defaultPrevented) return;
    if (location.pathname !== "/" && history.length > 1) history.back();
    else App.minimizeApp(); // like Spotify: leaving home doesn't stop the music
  });

  return {
    setTheme(dark: boolean, paper: string) {
      StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
      StatusBar.setBackgroundColor({ color: paper }).catch(() => {});
    },
  };
}

// ── "Now playing" (Android): MediaSession + media notification, from MimoMediaPlugin.java ──
export type MediaInfo = {
  title: string;
  artist: string;
  album: string;
  artwork: string; // https URL or data: URL
  duration: number; // seconds
  position: number; // seconds
  playing: boolean;
  buffering?: boolean; // true while resolving/buffering so Android doesn't advance the notification bar prematurely
  liked?: boolean; // ♥ filled in the notification / lock screen
};
// play/pause/next/prev/seek: notification, lock screen, headset · time/ended/error: the native audio engine
export type MediaAction = {
  type: "play" | "pause" | "next" | "prev" | "seek" | "time" | "ended" | "error" | "like"; // like: ♥ in the notification
  position?: number;
  duration?: number;
  key?: string; // "time": which stream it's about
};
/** The phone's equalizer on the native player (Your Music, downloads). Levels in millibels. */
export type EqState = {
  available: boolean;
  enabled: boolean;
  preset: number; // -1 = custom
  min?: number;
  max?: number;
  bands?: { hz: number; level: number }[];
  presets?: string[];
};

/** A song's audio-only stream: its (short-lived) URL + a stable name for that exact file (disk cache). */
export type Stream = { url: string; key: string };
type MimoMediaPlugin = {
  update(info: MediaInfo): Promise<void>;
  stop(): Promise<void>;
  audioUrl(o: { videoId: string; best?: boolean }): Promise<Stream>;
  ytSearch(o: { query: string; max?: number }): Promise<{ results: { id: string; title: string; channel: string; description?: string; seconds: number; views?: number; studio?: boolean; videoCut?: boolean }[] }>;
  download(o: { url: string; trackId: string }): Promise<{ url: string; bytes: number }>;
  downloaded(o: { trackId: string }): Promise<{ url?: string }>;
  deleteDownload(o: { trackId: string }): Promise<void>;
  deleteAllDownloads(): Promise<void>;
  play(o: Stream & { position: number; playing: boolean }): Promise<void>;
  setNext(o: { items: Stream[] }): Promise<void>;
  setRepeatOne(o: { on: boolean }): Promise<void>;
  setSleep(o: { at: number }): Promise<void>;
  setSmooth(o: { on: boolean }): Promise<void>;
  translate(o: { lines: string[]; to: string }): Promise<{ lines: string[]; from: string }>;
  setFade(o: { seconds: number }): Promise<void>;
  setLevel(o: { on: boolean }): Promise<{ supported: boolean }>;
  eqInfo(): Promise<EqState>;
  storage(): Promise<{ cache: number; downloads: number }>;
  clearCache(): Promise<void>;
  setEq(o: { enabled?: boolean; preset?: number; levels?: number[] }): Promise<EqState>;
  setPlaying(o: { playing: boolean }): Promise<void>;
  seek(o: { position: number }): Promise<void>;
  setVolume(o: { volume: number }): Promise<void>;
  unload(): Promise<void>;
  takeResume(): Promise<{ resume: boolean }>;
  output(): Promise<{ name: string }>;
  openOutput(): Promise<void>;
  logs(): Promise<{ lines: string[] }>;
  addListener(event: "action", fn: (a: MediaAction) => void): Promise<PluginListenerHandle>;
  addListener(event: "output", fn: (o: { name: string }) => void): Promise<PluginListenerHandle>;
};
const MimoMedia = registerPlugin<MimoMediaPlugin>("MimoMedia");

const GoogleSignIn = registerPlugin<{ signIn(o: { clientId: string; nonce: string }): Promise<{ idToken?: string }>; signOut(): Promise<void> }>("GoogleSignIn");
/** Android's own Google account picker → a signed token, or "" if you closed it. */
export const googleSignIn = (clientId: string, nonce: string) => GoogleSignIn.signIn({ clientId, nonce }).then((r) => r.idToken ?? "");
export const googleSignOut = () => (isNative() ? GoogleSignIn.signOut().catch(() => {}) : Promise.resolve());

/** Was music playing when Android reclaimed the page behind another app? (MainActivity rebuilds it when Mimo is
 *  opened again; the new page carries on.) Answered once per page; false on the web. */
export const pageWasLost = (): Promise<boolean> =>
  isNative() ? MimoMedia.takeResume().then((r) => r.resume, () => false) : Promise.resolve(false);

/**
 * Lock screen / notification / Bluetooth controls with a seek bar, like Spotify. Android only; null on the web
 * (the web uses navigator.mediaSession, set up in PlayerBar). Call update() on song, play/pause, duration
 * and seek changes — the system moves the seek bar itself in between.
 */
export const nativeMedia = () =>
  isNative()
    ? {
        update: (info: MediaInfo) => MimoMedia.update(info).catch(() => {}),
        stop: () => MimoMedia.stop().catch(() => {}),
        onAction: (fn: (a: MediaAction) => void) => MimoMedia.addListener("action", fn),
      }
    : null;

// video id -> stream, remembered for an hour (YouTube's URLs live ~6h): the song is looked up while the one
// before it still plays, so the change-over itself needs no network call
const streams = new Map<string, { s: Stream; at: number }>();
const badStreams = new Map<string, number>();

/** Android: the song's audio-only stream (no video), from MimoMediaPlugin.audioUrl. Throws if YouTube won't
 *  give one. `fresh` skips the remembered one (it just failed). The website uses /api/audio instead. */
export async function youtubeAudio(videoId: string, fresh = false): Promise<Stream> {
  if (!fresh) {
    const hit = streams.get(videoId);
    if (hit && Date.now() - hit.at < 3600_000) return hit.s;
    const badAt = badStreams.get(videoId);
    if (badAt && Date.now() - badAt < 300_000) throw new Error("stream unavailable");
  }
  try {
    const s = await MimoMedia.audioUrl({ videoId });
    badStreams.delete(videoId);
    streams.set(videoId, { s, at: Date.now() });
    return s;
  } catch (e) {
    badStreams.set(videoId, Date.now());
    throw e;
  }
}

const quiet = (p: Promise<void>) => void p.catch(() => {});
/** Android's native audio engine (ExoPlayer in MimoMediaPlugin): streams play there, not in the page, so
 *  the phone can't slow them down with the screen off. Every call is a no-op on the website. */
export const engine = {
  play: (s: Stream, position: number, playing: boolean) => isNative() && quiet(MimoMedia.play({ ...s, position, playing })),
  /** the native-playable songs after this one, in order (gapless, keeps going if the page is asleep); [] = none */
  setNext: (items: Stream[] = []) => isNative() && quiet(MimoMedia.setNext({ items })),
  setRepeatOne: (on: boolean) => isNative() && quiet(MimoMedia.setRepeatOne({ on })),
  /** 0.5 … 2, for native songs; also how fast the lock screen's seek bar moves */
  /** native sleep timer: epoch ms to pause at, or null = off */
  setSleep: (at: number | null) => isNative() && quiet(MimoMedia.setSleep({ at: at ?? 0 })),
  /** crossfade between native songs: 0 = off, up to 12 seconds */
  setFade: (seconds: number) => isNative() && quiet(MimoMedia.setFade({ seconds })),
  /** loudness levelling for native songs (Android 9+) */
  setLevel: (on: boolean) => isNative() && quiet(MimoMedia.setLevel({ on }).then(() => {})),
  eqInfo: () => (isNative() ? MimoMedia.eqInfo() : Promise.resolve(null)),
  setEq: (o: { enabled?: boolean; preset?: number; levels?: number[] }) => (isNative() ? MimoMedia.setEq(o) : Promise.resolve(null)),
  setPlaying: (playing: boolean) => isNative() && quiet(MimoMedia.setPlaying({ playing })),
  seek: (position: number) => isNative() && quiet(MimoMedia.seek({ position })),
  setVolume: (volume: number) => isNative() && quiet(MimoMedia.setVolume({ volume })),
  unload: () => isNative() && quiet(MimoMedia.unload()),
};

/** Run the screen at its fastest (90 / 120 / 144 Hz) while Mimo is open, or leave it to Android. */
export const setSmooth = (on: boolean) => isNative() && quiet(MimoMedia.setSmooth({ on }));

/** Lyrics translated on the phone itself (Android, ML Kit). Rejects for the few languages it doesn't know. */
export const translateOnPhone = (lines: string[], to: string) => MimoMedia.translate({ lines, to });

/** Where the sound comes out (Android): "This phone", or the headphones' / speaker's own name. */
export const output = {
  /** Android's own picker for speakers and headphones */
  open: () => isNative() && quiet(MimoMedia.openOutput()),
  /** calls back now and whenever headphones connect or leave; returns the stop function */
  watch(fn: (name: string) => void) {
    if (!isNative()) return () => {};
    let live = true;
    const tell = (o: { name: string }) => live && fn(o.name);
    MimoMedia.output().then(tell, () => {});
    const sub = MimoMedia.addListener("output", tell);
    return () => {
      live = false;
      void sub.then((s) => s.remove(), () => {});
    };
  },
};

// ── Downloads (Android): songs saved inside the app, played with no network (MimoMediaPlugin) ──
/** The downloaded song as a playable stream, or null (not downloaded, or the website). */
export async function offlineStream(trackId: string): Promise<Stream | null> {
  if (!isNative()) return null;
  const { url } = await MimoMedia.downloaded({ trackId }).catch(() => ({ url: undefined }));
  return url ? { url, key: `dl:${trackId}` } : null;
}

/** Download a song's audio (best quality) inside the app. Returns its size in bytes. */
export async function downloadAudio(videoId: string, trackId: string): Promise<number> {
  const { url } = await MimoMedia.audioUrl({ videoId, best: true });
  return (await MimoMedia.download({ url, trackId })).bytes;
}

/** Free unlimited YouTube Music search on Android (no Data API key or daily quota). */
export async function nativeYtSearch(query: string, max = 8) {
  if (!isNative()) return [];
  return (await MimoMedia.ytSearch({ query, max })).results ?? [];
}

export const deleteDownload = (trackId: string) => isNative() && void MimoMedia.deleteDownload({ trackId }).catch(() => {});
export const deleteAllDownloads = () => isNative() && void MimoMedia.deleteAllDownloads().catch(() => {});

/** Android: a Your Music file as a native-engine stream. Copied once from the app's song store (IndexedDB) into
 *  the app's own files, where ExoPlayer can read it; later plays reuse the copy. null on the website. */
export async function nativeLocalCopy(trackId: string, blob: Blob): Promise<Stream | null> {
  if (!isNative()) return null;
  const have = await offlineStream(trackId);
  if (have) return have;
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  // same folder + name MimoMediaPlugin uses for downloads: files/downloads/<id with ":" as "_">.audio
  await Filesystem.writeFile({ path: `downloads/${trackId.replace(/:/g, "_")}.audio`, data, directory: Directory.Data, recursive: true });
  return offlineStream(trackId);
}

/** Android: hide / show the clock + battery bar (Now Playing can hide it: Settings → Appearance). */
export async function setStatusBarHidden(hidden: boolean) {
  if (!isNative()) return;
  const { StatusBar } = await import("@capacitor/status-bar");
  await (hidden ? StatusBar.hide() : StatusBar.show()).catch(() => {});
}

/** Android: bytes used by the streaming cache and by songs kept inside the app (downloads + Your Music copies). */
export const storageUse = () => (isNative() ? MimoMedia.storage().catch(() => null) : Promise.resolve(null));
export const clearAudioCache = () => (isNative() ? MimoMedia.clearCache().catch(() => {}) : Promise.resolve());
export const playbackLogs = (): Promise<string[]> =>
  isNative() ? MimoMedia.logs().then((r) => r.lines ?? [], () => []) : Promise.resolve([]);

/** Share a PNG (data: URL): the Android share sheet in the app; the browser's share or a download on the web. */
/** Backing out of a share sheet rejects with "Share canceled": a choice, not an error. Anything else still throws. */
const ignoreCancel = (e: unknown) => {
  if (!/cancel|abort/i.test(String((e as Error)?.message ?? e))) throw e;
};

export async function shareImage(name: string, dataUrl: string, title: string) {
  if (isNative()) {
    const { Filesystem, Directory } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    // a new file name every time: with the same name, Android's share sheet (and the apps) showed the image from an
    // earlier share. ponytail: old files stay in the cache folder, which Android clears when space runs low.
    const unique = name.replace(/(\.\w+)$/, `-${Date.now()}$1`);
    const { uri } = await Filesystem.writeFile({ path: unique, data: dataUrl.split(",")[1] ?? "", directory: Directory.Cache });
    // backing out of the share sheet rejects with "Share canceled": that's a choice, not an error
    await Share.share({ title, files: [uri], dialogTitle: title }).catch(ignoreCancel);
    return;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title }).catch(() => {});
    return;
  }
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = name;
  a.click();
}

/** Share a song: its name and a link that opens it for anyone. */
export async function shareSong(t: { id: string; title: string; artist: string }) {
  const link = t.id.startsWith("yt:") ? `https://youtu.be/${t.id.slice(3)}` : /^\d+$/.test(t.id) ? `https://song.link/i/${t.id}` : "";
  const text = [`${t.title} — ${t.artist}`, link].filter(Boolean).join("\n");
  if (await shareText(text, "Share song").catch(() => false)) return;
  await navigator.clipboard?.writeText(text).catch(() => {});
}

/** Share plain text: the Android share sheet in the app, the browser's share on the web. false = no share sheet. */
export async function shareText(text: string, dialogTitle = "Invite to the party") {
  if (isNative()) {
    const { Share } = await import("@capacitor/share");
    await Share.share({ text, dialogTitle }).catch(ignoreCancel);
    return true;
  }
  if (navigator.share) {
    await navigator.share({ text }).catch(ignoreCancel);
    return true;
  }
  return false;
}
