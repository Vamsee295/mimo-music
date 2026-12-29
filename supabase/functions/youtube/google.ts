// The YouTube Data API calls Mimo makes. Shared: the app uses them with your own key, the server (index.ts, for people
// signed in with Google) with Mimo's key. No imports from the app here: this file is deployed on its own.
export type Candidate = { id: string; title: string; channel: string; seconds: number; description?: string; views?: number; art?: string; studio?: boolean; videoCut?: boolean };
export type GoogleError = { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
/** Google said no: its own words and the HTTP status. */
export class GoogleFail extends Error {
  constructor(
    public status: number,
    public error?: GoogleError,
  ) {
    super(error?.message ?? `YouTube API ${status}`);
  }
}

/** "PT4M24S" → 264 */
export const isoSeconds = (iso = "") => {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};

/** Set by the server: a key that is limited to websites only answers when Mimo's own is named. Browsers name theirs. */
export const from = { site: "" };

async function call<T>(path: string, key: string): Promise<T> {
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}&key=${encodeURIComponent(key)}`, from.site ? { headers: { Referer: from.site } } : undefined);
  const j = (await r.json().catch(() => ({}))) as T & { error?: GoogleError };
  if (!r.ok) throw new GoogleFail(r.status, j.error);
  return j;
}

type Item = { id: string; snippet?: { title?: string; channelTitle?: string; description?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } };
const candidate = (v: Item): Candidate => ({
  id: v.id,
  title: v.snippet?.title ?? "",
  channel: v.snippet?.channelTitle ?? "",
  description: v.snippet?.description,
  art: v.snippet?.thumbnails?.maxres?.url,
  seconds: isoSeconds(v.contentDetails?.duration),
  views: Number(v.statistics?.viewCount ?? 0),
});
const PARTS = "part=snippet,contentDetails,statistics";

/** What these videos are (cheap: 1 of 10,000 a day, for up to 50 videos). */
export async function details(ids: string[], key: string): Promise<Candidate[]> {
  if (!ids.length) return [];
  return ((await call<{ items?: Item[] }>(`videos?${PARTS}&id=${ids.join(",")}`, key)).items ?? []).map(candidate);
}

/** A search (only 100 a day for the whole Google project), with each video's length and views. */
export async function search(q: string, anyCategory: boolean, max: number, key: string): Promise<Candidate[]> {
  const found = await call<{ items?: { id?: { videoId?: string } }[] }>(
    `search?part=id&type=video&maxResults=${max}&videoEmbeddable=true${anyCategory ? "" : "&videoCategoryId=10"}&q=${encodeURIComponent(q)}`,
    key,
  );
  return details((found.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => !!x), key);
}

/** Music videos popular in a country right now (cheap, like details). */
export const popular = async (region: string, key: string): Promise<Candidate[]> =>
  ((await call<{ items?: Item[] }>(`videos?${PARTS}&chart=mostPopular&videoCategoryId=10&maxResults=24&regionCode=${region}`, key)).items ?? []).map(candidate);
