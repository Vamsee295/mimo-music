// Import a public Spotify or Apple Music playlist from its link: no login, no key. Both show their public playlists on
// an ordinary web page, with the song list inside it as JSON. Those pages don't let other websites read them, so this
// works in the Android app only.
// ponytail: Spotify's page lists the first 100 songs; the rest needs a Spotify login.
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { songsById } from "./api";
import type { Track } from "./store";

export type PlaylistLink = { from: "Spotify" | "Apple Music"; id: string; url: string };

/** Pure (tested in connections.check.ts): which playlist a pasted link means. The address is rebuilt from its parts, so
 *  whatever was pasted, only these two sites are ever opened. null = not a playlist link. */
export function readLink(input: string): PlaylistLink | null {
  const s = input.trim();
  const sp = s.match(/(?:open\.spotify\.com\/(?:[\w-]+\/)*|spotify:)playlist[/:]([A-Za-z0-9]{22})(?![A-Za-z0-9])/);
  if (sp) return { from: "Spotify", id: sp[1], url: `https://open.spotify.com/embed/playlist/${sp[1]}` };
  const am = s.match(/music\.apple\.com\/([a-z]{2})\/playlist\/(?:[^/?#\s]+\/)?(pl\.[A-Za-z0-9-]+)/);
  if (am) return { from: "Apple Music", id: am[2], url: `https://music.apple.com/${am[1]}/playlist/x/${am[2]}` };
  return null;
}

type SpItem = { uri?: string; title?: string; subtitle?: string; duration?: number; isExplicit?: boolean };

/** Pure (tested): Spotify's page → the playlist. null = private, deleted, or the page changed. */
export function fromSpotifyPage(html: string): { name: string; tracks: Track[] } | null {
  const json = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const list = json && JSON.parse(json)?.props?.pageProps?.state?.data?.entity;
  if (!Array.isArray(list?.trackList)) return null;
  const cover = list.coverArt?.sources?.[0]?.url ?? "";
  return {
    name: list.name || "Spotify playlist",
    tracks: (list.trackList as SpItem[]).flatMap((t) => {
      const id = t.uri?.match(/^spotify:track:(\w+)$/)?.[1]; // podcasts and local files aren't songs Mimo can find
      if (!id || !t.title) return [];
      // artistId "": not in Apple's catalogue, so no artist page for these. Spaces between names are non-breaking
      return [{ id: `sp:${id}`, title: t.title, artist: (t.subtitle ?? "").replace(/\u00a0/g, " "), artistId: "", album: "", albumId: "", art: cover, src: "", duration: (t.duration ?? 0) / 1000, explicit: !!t.isExplicit }];
    }),
  };
}

const plain = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Pure (tested): Apple's page → the playlist's name and its songs' catalogue ids, in order. */
export function fromApplePage(html: string): { name: string; ids: string[] } | null {
  const json = html.match(/<script[^>]*id="?serialized-server-data"?[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) return null;
  const ids = new Set<string>();
  // a row in the song list: a song with a length (links to songs elsewhere on the page have none)
  const walk = (o: unknown) => {
    if (!o || typeof o !== "object") return;
    const row = o as { duration?: number; contentDescriptor?: { kind?: string; identifiers?: { storeAdamID?: string } } };
    const id = row.contentDescriptor?.identifiers?.storeAdamID;
    if (row.contentDescriptor?.kind === "song" && id && row.duration) ids.add(String(id));
    Object.values(o).forEach(walk);
  };
  walk(JSON.parse(json));
  const title = plain(html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "").replace(/\u200e/g, "");
  return { name: title.replace(/ - Playlist( by .*)? - Apple Music\s*$/, "").trim() || "Apple Music playlist", ids: [...ids] };
}

async function page(url: string) {
  const r = await CapacitorHttp.get({ url, headers: { "User-Agent": "Mozilla/5.0" }, responseType: "text", connectTimeout: 15_000, readTimeout: 20_000 });
  return { status: r.status, text: typeof r.data === "string" ? r.data : JSON.stringify(r.data) };
}

/** Each song's own cover, from Spotify's public "oEmbed" service; the playlist's cover stays where one is missing. */
async function spotifyCovers(tracks: Track[], onProgress: (done: number) => void) {
  const out = [...tracks];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < out.length) {
      const i = next++;
      try {
        const art = JSON.parse((await page(`https://open.spotify.com/oembed?url=spotify:track:${out[i].id.slice(3)}`)).text).thumbnail_url;
        if (typeof art === "string" && art.startsWith("https://")) out[i] = { ...out[i], art: art.replace("ab67616d00001e02", "ab67616d0000b273") }; // 300 → 640 px
      } catch {} // that song keeps the playlist's cover
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}

/** Reads the playlist behind a link: its name and songs, ready to save. Throws a sentence to show. */
export async function importPlaylist(input: string, onProgress: (text: string) => void): Promise<{ from: PlaylistLink["from"]; name: string; tracks: Track[]; missed: number }> {
  const link = readLink(input);
  if (!link) throw new Error("That isn't a Spotify or Apple Music playlist link. In either app: ⋯ → Share → Copy link.");
  if (!Capacitor.isNativePlatform()) throw new Error("Importing works in the Mimo Android app.");
  const got = await page(link.url).catch(() => null);
  if (!got) throw new Error(`Couldn't reach ${link.from}. Check your connection and try again.`);
  const hidden = `Couldn't open that playlist. Make sure it's public in ${link.from}, then copy its link again.`;
  try {
    if (link.from === "Spotify") {
      const list = fromSpotifyPage(got.text);
      if (!list) throw new Error(hidden);
      const tracks = await spotifyCovers(list.tracks, (n) => onProgress(`Getting covers… ${n} of ${list.tracks.length}`));
      return { from: link.from, name: list.name, tracks, missed: 0 };
    }
    const list = got.status === 200 ? fromApplePage(got.text) : null;
    if (!list) throw new Error(hidden);
    onProgress(`Finding ${list.ids.length} songs…`);
    const tracks = await songsById(list.ids);
    return { from: link.from, name: list.name, tracks, missed: list.ids.length - tracks.length };
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error(`${link.from} changed its page, so Mimo can't read it right now.`);
    throw e;
  }
}
