// Artist photos. The free music catalog has none, so: Deezer's public API first (1000px photos, no key), then the
// artist's Wikipedia page, else null (the app shows a monogram). Saved on the device, so each photo is looked up once.
import { deezer } from "./deezer";
import { getBio } from "./extras";

export type Photos = { small: string; large: string };
type DeezerArtist = { name: string; nb_fan?: number; picture_big?: string; picture_xl?: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** The right Deezer artist for a name: exactly that name (a different singer with a similar name would put the
 *  wrong face on the page), with a real photo (Deezer's placeholder URLs have an empty id: ".../artist//..."),
 *  and among same-named ones, the one with the most fans. */
export function pickDeezer(name: string, list: DeezerArtist[]): Photos | null {
  const want = norm(name);
  const best = list
    .filter((a) => norm(a.name) === want && a.picture_big && a.picture_xl && !a.picture_xl.includes("/artist//"))
    .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0))[0];
  return best ? { small: best.picture_big!, large: best.picture_xl! } : null;
}

/** Is this Wikipedia summary clearly about a musician? (a same-named actor or place would put the wrong face, or the
 *  wrong life story, on the artist) */
export const aboutMusician = (extract: string) =>
  /\b(singer|composer|musician|rapper|band|songwriter|vocalist|music director|playback|producer|DJ|duo|group)\b/i.test(extract);

async function wikipedia(name: string): Promise<Photos | null> {
  const bio = await getBio(name).catch(() => null);
  if (!bio?.image || !aboutMusician(bio.extract)) return null;
  return { small: bio.image, large: bio.image };
}

// saved per artist; a miss is retried after a week (Deezer may add the photo later)
const KEY = "artist-photos-v1";
const WEEK = 7 * 864e5;
type Saved = Record<string, { p: Photos | null; at: number }>;
let memo: Saved | undefined; // read once: a page of faces asks dozens of times
const load = (): Saved => {
  try {
    return (memo ??= JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved);
  } catch {
    return {};
  }
};
const live = new Map<string, Promise<Photos | null>>();

export function artistPhotos(artist: string): Promise<Photos | null> {
  const name = artist.split(/,|&| x | feat\.? /i)[0].trim();
  if (!name) return Promise.resolve(null);
  const hit = load()[name];
  if (hit && (hit.p || Date.now() - hit.at < WEEK)) return Promise.resolve(hit.p);
  if (!live.has(name))
    live.set(
      name,
      (async () => {
        const dz = await deezer<{ data?: DeezerArtist[] }>(`search/artist?q=${encodeURIComponent(name)}&limit=10`)
          .then((j) => pickDeezer(name, j.data ?? []))
          .catch(() => null);
        const p = dz ?? (await wikipedia(name));
        try {
          memo = { ...load(), [name]: { p, at: Date.now() } };
          localStorage.setItem(KEY, JSON.stringify(memo));
        } catch {} // storage full: it just looks it up again next time
        return p;
      })().finally(() => live.delete(name)),
    );
  return live.get(name)!;
}
