// Run: npx tsx lib/party.check.ts — Listen Together timing maths
import assert from "node:assert";
import { codeOf, listener, newHost, sameHost, sign } from "./hostKey";
import { partyRules, cleanCode, cleanState, cleanTrack, expectedPos, msUntilStart, needsSeek, pickOffset, sample, type HostState } from "./party";

const s = (pos: number, playing: boolean, at: number): HostState => ({ track: null, videoId: null, pos, playing, at, upNext: [] });

// position moves on with time while playing; frozen while paused
assert.equal(expectedPos(s(10, true, 1000), 4000, 0), 13);
assert.equal(expectedPos(s(10, false, 1000), 4000, 0), 10);
// my clock 2 s behind the host (offset +2000): the host's 1000 is my -1000, so 5 s have passed by my 4000
assert.equal(expectedPos(s(10, true, 1000), 4000, 2000), 15);
assert.equal(expectedPos(s(10, true, 5000), 4000, 0), 10, "a state from the 'future' (clock noise) never goes backwards");
assert.equal(msUntilStart(s(10, true, 5000), 4000, 0), 1000);
assert.equal(msUntilStart(s(10, false, 5000), 4000, 0), 0);

// small drift is left alone, real drift jumps
assert.equal(needsSeek(20.4, 20), false);
assert.equal(needsSeek(18.5, 20), true);
assert.equal(needsSeek(22, 20), true);

// clock offset: one ping — host stamped 10 050 while my clock went 1 000 → 1 100 (rtt 100) → host is 9 000 ahead
assert.deepEqual(sample(1000, 10_050, 1100), { rtt: 100, offset: 9000 });
// the fastest round trip wins (slow ones have more queueing error)
assert.equal(pickOffset([{ rtt: 400, offset: 9300 }, { rtt: 90, offset: 9010 }, { rtt: 250, offset: 8800 }]), 9010);
assert.equal(pickOffset([]), 0);

// typed codes are cleaned up
assert.equal(cleanCode(" ab-c 12x9 "), "ABC12X");
// the host's entry carries the rules; without a host (or an older app) the defaults hold
assert.deepEqual(partyRules([{ id: "1", name: "H", host: true, max: 4, open: true }, { id: "2", name: "G", host: false, max: 9 }]), { max: 4, open: true });
assert.deepEqual(partyRules([{ id: "1", name: "H", host: true }]), { max: 10, open: false });

// what others send is only ever a song, or nothing
const song = { id: "1", title: "T", artist: "A", artistId: "", album: "", albumId: "", art: "https://x/y.jpg", src: "https://evil/x.mp3", duration: 100, explicit: false, extra: "<b>" };
assert.deepEqual(Object.keys(cleanTrack(song)!).includes("extra"), false);
assert.equal(cleanTrack(song)!.src, "");
assert.equal(cleanTrack({ ...song, art: "javascript:alert(1)" })!.art, "");
assert.equal(cleanTrack({ title: "no id" }), null);
assert.equal(cleanState({ track: song, videoId: "../../evil", pos: 1, at: 1, playing: true, upNext: "x" })!.videoId, null);
assert.equal(cleanState({ pos: "1" }), null);
assert.equal(cleanState({ pos: 1, at: 1, seq: 7 })?.seq, 7);
assert.equal(cleanState({ pos: 1, at: 1, seq: -3 })?.seq, undefined);

// only the phone that made the party can speak as its host
(async () => {
  const { key, saved } = await newHost();
  assert.match(key.code, /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(await codeOf(key.pub), key.code);
  const hear = await listener(key.code, key.pub);
  const said = await sign(key, "state", 5, { pos: 1 });
  assert.deepEqual(await hear("state", said), { pos: 1 });
  assert.equal(await hear("state", said), null, "the same message again");
  assert.equal(await hear("state", await sign(key, "state", 4, {})), null, "an older one");
  assert.equal(await hear("ended", await sign(key, "state", 9, {})), null, "passed off as something else");
  assert.equal(await hear("ended", {}), null, "not signed");
  assert.equal(await hear("state", { ...said, m: said.m.replace('"pos":1', '"pos":9') }), null, "changed on the way");
  const fake = (await newHost()).key;
  assert.equal(await hear("ended", await sign({ ...fake, code: key.code }, "ended", 99, {})), null, "someone else's key");
  assert.notEqual(await codeOf(fake.pub), key.code, "and that key doesn't match the code");
  const back = await sameHost(JSON.parse(JSON.stringify(saved))); // after a reload
  assert.deepEqual([back.code, back.pub], [key.code, key.pub]);
  assert.deepEqual(await hear("state", await sign(back, "state", 10, { pos: 2 })), { pos: 2 });
  console.log("party ok");
})();
