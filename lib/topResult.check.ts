// npx tsx lib/topResult.check.ts
import assert from "node:assert/strict";
import { pickTop } from "./topResult";
import type { Track } from "./store";

const song = (id: string, title: string) => ({ id, title, artist: "X", artistId: "1", album: "A", albumId: "9", art: "", src: "", duration: 200, explicit: false }) as Track;
const artists = [
  { id: "a1", name: "Anirudh Ravichander", genre: "Tamil" },
  { id: "a2", name: "Arijit Singh", genre: "Hindi" },
  { id: "a3", name: "Anirudh", genre: "Pop" }, // a lesser artist with exactly the typed name, further down
];
const albums = [{ id: "al1", title: "Jailer 2", artist: "Anirudh Ravichander", art: "" }] as never[];
const songs = [song("s1", "Hukum"), song("s2", "Unfinished Business (From \"Jailer 2\")"), song("s3", "Kaavaalaa")];
const r = { songs, artists, albums };

assert.deepEqual(pickTop("anirudh", r), { kind: "artist", artist: artists[0] }); // typing an artist's name
assert.deepEqual(pickTop("Arijit Singh", r), { kind: "artist", artist: artists[1] });
assert.equal(pickTop("an", r)?.kind, "song"); // too short to guess an artist
assert.deepEqual(pickTop("kaavaalaa", r), { kind: "song", track: songs[2] }); // exact song title beats the first song
assert.equal(pickTop("JAILER 2", r)?.kind, "album");
assert.deepEqual(pickTop("hukum jailer song", r), { kind: "song", track: songs[0] }); // fallback: first song
assert.equal(pickTop("beautiful love allu arjun", r), null); // nothing found has a word of it: no wrong card
// real case: the original comes first, a cover has the exact spelling
const butta = [song("orig", 'Buttabomma (From "Ala Vaikunthapurramuloo")'), song("cover", "Butta Bomma")];
assert.deepEqual(pickTop("butta bomma", { songs: butta, artists: [], albums: [] }), { kind: "song", track: butta[0] });
assert.equal(pickTop("   ", r), null);
assert.equal(pickTop("x", { songs: [], artists: [], albums: [] }), null);
const inkem = [song("orig", "Inkem Inkem Inkem Kaavaale"), song("choir", "Inkem Inkem")];
assert.deepEqual(pickTop("inkem inkem", { songs: inkem, artists: [], albums: [] }), { kind: "song", track: inkem[0] }, "the start of the name is enough");
const sri = [{ ...song("hi", "Srivalli"), album: "Pushpa (Hindi)", genre: "Bollywood" }, { ...song("te", "Srivalli"), album: "Pushpa - The Rise", genre: "Telugu" }, { ...song("x", "Srivalli"), album: "Other", genre: "Tamil" }];
const only = { songs: sri, artists: [], albums: [] };
assert.deepEqual(pickTop("srivalli", only, ["Tamil", "Telugu"]), { kind: "song", track: sri[1] }, "same film, your language");
assert.deepEqual(pickTop("srivalli", only), { kind: "song", track: sri[0] });
const kala = [song("hit", 'Kalaavathi (From "Sarkaru Vaari Paata")'), song("indie", "KALAVATI")];
assert.deepEqual(pickTop("kalavati", { songs: kala, artists: [], albums: [] }), { kind: "song", track: kala[0] }, "ranked phonetic hit beats obscure homonym");
console.log("topResult ok");
