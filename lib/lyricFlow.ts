// How lyrics move with the music (LyricsPanel in components/PlayerBar.tsx draws it). Pure, tested in lyricFlow.check.ts.
import type { LyricLine } from "./extras";

/** A piece that fills from left to right between `t` and `end` (seconds). */
export type Piece = { t: number; end: number; text: string };
/** `at`: when the sheet starts moving to this line, a touch before it's sung. `src`: its number in the lyrics; -1 = a break. */
export type Row = { t: number; end: number; at: number; pieces: Piece[]; right?: boolean; src: number };

const LEAD = 0.4; // how early a line may come up …
const LEAST = 0.1; // … and at least does, however tightly the lines follow each other
const BREAK = 5; // seconds without words that get their own "● ● ●"

/** Lines without word timing: the words share the line's time by length. A guess, but it starts and ends with the voice. */
function share(text: string, t: number, end: number): Piece[] {
  const words = text.match(/\S+\s*/g) ?? [];
  const total = words.reduce((n, w) => n + w.trim().length + 1, 0);
  let at = t;
  return words.map((w) => {
    const from = at;
    at += ((end - t) * (w.trim().length + 1)) / total;
    return { t: from, end: at, text: w };
  });
}

export function flow(lines: LyricLine[]): Row[] {
  const rows: Row[] = [];
  let quiet = 0; // since when nobody has been singing
  lines.forEach((l, src) => {
    if (!l.text) return void (quiet = Math.min(quiet, l.t)); // an empty line marks where the singing stops
    const next = lines[src + 1]?.t ?? Infinity;
    // no end given: about as long as the words take to sing, or until the next line
    const end = l.end && l.end > l.t ? l.end : Math.max(l.t + 0.3, Math.min(next, l.t + Math.min(8, 0.8 + l.text.length * 0.085)));
    if (l.t - quiet >= BREAK) {
      const [from, to] = [quiet + (rows.length ? 0.4 : 0), l.t - LEAD];
      rows.push({ t: from, end: to, at: from, src: -1, pieces: [0, 1, 2].map((i) => ({ t: from + ((to - from) * i) / 3, end: from + ((to - from) * (i + 1)) / 3, text: "" })) });
    }
    const pieces = l.spans?.length ? l.spans : share(l.text, l.t, end);
    rows.push({ t: l.t, end, at: l.t - Math.min(LEAD, Math.max(LEAST, l.t - quiet)), pieces, src, ...(l.right ? { right: true } : {}) });
    quiet = Math.max(quiet, end);
  });
  return rows;
}

/** The row to show at `t`; -1 = before the first. */
export const rowAt = (rows: Row[], t: number) => rows.findLastIndex((r) => r.at <= t);
/** How much of a piece has been sung, 0..1. */
export const sung = (p: Piece, t: number) => (t >= p.end ? 1 : t <= p.t ? 0 : (t - p.t) / (p.end - p.t));
