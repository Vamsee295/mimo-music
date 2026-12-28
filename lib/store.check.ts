// Run: npx tsx lib/store.check.ts
import assert from "node:assert";
import { setGuestGuard, usePlayer, type Track } from "./store";

const t = (id: string): Track => ({ id, title: id, artist: "", artistId: "", album: "", albumId: "", art: "", src: "", duration: 30, explicit: false });
const p = usePlayer.getState;
const ids = () => p().queue.map((x) => x.id).join("");

p().playList([t("a"), t("b"), t("c")], 1);
assert.equal(p().queue[p().index].id, "b");

// Play Next = straight after the current song; Add to Queue = after what you already queued, but before
// the rest of the list (c) — so your songs play in the order you added them
p().playNext(t("x"));
assert.equal(ids(), "abxc");
p().addToQueue(t("y"));
assert.equal(ids(), "abxyc");
p().addToQueue(t("z"));
assert.equal(ids(), "abxyzc");
p().playNext(t("w"));
assert.equal(ids(), "abwxyzc");
assert.equal(p().manual, 4);

const turn = p().turn;
p().next(true);
assert.equal(p().queue[p().index].id, "w");
assert.equal(p().manual, 3);
assert.equal(p().turn, turn + 1, "a new song started");

p().move(6, 0); // c to the front; current stays w, and it isn't restarted
assert.equal(ids(), "cabwxyz");
assert.equal(p().queue[p().index].id, "w");
p().removeAt(0);
assert.equal(p().queue[p().index].id, "w");
assert.equal(p().turn, turn + 1, "moving/removing other songs never restarts the current one");

p().appendMany([t("r1"), t("r2")]); // autoplay picks
p().addToQueue(t("q")); // still lands before autoplay's songs
assert.equal(ids(), "abwxyzqr1r2");
p().move(7, 3); // drag r1 to play next → it's yours now
assert.equal(ids(), "abwr1xyzqr2");
assert.equal(p().manual, 5);
p().removeAt(3);
assert.equal(p().manual, 4);
p().removeAt(p().queue.length - 1); // r2
p().removeAt(p().queue.length - 1); // q
assert.equal(ids(), "abwxyz");

// the same song twice in the queue: the current position is tracked by place, not by lookup
p().playList([t("a"), t("b")], 0);
const dup = t("d");
p().addToQueue(dup);
p().addToQueue(dup);
p().jumpTo(2); // second copy of d… (queue: a d d b)
p().move(0, 3);
assert.equal(p().index, 1);
p().playList([t("a"), t("b"), t("w"), t("x"), t("y"), t("z")], 2);

p().jumpTo(p().queue.length - 1);
p().next(true); // end, repeat off
assert.equal(p().playing, false);

p().cycleRepeat();
assert.equal(p().repeat, "one", "first tap: this song");
p().cycleRepeat();
assert.equal(p().repeat, "all");
p().next(true);
assert.equal(p().index, 0);
p().cycleRepeat();
assert.equal(p().repeat, "off");
p().setRepeat("all");

p().toggleShuffle();
assert.equal(p().queue[0].id, "a"); // current never moves
p().clearUpcoming();
assert.equal(p().queue.length, 1);

console.log("store ok");

p().playList([t("a"), t("b"), t("c")], -1, true); // Shuffle button
assert.equal(p().shuffle, true);
assert.equal(p().queue.length, 3);
p().playList([t("a"), t("b"), t("c")], -1, false); // Play button
assert.equal(ids(), "abc");
assert.equal(p().index, 0);
console.log("shuffle/play buttons ok");

p().playList([t("a"), t("b")], 0);
p().setSleep("track");
p().next(true); // song ended with "end of song" timer → stop, don't advance
assert.equal(p().playing, false);
assert.equal(p().index, 0);
assert.equal(p().sleepAfterTrack, false);
p().setSleep(30);
assert.ok(p().sleepAt! > Date.now() + 29 * 60_000);
p().setSleep(null);
assert.equal(p().sleepAt, null);
console.log("sleep timer ok");

