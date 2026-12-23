// Which music videos Home and Explore show.
import { artistVideos, type Video } from "./api";
import { useLibrary, ytKey } from "./library";
import { popularVideos } from "./youtube";

const DAY = 864e5;
const KEY = "video-chart-v1";

/** Popular in your country today (YouTube, one cheap request a day, kept on the device). Empty without a key. */
export async function chartVideos(fresh = false): Promise<Video[]> {
  const key = ytKey();
  if (!key) return [];
  const { country } = useLibrary.getState().settings;
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? "null") as { at: number; country: string; list: Video[] } | null;
    if (!fresh && old?.country === country && Date.now() - old.at < DAY && old.list.length) return old.list;
  } catch {} // unreadable: ask again
  const list = await popularVideos(key, country);
  try {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), country, list }));
  } catch {} // storage full: it asks again next time
  return list;
}

/** Videos by the artists you play, one from each in turn. */
export async function yourVideos(artistIds: string[]): Promise<Video[]> {
  const lists = await Promise.all(artistIds.slice(0, 3).map((id) => artistVideos(id, 10).catch(() => [])));
  const seen = new Set<string>();
  return Array.from({ length: 10 }, (_, i) => lists.map((l) => l[i])).flat().filter((v): v is Video => !!v && !seen.has(v.id) && !!seen.add(v.id));
}
