// Apple catalog via public iTunes endpoints (all send CORS headers → works in browser and APK).
import type { Track } from "./store";
import { useLibrary } from "./library";
import { hasIndic, romanize } from "./romanize";
import { expandPhoneticQueries, phonetic, rankByQuery, scoreMatch } from "./fuzzySearch";
import { isNative, nativeYtSearch } from "./native";
import { Capacitor, CapacitorHttp } from "@capacitor/core";

export type Album = {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  art: string;
  year: string;
  released?: string; // full release date (ISO)
  genre: string;
  count: number;
  explicit: boolean;
  copyright: string;
  added?: number; // when you saved it (Library "Recents" sort)
};
export type Artist = { id: string; name: string; genre: string };

type Raw = {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistId?: number;
  artistName?: string;
  collectionId?: number;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  trackExplicitness?: string;
  collectionExplicitness?: string;
  trackNumber?: number;
  discNumber?: number;
  releaseDate?: string;
  primaryGenreName?: string;
  trackCount?: number;
  copyright?: string;
};

type Label = { label: string; attributes?: Record<string, string> };
type FeedEntry = {
  "im:name": Label;
  "im:image": Label[];
  "im:artist": Label;
  "im:itemCount"?: Label;
  "im:releaseDate"?: Label;
  rights?: Label;
  id: Label;
  category?: Label;
};

/** Shown on Home. Apple artist IDs (India storefront). */
export const FEATURED = [
  { id: "480976476", name: "Anirudh Ravichander", genre: "Tamil · Telugu" },
  { id: "1652280551", name: "Sai Abhyankkar", genre: "Tamil · Telugu" },
] as const;

/** `color`: the Search tile. `rgb`: the genre's own page. `face`: whose photo is on its Explore tile. */
export const GENRES = [
  { id: 14, name: "Pop", face: "Taylor Swift", color: "from-pink-500 to-rose-700", rgb: [226, 50, 120] },
  { id: 18, name: "Hip-Hop", face: "Drake", color: "from-amber-500 to-orange-700", rgb: [214, 110, 20] },
  { id: 1262, name: "Indian", face: "A.R. Rahman", color: "from-yellow-400 to-red-600", rgb: [222, 72, 30] },
  { id: 21, name: "Rock", face: "Queen", color: "from-red-600 to-zinc-800", rgb: [180, 28, 36] },
  { id: 7, name: "Electronic", face: "Daft Punk", color: "from-lime-400 to-green-900", rgb: [70, 150, 30] },
  { id: 15, name: "R&B", face: "SZA", color: "from-rose-300 to-red-900", rgb: [170, 40, 80] },
  { id: 20, name: "Alternative", face: "Radiohead", color: "from-emerald-400 to-teal-800", rgb: [14, 138, 112] },
  { id: 6, name: "Country", face: "Luke Combs", color: "from-orange-300 to-amber-800", rgb: [190, 110, 40] },
  { id: 12, name: "Latin", face: "Bad Bunny", color: "from-red-400 to-orange-600", rgb: [228, 76, 40] },
  { id: 51, name: "K-Pop", face: "BTS", color: "from-pink-300 to-pink-700", rgb: [214, 70, 170] },
  { id: 17, name: "Dance", face: "David Guetta", color: "from-yellow-300 to-lime-700", rgb: [150, 150, 10] },
  { id: 11, name: "Jazz", face: "Miles Davis", color: "from-stone-400 to-stone-800", rgb: [130, 100, 70] },
] as const;

const IT = "https://itunes.apple.com";
const settings = () => useLibrary.getState().settings;

// ponytail: in-memory promise cache, lives for the app session; add TTL if data goes stale in long sessions
const cache = new Map<string, Promise<unknown>>();
/** Drop everything loaded so far, so the next look asks Apple again (lib/refresh.ts). */
export const forgetCatalogue = () => cache.clear();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Apple rate-limits the iTunes API per IP (roughly 20 calls a minute). Over the limit it answers without CORS
 *  headers, which the browser reports as "Failed to fetch" — so a failed call waits and tries again (2s, then 6s)
 *  before the page shows "couldn't load this". */
async function fetchJson(url: string, retries = [2000, 6000]): Promise<unknown> {
  try {
    // In the APK, ask through Android's own HTTP client with Mimo's own user agent. From the WebView, every
    // call carries a browser user agent, and Apple's limit for browser user agents is very tight: a few
    // searches plus Autoplay and every page said "couldn't load this" for a while. (No CORS needed natively.)
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url, headers: { "User-Agent": "Mimo/1.0 (Android)" }, responseType: "text" });
      if (r.status < 200 || r.status >= 300) throw new Error(`${r.status}`);
      return typeof r.data === "string" ? JSON.parse(r.data) : r.data;
    }
    // retries skip the browser's HTTP cache: a rate-limited reply can get cached, and re-reading it fails instantly
    const r = await fetch(url, retries.length < 2 ? { cache: "reload" } : undefined);
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } catch (e) {
    if (!retries.length) throw e;
    await wait(retries[0]);
    return fetchJson(url, retries.slice(1));
  }
}

