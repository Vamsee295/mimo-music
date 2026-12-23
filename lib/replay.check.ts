// Run: npx tsx lib/replay.check.ts
import assert from "node:assert";
import { clock, dayDate, dayOf, heardIn, hm, listened, monthRows, listenedMinutes, rangeStart, replay, type PlayLog } from "./replay";
import type { Track } from "./store";

const t = (id: string, artist: string): Track => ({ id, title: `Song ${id}`, artist, artistId: "a", album: "", albumId: "", art: "", src: "", duration: 200, explicit: false });
const meta = { a: t("a", "Anirudh & Someone"), b: t("b", "Anirudh"), c: t("c", "Sai") };
const log: PlayLog = [["a", 10, 120], ["b", 10], ["c", 12, 60], ["a", 19, 180], ["c", 20], ["a", 20, 60], ["gone", 20, 999]];

const all = replay(log, meta, 0);
assert.equal(all.plays, 6, "songs with no saved details are skipped");
assert.deepEqual(all.songs.map((s) => [s.track.id, s.n, s.minutes]), [["a", 3, 6], ["c", 2, 1], ["b", 1, 0]]);
assert.deepEqual(all.artists, [{ name: "Anirudh", n: 4, minutes: 6 }, { name: "Sai", n: 2, minutes: 1 }], "main artist only, featured names dropped");
assert.equal(all.minutes, 7, "entries without seconds (older plays) add no minutes");

assert.deepEqual(all.days, [[20, 2], [10, 2], [19, 1], [12, 1]], "biggest day first; a tie goes to the later day");
assert.equal(dayOf(dayDate(20444).getTime() + 3_600_000), 20444, "a day number turns back into the same day");

const week = replay(log, meta, 19);
assert.equal(week.plays, 3);
assert.deepEqual(week.songs.map((s) => [s.track.id, s.n]), [["a", 2], ["c", 1]], "only plays inside the period count");

assert.deepEqual(replay([["b", 1], ["c", 2]], meta, 0).songs.map((s) => s.track.id), ["c", "b"], "a tie goes to the more recent play");
assert.equal(replay([], meta, 0).plays, 0);

const timed = replay([["a", 10, 60, 21], ["b", 10, 60, 21], ["c", 11, 60, 8], ["a", 12, 60]], meta, 0);
assert.deepEqual([timed.hours[21], timed.hours[8], timed.hours.reduce((x, y) => x + y)], [2, 1, 3], "plays without an hour aren't guessed");
assert.deepEqual([0, 9, 12, 21].map(clock), ["12 AM", "9 AM", "12 PM", "9 PM"]);

const film = { ...meta, a: { ...meta.a, albumId: "9", album: "Remo", genre: "Tamil" }, b: { ...meta.b, albumId: "9", album: "Remo", genre: "Tamil" }, c: { ...meta.c, albumId: "8", album: "X - Single", genre: "Telugu" } };
assert.deepEqual(replay(log, film, 0).albums.map((x) => [x.track.album, x.n]), [["Remo", 4]], "singles aren't albums");
assert.deepEqual(replay(log, film, 0).genres, [{ name: "Tamil", n: 4 }, { name: "Telugu", n: 2 }]);
// calendar periods (Account's month = Replay's "This month")
const sun = new Date(2026, 10, 22, 14, 0); // Sunday 22 Nov 2026
assert.equal(rangeStart("week", sun), dayOf(new Date(2026, 10, 16).getTime()), "week starts Monday 16 Nov");
assert.equal(rangeStart("week", new Date(2026, 10, 16, 9)), dayOf(new Date(2026, 10, 16).getTime()), "on a Monday: that same day");
assert.equal(rangeStart("month", sun), dayOf(new Date(2026, 10, 1).getTime()));
assert.equal(rangeStart("year", sun), dayOf(new Date(2026, 0, 1).getTime()));
assert.equal(rangeStart("all", sun), 0);

const h = (seconds: number, artist = "Anirudh") => ({ seconds, artists: { [artist]: seconds } });
const listening = { "2025-12": h(600), "2026-10": h(1200, "Sai"), "2026-11": h(25814) };
const monday = rangeStart("week", sun);
const listenDays = { [monday - 1]: h(500), [monday]: h(90), [monday + 6]: h(60, "Sai") };
assert.equal(heardIn(listening, {}, "month", sun).seconds, 25814, "same number Account shows for November");
assert.deepEqual(heardIn(listening, {}, "year", sun), { seconds: 27014, artists: { Sai: 1200, Anirudh: 25814 } });
assert.equal(heardIn(listening, {}, "all", sun).seconds, 27614);
assert.equal(heardIn(listening, listenDays, "week", sun).seconds, 150, "last Sunday isn't this week");
assert.equal(heardIn({}, {}, "month", sun).seconds, 0);
// one calculation for every screen: time counts skips too, for the total and for each artist
const lib = { playLog: [["a", monday, 60, 9], ["c", monday + 6, 60, 9]] as PlayLog, playMeta: meta, listening: { "2026-11": { seconds: 330, artists: { Anirudh: 270, Sai: 60 } } }, listenDays };
assert.equal(listened(lib, "month", sun).minutes, 5);
assert.deepEqual(listened(lib, "month", sun).artists.map((x) => [x.name, x.n, x.minutes]), [["Sai", 1, 1], ["Anirudh", 1, 4]]);
assert.equal(listened(lib, "week", sun).minutes, 2);
assert.equal(listenedMinutes({ minutes: 7 }, 600), 10);
assert.equal(listenedMinutes({ minutes: 7 }, 0), 7);
assert.equal(hm(45), "45 min");
assert.equal(hm(448), "7h 28m");
assert.equal(hm(120), "2h");
// month by month: from the first play (16 Nov) to a December that isn't over
const nov16 = dayOf(new Date(2026, 10, 16).getTime());
const dec2 = dayOf(new Date(2026, 11, 2).getTime());
const two = { playLog: [["a", nov16, 60], ["a", nov16, 60], ["c", dec2, 60]] as PlayLog, playMeta: meta, listening: { "2026-11": h(9000), "2026-12": h(1200, "Sai") }, listenDays: {} };
const rows = monthRows(two, new Date(2026, 11, 10, 12));
assert.deepEqual(rows.map((r) => [r.ym, r.minutes, r.perDay, r.plays, r.topArtist]), [["2026-11", 150, 10, 2, "Anirudh"], ["2026-12", 20, 2, 1, "Sai"]], "150 min over 15 days, 20 min over 10 days");
assert.equal(monthRows(two, new Date(2027, 1, 1)).length, 4, "months without music are there too");
assert.deepEqual(monthRows({ playLog: [], playMeta: {}, listening: {}, listenDays: {} }), []);
assert.equal(listened(two, "month", new Date(2026, 10, 20)).plays, 2, "an earlier month stops at its end");
console.log("replay ok");
