// Ready-made moods: Study and Sleep (with timers), plus the "Find Your Mood" tiles on Home.
// Built live from the catalogue with 4 searches each (Apple allows ~20 a minute), mixed so one artist or title doesn't repeat.
import { searchSongs } from "./api";
import { baseTitle } from "./radio";
import type { Track } from "./store";

export type MoodId = "love" | "party" | "happy" | "blue" | "drive" | "gym" | "study" | "sleep";
/** `color`: the tile and the page behind it. */
/** `face`: whose photo is on its Explore tile. `lists`: what to ask Deezer's editors for. */
type Mood = { title: string; blurb: string; color: [number, number, number]; face: string; lists: string; searches: string[]; timers?: number[] };

export const MOODS: Record<MoodId, Mood> = {
  love: { title: "Love", blurb: "Slow dances and big feelings.", color: [226, 58, 120], face: "Arijit Singh", lists: "love", searches: ["romantic hits", "arijit singh", "love songs", "telugu love songs"] },
  party: { title: "Party", blurb: "Loud, fast and made for dancing.", color: [222, 84, 24], face: "Badshah", lists: "party", searches: ["bollywood dance", "party hits", "telugu mass songs", "dance hits"] },
  happy: { title: "Feel Good", blurb: "Bright songs for a good day.", color: [214, 146, 0], face: "Pharrell Williams", lists: "happy", searches: ["feel good hits", "happy songs", "bollywood happy", "summer pop"] },
  blue: { title: "Feeling Blue", blurb: "For when you want to sit with it.", color: [40, 66, 196], face: "Adele", lists: "sad", searches: ["sad songs", "bollywood sad", "heartbreak songs", "telugu sad songs"] },
  drive: { title: "Night Drive", blurb: "Windows down, volume up.", color: [98, 54, 190], face: "The Weeknd", lists: "night drive", searches: ["night drive", "road trip songs", "punjabi hits", "synthwave"] },
  gym: { title: "Workout", blurb: "Heavy beats to push through the last set.", color: [196, 28, 44], face: "Eminem", lists: "workout", searches: ["workout hits", "gym motivation", "phonk", "hip hop workout"] },
  study: {
    title: "Study Lofi",
    blurb: "Lofi beats, chillhop and Bollywood lofi flips. No lyrics in the way, just a steady groove to work to.",
    color: [32, 122, 108],
    face: "Nujabes",
    lists: "lofi",
    searches: ["chillhop", "bollywood lofi", "lofi jazz", "lofi hip hop"],
    timers: [25, 50], // focus sessions (Pomodoro-style)
  },
  sleep: {
    title: "Sleep Sounds",
    blurb: "Rain, ocean waves, soft piano and ambient drones. Set it to stop on its own and drift off.",
    color: [62, 64, 140],
    face: "Ludovico Einaudi",
    lists: "sleep",
    searches: ["rain sounds", "sleep piano", "ambient sleep", "ocean waves sleep"],
    timers: [30, 60],
  },
};

/** Pure (tested in moods.check.ts): one from each search in turn, skipping repeats of a title (the
 *  catalogue has many "Lofi Study" / "Sleep Music" clones), up to `max` songs. */
export function mixMood(lists: Track[][], max = 60): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (let i = 0; out.length < max && lists.some((l) => i < l.length); i++)
    for (const l of lists) {
      const t = l[i];
      if (!t || out.length >= max) continue;
      const k = baseTitle(t.title) || t.id;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t);
    }
  return out;
}

/** A search that fails just contributes nothing; the page only errors if every search fails. */
export async function loadMood(id: MoodId): Promise<Track[]> {
  const lists = await Promise.all(MOODS[id].searches.map((q) => searchSongs(q, 40).catch(() => null)));
  if (lists.every((l) => !l)) throw new Error("offline");
  return mixMood(lists.map((l) => l ?? []));
}
