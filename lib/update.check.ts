// Run: npx tsx lib/update.check.ts — which versions count as newer, and which release files are accepted
import assert from "node:assert";
import { isNewer, readRelease } from "./update";

for (const [a, b] of [["1.1.1", "1.1.0"], ["1.2.0", "1.1.9"], ["1.10.0", "1.9.0"], ["2.0.0", "1.99.99"]]) {
  assert.ok(isNewer(a, b), `${a} > ${b}`);
  assert.ok(!isNewer(b, a), `${b} < ${a}`);
}
assert.ok(!isNewer("1.1.0", "1.1.0"));

const sha256 = "a".repeat(64);
assert.deepEqual(readRelease(JSON.stringify({ version: "1.2.0", sha256, size: 5, notes: ["New", 3, ""] })), { version: "1.2.0", sha256, size: 5, notes: ["New"] });
for (const bad of ["", "<html>", "null", "{}", JSON.stringify({ version: "1.2", sha256 }), JSON.stringify({ version: "../1.2.0", sha256 }), JSON.stringify({ version: "1.2.0", sha256: "x" })]) assert.equal(readRelease(bad), null, bad);
console.log("update ok");
