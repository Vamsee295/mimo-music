// Run: npx tsx lib/picture.check.ts
import assert from "node:assert";
import { isPicture, middle } from "./picture";

assert.deepEqual(middle(400, 400), { x: 0, y: 0, side: 400 });
assert.deepEqual(middle(1000, 600), { x: 200, y: 0, side: 600 });
assert.deepEqual(middle(600, 1000), { x: 0, y: 140, side: 600 }, "a portrait keeps more of the top");
assert.ok(isPicture("data:image/webp;base64,AAAA"));
for (const bad of ["https://x/y.jpg", "javascript:alert(1)", "data:image/svg+xml;base64,AAAA", 'data:image/webp;base64,"onerror=', "", null]) assert.ok(!isPicture(bad), String(bad));
console.log("picture ok");
