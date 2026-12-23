// Full-length songs through YouTube's official IFrame Player API (the supported way to play YouTube).
// The player stays visible at YouTube's 200x200 minimum: a small card, with the album art as the hero.
import type { Video } from "./api";
import type { Track } from "./store";
import { cleanTitle } from "./extras";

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
const CACHE = "yt-ids-v3"; // v3: re-pick after the v2 scoring bug · track id → video id (null = none/blocked)
const read = (): Record<string, string | null> => {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? "{}") ?? {};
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
  write({ ...read(), [trackId]: null });
  mark(FIT, trackId); // final: don't look it up again
};

export class QuotaError extends Error {}

/** Google API keys: "AIza" + 35 letters/digits/-/_ (39 total). */
export const looksLikeKey = (k: string) => /^AIza[0-9A-Za-z_-]{35}$/.test(k);
/** Pasted keys often carry spaces, line breaks, quotes or invisible characters (copied from a chat or
 *  a PDF). Strip them, and if a key is buried in a longer paste ("key: AIza…"), pull it out. */
export const cleanKey = (raw: string) => {
  const s = raw.replace(/[^!-~]|["'`]/g, ""); // keys are plain ASCII: drop spaces, quotes, invisible chars
  return s.match(/AIza[0-9A-Za-z_-]{35}/)?.[0] ?? s;
};

type GoogleError = { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };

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

/** "PT4M24S" → 264 */
export const isoSeconds = (iso = "") => {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};

export type Candidate = { id: string; title: string; channel: string; seconds: number; description?: string; views?: number; art?: string };

/** Prefer the version that sounds like the album: the artist's official "Topic" audio whose
 *  length matches; avoid film video songs, teasers and shorts (different intro/length). */
export function pickBest(cands: Candidate[], albumSeconds: number, t?: Song): Candidate | null {
  const score = (c: Candidate) => {
    let s = 0;
    const diff = Math.abs(c.seconds - albumSeconds);
    // uploads often add 1–3s of silence/logo, so "within 4s" counts as the album cut
    if (diff <= 4) s += 6;
    else if (diff <= 10) s += 3;
    else if (diff > 30) s -= 4;
    if (/ - Topic$/i.test(c.channel)) s += 4; // the label's official audio upload
    if (/\b(audio|lyrics?)\b/i.test(c.title)) s += 2; // album audio under a static/lyric picture
    else if (/\bvideo\b/i.test(c.title)) s -= 2; // film video songs add scenes/dialogue → lyrics drift
    if (t) {
      s += 4 * titleMatch(t.title, c.title); // the exact name beats one that shares most of its words
      const about = `${c.title} ${c.channel} ${c.description ?? ""}`.toLowerCase();
      s += Math.min(3, (t.artist ?? "").toLowerCase().split(/\s*[,&]\s*/).filter((a) => a && about.includes(a)).length); // these singers
    }
    if (c.views) s += Math.min(4, Math.log10(c.views) / 2); // the label's upload has millions of views, a copy hundreds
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

/** The best video for the song out of every result so far (pure, tested).
 *  1. the same recording: it fits and the length is close → best by pickBest's scoring;
 *  2. otherwise the same song in another cut (title clearly matches, length within 50%): better than silence;
 *  3. otherwise null → "not on YouTube", never a different song. */
export function choose(t: Song, results: Candidate[]): Candidate | null {
  const right = results.filter((c) => fits(t, c));
  const close = right.filter((c) => lengthClose(c.seconds, t.duration));
  if (close.length) return pickBest(close, t.duration, t);
  const near = right.filter((c) => Math.abs(c.seconds - t.duration) <= t.duration * 0.5 && titleMatch(t.title, c.title) >= 0.8);
  return pickBest(near, t.duration, t);
}

/** What to type into YouTube for a song. A film song is found by its film ("Beautiful Love Naa Peru Surya"), not by its
 *  composer: "Beautiful Love Vishal" only brought up other Vishals. First search, then a second one in other words. */
export function queries(t: Song): [string, string] {
  const base = cleanTitle(t.title);
  const artist = (t.artist ?? "").split(",")[0].trim(); // all of "Vishal & Shekhar"
  const from = t.title.match(/\bfrom\s+["'“”‘’]*([^"“”)\]]+)/i)?.[1];
  const ost = /soundtrack|motion picture/i.test(t.album ?? "") ? t.album!.replace(/\s*[([].*$/, "").replace(/\s+-\s+(single|ep)$/i, "") : "";
  const film = (from ?? ost).trim();
  const lang = langsIn(`${t.title} ${t.album ?? ""}`)[0] ?? langsIn(t.genre ?? "")[0] ?? "";
  if (film && film.toLowerCase() !== base.toLowerCase()) return [`${base} ${film} ${lang} song`.replace(/\s+/g, " "), `${base} ${film} ${artist} audio`];
  return [`${base} ${artist}`, `${base} ${artist} ${lang} audio`.replace(/\s+/g, " ")];
}

/** Songs a match was already double-checked for while playing, so each is re-searched at most once ever. */
const CHECKED = "yt-checked-v1";
/** Songs whose saved match passed (or was picked by) `fits`. Matches from before that rule are looked at once more. */
const FIT = "yt-fit-v2";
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
export const wasChecked = (trackId: string) => marked(CHECKED).includes(trackId);
export const markChecked = (trackId: string) => mark(CHECKED, trackId);

async function call<T>(path: string, key: string): Promise<T> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}&key=${encodeURIComponent(key)}`);
  const j = (await r.json().catch(() => ({}))) as T & { error?: GoogleError };
  if (r.status === 403 || r.status === 400) throw new QuotaError(explain(j.error, r.status));
  if (!r.ok) throw new Error(j.error?.message ?? `YouTube API ${r.status}`);
  return j;
}

/** What these videos are (1 unit for up to 50). */
async function details(ids: string[], key: string): Promise<Candidate[]> {
  if (!ids.length) return [];
  const info = await call<{ items?: { id: string; snippet?: { title?: string; channelTitle?: string; description?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[] }>(
    `videos?part=snippet,contentDetails,statistics&id=${ids.join(",")}`,
    key,
  );
  return (info.items ?? []).map((v) => ({
    id: v.id,
    title: v.snippet?.title ?? "",
    channel: v.snippet?.channelTitle ?? "",
    description: v.snippet?.description,
    art: v.snippet?.thumbnails?.maxres?.url,
    seconds: isoSeconds(v.contentDetails?.duration),
    views: Number(v.statistics?.viewCount ?? 0),
  }));
}

/** A search (100 units), with each video's length and views. */
async function searchVideos(q: string, key: string, o: { anyCategory?: boolean; skip?: Set<string>; max?: number } = {}): Promise<Candidate[]> {
  const found = await call<{ items?: { id?: { videoId?: string } }[] }>(
    `search?part=id&type=video&maxResults=${o.max ?? 8}&videoEmbeddable=true${o.anyCategory ? "" : "&videoCategoryId=10"}&q=${encodeURIComponent(q)}`,
    key,
  );
  return details((found.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => !!x && !o.skip?.has(x)), key);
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

/** "Wrong version?": every video that could be this song, the best guesses first. */
export async function versions(t: Track, key: string): Promise<Candidate[]> {
  const found = await searchVideos(queries(t)[0], key, { anyCategory: true, max: 15 });
  const rank = (c: Candidate) => Number(fits(t, c)) * 2 + Number(lengthClose(c.seconds, t.duration)) + titleMatch(t.title, c.title);
  return found.filter((c) => c.seconds > 30).sort((a, b) => rank(b) - rank(a));
}
export const savedVersion = (trackId: string) => read()[trackId] ?? null;
/** Your own pick for a song: kept for good, never second-guessed. */
export const pickVersion = (trackId: string, videoId: string) => {
  write({ ...read(), [trackId]: videoId });
  mark(FIT, trackId);
  markChecked(trackId);
};

/** One search (100 units) + one length lookup (1 unit) per song, ever: cached on the device. If nothing from the
 *  first search is the same recording, a second search ("… audio") is made before settling for another cut.
 *  `exclude` + `force`: look again for a song whose current match turned out wrong. */
export async function findVideo(t: Track, key: string, opts: { exclude?: string[]; force?: boolean } = {}): Promise<string | null> {
  if (t.id.startsWith("yt:")) return t.id.slice(3); // picked from YouTube itself: that very video
  const had = read()[t.id]; // undefined = never looked up · null = nothing found
  if (!opts.force && had !== undefined && marked(FIT).includes(t.id)) return had;
  const skip = new Set(opts.exclude ?? []);
  const [first, second] = queries(t);
  const search = (q: string, anyCategory = false) => searchVideos(q, key, { anyCategory, skip });
  // A match saved before `fits` existed may be another version of the song: one cheap look (1 unit) at what it really
  // is. If it's wrong, search again; if that fails or finds nothing, keep it as long as it's at least the same song.
  let keep: string | null = null;
  if (!opts.force && had) {
    let v: Candidate | undefined;
    try {
      [v] = await details([had], key);
    } catch {
      return had; // offline or out of quota: today it plays as it always did
    }
    if (v && fits(t, v)) {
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
    if (keep) return keep;
    throw e;
  }
  let pick = choose(t, results);
  // not the same recording yet (or only another cut): one more search with different words before settling
  if (!pick || !lengthClose(pick.seconds, t.duration)) {
    const more = await search(second, true).catch(() => []);
    pick = choose(t, [...results, ...more]) ?? pick;
  }
  // a re-search for a song that already has a match: only the same recording (length close) is worth switching to,
  // and finding nothing must never erase the match that is working
  if (opts.force && pick && !lengthClose(pick.seconds, t.duration)) pick = null;
  const id = pick?.id ?? keep;
  if (id || !opts.force) {
    write({ ...read(), [t.id]: id }); // read again: another song may have been saved while this one was looked up
    mark(FIT, t.id);
  }
  return id;
}

type Item = { id: string; snippet?: { title?: string; channelTitle?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } };

/** Titles on YouTube carry their label's extras: "Song | Film | Star (Official Video)" → "Song". */
export const videoTitle = (s: string) => s.split(/\s*[|｜]\s*/)[0].replace(/\s*[([](official|full|lyric|4k|hd|video|audio)[^)\]]*[)\]]/gi, "").replace(/\s+(full\s+)?(lyrical|lyric|video|audio)?\s*(song|video)s?(\s+with\s+.*lyrics?)?$/i, "").trim() || s;

/** Music videos popular in a country right now. Costs 1 of the daily 10,000 units (a song search costs 100). */
export async function popularVideos(key: string, region: string): Promise<Video[]> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&chart=mostPopular&videoCategoryId=10&maxResults=24&regionCode=${region.toUpperCase()}&key=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`YouTube API ${r.status}`);
  const { items = [] } = (await r.json()) as { items?: Item[] };
  return items
    .map((v) => ({
      id: `yt:${v.id}`,
      yt: v.id,
      title: videoTitle(v.snippet?.title ?? ""),
      artist: (v.snippet?.channelTitle ?? "").replace(/ - Topic$/, ""),
      artistId: "",
      art: v.snippet?.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
      seconds: isoSeconds(v.contentDetails?.duration),
      views: Number(v.statistics?.viewCount ?? 0),
    }))
    .filter((v) => v.seconds > 90 && v.seconds < 900); // no shorts, jukeboxes or live streams
}

/** The YouTube id for one of Apple's music videos: one search, then remembered. null = not there. */
export async function findClip(v: Video, key: string): Promise<string | null> {
  if (v.yt) return v.yt;
  const c = read();
  const k = `video:${v.id}`;
  if (k in c) return c[k];
  const q = `${cleanTitle(v.title)} ${v.artist.split(/,|&/)[0].trim()} official video`;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=5&videoEmbeddable=true&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`);
  if (!r.ok) throw new Error(`YouTube API ${r.status}`);
  const { items = [] } = (await r.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string } }[] };
  const id = items.find((i) => titleMatch(v.title, i.snippet?.title ?? "") >= 0.6)?.id?.videoId ?? null;
  c[k] = id;
  write(c);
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
