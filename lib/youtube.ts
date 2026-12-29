// Full-length songs through YouTube's official IFrame Player API (the supported way to play YouTube).
// The player stays visible at YouTube's 200x200 minimum: a small card, with the album art as the hero.
import type { Video } from "./api";
import type { Track } from "./store";
import { cleanTitle } from "./extras";
import { askServer, useAccount } from "./account";
import { isNative, nativeYtSearch } from "./native";
import * as google from "../supabase/functions/youtube/google";
import type { Candidate, GoogleError } from "../supabase/functions/youtube/google";

export { isoSeconds } from "../supabase/functions/youtube/google";
export type { Candidate };

/** In place of a key: signed in with Google, so Mimo's server asks YouTube (lib/account.ts). */
export const SERVER = "server";

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<typeof YT> | undefined;

export function loadYT(): Promise<typeof YT> {
  api ??= new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return api;
}

// v2: picks by real length + official "Topic" audio (v1 took the first hit, often a film video song
// with an intro, which threw lyrics and timing off). Old picks are ignored, so each song re-picks once.
const CACHE = "yt-ids-v4"; // v4: studio audio (YouTube Music ATV / Topic / Official Audio) only — skips dialogue video songs
const LEGACY_CACHE = "yt-ids-v3";
const read = (key = CACHE): Record<string, string | null> => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
  } catch {
    return {}; // corrupted entry → re-pick songs rather than break playback
  }
};
const write = (c: Record<string, string | null>) => {
  try {
    localStorage.setItem(CACHE, JSON.stringify(c));
  } catch {
    /* storage full: the pick just isn't remembered */
  }
};

export const forgetVideo = (trackId: string) => {
  const c = read();
  delete c[trackId];
  write(c);
  unmark(FIT, trackId); // clear bad pick so next play searches fresh instead of permanently skipping
};

/** YouTube (or Mimo's server) said no and trying again won't help. `plain`: the message is ready to show as it is. */
export class QuotaError extends Error {
  plain = false;
}

/** Google API keys: "AIza" + 35 letters/digits/-/_ (39 total). */
export const looksLikeKey = (k: string) => /^AIza[0-9A-Za-z_-]{35}$/.test(k);
/** Pasted keys often carry spaces, line breaks, quotes or invisible characters (copied from a chat or
 *  a PDF). Strip them, and if a key is buried in a longer paste ("key: AIza…"), pull it out. */
