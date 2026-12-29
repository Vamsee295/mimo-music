// Run: npx tsx lib/fuzzySearch.check.ts
import assert from "node:assert/strict";
import { expandPhoneticQueries, phonetic, rankByQuery, scoreMatch, similarity } from "./fuzzySearch";

assert.equal(phonetic("Alaakaa Loova"), phonetic("alaka lova"));
assert.equal(phonetic("Kalaavathi"), phonetic("kalavati"));
assert.equal(phonetic("Radhimaa"), phonetic("radhima"));
assert.equal(phonetic("Kurchi Madathapetti"), phonetic("kurchi madatapeti"));
assert.ok(similarity("believer", "beliver") > 0.8);

// Original studio song outranks Unplugged / Instrumental / Cover for phonetic spellings
const alakaList = [
  { title: "Alaakaa Loova Unplugged (From \"O.M: Operation Mole\")", artist: "Sai Abhyankkar" },
  { title: "Alaakaa Loova (From \"O.M: Operation Mole\") [Tamil]", artist: "Sai Abhyankkar & Rokesh" },
];
assert.equal(rankByQuery("alaka lova", alakaList, (x) => x)[0].title, alakaList[1].title);

// Popular hit with phonetic spelling ("Kalaavathi") keeps catalog #1 rank over obscure exact-ASCII homonym ("KALAVATI")
const kalaList = [
  { title: "Kalaavathi (From \"Sarkaru Vaari Paata\")", artist: "Sid Sriram & S.S. Thaman" },
  { title: "KALAVATI", artist: "Siddharth Behl & Giyu" },
];
assert.equal(rankByQuery("kalavati", kalaList, (x) => x)[0].title, kalaList[0].title);

// Explicit variant query still matches the variant cleanly
assert.ok(scoreMatch("alaka lova unplugged", alakaList[0].title, alakaList[0].artist) > 75);

// Completely unrelated song scores very low so catalog fallback triggers
assert.ok(scoreMatch("radhima", "Naina Da Kya Kasoor", "Amit Trivedi") < 30);
assert.ok(scoreMatch("radhima", "Radhimaa (feat. Sai Smriti) [From \"Think Indie\"]", "Sai Abhyankkar") >= 90);

// Phonetic query expansion produces "radhimaa" for "radhima"
assert.ok(expandPhoneticQueries("radhima").includes("radhimaa"));

console.log("fuzzySearch ok");
