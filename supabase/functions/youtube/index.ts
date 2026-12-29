// Full songs for people signed in with Google, without a YouTube key of their own. Mimo's key stays here (secret
// YOUTUBE_API_KEY). Google allows 100 searches a day for everyone together, so answers are shared: once somebody has
// played a song, nobody else spends a search on it, and each person can only spend so many.
import { createClient } from "npm:@supabase/supabase-js@2";
import { type Candidate, details, from, GoogleFail, popular, search } from "./google.ts";

const SEARCHES = 20; // new searches per person per day (a song takes 1, sometimes 2)
const LOOKUPS = 200; // cheap calls per person per day
const DAY = 864e5;
from.site = "https://mimo-music.vercel.app/"; // on the key's list of allowed websites (Google Cloud → Credentials)

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const KEY = Deno.env.get("YOUTUBE_API_KEY") ?? "";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...cors, "Content-Type": "application/json" } });

class Refused extends Error {} // message = the code the app explains: signin | limit | quota | setup | bad

const spend = async (uid: string, what: "search" | "lookup") => {
  const { data, error } = await db.rpc("yt_spend", { uid, what, most: what === "search" ? SEARCHES : LOOKUPS });
  if (error) throw error;
  if (!data) throw new Refused("limit");
};

/** Kept answers: up to 20 days as they are, then looked at again cheaply; gone after 30 (YouTube's rule). */
async function shared(uid: string, key: string, days: number, ask: () => Promise<Candidate[]>, again?: (old: Candidate[]) => Promise<Candidate[]>) {
  const { data } = await db.from("yt_cache").select("results, at").eq("key", key).maybeSingle();
  const old = data?.results as Candidate[] | undefined;
  const age = data ? Date.now() - Date.parse(data.at) : Infinity;
  // nothing found: ask again after 3 days, a new song may be up by then
  if (old && age < (old.length ? days : Math.min(days, 3)) * DAY) return old;
  let results: Candidate[];
  if (old?.length && again && age < 30 * DAY) {
    await spend(uid, "lookup");
    results = await again(old);
  } else {
    await spend(uid, again ? "search" : "lookup");
    results = await ask();
  }
  await db.from("yt_cache").upsert({ key, results, at: new Date().toISOString() });
  await db.from("yt_cache").delete().lt("at", new Date(Date.now() - 30 * DAY).toISOString());
  return results;
}

/** Free unlimited YouTube Music search (WEB_REMIX) prioritizing official ATV studio audio tracks. */
async function ytMusicSearch(q: string, max: number): Promise<Candidate[]> {
  const r = await fetch("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://music.youtube.com", "User-Agent": "Mozilla/5.0" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20250101.01.00", hl: "en", gl: "IN" } },
      query: q,
      params: "EgWKAQIIAWoMEAMQBBAJEAoQBRAV",
    }),
  });
  if (!r.ok) return [];
  const j = await r.json();
  const sections = j.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? [];
  const out: Candidate[] = [];
  type RunsCol = { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: { text?: string }[] } } };
  const runs = (col: RunsCol) => (col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []).map((x) => x.text ?? "").join("");
  const secs = (s: string) => {
    const p = s.trim().split(":").map(Number);
    return p.length >= 2 && p.every((n) => Number.isFinite(n)) ? p.reduce((a, b) => a * 60 + b, 0) : 0;
  };
  const parsePlays = (s: string) => {
    const m = s.match(/([\d.]+)\s*([KMB])?/i);
    if (!m) return 0;
    const mul = m[2]?.toUpperCase() === "B" ? 1e9 : m[2]?.toUpperCase() === "M" ? 1e6 : m[2]?.toUpperCase() === "K" ? 1e3 : 1;
    return Math.round(Number(m[1]) * mul);
  };
  for (const sec of sections) {
    for (const item of sec.musicShelfRenderer?.contents ?? []) {
      const m = item.musicResponsiveListItemRenderer;
      const id = m?.playlistItemData?.videoId;
      if (!id || id.length !== 11) continue;
      const cols = m.flexColumns ?? [];
      const sub = runs(cols[1]);
      const parts = sub.split(" • ");
      const mvType = m?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType as string | undefined;
      const artist = (/^(song|video)$/i.test((parts[0] ?? "").trim()) ? parts[1] : parts[0])?.trim() ?? "";
      const videoCut = mvType === "MUSIC_VIDEO_TYPE_OMV" || /^video\s*•/i.test(sub);
      const studio = mvType === "MUSIC_VIDEO_TYPE_ATV" || (!mvType && !videoCut);
      const views = parsePlays(runs(cols[2]));
      out.push({
        id,
        title: runs(cols[0]),
        channel: artist ? (studio ? `${artist} - Topic` : artist) : "",
        description: sub,
        seconds: secs(parts[parts.length - 1] ?? ""),
        views: views || undefined,
        studio,
        videoCut,
      });
      if (out.length >= max) return out;
    }
  }
  return out;
}

async function answer(uid: string, b: Record<string, unknown>): Promise<Candidate[]> {
  if (b.op === "search") {
    const q = typeof b.q === "string" ? b.q.replace(/\s+/g, " ").trim().toLowerCase() : "";
    const max = Number(b.max);
    if (!q || q.length > 200 || !Number.isInteger(max) || max < 1 || max > 20) throw new Refused("bad");
    const any = b.any === true;
    // For song audio playback (!any), try YouTube Music studio tracks (ATV) first before spending Data API quota.
    if (!any) {
      const music = await ytMusicSearch(q, max).catch(() => []);
      if (music.some((c) => c.studio)) return music;
    }
    try {
      return await shared(uid, `m|${max}|${any ? 1 : 0}|${q}`, 20, () => search(q, any, max, KEY), (old) => details(old.map((c) => c.id), KEY));
    } catch (e) {
      const free = await ytMusicSearch(q, max).catch(() => []);
      if (free.length) return free;
      throw e;
    }
  }
  if (b.op === "details") {
    const ids = b.ids;
    if (!Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every((i) => typeof i === "string" && /^[\w-]{11}$/.test(i))) throw new Refused("bad");
    await spend(uid, "lookup");
    return details(ids, KEY);
  }
  if (b.op === "popular") {
    if (typeof b.region !== "string" || !/^[A-Z]{2}$/.test(b.region)) throw new Refused("bad");
    const region = b.region;
    return shared(uid, `p|${region}`, 1, () => popular(region, KEY));
  }
  throw new Refused("bad");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // the platform's own check also lets the app's public key through, so ask who this really is
    const { data } = await db.auth.getUser((req.headers.get("Authorization") ?? "").replace(/^Bearer /i, ""));
    // Google accounts only: they are hard to make by the hundred, an email address isn't
    if (!data.user?.app_metadata?.providers?.includes("google")) throw new Refused("signin");
    if (!KEY) throw new Refused("setup");
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") throw new Refused("bad");
    return reply({ results: await answer(data.user.id, body) });
  } catch (e) {
    if (e instanceof Refused) return reply({ error: e.message });
    if (e instanceof GoogleFail) {
      const why = JSON.stringify(e.error ?? "");
      console.error("google", e.status, why.replaceAll(KEY, "<key>")); // the reason, never the key
      if (/quotaExceeded|dailyLimitExceeded|RATE_LIMIT/i.test(why)) return reply({ error: "quota" });
      return reply({ error: e.status === 400 || e.status === 403 ? "setup" : "busy" });
    }
    console.error(e);
    return reply({ error: "busy" });
  }
});