function get<T>(url: string): Promise<T> {
  if (!cache.has(url)) {
    const p = fetchJson(url)
      .catch((e) => {
        cache.delete(url);
        throw e;
      });
    cache.set(url, p);
  }
  return cache.get(url) as Promise<T>;
}

export const art = (u = "", size = 600) => u.replace(/\d+x\d+bb/, `${size}x${size}bb`);

const toTrack = (r: Raw): Track => ({
  id: String(r.trackId),
  title: r.trackName ?? "",
  artist: r.artistName ?? "",
  artistId: String(r.artistId ?? ""),
  album: r.collectionName ?? "",
  albumId: String(r.collectionId ?? ""),
  art: art(r.artworkUrl100),
  src: r.previewUrl ?? "",
  duration: (r.trackTimeMillis ?? 30000) / 1000,
  explicit: r.trackExplicitness === "explicit",
  n: r.trackNumber,
  genre: r.primaryGenreName,
  year: r.releaseDate?.slice(0, 4),
  released: r.releaseDate,
});

const toAlbum = (r: Raw): Album => ({
  id: String(r.collectionId),
  title: r.collectionName ?? "",
  artist: r.artistName ?? "",
  artistId: String(r.artistId ?? ""),
  art: art(r.artworkUrl100),
  year: r.releaseDate?.slice(0, 4) ?? "",
  released: r.releaseDate,
  genre: r.primaryGenreName ?? "",
  count: r.trackCount ?? 0,
  explicit: r.collectionExplicitness === "explicit",
  copyright: r.copyright ?? "",
});

const playable = (ts: Track[]) => ts.filter((t) => t.src && (settings().explicit || !t.explicit));
const allowed = (as: Album[]) => as.filter((a) => settings().explicit || !a.explicit);
const songs = (rs: Raw[]) => playable(rs.filter((r) => r.kind === "song").map(toTrack));
const albums = (rs: Raw[]) => allowed(rs.filter((r) => r.wrapperType === "collection").map(toAlbum));

/** Spotify/Apple/YouTube-grade fuzzy & phonetic search: runs primary catalog lookup (plus YouTube Music
 *  catalog assist on Android), falls back to phonetic variants when typos break strict iTunes matching,
 *  and re-ranks results so original studio tracks outrank Unplugged / Instrumental / Cover versions. */
