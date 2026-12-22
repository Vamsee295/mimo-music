// Run: npx tsx lib/artColor.check.ts — Now Playing tint picks the cover's vivid colour
import assert from "node:assert";
import { chroma, inkTone, pageTint, richer, toneMesh, vividColor } from "./artColor";

const px = (...cols: [number, number, number][]) => new Uint8ClampedArray(cols.flatMap(([r, g, b]) => [r, g, b, 255]));

// a red poster on mostly black: red wins, not muddy dark grey
const redOnBlack = vividColor(px(...Array(30).fill([5, 5, 5]), ...Array(6).fill([200, 30, 40])))!;
assert.ok(redOnBlack[0] > 150 && redOnBlack[1] < 80, `expected red, got ${redOnBlack}`);

// all grey → its plain average (no division by ~0)
assert.deepEqual(vividColor(px([100, 100, 100], [120, 120, 120])), [110, 110, 110]);

// fully transparent / empty → null
assert.equal(vividColor(new Uint8ClampedArray([0, 0, 0, 0])), null);

// page tints: white text stays readable on the dark one, black text on the light one, whatever the cover
const luma = (c: ArrayLike<number>) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
for (const c of [[255, 255, 255], [250, 230, 20], [200, 30, 40], [0, 0, 0], [20, 60, 220]] as [number, number, number][]) {
  assert.ok(luma(pageTint(c, true)) <= 54, `dark tint too bright for ${c}`);
  assert.ok(luma(pageTint(c, false)) >= 220, `light tint too dark for ${c}`);
}
{
  // more red than teal and blue: red wins, not a brown blend of all three
  const px = new Uint8ClampedArray([...Array(5).fill([200, 30, 30, 255]), ...Array(3).fill([20, 150, 140, 255]), ...Array(3).fill([40, 60, 200, 255])].flat());
  assert.deepEqual(vividColor(px), [200, 30, 30]);
}
{
  const [r, g, b] = pageTint([230, 200, 60], true);
  assert.ok(r > g * 1.3 && g > b, "gold gives brown, not olive");
}
// player buttons: always light enough to read, still a little coloured; richer = more colour, same family
for (const c of [[180, 30, 40], [0, 0, 0], [20, 60, 220], [250, 240, 90]] as [number, number, number][]) assert.ok(luma(inkTone(c)) >= 203, `ink too dark for ${c}`);
assert.ok(chroma(inkTone([180, 30, 40])) > 15);
assert.ok(chroma(richer([90, 70, 60])) > chroma([90, 70, 60]));
assert.deepEqual(richer([80, 80, 80]), [80, 80, 80], "grey stays grey");
assert.ok(chroma(richer([52, 58, 74])) > 60, "a dull navy photo still gives a navy page");
// the player's backdrop: a white cover is dimmed, a dark one is left alone
const white = px([255, 255, 255]);
toneMesh(white);
assert.ok(luma(white) < 130, `white cover still ${luma(white)}`);
const black = px([10, 10, 10]);
toneMesh(black);
assert.ok(Math.abs(black[0] - 10) <= 1);
const dim = px([40, 34, 16]);
toneMesh(dim);
assert.ok(luma(dim) > 48, `a dim photo should still glow, got ${luma(dim)}`);
console.log("artColor ok");
