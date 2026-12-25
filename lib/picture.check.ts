// Run: npx tsx lib/picture.check.ts
import assert from "node:assert";
import { isPicture, keepInside, maxZoom, moveView, sideOf, startView } from "./picture";

assert.deepEqual(startView(1000, 600), { x: 500, y: 300, zoom: 1 });
assert.deepEqual(startView(600, 1000), { x: 300, y: 440, zoom: 1 }, "a portrait keeps more of the top");
assert.equal(maxZoom(100, 100), 1, "a tiny picture can't be zoomed");
assert.equal(maxZoom(4000, 3000), 8);

// dragging moves the photo with the finger, and stops at its edges
const s = startView(1000, 600);
assert.equal(moveView(s, 1000, 600, 0.1, 0).x, 440, "photo to the right = the frame sees more of its left");
assert.equal(moveView(s, 1000, 600, 9, 9).x, 300);
assert.equal(moveView(s, 1000, 600, -9, 0).x, 700);
assert.equal(moveView(s, 1000, 600, 0, 0.5).y, 300, "no room up or down");

// pinching keeps the spot between the fingers where it is
const z = moveView(s, 1000, 600, 0, 0, 2, 0.25, -0.25);
assert.equal(z.zoom, 2);
assert.equal(z.x + 0.25 * sideOf(z, 1000, 600), s.x + 0.25 * sideOf(s, 1000, 600));
assert.equal(z.y - 0.25 * sideOf(z, 1000, 600), s.y - 0.25 * sideOf(s, 1000, 600));
assert.deepEqual(keepInside({ x: 0, y: 0, zoom: 0.2 }, 1000, 600), { x: 300, y: 300, zoom: 1 });

assert.ok(isPicture("data:image/webp;base64,AAAA"));
for (const bad of ["https://x/y.jpg", "javascript:alert(1)", "data:image/svg+xml;base64,AAAA", 'data:image/webp;base64,"onerror=', "", null]) assert.ok(!isPicture(bad), String(bad));
console.log("picture ok");