// party guest: picks become requests for the host, your own queue doesn't change; skipping by hand is refused,
// a song ending on its own still moves on
const asked: string[] = [];
let refused = 0;
p().playList([t("g1"), t("g2"), t("g3")], 0);
setGuestGuard({ request: (x) => asked.push(x.id), refuse: () => { refused++; } });
p().playList([t("h1"), t("h2")], 1);
p().addToQueue(t("h3"));
p().playNext(t("h4"));
assert.deepEqual(asked, ["h2", "h3", "h4"]);
assert.equal(ids(), "g1g2g3", "guest's queue untouched");
p().next();
p().prev();
p().jumpTo(2);
assert.equal(p().removeAt(1), false, "guest cannot silently remove from queue");
p().move(1, 2);
p().clearUpcoming();
p().toggleShuffle();
assert.equal(refused, 7);
assert.equal(ids(), "g1g2g3", "guest's queue untouched after remove/move/clear/shuffle");
assert.equal(p().index, 0);
p().next(true);
assert.equal(p().index, 1, "the song ending still moves on");
setGuestGuard(null);
p().playList([t("solo")], 0);
assert.equal(ids(), "solo", "out of the party: picks play again");

// Library order & shuffle behavior:
// 1. Tapping song 14 out of 30 even after shuffle was previously on plays 14..30 in order
const lib30 = Array.from({ length: 30 }, (_, i) => t(`s${i + 1}`));
p().playList(lib30, -1, true); // shuffle on earlier
assert.equal(p().shuffle, true);
p().playList(lib30, 13); // tap 14th song (index 13)
assert.equal(p().shuffle, false, "picking a song turns stale shuffle off");
assert.equal(p().index, 13);
assert.equal(p().queue[13].id, "s14");
assert.equal(p().queue[14].id, "s15");
// 2. Adding to queue plays queued song first, then resumes library order at s15
p().addToQueue(t("q1"));
p().next(true);
assert.equal(p().queue[p().index].id, "q1");
p().next(true);
assert.equal(p().queue[p().index].id, "s15");
// 3. Shuffle from Library shuffles ONLY those 30 library songs
p().playList(lib30, -1, true);
assert.equal(p().shuffle, true);
assert.equal(p().queue.length, 30);
assert.deepEqual(
  p().queue.map((x) => x.id).sort(),
  lib30.map((x) => x.id).sort(),
);
// 4. Loop all on 30/30 wraps back to 1/30
p().setRepeat("all");
p().jumpTo(29);
p().next(true);
assert.equal(p().index, 0);
console.log("library order/shuffle/loop ok");

// 5. Spotify/BitChord tiered priority: Play Next → Next in Queue → Playlist/Shuffle → Autoplay
p().setRepeat("off");
p().playList([t("p1"), t("p2"), t("p3"), t("p4")], 0); // p1 playing, p2 p3 p4 in context
p().addToQueue(t("q1"));
p().addToQueue(t("q2"));
p().playNext(t("n1"));
p().appendMany([t("a1"), t("a2")]);
assert.equal(ids(), "p1n1q1q2p2p3p4a1a2");
assert.equal(p().playNextCount, 1);
assert.equal(p().queuedCount, 2);
assert.equal(p().autoCount, 2);

// Shuffle ON keeps Play Next + Queue pinned at the front and shuffles only playlist/autoplay
p().toggleShuffle();
assert.equal(p().shuffle, true);
assert.deepEqual(
  p().queue.slice(0, 4).map((x) => x.id),
  ["p1", "n1", "q1", "q2"],
  "Play Next and Queue stay pinned at the front during shuffle",
);
// Remove p3 while shuffled, then turn Shuffle OFF → original order restores without p3
const p3Idx = p().queue.findIndex((x) => x.id === "p3");
assert.equal(p().removeAt(p3Idx), true);
p().toggleShuffle();
assert.equal(p().shuffle, false);
assert.equal(ids(), "p1n1q1q2p2p4a1a2", "Shuffle OFF restores unplayed context in original order");

// Left-swipe promoteNext puts a playlist track into Play Next
p().promoteNext(5); // p4 -> Play Next
assert.equal(ids(), "p1p4n1q1q2p2a1a2");
assert.equal(p().playNextCount, 2);

// Targeted clearQueued removes only Next in Queue without touching Play Next, Playlist, or Autoplay
p().clearQueued();
assert.equal(ids(), "p1p4n1p2a1a2");
assert.equal(p().queuedCount, 0);
p().clearPlayNext();
assert.equal(ids(), "p1p2a1a2");
assert.equal(p().playNextCount, 0);
p().clearAutoplay();
assert.equal(ids(), "p1p2");
assert.equal(p().autoCount, 0);
console.log("tiered queue & reversible shuffle ok");
console.log("party guest guard ok");
