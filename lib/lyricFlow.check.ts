// Run: npx tsx lib/lyricFlow.check.ts — when lyric lines come up, fill and break
import assert from "node:assert";
import { parseTtml } from "./extras";
import { flow, rowAt, sung } from "./lyricFlow";

const words = (t: number) => ({ t, text: "one three" });
{
  // a line that says when it ends is full by then, not when the next line starts
  const [a, b] = flow(parseTtml('<p begin="1" end="3">one three</p><p begin="7" end="9">two</p>'));
  assert.equal(a.end, 3);
  assert.deepEqual(a.pieces.map((p) => [p.t, +p.end.toFixed(2)]), [[1, 1.8], [1.8, 3]], "longer words take longer");
  assert.equal(a.pieces.map((p) => p.text).join(""), "one three");
  assert.equal(b.at, 6.6, "with time to spare, a line comes up a little early");
}
{
  // sung without a pause: the next line hardly cuts into the one before
  const rows = flow(parseTtml('<p begin="1" end="3">a</p><p begin="3" end="5">b</p>'));
  assert.equal(rows[1].at, 2.9);
  assert.deepEqual([0.5, 1, 2.89, 2.9, 99].map((t) => rowAt(rows, t)), [-1, 0, 0, 1, 1]);
}
{
  // no end given (LRCLIB): never past the next line, never dragging through silence
  const rows = flow([words(1), words(2), words(30)]);
  assert.equal(rows[0].end, 2);
  assert.ok(rows[1].end < 4);
  assert.deepEqual(rows.map((r) => r.src), [0, 1, -1, 2], "a long silence gets its dots");
  assert.ok(rows[2].end < 30 && rows[2].pieces.length === 3);
}
{
  const rows = flow([{ t: 0.5, text: "" }, words(12), { t: 13, text: "" }, words(15), { t: 16, text: "" }, words(40)]);
  assert.deepEqual(rows.map((r) => r.src), [-1, 1, 3, -1, 5], "an intro has dots, a short breath doesn't");
  assert.ok(rows[3].t < 17, "the dots start when the singing stops");
}
{
  // word timing from the source is used as it is
  const [r] = flow(parseTtml('<p begin="1" end="3"><span begin="1" end="1.5">Why</span> <span begin="2" end="3">wait</span></p>'));
  assert.deepEqual(r.pieces.map((p) => [p.t, p.end]), [[1, 1.5], [2, 3]]);
  assert.deepEqual([0, 1.25, 1.7].map((t) => sung(r.pieces[0], t)), [0, 0.5, 1]);
}
for (const r of flow([words(1), words(1), words(1.1)])) assert.ok(r.end > r.t && r.pieces.every((p) => p.end >= p.t));
assert.deepEqual(flow([]), []);
console.log("lyric flow ok");
