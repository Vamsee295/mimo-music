// Most official uploads end with 3 to 6 seconds of nothing, which you'd hear between every two songs. YouTube doesn't say
// where the music stops, and its sound can't be measured from outside, so: when the upload is the album recording (same
// length), its last 2.5 seconds are left out, with a short fade. Measured on 28 songs of a real library (December 2026):
// 10 of the 12 album-length ones were silent by then. Other cuts often play to the very end, so they're left alone.
export const EARLY = 2.5; // seconds
const FADE = 0.5;

export type Ending = { armed: boolean; t: number };

/** Pure (tested in quietEnd.check.ts), asked a few times a second: how loud now (1 = normal), and is it time for the next
 *  song? Only after playing into the ending: jump there yourself and you hear all of it. */
export function quietEnd(was: Ending, t: number, length: number, album: number): Ending & { level: number; over: boolean } {
  const left = length - t;
  const same = length > 40 && Math.abs(length - album) <= 0.5;
  const jumped = Math.abs(t - was.t) > 2;
  const armed = same && (left > EARLY + FADE || (was.armed && !jumped));
  const level = armed ? Math.max(0, Math.min(1, (left - EARLY) / FADE)) : 1;
  return { armed, t, level, over: armed && left <= EARLY };
}
