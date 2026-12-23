// Run: npx tsx lib/twin.check.ts
import assert from "node:assert";
import type { Track } from "./store";
import { pickTwin } from "./twin";
const t = (id: string, title: string, duration: number): Track => ({ id, title, artist: "A", artistId: "1", album: "", albumId: "", art: "", src: "", duration, explicit: false });
const yt = t("yt:x", "Beautiful Love", 272);
assert.equal(pickTwin(yt, [t("1", "Love Me", 270), t("2", "Beautiful Love (Free Fire)", 180), t("3", 'Beautiful Love (From "Naa Peru Surya")', 285)])?.id, "3", "same name, closest in length");
assert.equal(pickTwin(yt, [t("2", "Beautiful Love", 180)])?.id, "2", "better than nothing");
assert.equal(pickTwin(yt, [t("1", "Beautiful", 272)]), null, "a different song");
console.log("twin ok");
