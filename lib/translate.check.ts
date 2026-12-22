// Run: npx tsx lib/translate.check.ts
import assert from "node:assert";
import { pieces, readAnswer } from "./translate";

assert.deepEqual(pieces(["a", "", "b", "  ", "c"]), [[0, 2, 4]], "breaks aren't sent, places are kept");
assert.deepEqual(pieces(["aaaa", "bbbb", "cc"], 9), [[0, 1], [2]]);
assert.deepEqual(pieces(["x".repeat(50), "y"], 9), [[0], [1]], "one long line still goes");
assert.deepEqual(pieces([]), []);
assert.deepEqual(readAnswer([[["saw you\n", "x"], ["love", "y"]], null, "ta"]), { text: "saw you\nlove", from: "ta" });
assert.deepEqual(readAnswer([null, null, "en"]), { text: "", from: "en" });
console.log("translate ok");
