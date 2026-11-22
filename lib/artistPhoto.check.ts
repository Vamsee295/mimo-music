// npx tsx lib/artistPhoto.check.ts
import assert from "node:assert/strict";
import { pickDeezer } from "./artistPhoto";

const dz = (name: string, fans: number, id = "abc") => ({
  name,
  nb_fan: fans,
  picture_big: `https://cdn/images/artist/${id}/500x500.jpg`,
  picture_xl: `https://cdn/images/artist/${id}/1000x1000.jpg`,
});

// the real one has the most fans; same-named duplicates without a photo are skipped
assert.deepEqual(pickDeezer("Anirudh Ravichander", [dz("Anirudh Ravichander", 0, ""), dz("Anirudh Ravichander", 53922, "real"), dz("Anirudh Ravichander", 12, "dup")]), {
  small: "https://cdn/images/artist/real/500x500.jpg",
  large: "https://cdn/images/artist/real/1000x1000.jpg",
});
// case, spaces and dots don't matter; a different name never matches
assert.equal(pickDeezer("A.R. Rahman", [dz("A R Rahman", 5)])?.small, "https://cdn/images/artist/abc/500x500.jpg");
assert.equal(pickDeezer("Anirudh", [dz("Anirudh Ravichander", 99)]), null);
// no photo at all → null (the app falls back to Wikipedia, then the monogram)
assert.equal(pickDeezer("Someone", [dz("Someone", 3, "")]), null);
assert.equal(pickDeezer("Someone", []), null);
console.log("artistPhoto ok");