export async function search(typed: string) {
  const q = hasIndic(typed) ? romanize(typed) : typed; // the catalogue writes "బుట్ట బొమ్మ" as "Butta Bomma"
  const country = settings().country;
  const fetchItunes = (term: string, limit = 60) =>
    get<{ results: Raw[] }>(`${IT}/search?term=${encodeURIComponent(term)}&country=${country}&media=music&entity=song,album&limit=${limit}`);

  const [primary, nativeCands] = await Promise.all([
    fetchItunes(q, 60),
    isNative() ? nativeYtSearch(q, 8).catch(() => []) : Promise.resolve([]),
  ]);
  const allRaw = [...primary.results];
  const initialSongs = songs(allRaw);
  const bestInitial = initialSongs.reduce((m, t) => Math.max(m, scoreMatch(q, t.title, t.artist, t.album)), 0);

  // Strict iTunes search misses typos like "radhima" -> "Radhimaa"; resolve via YouTube Music title hints + phonetic variants.
  if (bestInitial < 68) {
    const hints: string[] = [];
    for (const c of nativeCands) {
      if (scoreMatch(q, c.title, c.channel) >= 55) {
        const clean = c.title.replace(/\s*[([].*?[)\]]/g, "").trim();
        if (clean && clean.toLowerCase() !== q.toLowerCase()) hints.push(clean);
      }
    }
    for (const v of expandPhoneticQueries(q)) {
      if (!hints.some((h) => h.toLowerCase() === v.toLowerCase())) hints.push(v);
    }
    const extra = await Promise.all(hints.slice(0, 3).map((term) => fetchItunes(term, 25).catch(() => ({ results: [] as Raw[] }))));
    for (const e of extra) allRaw.push(...e.results);
  }

  const dedupeTracks = (list: Track[]) => {
    const seen = new Set<string>();
    const seenName = new Set<string>();
    return list.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      const sig = `${phonetic(t.title)}|${phonetic(t.artist.split(/[,&]/)[0] ?? "")}`;
      if (sig.length > 2 && seenName.has(sig)) return false;
      seenName.add(sig);
      return true;
    });
  };
  const dedupeAlbums = (list: Album[]) => {
    const seen = new Set<string>();
    return list.filter((a) => !seen.has(a.id) && (seen.add(a.id), true));
  };

  let rankedSongs = rankByQuery(q, dedupeTracks(songs(allRaw)), (t) => ({ title: t.title, artist: t.artist, album: t.album }));
  const bestAfter = rankedSongs.reduce((m, t) => Math.max(m, scoreMatch(q, t.title, t.artist, t.album)), 0);
  // If iTunes still has no strong hit on Android, surface matching YouTube Music studio tracks directly.
  if (bestAfter < 55 && nativeCands.length) {
    const ytFallback: Track[] = nativeCands
      .filter((c) => scoreMatch(q, c.title, c.channel) >= 55)
      .map((c) => ({
        id: `yt:${c.id}`,
        title: c.title,
        artist: c.channel.replace(/ - Topic$/, ""),
        artistId: "",
        album: "YouTube Music",
        albumId: "",
        art: `https://i.ytimg.com/vi/${c.id}/mqdefault.jpg`,
        src: "",
        duration: c.seconds,
        explicit: false,
      }));
    rankedSongs = rankByQuery(q, dedupeTracks([...rankedSongs, ...ytFallback]), (t) => ({ title: t.title, artist: t.artist, album: t.album }));
  }

  const rankedAlbums = rankByQuery(q, dedupeAlbums(albums(allRaw)), (a) => ({ title: a.title, artist: a.artist }));
  const artists = new Map<string, Artist>();
  for (const r of allRaw)
    if (r.kind === "song" && r.artistId && !artists.has(String(r.artistId)))
      artists.set(String(r.artistId), { id: String(r.artistId), name: (r.artistName ?? "").split(/\s*(?:,|&)\s*/)[0], genre: r.primaryGenreName ?? "" });
  const rankedArtists = rankByQuery(q, [...artists.values()], (a) => ({ title: a.name }));

  return { songs: rankedSongs.slice(0, 40), albums: rankedAlbums.slice(0, 20), artists: rankedArtists.slice(0, 10) };
}

/** Songs only, one request (Autoplay uses this; search() makes three) */
export async function searchSongs(q: string, limit = 25) {
  const { results } = await get<{ results: Raw[] }>(
    `${IT}/search?term=${encodeURIComponent(q)}&country=${settings().country}&media=music&entity=song&limit=${limit}`,
  );
  return songs(results);
}

export async function getAlbum(id: string) {
  const { results } = await get<{ results: Raw[] }>(`${IT}/lookup?id=${id}&entity=song&country=${settings().country}`);
  const head = results.find((r) => r.wrapperType === "collection");
  if (!head) throw new Error("not found");
  const tracks = songs(results).sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
  return { album: toAlbum(head), tracks };
}

export async function getArtist(id: string) {
  const c = settings().country;
  const [s, a] = await Promise.all([
    get<{ results: Raw[] }>(`${IT}/lookup?id=${id}&entity=song&limit=25&country=${c}`),
    get<{ results: Raw[] }>(`${IT}/lookup?id=${id}&entity=album&limit=60&country=${c}`),
  ]);
  const head = s.results.find((r) => r.wrapperType === "artist") ?? a.results[0];
  if (!head) throw new Error("not found");
  return {
    artist: { id, name: head.artistName ?? "", genre: head.primaryGenreName ?? "" } as Artist,
    songs: songs(s.results),
    albums: albums(a.results).sort((x, y) => y.year.localeCompare(x.year)),
  };
}

/** An official music video. `yt`: its YouTube id when we already know it; `preview`: Apple's free clip. */
export type Video = { id: string; title: string; artist: string; artistId: string; art: string; seconds: number; yt?: string; preview?: string; views?: number };

const videos = (rs: Raw[]): Video[] =>
  rs
    .filter((r) => r.kind === "music-video" && (settings().explicit || r.trackExplicitness !== "explicit"))
    .map((r) => ({
      id: String(r.trackId),
      title: r.trackName ?? "",
      artist: r.artistName ?? "",
      artistId: String(r.artistId ?? ""),
      art: (r.artworkUrl100 ?? "").replace(/\d+x\d+bb/, "640x480bb"),
      seconds: (r.trackTimeMillis ?? 0) / 1000,
      preview: r.previewUrl,
    }));

