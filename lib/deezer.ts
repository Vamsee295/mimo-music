// Deezer's public API (free, no key) for what Apple's catalogue lacks: artist photos, related artists and playlists.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import type { Track } from "./store";

const live = new Map<string, Promise<unknown>>();

/** Deezer sends no CORS headers: the APK asks through Android's HTTP client, the website uses Deezer's JSONP. */
export function deezer<T>(path: string): Promise<T> {
  const url = `https://api.deezer.com/${path}`;
  if (!live.has(url))
    live.set(
      url,
      ask(url).then((j) => {
        const e = (j as { error?: { message?: string } }).error; // "too many requests" arrives as a normal answer
        if (e) throw new Error(e.message ?? "deezer error");
        return j;
      }).catch((e) => (live.delete(url), Promise.reject(e))),
    );
  return live.get(url) as Promise<T>;
}

function ask(url: string): Promise<unknown> {
  if (Capacitor.isNativePlatform())
    return CapacitorHttp.get({ url, responseType: "text" }).then((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data));
  return new Promise((resolve, reject) => {
    const cb = `__dz${Math.random().toString(36).slice(2)}`;
    const w = window as unknown as Record<string, unknown>;
    const s = document.createElement("script");
    const done = () => (delete w[cb], s.remove(), clearTimeout(t));
    const t = setTimeout(() => (done(), reject(new Error("deezer timeout"))), 8000);
    w[cb] = (j: unknown) => (done(), resolve(j));
    s.onerror = () => (done(), reject(new Error("deezer failed")));
    s.src = `${url}${url.includes("?") ? "&" : "?"}output=jsonp&callback=${cb}`;
    document.head.appendChild(s);
  });
}

export type DzPlaylist = { id: string; title: string; art: string; count?: number; official: boolean };
type RawPlaylist = { id: number; title: string; nb_tracks?: number; picture_big?: string; user?: { name?: string }; creator?: { name?: string }; description?: string };
type RawTrack = { id: number; title: string; duration: number; explicit_lyrics?: boolean; md5_image?: string; artist?: { name?: string }; album?: { title?: string } };
type DzArtist = { id: number; name: string; nb_fan?: number };

const sized = (u = "") => u.replace(/\/\d+x\d+-/, "/600x600-"); // same "600x600" the rest of the app swaps for smaller sizes
const official = (p: RawPlaylist) => /deezer .*(editor|best of)|editor$/i.test((p.user ?? p.creator)?.name ?? "");

/** Pure (deezer.check.ts): playlists worth showing. Deezer's own editors first; from everyone else only real ones (10+
 *  songs, with a picture); each title once. */
export function pickPlaylists(list: RawPlaylist[], max = 20): DzPlaylist[] {
  const seen = new Set<string>();
  return list
    .filter((p) => p.picture_big && (official(p) || (p.nb_tracks ?? 0) >= 10))
    .map((p) => ({ id: String(p.id), title: p.title.trim(), art: sized(p.picture_big), count: p.nb_tracks, official: official(p) }))
    .sort((a, b) => Number(b.official) - Number(a.official))
    .filter((p) => p.title && !seen.has(p.title.toLowerCase()) && !!seen.add(p.title.toLowerCase()))
    .slice(0, max);
}

/** Pure: a Deezer song as one of ours. Like imported songs it has no artist or album page; it plays by title + artist. */
export const dzTrack = (t: RawTrack): Track => ({
  id: `dz:${t.id}`,
  title: t.title,
  artist: t.artist?.name ?? "",
  artistId: "",
  album: t.album?.title ?? "",
  albumId: "",
  art: t.md5_image ? `https://cdn-images.dzcdn.net/images/cover/${t.md5_image}/600x600-000000-80-0-0.jpg` : "",
  src: "",
  duration: t.duration,
  explicit: !!t.explicit_lyrics,
});

const enc = encodeURIComponent;

export const searchPlaylists = (q: string, max = 20) => deezer<{ data?: RawPlaylist[] }>(`search/playlist?q=${enc(q)}&limit=60`).then((j) => pickPlaylists(j.data ?? [], max));
/** Only the editors' ones (mood pages: "party" from everybody is mostly private leftovers). */
export const editorPlaylists = (q: string) => searchPlaylists(q, 60).then((l) => l.filter((p) => p.official).slice(0, 14));

export async function getPlaylist(id: string, explicit: boolean) {
  const p = await deezer<RawPlaylist & { tracks?: { data?: RawTrack[] } }>(`playlist/${id}`);
  return { title: p.title, art: sized(p.picture_big), desc: p.description ?? "", tracks: (p.tracks?.data ?? []).map(dzTrack).filter((t) => explicit || !t.explicit) };
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");

/** Fans, similar artists and the playlists an artist is on. null when Deezer doesn't have exactly this name. */
export async function artistExtras(name: string) {
  const found = await deezer<{ data?: DzArtist[] }>(`search/artist?q=${enc(name)}&limit=10`);
  const a = (found.data ?? []).filter((x) => norm(x.name) === norm(name)).sort((x, y) => (y.nb_fan ?? 0) - (x.nb_fan ?? 0))[0];
  if (!a) return null;
  const [related, lists] = await Promise.all([
    deezer<{ data?: DzArtist[] }>(`artist/${a.id}/related?limit=14`).catch(() => ({ data: [] })),
    deezer<{ data?: RawPlaylist[] }>(`artist/${a.id}/playlists?limit=14`).catch(() => ({ data: [] })),
  ]);
  return { fans: a.nb_fan ?? 0, related: (related.data ?? []).map((r) => r.name.trim()), playlists: pickPlaylists(lists.data ?? []) };
}
