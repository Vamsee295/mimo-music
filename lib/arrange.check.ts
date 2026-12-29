// Run: npx tsx lib/arrange.check.ts
import assert from "node:assert";
import { arrange, reorderList } from "./arrange";
import type { Track } from "./store";

const t = (title: string, duration: number, artist = "Anirudh"): Track => ({ id: title, title, artist, artistId: "", album: "Jailer", albumId: "", art: "", src: "", duration, explicit: false });
const list = [t("Part 10", 200), t("hukum", 100), t("Part 2", 300, "Sai")];
const ids = (...a: Parameters<typeof arrange>) => arrange(...a).map((x) => x.i);

assert.deepEqual(ids(list, "default"), [0, 1, 2]);
assert.deepEqual(ids(list, "az"), [1, 2, 0], "capitals don't matter and Part 2 comes before Part 10");
assert.deepEqual(ids(list, "za"), [0, 2, 1]);
assert.deepEqual(ids(list, "short"), [1, 0, 2]);
assert.deepEqual(ids(list, "long"), [2, 0, 1]);
assert.deepEqual(ids(list, "az", " PART sai "), [2], "every word must match, in the title or artist; the original place is kept");
assert.deepEqual(ids(list, "default", "zzz"), []);
assert.deepEqual(ids(list, "default", "jailer"), [], "the album's own name does not match everything in it");
assert.deepEqual(list.map((x) => x.id), ["Part 10", "hukum", "Part 2"], "the list itself is untouched");

assert.deepEqual(reorderList(["a", "b", "c", "d"], 0, 2), ["b", "c", "a", "d"], "drag down");
assert.deepEqual(reorderList(["a", "b", "c", "d"], 3, 1), ["a", "d", "b", "c"], "drag up");
assert.deepEqual(reorderList(["a", "b", "c"], 1, 1), ["a", "b", "c"], "same slot");
assert.deepEqual(reorderList(["a", "b"], 0, 5), ["a", "b"], "out of range is ignored");
console.log("arrange ok");
