// Themed playlists built from the catalogue. Deezer's editors cover moods and Western genres well but almost nothing
// Indian, so these fill that in. Each one costs its searches only when it's opened; the covers use artist photos.
import { searchSongs } from "./api";
import type { RGB } from "./artColor";
import { mixMood } from "./moods";

type Theme = { title: [string, string]; face: string; color: RGB; searches: string[] };

export const THEMES: Record<string, Theme> = {
  "bolly-90s-dance": { title: ["90s Bollywood", "Dance"], face: "Udit Narayan", color: [196, 60, 24], searches: ["90s bollywood dance", "govinda hits", "udit narayan dance", "daler mehndi"] },
  "tolly-party": { title: ["Tollywood", "Party"], face: "Devi Sri Prasad", color: [150, 40, 160], searches: ["telugu party songs", "devi sri prasad", "telugu dance hits", "telugu mass songs"] },
  "kolly-kuthu": { title: ["Kollywood", "Kuthu"], face: "Anirudh Ravichander", color: [206, 120, 10], searches: ["tamil kuthu", "tamil dance hits", "anirudh ravichander", "vijay kuthu songs"] },
  "punjabi-bhangra": { title: ["Punjabi", "Bhangra"], face: "Diljit Dosanjh", color: [20, 120, 80], searches: ["punjabi bhangra", "diljit dosanjh", "punjabi party", "karan aujla"] },
  "bolly-club": { title: ["Bollywood", "Club"], face: "Badshah", color: [30, 70, 190], searches: ["bollywood club mix", "badshah", "bollywood party", "yo yo honey singh"] },

  "old-hindi-romance": { title: ["Old Hindi", "Romance"], face: "Lata Mangeshkar", color: [150, 50, 60], searches: ["lata mangeshkar romantic", "kishore kumar romantic", "mohammed rafi romantic", "old hindi love songs"] },
  "bolly-90s-love": { title: ["90s Bollywood", "Love"], face: "Alka Yagnik", color: [190, 40, 110], searches: ["90s bollywood love", "kumar sanu", "alka yagnik", "udit narayan romantic"] },
  "bolly-00s-love": { title: ["00s Bollywood", "Love"], face: "Sonu Nigam", color: [40, 90, 150], searches: ["sonu nigam", "kk hits", "2000s bollywood romantic", "shaan romantic"] },
  "ilaiyaraaja": { title: ["Ilaiyaraaja", "Melodies"], face: "Ilaiyaraaja", color: [110, 74, 30], searches: ["ilaiyaraaja melody", "ilaiyaraaja telugu", "ilaiyaraaja hits", "s p balasubrahmanyam"] },
  "rahman": { title: ["A.R. Rahman", "Classics"], face: "A.R. Rahman", color: [70, 60, 150], searches: ["a r rahman", "a r rahman tamil", "a r rahman hindi", "a r rahman melody"] },

  "telugu-now": { title: ["Telugu", "Right Now"], face: "Thaman S", color: [200, 50, 30], searches: ["telugu hits", "thaman s", "telugu latest", "sid sriram telugu"] },
  "tamil-now": { title: ["Tamil", "Right Now"], face: "Yuvan Shankar Raja", color: [20, 110, 130], searches: ["tamil hits", "yuvan shankar raja", "tamil latest", "santhosh narayanan"] },
  "hindi-now": { title: ["Hindi", "Right Now"], face: "Pritam", color: [120, 46, 170], searches: ["bollywood hits", "pritam", "hindi latest", "vishal mishra"] },
  "malayalam-now": { title: ["Malayalam", "Vibes"], face: "Vineeth Sreenivasan", color: [30, 120, 60], searches: ["malayalam hits", "sushin shyam", "malayalam melody", "vineeth sreenivasan"] },
  "kannada-now": { title: ["Kannada", "Hits"], face: "Vijay Prakash", color: [190, 130, 0], searches: ["kannada hits", "ravi basrur", "vijay prakash kannada", "kannada love songs"] },
};

/** The rows Home shows (country India); one is picked first by the day, so Home changes. */
export const THEME_SHELVES: [string, string[]][] = [
  ["Made to Dance To", ["tolly-party", "kolly-kuthu", "punjabi-bhangra", "bolly-club", "bolly-90s-dance"]],
  ["Love, the Old Way", ["bolly-90s-love", "ilaiyaraaja", "old-hindi-romance", "rahman", "bolly-00s-love"]],
  ["From Every Corner of India", ["telugu-now", "tamil-now", "hindi-now", "malayalam-now", "kannada-now"]],
];

export async function loadTheme(id: string) {
  const lists = await Promise.all(THEMES[id].searches.map((q) => searchSongs(q, 40).catch(() => null)));
  if (lists.every((l) => !l)) throw new Error("offline");
  return mixMood(lists.map((l) => l ?? []));
}
