// Run: npx tsx lib/quietEnd.check.ts — which songs end early, and when
import assert from "node:assert";
import { quietEnd, type Ending } from "./quietEnd";

/** Plays from `from` to the end in steps of 0.2 s: when does the next song start? null = after the whole song. */
const play = (length: number, album: number, from = 0) => {
  let e: Ending = { armed: false, t: from };
  for (let t = from; t < length; t += 0.2) {
    const r = quietEnd(e, t, length, album);
    if (r.over) return +(length - t).toFixed(1);
    e = r;
  }
  return null;
};
assert.ok(play(258.2, 258)! <= 2.5 && play(258.2, 258)! > 2.2, "the album recording ends 2.5 s early");
assert.equal(play(310.8, 294.9), null, "another cut plays to its end");
assert.equal(play(0, 0), null);
assert.equal(play(30, 30), null, "too short to cut");
assert.equal(play(200, 200, 198), null, "started in the ending: you hear all of it");

// jumping into the ending from the middle plays it too; jumping back out arms it again
let e = quietEnd({ armed: false, t: 0 }, 100, 200, 200);
assert.ok(e.armed);
e = quietEnd(e, 198.5, 200, 200);
assert.deepEqual([e.over, e.level], [false, 1]);
assert.ok(!quietEnd(e, 198.7, 200, 200).over);
assert.ok(quietEnd(e, 50, 200, 200).armed);

// a late look (busy phone) still moves on; the fade goes one way
assert.ok(quietEnd({ armed: true, t: 196.5 }, 198.2, 200, 200).over);
assert.ok(Math.abs(quietEnd({ armed: true, t: 197 }, 197.25, 200, 200).level - 0.5) < 1e-9);
console.log("quiet end ok");
