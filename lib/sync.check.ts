// Run: npx tsx lib/sync.check.ts
import assert from "node:assert";
import { merge, portable, same, whole, type Portable } from "./sync";
import type { Track } from "./store";

const t = (id: string) => ({ id, title: id, artist: "A", artistId: "", album: "", albumId: "", art: "", src: "", duration: 200, explicit: false }) as Track;
const ids = (l: { id: string }[]) => l.map((x) => x.id).join();
const lib = (o: Partial<Portable> = {}) => whole(o);
const base = lib({
  name: "V", liked: [t("a"), t("b"), t("c")], history: [t("a")], plays: { Ani: 10 }, listening: { "2026-12": { seconds: 100, artists: { Ani: 100 } } },
  playLog: [["a", 100, 200, 9], ["b", 100, 50, 9]], playMeta: { a: t("a"), b: t("b") }, settings: { theme: "dark", country: "in" },
  playlists: [{ id: "p", name: "Drive", created: 1, tracks: [t("a"), t("b")] }],
});
const change = (f: (p: Portable) => void) => { const c = structuredClone(base); f(c); return c; };

// two phones changed different things since they last agreed
const mine = change((p) => { p.liked = [t("m"), t("a"), t("c")]; p.plays.Ani = 13; p.listening["2026-12"] = { seconds: 160, artists: { Ani: 160 } }; p.playLog.push(["a", 101, 200, 8]); p.settings.theme = "editorial"; p.playlists[0].tracks.push(t("m")); });
const theirs = change((p) => { p.liked = [t("x"), t("a"), t("b")]; p.plays.Ani = 12; p.plays.Sid = 1; p.listening["2026-12"] = { seconds: 130, artists: { Ani: 100, Sid: 30 } }; p.playLog.push(["s", 101, 90, 7]); p.playMeta.s = t("s"); p.settings.country = "us"; p.playlists[0].tracks = [t("b"), t("x")]; p.playlists[0].name = "Road"; });
const out = merge(base, mine, theirs);
assert.equal(ids(out.liked), "x,m,a", "b removed here, c removed there, x and m added");
assert.deepEqual(out.plays, { Ani: 15, Sid: 1 }, "10 + 3 here + 2 there");
assert.deepEqual(out.listening["2026-12"], { seconds: 190, artists: { Ani: 160, Sid: 30 } });
assert.deepEqual(out.playLog.map((e) => e[0]).join(), "a,b,s,a");
assert.ok(out.playMeta.s && out.playMeta.a);
assert.deepEqual([out.settings.theme, out.settings.country], ["editorial", "us"]);
assert.equal(out.playlists[0].name + ":" + ids(out.playlists[0].tracks), "Road:b,m,x");

// nothing changed on one side: exactly the other
assert.ok(same(merge(base, base, theirs), { ...theirs }), "only they changed");
assert.ok(same(merge(base, mine, base), { ...mine }), "only I changed");
// merging the result again changes nothing (no drift when a save is retried)
assert.ok(same(merge(out, out, out), out));

// the song playing right now gets longer: still one play
const longer = change((p) => { p.playLog[1] = ["b", 100, 180, 9]; });
assert.deepEqual(merge(base, longer, base).playLog, longer.playLog);
// clearing the history here clears it everywhere, and what was played there since stays
const cleared = change((p) => { p.playLog = []; p.playMeta = {}; p.plays = {}; p.history = []; });
const after = merge(base, cleared, theirs);
assert.equal(after.playLog.map((e) => e[0]).join(), "s");
assert.deepEqual(after.plays, { Ani: 2, Sid: 1 });

// first sign-in on a phone that already has a library: together, but the same plays aren't counted twice
const joined = merge(null, base, base);
assert.deepEqual([joined.plays.Ani, joined.playLog.length, joined.listening["2026-12"].seconds], [10, 2, 100]);
// a new phone gets the account's settings and queue, not the other way round
const fresh = lib({ settings: { theme: "dark", country: "in" } });
const acc = change((p) => { p.settings.theme = "editorial"; p.player = { queue: [t("q")], index: 0, manual: 0, shuffle: false, repeat: "off", pos: { id: "q", t: 42 } }; });
const got = merge(null, fresh, acc);
assert.deepEqual([got.settings.theme, got.player.pos?.t, ids(got.liked), got.name], ["editorial", 42, "a,b,c", "V"]);

// the order songs were played in, and zeros, survive a round trip (both once didn't)
const day = lib({ playLog: [["a", 5, 175], ["b", 5, 118], ["c", 5, 90], ["a", 5, 211], ["b", 6, 10, 0], ["a", 6, 20, 0]], playMeta: { a: t("a"), b: t("b"), c: t("c") }, taste: { songs: { a: { skip: 0, done: 2 }, b: { skip: 1, done: 0 } }, artists: { A: { skip: 0, done: 0 } } } });
assert.deepEqual(merge(null, lib(), day).playLog, day.playLog);
assert.deepEqual(merge(null, day, day).playLog, day.playLog);
assert.deepEqual(merge(day, day, day).playLog, day.playLog);
assert.deepEqual(merge(null, lib(), day).taste, day.taste);
assert.deepEqual(merge(day, day, day).taste, day.taste);
// the same song again on both phones in the same hour: two more plays
const again = (sec: number) => ({ ...structuredClone(day), playLog: [...day.playLog, ["c", 6, sec, 0]] }) as Portable;
assert.equal(merge(day, again(30), again(40)).playLog.filter((e) => e[0] === "c" && e[1] === 6).length, 2);

// a new profile picture reaches the other phone; removing it does too
const pic = change((p) => { p.photo = "data:image/webp;base64,AAAA"; });
assert.equal(merge(base, base, pic).photo, pic.photo);
assert.equal(merge(pic, base, pic).photo, "");
assert.equal(merge(null, lib(), pic).photo, pic.photo);

// keys and tokens never leave the phone; a damaged copy can't break the app
const sent = JSON.stringify(portable({ ...base, settings: { ...base.settings, ytKey: "AIzaSECRET", listenBrainzToken: "LBSECRET", spotifyId: "SPID", spotifySecret: "SPSECRET" } as never }, base.player));
assert.ok(!/SECRET|SPID/.test(sent));
assert.deepEqual(whole({ liked: "x", player: { queue: [], index: 4 }, plays: null }).liked, []);
assert.equal(whole({ player: { queue: [], index: 4 } }).player.index, -1);
assert.equal(ids(merge(base, base, whole({ plays: {} }, base)).liked), "a,b,c", "a part missing online removes nothing here");
console.log("sync ok");