export async function searchVideos(q: string, limit = 25) {
  return videos((await get<{ results: Raw[] }>(`${IT}/search?term=${encodeURIComponent(q)}&country=${settings().country}&entity=musicVideo&limit=${limit}`)).results);
}

export async function artistVideos(id: string, limit = 20) {
  return videos((await get<{ results: Raw[] }>(`${IT}/lookup?id=${id}&entity=musicVideo&limit=${limit}&country=${settings().country}`)).results);
}

/** An artist's page id from their name (Deezer's "similar artists" only come with names). */
export async function findArtistId(name: string): Promise<string | null> {
  const { results } = await get<{ results: Raw[] }>(`${IT}/search?term=${encodeURIComponent(name)}&country=${settings().country}&media=music&entity=musicArtist&limit=5`);
  const same = results.find((r) => r.artistName?.toLowerCase() === name.toLowerCase()) ?? results[0];
  return same?.artistId ? String(same.artistId) : null;
}

/** An artist's newest songs (Apple's "recent" order also mixes in a few old ones: lib/forYou.ts filters by date). */
export async function recentSongs(artistId: string, limit = 25) {
  const { results } = await get<{ results: Raw[] }>(`${IT}/lookup?id=${artistId}&entity=song&limit=${limit}&sort=recent&country=${settings().country}`);
  return songs(results);
}

/** An artist's newest albums and singles. */
export async function recentAlbums(artistId: string, limit = 15) {
  const { results } = await get<{ results: Raw[] }>(`${IT}/lookup?id=${artistId}&entity=album&limit=${limit}&sort=recent&country=${settings().country}`);
  return albums(results);
}

const feed = (kind: "topsongs" | "topalbums", limit: number, genre?: number) =>
  `${IT}/${settings().country}/rss/${kind}/limit=${limit}${genre ? `/genre=${genre}` : ""}/json`;

const entries = (f: { feed: { entry?: FeedEntry | FeedEntry[] } }) => ([] as FeedEntry[]).concat(f.feed.entry ?? []);

export async function topSongs(genre?: number, limit = 50) {
  const ids = entries(await get(feed("topsongs", limit, genre))).map((e) => e.id.attributes!["im:id"]);
  if (!ids.length) return [];
  return songsById(ids); // in chart order
}

/** Songs by their catalogue ids, in the order given. Ones not sold in your country are left out. */
export async function songsById(ids: string[]): Promise<Track[]> {
  const chunks = Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, i * 150 + 150));
  const pages = await Promise.all(chunks.map((ch) => get<{ results: Raw[] }>(`${IT}/lookup?id=${ch.join(",")}&country=${settings().country}`)));
  const byId = new Map(songs(pages.flatMap((p) => p.results)).map((t) => [t.id, t]));
  return ids.map((i) => byId.get(i)).filter((t): t is Track => !!t);
}

export async function topAlbums(genre?: number, limit = 25): Promise<Album[]> {
  return entries(await get(feed("topalbums", limit, genre))).map((e) => ({
    id: e.id.attributes!["im:id"],
    title: e["im:name"].label,
    artist: e["im:artist"].label,
    artistId: e["im:artist"].attributes?.href?.match(/\/(\d+)\?/)?.[1] ?? "",
    art: art(e["im:image"].at(-1)?.label),
    year: e["im:releaseDate"]?.label.slice(0, 4) ?? "",
    released: e["im:releaseDate"]?.label,
    genre: e.category?.attributes?.label ?? "",
    count: Number(e["im:itemCount"]?.label ?? 0),
    explicit: false, // feed doesn't say; album page filters tracks
    copyright: e.rights?.label ?? "",
  }));
}

/** Every song on every album the artist appears on (Apple caps the album list at 200).
 *  Batched: one lookup per 50 albums. Includes songs they composed but others sang. */
export async function getDiscography(artistId: string) {
  const c = settings().country;
  const { results } = await get<{ results: Raw[] }>(`${IT}/lookup?id=${artistId}&entity=album&limit=200&country=${c}`);
  const ids = results.filter((r) => r.wrapperType === "collection").map((r) => r.collectionId);
  const chunks = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => ids.slice(i * 50, i * 50 + 50));
  const pages = await Promise.all(chunks.map((ch) => get<{ results: Raw[] }>(`${IT}/lookup?id=${ch.join(",")}&entity=song&country=${c}`)));
  const seen = new Set<string>();
  return songs(pages.flatMap((p) => p.results))
    .filter((t) => !seen.has(t.id) && !!seen.add(t.id))
    .sort((a, b) => (b.year ?? "").localeCompare(a.year ?? "") || a.albumId.localeCompare(b.albumId) || (a.n ?? 0) - (b.n ?? 0));
}
