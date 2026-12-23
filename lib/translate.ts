// Lyrics translation. In the Android app: on the phone itself (Google's ML Kit), so no text is sent anywhere and there is
// no limit. On the website, and for the languages ML Kit doesn't know: Google's small public web translator, which isn't
// a promised API (it refuses busy networks at times), so a failure just leaves the original lyrics on screen.
import { isNative, translateOnPhone } from "./native";

export const LANGUAGES = [
  ["en", "English"], ["te", "Telugu"], ["hi", "Hindi"], ["ta", "Tamil"], ["kn", "Kannada"], ["ml", "Malayalam"], ["mr", "Marathi"], ["bn", "Bengali"],
  ["pa", "Punjabi"], ["gu", "Gujarati"], ["ur", "Urdu"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["ar", "Arabic"], ["ja", "Japanese"], ["ko", "Korean"],
] as const;

export type Translation = { lines: string[]; from: string };

/** Pure (translate.check.ts): lines → pieces small enough for one request. Empty lines (breaks) are never sent. */
export function pieces(lines: string[], max = 1400): number[][] {
  const out: number[][] = [];
  let size = Infinity;
  lines.forEach((l, i) => {
    if (!l.trim()) return;
    if (size + l.length > max) {
      out.push([]);
      size = 0;
    }
    out[out.length - 1].push(i);
    size += l.length + 1;
  });
  return out;
}

/** Pure: Google's answer → the text and the language it saw. */
export const readAnswer = (j: unknown): { text: string; from: string } => {
  const a = j as [[string | null][] | null, unknown, string?];
  return { text: (a[0] ?? []).map((x) => x[0] ?? "").join(""), from: String(a[2] ?? "") };
};

const done = new Map<string, Promise<Translation>>();

export function translate(key: string, lines: string[], to: string): Promise<Translation> {
  const k = `${key}|${to}`;
  if (!done.has(k)) done.set(k, run(lines, to).catch((e) => (done.delete(k), Promise.reject(e))));
  return done.get(k)!;
}

async function run(lines: string[], to: string): Promise<Translation> {
  if (isNative()) {
    const r = await translateOnPhone(lines, to).catch(() => null);
    if (r?.lines.length === lines.length) return r;
  }
  const out = lines.map(() => "");
  let from = "";
  for (const part of pieces(lines)) {
    const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${to}&dt=t`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" }, // a form post needs no CORS preflight
      body: new URLSearchParams({ q: part.map((i) => lines[i].trim()).join("\n") }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!r.ok) throw new Error(`translate ${r.status}`);
    const a = readAnswer(await r.json());
    const got = a.text.split("\n");
    if (got.length !== part.length) throw new Error("translate: lines don't match"); // never show a line under the wrong words
    part.forEach((i, n) => (out[i] = got[n].trim()));
    from ||= a.from;
  }
  return { lines: out, from };
}
