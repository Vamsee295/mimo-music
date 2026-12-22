// Run: npx tsx lib/artColor.check.ts — Now Playing tint picks the cover's vivid colour
import assert from "node:assert";
import { pageTint, toneMesh, vividColor } from "./artColor";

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
// the player's backdrop: a white cover is dimmed, a dark one is left alone
const white = px([255, 255, 255]);
toneMesh(white);
assert.ok(luma(white) < 130, `white cover still ${luma(white)}`);
const black = px([10, 10, 10]);
toneMesh(black);
assert.ok(Math.abs(black[0] - 10) <= 1);
console.log("artColor ok");