export const cleanKey = (raw: string) => {
  const s = raw.replace(/[^!-~]|["'`]/g, ""); // keys are plain ASCII: drop spaces, quotes, invisible chars
  return s.match(/AIza[0-9A-Za-z_-]{35}/)?.[0] ?? s;
};

/** Google's error → what the user should actually do. Most "it works on my laptop but not on the
 *  website" cases are a key restricted to other websites (HTTP referrers) in Google Cloud. */
export function explain(e: GoogleError | undefined, status: number): string {
  const why = [...(e?.details ?? []), ...(e?.errors ?? [])].map((x) => x.reason ?? "").join(" ") + " " + (e?.message ?? "");
  const site = typeof location !== "undefined" ? location.origin : "this website";
  if (/REFERRER_BLOCKED|referer/i.test(why))
    return `Your key is locked to other websites. In Google Cloud → Credentials → your key → Website restrictions, add ${site}/* (or choose "None"), save, wait a minute, then Test again.`;
  if (/ANDROID_APP_BLOCKED|IOS_APP_BLOCKED|IP_ADDRESS_BLOCKED/i.test(why))
    return "Your key is restricted to apps or IP addresses. In Google Cloud → Credentials → your key, set Application restrictions to “Websites” (with this site) or “None”.";
  if (/SERVICE_BLOCKED|API_KEY_SERVICE_BLOCKED/i.test(why))
    return "Your key isn't allowed to use YouTube. In Google Cloud → Credentials → your key → API restrictions, add “YouTube Data API v3”.";
  if (/API_KEY_INVALID|keyInvalid|badRequest/i.test(why)) return "That key isn't valid. Copy it again from Credentials.";
  if (/accessNotConfigured|SERVICE_DISABLED|not been used|disabled/i.test(why))
    return "YouTube Data API v3 isn't enabled for this key's project yet (step 2). If you just enabled it, wait a minute.";
  if (/quotaExceeded|dailyLimitExceeded|RATE_LIMIT/i.test(why)) return "Today's free quota is used up. It resets at midnight Pacific time.";
  return e?.message ?? `YouTube API error ${status}`;
}

const FILM_VIDEO = /\b(?:video\s*songs?|full\s*video|official\s*(?:music\s*)?video|music\s*video|movie\s*scene|scene|dialogues?|jukebox|teaser|promo|trailer|glimpse|reel|making)\b|#shorts/i;
const BARE_VIDEO = /\bvideo\b/i;
const LYRIC_ONLY = /\blyric(?:al|s)?\b/i;

/** Official studio upload (YouTube Music ATV, "- Topic" channel, or "Provided to YouTube by" master). */
export const isStudioAudio = (c: Candidate): boolean =>
  Boolean(c.studio || / - Topic$/i.test(c.channel) || /Provided to YouTube by|Auto-generated by YouTube/i.test(c.description ?? ""));

/** Film video songs / movie scene cuts that carry dialogues or non-studio intros (unlike lyric-video audio). */
export const isVideoCut = (c: Candidate, songTitle = ""): boolean => {
  if (c.videoCut) return true;
  if (isStudioAudio(c)) return false;
  if (FILM_VIDEO.test(c.title) && !FILM_VIDEO.test(songTitle)) return true;
  return BARE_VIDEO.test(c.title) && !LYRIC_ONLY.test(c.title) && !BARE_VIDEO.test(songTitle);
};

/** Prefer studio audio masters ("Topic" / ATV / Official Audio) whose length matches; heavily penalize film video cuts. */
export function pickBest(cands: Candidate[], albumSeconds: number, t?: Song): Candidate | null {
  const score = (c: Candidate) => {
    let s = 0;
    const diff = Math.abs(c.seconds - albumSeconds);
    // studio uploads match within 1-3s; longer cuts (>10s) often include movie dialogue intros
    if (diff <= 3) s += 8;
    else if (diff <= 8) s += 4;
    else if (diff > 15) s -= 4;
    if (isStudioAudio(c)) s += 12;
    else if (/\b(?:official\s+)?audio\b/i.test(c.title) && !isVideoCut(c, t?.title)) s += 6;
    else if (LYRIC_ONLY.test(c.title) && !FILM_VIDEO.test(c.title)) s += 2;
    if (isVideoCut(c, t?.title)) s -= 12;
    if (t) {
      s += 4 * titleMatch(t.title, c.title); // the exact name beats one that shares most of its words
      const about = `${c.title} ${c.channel} ${c.description ?? ""}`.toLowerCase();
      s += Math.min(3, (t.artist ?? "").toLowerCase().split(/\s*[,&]\s*/).filter((a) => a && about.includes(a)).length); // these singers
    }
    if (c.views) s += Math.min(2, Math.log10(Math.max(1, c.views)) / 4); // tie-breaker without letting viral video cuts beat studio audio
    if (/teaser|promo|glimpse|trailer|#shorts|\breel\b|making|\bbgm\b|cover|reaction/i.test(c.title)) s -= 6;
    return s;
  };
  return cands.reduce<Candidate | null>((best, c) => (!best || score(c) > score(best) ? c : best), null);
}

// ── Is this video really THIS song? ──────────────────────────────────────────────────────────────────────────
// A wrong pick plays a different song (or a film-video cut with minutes of dialogue) under the right title, and
// the pick is cached for good, so it's checked twice: when searching (choose) and while playing (lib/… verify in
// PlayerBar, using the numbers the player itself reports).

// the main part of a title: "Don'u Don'u Don'u (The Don's Romance)" and "Hukum - Single" both compare as the song's name
const primary = (s: string) => cleanTitle(s).split(/\s[-–—]\s|[([]/)[0];
const words = (s: string) =>
  primary(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(" ")
    .filter((w) => w.length > 1);

/** 0…1: how many of the SONG's words appear in the video's title ("Gaali Vaaluga" vs "Gaali Vaaluga Video Song"). */
export function titleMatch(songTitle: string, videoTitle: string): number {
  const want = [...new Set(words(songTitle))];
  if (!want.length) return 1; // nothing to compare (e.g. a title in another script): don't judge by words
  // Indian titles are spaced differently everywhere: "Poo Vaasam" / "Poovaasam", "Kathakaadhey" / "Katha Kaadhey"
  const joined = words(songTitle).join("");
  if (joined.length > 5 && words(videoTitle.replace(/[-–—|:([\])]/g, " ")).join("").includes(joined)) return 1;
  const have = new Set(words(videoTitle).concat(words(videoTitle.replace(/^.*?[-–—|:]\s+/, "")))); // also "Artist - Song" forms
  return want.filter((w) => have.has(w)).length / want.length;
}

/** Same recording, give or take a silent intro / logo: within 15 s or 8% of the album track. */
export const lengthClose = (videoSeconds: number, albumSeconds: number) =>
  Math.abs(videoSeconds - albumSeconds) <= Math.max(15, albumSeconds * 0.08);

/** The video the player is playing is a different cut or song (the length is far off): worth searching again. */
export const lengthOff = (videoSeconds: number, albumSeconds: number) =>
  videoSeconds > 0 && albumSeconds > 0 && !lengthClose(videoSeconds, albumSeconds);

type Song = { title: string; duration: number; artist?: string; album?: string; genre?: string };

const LANGS = ["tamil", "telugu", "hindi", "malayalam", "kannada", "bengali", "punjabi", "marathi"];
const langsIn = (s: string) => LANGS.filter((l) => new RegExp(`\\b${l}\\b`, "i").test(s.replace(/bollywood/i, "hindi"))); // Apple files Hindi songs under "Bollywood"
// a changed or live recording: never what an album track sounds like, unless the song itself says so
const ALTERED = [/\b[3-9]d\b/i, /bass.?boost/i, /slowed|reverb/i, /\bre-?mix|\bmix\b/i, /mash.?up/i, /night.?core|sped.?up/i, /karaoke|instrumental/i, /lo-?fi|chill flip/i, /\blive\b|performance|audio launch|concert/i, /\bcover\b|reaction/i, /extended/i, /unplugged|acoustic|a ?cappell?a/i, /\b(piano|violin|flute|guitar|veena|keyboard|drums?|dj|fan.?made|humming|cover version)\b/i, /ringtone|whatsapp|status/i, /teaser|promo\b|glimpse|trailer|#shorts/i, /jukebox/i];
const tokens = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length > 3);

/** Could this video be THIS recording? No: another language's version, a remix / 8D / live cut, a different song of
 *  the same film ("Vikram" is in every song title of that film), or nothing that names its artist or album. */
export function fits(t: Song, c: Candidate): boolean {
  if (titleMatch(t.title, c.title) < 0.6) return false;
  // the label's own upload carries the song's exact name, so a film's name in brackets isn't a match
  if (/ - Topic$/i.test(c.channel) && titleMatch(t.title, c.title.replace(/[([]\s*from\b.*$/i, "")) < 0.6) return false;
  if (ALTERED.some((re) => re.test(c.title) && !re.test(t.title))) return false;
  const said = langsIn(`${t.title} ${t.album ?? ""}`);
  const mine = said.length ? said : langsIn(t.genre ?? "");
  const theirs = langsIn(c.title);
  if (mine.length && theirs.length && !theirs.some((l) => mine.includes(l))) return false;
  if (!t.artist) return true;
  const about = `${c.title} ${c.channel} ${c.description ?? ""}`.toLowerCase().normalize("NFKD"); // "@SaiAbhyankkar" counts too
  const film = (t.album ?? "").replace(/\b(original|motion|picture|soundtrack|single|from|feat|songs?|music)\b/gi, "");
  const own = tokens(t.title.split(/[([]/)[0]); // the song's own words prove nothing about who made it
  const names = [...tokens(t.artist), ...tokens(film)].filter((w) => !LANGS.includes(w) && !own.includes(w));
  return !names.length || names.some((w) => about.includes(w));
}

/** The best audio-only match for the song out of every result so far (pure, tested).
 *  1. prefer clean audio (non-video-cut) matching the track duration;
 *  2. otherwise a clean audio version within 50% duration;
 *  3. only fall back to a video cut if no audio upload exists at all; otherwise null. */
export function choose(t: Song, results: Candidate[]): Candidate | null {
  const right = results.filter((c) => fits(t, c));
  const audioOnly = right.filter((c) => !isVideoCut(c, t.title));
  const pool = audioOnly.length ? audioOnly : right;
  const close = pool.filter((c) => lengthClose(c.seconds, t.duration));
  if (close.length) return pickBest(close, t.duration, t);
  const near = pool.filter((c) => Math.abs(c.seconds - t.duration) <= t.duration * 0.5 && titleMatch(t.title, c.title) >= 0.8);
  const nearPick = pickBest(near, t.duration, t);
  if (nearPick) return nearPick;
  return pool !== right ? pickBest(right.filter((c) => lengthClose(c.seconds, t.duration)), t.duration, t) : null;
}

/** Clean query for YouTube Music (WEB_REMIX) catalog matching. */
export function musicQuery(t: Song): string {
  const base = cleanTitle(t.title);
  const artist = (t.artist ?? "").split(",")[0].trim();
  const from = t.title.match(/\bfrom\s+["'“”‘’]*([^"“”)\]]+)/i)?.[1];
  const ost = /soundtrack|motion picture/i.test(t.album ?? "") ? t.album!.replace(/\s*[([].*$/, "").replace(/\s+-\s+(single|ep)$/i, "") : "";
  const film = (from ?? ost).trim();
  const filmPart = film && film.toLowerCase() !== base.toLowerCase() ? film : "";
  return `${base} ${filmPart} ${artist}`.replace(/\s+/g, " ").trim();
}

/** Audio-biased queries for YouTube Data API search ("audio" / "official audio" / "topic", never "song" video cuts). */
export function queries(t: Song): [string, string] {
  const base = cleanTitle(t.title);
  const artist = (t.artist ?? "").split(",")[0].trim(); // all of "Vishal & Shekhar"
  const from = t.title.match(/\bfrom\s+["'“”‘’]*([^"“”)\]]+)/i)?.[1];
  const ost = /soundtrack|motion picture/i.test(t.album ?? "") ? t.album!.replace(/\s*[([].*$/, "").replace(/\s+-\s+(single|ep)$/i, "") : "";
  const film = (from ?? ost).trim();
  const lang = langsIn(`${t.title} ${t.album ?? ""}`)[0] ?? langsIn(t.genre ?? "")[0] ?? "";
  if (film && film.toLowerCase() !== base.toLowerCase()) {
    return [`${base} ${film} ${lang} audio`.replace(/\s+/g, " "), `${base} ${film} ${artist} official audio`.replace(/\s+/g, " ")];
  }
  return [`${base} ${artist} audio`.replace(/\s+/g, " "), `${base} ${artist} ${lang} topic`.replace(/\s+/g, " ")];
}

/** Songs a match was already double-checked for while playing, so each is re-searched at most once ever. */
const CHECKED = "yt-checked-v1";
/** Songs whose saved match passed (or was picked by) studio-audio `fits`. */
const FIT = "yt-fit-v3";
const marked = (list: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(list) ?? "[]") ?? [];
  } catch {
    return [];
  }
};
const mark = (list: string, trackId: string) => {
  try {
    localStorage.setItem(list, JSON.stringify([...new Set([...marked(list), trackId])].slice(-3000)));
  } catch {
    /* storage full: it may be checked again */
  }
};
const unmark = (list: string, trackId: string) => {
  try {
    localStorage.setItem(list, JSON.stringify(marked(list).filter((id) => id !== trackId)));
  } catch {
    /* storage full */
  }
};
export const wasChecked = (trackId: string) => marked(CHECKED).includes(trackId);
export const markChecked = (trackId: string) => mark(CHECKED, trackId);

export const EXPIRED = "Your Google sign-in has expired. Sign in again on the Account page to play new songs.";
const REFUSED: Record<string, string> = {
  signin: EXPIRED,
  limit: "You've found all your new songs for today. More from 1:30 PM IST. Songs you've played before still work.",
  quota: "Everyone's new songs for today are used up. More from 1:30 PM IST. Songs you've played before still work.",
  setup: "Mimo's song finder isn't set up yet. You can add your own YouTube key in Settings.",
};
async function fromServer(body: object): Promise<Candidate[]> {
  const { results, error } = await askServer<Candidate[]>(body);
  if (results) return results;
  if (error === "signin") useAccount.setState({ user: null }); // the player and Account offer the button again
  if (!error || !REFUSED[error]) throw new Error("Mimo's server is busy"); // worth another try
  throw Object.assign(new QuotaError(REFUSED[error]), { plain: true });
}

/** Your own key: ask Google directly, and explain its refusals. */
const direct = (p: Promise<Candidate[]>) =>
  p.catch((e) => {
    if (e instanceof google.GoogleFail && (e.status === 403 || e.status === 400)) throw new QuotaError(explain(e.error, e.status));
    throw e;
  });

/** What these videos are (cheap). */
const details = (ids: string[], key: string) => (key === SERVER ? fromServer({ op: "details", ids }) : direct(google.details(ids, key)));

/** A search (100 a day via Data API, with free unlimited YouTube Music fallback on Android). */
async function searchVideos(q: string, key: string, o: { anyCategory?: boolean; skip?: Set<string>; max?: number } = {}): Promise<Candidate[]> {
  const any = !!o.anyCategory;
  const max = o.max ?? 8;
  try {
    const found = await (key === SERVER ? fromServer({ op: "search", q: q.slice(0, 200), any, max }) : direct(google.search(q, any, max, key)));
    return found.filter((c) => !o.skip?.has(c.id));
  } catch (e) {
    if (isNative()) {
      const free = await nativeYtSearch(q.slice(0, 200), max).catch(() => []);
      if (free.length) return free.filter((c) => !o.skip?.has(c.id));
    }
    throw e;
  }
}

/** A YouTube video as a song you can play, queue, love and add to playlists like any other. */
export const ytTrack = (c: Candidate): Track => ({
  id: `yt:${c.id}`,
  title: videoTitle(c.title),
  artist: c.channel.replace(/ - Topic$/, ""),
  artistId: "",
  album: "YouTube",
  albumId: "",
  art: c.art ?? `https://i.ytimg.com/vi/${c.id}/mqdefault.jpg`, // the big one fills the player; rows ask for the small one (SongArt)
  src: "",
  duration: c.seconds,
  explicit: false,
});

/** Search → YouTube: what Apple's catalogue doesn't have, or can't find by actor or film. */
export const searchYouTube = async (q: string, key: string) => (await searchVideos(q, key, { max: 20 })).filter((c) => c.seconds > 45 && c.seconds < 1500).map(ytTrack);

/** "Wrong version?": every video that could be this song, studio audio first. */
export async function versions(t: Track, key: string): Promise<Candidate[]> {
  const native = isNative() ? await nativeYtSearch(musicQuery(t), 10).catch(() => []) : [];
  const api = key ? await searchVideos(queries(t)[0], key, { anyCategory: true, max: 15 }).catch(() => []) : [];
  const seen = new Set<string>();
  const found = [...native, ...api].filter((c) => !seen.has(c.id) && (seen.add(c.id), true));
  if (!found.length && !isNative()) return [];
  const rank = (c: Candidate) =>
    Number(fits(t, c)) * 3 + Number(isStudioAudio(c)) * 3 + Number(lengthClose(c.seconds, t.duration)) + titleMatch(t.title, c.title) - Number(isVideoCut(c, t.title)) * 2;
  return found.filter((c) => c.seconds > 30).sort((a, b) => rank(b) - rank(a));
}
export const savedVersion = (trackId: string) => read()[trackId] ?? null;
/** Your own pick for a song: kept for good, never second-guessed. */
export const pickVersion = (trackId: string, videoId: string) => {
  write({ ...read(), [trackId]: videoId });
  mark(FIT, trackId);
  markChecked(trackId);
};

/** One studio-audio lookup per song, cached on the device. On Android, tries YouTube Music (WEB_REMIX ATV) first;
 *  otherwise searches audio-only queries and re-searches once if Query 1 only found a film video cut. */
export async function findVideo(t: Track, key: string, opts: { exclude?: string[]; force?: boolean } = {}): Promise<string | null> {
  if (t.id.startsWith("yt:")) return t.id.slice(3); // picked from YouTube itself: that very video
  const had = read()[t.id]; // undefined = never looked up · null = stale miss from older app
  if (!opts.force && had && !opts.exclude?.includes(had) && marked(FIT).includes(t.id)) return had;
  const skip = new Set(opts.exclude ?? []);
  const legacyHad = !opts.force && !had ? read(LEGACY_CACHE)[t.id] : null;
  const [first, second] = queries(t);
  const search = (q: string, anyCategory = false) => searchVideos(q, key, { anyCategory, skip });

  // Android: check free YouTube Music catalog (MUSIC_VIDEO_TYPE_ATV studio audio) before spending any Data API quota.
  let nativeCands: Candidate[] = [];
  if (isNative()) {
    nativeCands = (await nativeYtSearch(musicQuery(t), 8).catch(() => [])).filter((c) => !skip.has(c.id));
    const nativePick = choose(t, nativeCands);
    if (nativePick && isStudioAudio(nativePick) && lengthClose(nativePick.seconds, t.duration)) {
      write({ ...read(), [t.id]: nativePick.id });
      mark(FIT, t.id);
      return nativePick.id;
    }
    if (!key && nativePick) {
      write({ ...read(), [t.id]: nativePick.id });
      mark(FIT, t.id);
      return nativePick.id;
    }
  }

  let keep: string | null = legacyHad && !skip.has(legacyHad) ? legacyHad : null;
  if (!opts.force && had && !skip.has(had)) {
    let v: Candidate | undefined;
    try {
      [v] = await details([had], key);
    } catch {
      return had; // offline or out of quota: today it plays as it always did
    }
    if (v && fits(t, v) && !isVideoCut(v, t.title)) {
      mark(FIT, t.id);
      return had;
    }
    if (v && titleMatch(t.title, v.title) >= 0.6) keep = had;
    skip.add(had);
  }
  let results: Candidate[];
  try {
    results = await search(first);
  } catch (e) {
    const fallbackNative = choose(t, nativeCands)?.id;
    if (fallbackNative) return fallbackNative;
    if (keep) return keep;
    throw e;
  }
  let pick = choose(t, [...nativeCands, ...results]);
  // Run Query 2 whenever Query 1 failed, missed length, or only returned a non-audio / video cut.
  const needStudioRetry = !pick || !lengthClose(pick.seconds, t.duration) || (!isStudioAudio(pick) && !/\baudio\b/i.test(pick.title));
  if (needStudioRetry) {
    const more = await search(second, true).catch(() => []);
    pick = choose(t, [...nativeCands, ...results, ...more]) ?? pick;
  }
  if (opts.force && pick && !lengthClose(pick.seconds, t.duration)) pick = null;
  const id = pick?.id ?? keep;
  if (id) {
    write({ ...read(), [t.id]: id }); // read again: another song may have been saved while this one was looked up
    mark(FIT, t.id);
  }
  return id;
}

/** Titles on YouTube carry their label's extras: "Song | Film | Star (Official Video)" → "Song". */
export const videoTitle = (s: string) => s.split(/\s*[|｜]\s*/)[0].replace(/\s*[([](official|full|lyric|4k|hd|video|audio)[^)\]]*[)\]]/gi, "").replace(/\s+(full\s+)?(lyrical|lyric|video|audio)?\s*(song|video)s?(\s+with\s+.*lyrics?)?$/i, "").trim() || s;

/** Music videos popular in a country right now (cheap: not one of the 100 searches). */
export async function popularVideos(key: string, region: string): Promise<Video[]> {
  const code = region.toUpperCase();
  const found = await (key === SERVER ? fromServer({ op: "popular", region: code }) : direct(google.popular(code, key)));
  return found
    .filter((v) => v.seconds > 90 && v.seconds < 900) // no shorts, jukeboxes or live streams
    .map((v) => ({
      id: `yt:${v.id}`,
      yt: v.id,
      title: videoTitle(v.title),
      artist: v.channel.replace(/ - Topic$/, ""),
      artistId: "",
      art: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
      seconds: v.seconds,
      views: v.views ?? 0,
    }));
}

/** The YouTube id for one of Apple's music videos: one search, then remembered. null = not there. */
export async function findClip(v: Video, key: string): Promise<string | null> {
  if (v.yt) return v.yt;
  const k = `video:${v.id}`;
  const had = read()[k];
  if (had !== undefined) return had;
  const found = await searchVideos(`${cleanTitle(v.title)} ${v.artist.split(/,|&/)[0].trim()} official video`, key, { anyCategory: true, max: 5 });
  const id = found.find((c) => titleMatch(v.title, c.title) >= 0.6)?.id ?? null;
  write({ ...read(), [k]: id });
  return id;
}

/** One real search to prove the key works (costs 100 of the daily 10,000 units). */
export async function testKey(key: string): Promise<{ ok: true; title: string } | { ok: false; message: string }> {
  try {
    const r = await fetch(
      "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&videoEmbeddable=true&q=Hukum%20Anirudh" +
        `&key=${encodeURIComponent(key)}`,
    );
    const j = (await r.json()) as { items?: { snippet?: { title?: string } }[]; error?: GoogleError };
    if (r.ok) return { ok: true, title: j.items?.[0]?.snippet?.title ?? "a video" };
    const message = explain(j.error, r.status);
    return { ok: false, message };
  } catch {
    return { ok: false, message: "Couldn't reach YouTube. Check your connection." };
  }
}
