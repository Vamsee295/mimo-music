// Run: npx tsx lib/deezer.check.ts
import assert from "node:assert";
import { dzTrack, pickPlaylists } from "./deezer";

const p = (id: number, title: string, nb_tracks: number | undefined, name: string, pic = true) => ({ id, title, nb_tracks, user: { name }, picture_big: pic ? "https://cdn/images/playlist/x/500x500-000000-80-0-0.jpg" : undefined });
const got = pickPlaylists([
  p(1, "Workout", 40, "someone"),
  p(2, "Tiny", 2, "someone"),
  p(3, "workout ", 50, "Rudy - Deezer Moods Editor"),
  p(4, "100% Anirudh", undefined, "Deezer Artist Editor"),
  p(5, "No picture", 90, "someone", false),
  p(6, "Fake", 3, "krdeezer01"),
]);
assert.deepEqual(got.map((x) => x.id), ["3", "4"], "editors first, one per title, no tiny or picture-less ones");
assert.ok(got[0].art.includes("/600x600-"));
const t = dzTrack({ id: 9, title: "Hukum", duration: 206, md5_image: "abc", artist: { name: "Anirudh" }, album: { title: "Jailer" } });
assert.equal(t.id, "dz:9");
assert.equal(t.artistId, "", "no artist page in Apple's catalogue");
assert.ok(t.art.replace("600x600", "100x100").endsWith("abc/100x100-000000-80-0-0.jpg"));
console.log("deezer ok");
