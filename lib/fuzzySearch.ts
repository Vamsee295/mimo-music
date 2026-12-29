// Phonetic + edit-distance search normalization and ranking (Spotify / Apple Music / YouTube Music style).
import { cleanTitle } from "./extras";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Collapse Indian & English transliteration spelling differences ("Alaakaa Loova" / "alaka lova", "Kalaavathi" / "kalavati"). */
export function phonetic(s: string): string {
  const words = norm(s)
    .replace(/ph/g, "f")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/th/g, "t")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/jh/g, "j")
    .replace(/chh/g, "ch")
    .replace(/sh/g, "s")
    .replace(/zh/g, "z")
    .replace(/ck/g, "k")
    .replace(/q/g, "k")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/ee|ea|ie/g, "i")
    .replace(/ou/g, "u")
    .replace(/([a-z0-9])\1+/g, "$1")
    .split(" ")
    .filter(Boolean);
  return words.join(" ");
}

/** Normalized Damerau-Levenshtein similarity (0..1) for catching typos and dropped/swapped letters. */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > Math.max(3, Math.floor(Math.max(n, m) * 0.45))) return 0;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  return 1 - dp[n][m] / Math.max(n, m);
}

const VARIANT_PENALTY = /\b(unplugged|instrumental|orchestra(?:l)?|karaoke|slowed|reverb|lo-?fi|remix|8d|ringtone|cover|tribute|mashup|sped\s*up|nightcore)\b/i;

/** Score how well a track/album/artist matches a user's query (0..100). */
export function scoreMatch(query: string, title: string, artist = "", album = ""): number {
  const q = norm(query);
  if (!q) return 0;
  const rawTitle = norm(title);
  const baseTitle = norm(cleanTitle(title));
  const qJoined = q.replace(/ /g, "");
  const baseJoined = baseTitle.replace(/ /g, "");

  const pq = phonetic(q);
  const pBase = phonetic(baseTitle);
  const pqJoined = pq.replace(/ /g, "");
  const pBaseJoined = pBase.replace(/ /g, "");

  let s = 0;
  if (baseTitle === q || rawTitle === q) s = 96;
  else if (pBase && (pBase === pq || pBaseJoined === pqJoined)) s = 96;
  else if (baseJoined && (baseJoined.startsWith(qJoined) || qJoined.startsWith(baseJoined))) s = 86;
  else if (pBaseJoined && pqJoined.length >= 4 && (pBaseJoined.startsWith(pqJoined) || (pqJoined.startsWith(pBaseJoined) && pBaseJoined.length >= 4))) s = 82;
  else {
    const qWords = pq.split(" ").filter(Boolean);
    const titleWords = pBase.split(" ").filter(Boolean);
    const metaWords = phonetic(`${artist} ${album}`).split(" ").filter(Boolean);
    let titleSum = 0;
    let allSum = 0;
    for (const w of qWords) {
      let bestT = 0;
      for (const tw of titleWords) {
        if (tw === w) bestT = 1;
        else if (w.length >= 3 && tw.startsWith(w)) bestT = Math.max(bestT, 0.88);
        else {
          const sim = similarity(w, tw);
          if (sim >= 0.62) bestT = Math.max(bestT, sim);
        }
      }
      let bestM = bestT;
      for (const mw of metaWords) {
        if (mw === w) bestM = Math.max(bestM, 0.8);
        else if (w.length >= 3 && mw.startsWith(w)) bestM = Math.max(bestM, 0.7);
        else {
          const sim = similarity(w, mw);
          if (sim >= 0.68) bestM = Math.max(bestM, sim * 0.75);
        }
      }
      titleSum += bestT;
      allSum += bestM;
    }
    const avgTitle = qWords.length ? titleSum / qWords.length : 0;
    const avgAll = qWords.length ? allSum / qWords.length : 0;
    const rawWhole = Math.max(similarity(pqJoined, pBaseJoined), similarity(qJoined, baseJoined));
    const wholeSim = rawWhole >= 0.62 ? rawWhole : 0;
    s = Math.round(Math.max(avgTitle * 78, avgAll * 68, wholeSim * 75));
  }

  // Prefer original studio releases over Unplugged/Instrumental/Cover unless the user explicitly asked for that variant.
  if (VARIANT_PENALTY.test(title) && !VARIANT_PENALTY.test(query)) s -= 18;
  return Math.max(0, Math.min(100, s));
}

/** Generate up to 3 phonetic fallback queries for strict search APIs (like iTunes) when primary search misses. */
export function expandPhoneticQueries(query: string): string[] {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(" ").filter(Boolean);
  const out = new Set<string>();

  // 1. Word-ending single-vowel lengthening ("radhima" -> "radhimaa")
  const endLengthen = words.map((w) => (/[^aeiou][aeiou]$/.test(w) ? `${w}${w.slice(-1)}` : w)).join(" ");
  if (endLengthen !== q) out.add(endLengthen);

  // 2. Common Indian double-vowel / aspiration expansions ("alaka lova" -> "alaakaa loova", "kalavati" -> "kalaavathi")
  const expandWord = (w: string) =>
    w
      .replace(/([bcdfghjklmnpqrstvwxyz])a(?=[bcdfghjklmnpqrstvwxyz])/g, "$1aa")
      .replace(/([bcdfghjklmnpqrstvwxyz])o(?=[bcdfghjklmnpqrstvwxyz])/g, "$1oo")
      .replace(/([aeiou])t([aeiou])/g, "$1th$2")
      .replace(/([aeiou])d([aeiou])/g, "$1dh$2");
  const expanded = words.map(expandWord).join(" ");
  if (expanded !== q) out.add(expanded);

  // 3. Longest distinctive word + trailing vowel lengthening (catches multi-word typos where one word broke strict AND matching)
  if (words.length > 1) {
    const longest = [...words].sort((a, b) => b.length - a.length)[0];
    if (longest.length >= 4) out.add(longest);
  }
  return [...out].slice(0, 3);
}

/** Re-rank items by fuzzy/phonetic match while preserving original catalog popularity order on near-ties. */
export function rankByQuery<T>(
  query: string,
  items: readonly T[],
  fields: (item: T) => { title: string; artist?: string; album?: string },
): T[] {
  return items
    .map((item, idx) => {
      const f = fields(item);
      return { item, idx, score: scoreMatch(query, f.title, f.artist, f.album) };
    })
    .sort((a, b) => Math.floor(b.score / 8) - Math.floor(a.score / 8) || a.idx - b.idx)
    .map((x) => x.item);
}
