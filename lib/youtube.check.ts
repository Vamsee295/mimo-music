// Run: npx tsx lib/youtube.check.ts
import assert from "node:assert";
import { cleanKey, explain, isoSeconds, looksLikeKey, pickBest } from "./youtube";

assert.equal(isoSeconds("PT4M24S"), 264);
assert.equal(isoSeconds("PT1H2M3S"), 3723);
assert.equal(isoSeconds("PT45S"), 45);

const album = 264; // Netru Ponavai 4:24
const pick = pickBest(
  [
    { id: "film", title: "Netru Ponavai Video Song | Jailer 2", channel: "Sun TV", seconds: 301 },
    { id: "teaser", title: "Netru Ponavai Promo", channel: "Sun Pictures", seconds: 40 },
    { id: "topic", title: "Netru Ponavai", channel: "Anirudh Ravichander - Topic", seconds: 264 },
    { id: "lyric", title: "Netru Ponavai Lyric Video", channel: "Sony Music South", seconds: 266 },
  ],
  album,
);
assert.equal(pick?.id, "topic"); // official audio with the album's exact length wins

// no Topic upload: the lyric video with matching length beats the longer film edit
assert.equal(
  pickBest(
    [
      { id: "film", title: "X Full Video Song", channel: "Label", seconds: 320 },
      { id: "lyric", title: "X Lyric Video", channel: "Label", seconds: 265 },
    ],
    album,
  )?.id,
  "lyric",
);
console.log("youtube pick ok");

// real case (Maari): album 195.7s. Film video 188s vs lyric video 199s → the lyric (album audio) must win
assert.equal(
  pickBest(
    [
      { id: "film", title: "Maari - Don’u Don’u Don’u Video | Dhanush, Kajal | Anirudh |", channel: "SonyMusicSouthVEVO", seconds: 188, views: 200_000_000 },
      { id: "lyric", title: "Maari - Don’u Don’u Don’u Lyric | Dhanush, Kajal | Anirudh", channel: "SonyMusicSouthVEVO", seconds: 199, views: 5_000_000 },
      { id: "8k", title: "Don’u Don’u Don’u 8K/4K Video Song | Maari", channel: "Sony Music South", seconds: 186 },
      { id: "cover", title: "Don’U Don’U Don’U - Dance Cover by someone", channel: "Sony Music South", seconds: 219 },
    ],
    195.7,
  )?.id,
  "lyric",
);
// high-view film video song with dialogue length NEVER beats lower-view studio / Official Audio upload
assert.equal(
  pickBest(
    [
      { id: "vid", title: "Kalaavathi Full Video Song | Sarkaru Vaari Paata", channel: "Mythri Movie Makers", seconds: 254, views: 400_000_000 },
      { id: "studio", title: "Kalaavathi (From \"Sarkaru Vaari Paata\")", channel: "Sid Sriram", description: "Provided to YouTube by Saregama India Ltd", seconds: 243, views: 50_000 },
    ],
    243,
  )?.id,
  "studio",
);
console.log("maari case ok");

// Google errors → fix steps (real shapes from the API)
assert.match(explain({ message: "Requests from referer https://mimo-music.vercel.app/ are blocked.", details: [{ reason: "API_KEY_HTTP_REFERRER_BLOCKED" }] }, 403), /Website restrictions/);
assert.match(explain({ message: "API key not valid.", errors: [{ reason: "badRequest" }], details: [{ reason: "API_KEY_INVALID" }] }, 400), /isn't valid/);
assert.match(explain({ details: [{ reason: "API_KEY_SERVICE_BLOCKED" }] }, 403), /API restrictions/);
assert.match(explain({ errors: [{ reason: "quotaExceeded" }] }, 403), /quota/);
console.log("key errors ok");

// pasted keys get cleaned; wrong pastes are spotted before calling Google
const K = "AIza" + "B".repeat(35);
assert.equal(cleanKey(` ${K}
`), K);
assert.equal(cleanKey(`"${K}"`), K);
assert.equal(cleanKey(String.fromCharCode(0x200b) + K + String.fromCharCode(0xfeff)), K);
assert.equal(cleanKey(`API key: ${K}`), K);
assert.ok(looksLikeKey(K));
assert.ok(!looksLikeKey(K.slice(0, 30)));
assert.ok(!looksLikeKey("123-abc.apps.googleusercontent.com"));
console.log("key cleaning ok");

// ── is it really THIS song? (the banner said one song, another played) ──────────────────────────────────────
import { choose, lengthClose, lengthOff, titleMatch } from "./youtube";
const song = { title: "Gaali Vaaluga (From \"Agnyaathavaasi\")", duration: 207 };
const cand = (id: string, title: string, seconds: number, channel = "Label") => ({ id, title, channel, seconds });

assert.equal(titleMatch("Gaali Vaaluga (From \"Agnyaathavaasi\")", "Gaali Vaaluga Video Song | Agnyaathavaasi"), 1, "'From …' is ignored, words are matched");
assert.ok(titleMatch("Gaali Vaaluga", "Totally Different Song") < 0.6);
assert.equal(titleMatch("Don'u Don'u Don'u (The Don's Romance)", "Don'u Don'u Don'u Lyric Video"), 1, "subtitles in brackets are ignored");
assert.equal(titleMatch("Hukum - Single", "Anirudh - Hukum (Official Audio)"), 1, "'Artist - Song' forms match");
assert.equal(titleMatch("", "anything"), 1, "no words to judge by (other script): don't reject");
assert.ok(lengthClose(209, 207) && lengthClose(222, 207) && !lengthClose(261, 207), "≤ 15 s or 8%");
assert.ok(lengthOff(261, 207) && !lengthOff(210, 207) && !lengthOff(0, 207), "unknown length is never 'off'");

// the album audio wins over the film video (+54 s) even though both match the title
assert.equal(choose(song, [cand("film", "Gaali Vaaluga Video Song | Agnyaathavaasi", 261), cand("audio", "Gaali Vaaluga", 208, "Anirudh Ravichander - Topic")])?.id, "audio");
// a different song with a similar title but the right length is NOT accepted
assert.equal(choose(song, [cand("other", "Gaali Kodhi Mashup", 207)]), null, "same length, wrong title → not this song");
// a jukebox / medley (way longer) is not accepted either
assert.equal(choose(song, [cand("juke", "Agnyaathavaasi All Songs Jukebox", 1900)]), null);
// only another cut exists (same title, +54 s): better than silence
assert.equal(choose(song, [cand("film", "Gaali Vaaluga Video Song", 261)])?.id, "film");
// the cut is more than 50% off: that's a different thing
assert.equal(choose(song, [cand("long", "Gaali Vaaluga Full Movie Scene", 400)]), null);
// nothing found
assert.equal(choose(song, []), null);
console.log("match checks ok");

// ── the right RECORDING (real wrong picks found on a phone, December 2026) ─────────────────────────────────
import { findVideo, fits, forgetVideo } from "./youtube";
const vikram = { title: "Vikram (Title Track)", artist: "Anirudh Ravichander", album: "Vikram (Original Motion Picture Soundtrack)", genre: "Tamil", duration: 219 };
const topic = "Anirudh Ravichander - Topic";
assert.equal(fits(vikram, cand("hi", "Vikram Title Track (Hindi)", 219, topic)), false, "another language's version");
assert.equal(fits(vikram, cand("pp", 'Pathala Pathala (From "Vikram")', 212, topic)), false, "another song of the same film");
assert.equal(fits(vikram, cand("ok", "VIKRAM Title Track Lyric | Kamal Haasan | Anirudh", 218, "Sony Music South")), true);
const senji = { title: "Senjitaley", artist: "Anirudh Ravichander", album: "Remo", genre: "Tamil", duration: 251 };
for (const bad of ["Senjitaley - BASS BOOSTED AUDIO | Remo | Anirudh", "Senjitaley 8D AUDIO | Anirudh", "Senjitaley (Slowed + Reverb) Anirudh", "Senjitaley Live Performance Anirudh"])
  assert.equal(fits(senji, cand("x", bad, 251)), false, bad);
assert.equal(fits({ ...senji, title: "Senjitaley (Lofi Flip)" }, cand("x", "Senjitaley Lofi Flip | Anirudh", 251)), true, "a remix is right when the song IS the remix");
assert.equal(fits(senji, cand("x", "Senjitaley", 251, "Some Other Singer")), false, "nothing names the artist or the film");
assert.equal(fits({ title: "Radhimaa", artist: "Sai Abhyankkar", duration: 260 }, cand("x", "@SaiAbhyankkar - Radhimaa Music Video", 262)), true, "artist written as one word");
assert.equal(titleMatch("Poo Vaasam", "Poovaasam"), 1, "spacing differs");

// a match saved by the old rules is looked at once: right → kept for 1 unit, wrong → replaced, search down → still plays
const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const videosDb: Record<string, [string, string, string]> = { hindi: ["Vikram Title Track (Hindi)", topic, "PT3M39S"], tamil: ["Vikram Title Track Lyric | Anirudh", "Sony Music South", "PT3M38S"] };
let calls: string[] = [];
let searchDown = false;
globalThis.fetch = (async (u: string) => {
  const url = new URL(u);
  const search = url.pathname.endsWith("/search");
  calls.push(search ? "search" : "videos");
  if (search && searchDown) return new Response(JSON.stringify({ error: { errors: [{ reason: "quotaExceeded" }] } }), { status: 403 });
  const items = search ? Object.keys(videosDb).map((videoId) => ({ id: { videoId } })) : url.searchParams.get("id")!.split(",").map((id) => ({ id, snippet: { title: videosDb[id][0], channelTitle: videosDb[id][1] }, contentDetails: { duration: videosDb[id][2] } }));
  return new Response(JSON.stringify({ items }));
}) as typeof fetch;
const full = { ...vikram, id: "v1", artistId: "", albumId: "", art: "", src: "", explicit: false };
void (async () => {
  store.set("yt-ids-v4", JSON.stringify({ v1: "hindi", v2: "tamil" }));
  searchDown = true;
  assert.equal(await findVideo(full, "k"), "hindi", "no quota left: plays as before");
  searchDown = false;
  assert.equal(await findVideo(full, "k"), "tamil", "the wrong version is replaced");
  calls = [];
  assert.equal(await findVideo(full, "k"), "tamil");
  assert.deepEqual(calls, [], "and then it's settled");
  assert.equal(await findVideo({ ...full, id: "v2" }, "k"), "tamil");
  assert.deepEqual(calls, ["videos"], "a right match costs one cheap look, no search");
  forgetVideo("v2");
  assert.equal(JSON.parse(store.get("yt-ids-v4")!).v2, undefined, "forgetVideo clears bad pick instead of poisoning with null");
  assert.equal(await findVideo({ ...full, id: "v2" }, "k"), "tamil", "cleared song re-searches and recovers");
  console.log("right recording ok");
})();

// audio-first queries (never search "song", which surfaces film video songs with dialogue)
import { musicQuery, queries } from "./youtube";
const beautiful = { title: 'Beautiful Love (From "Naa Peru Surya Naa Illu India")', artist: "Vishal & Shekhar, Armaan Malik & Chaitra Ambadipudi", album: "2018 Block Buster Hits", genre: "Telugu", duration: 291 };
assert.deepEqual(queries(beautiful), ["Beautiful Love Naa Peru Surya Naa Illu India telugu audio", "Beautiful Love Naa Peru Surya Naa Illu India Vishal & Shekhar official audio"]);
assert.equal(queries({ title: "Blockbuster", artist: "Shreya Ghoshal", album: "Sarrainodu (Original Motion Picture Soundtrack)", genre: "Telugu", duration: 305 })[0], "Blockbuster Sarrainodu telugu audio");
assert.deepEqual(queries({ title: "Perfect", artist: "Ed Sheeran", album: "÷ (Deluxe)", genre: "Pop", duration: 263 }), ["Perfect Ed Sheeran audio", "Perfect Ed Sheeran topic"]);
assert.equal(musicQuery(beautiful), "Beautiful Love Naa Peru Surya Naa Illu India Vishal & Shekhar");
const sri = { title: "Srivalli", artist: "Javed Ali", album: "Pushpa - The Rise (Original Motion Picture Soundtrack)", genre: "Bollywood", duration: 224 };
assert.equal(choose(sri, [cand("te", "Pushpa: Srivalli - Lyrical (Telugu) | Sid Sriram", 225, "Aditya Music"), cand("hi", "Srivalli (Video) | Pushpa | Javed Ali | DSP", 226, "T-Series")])?.id, "hi", "Bollywood = Hindi");
// studio audio always beats closer-titled film video song within lengthClose
assert.equal(
  choose(sri, [
    { id: "vid", title: "Srivalli Full Video Song (Hindi) | Pushpa | Javed Ali", channel: "T-Series", seconds: 235, views: 300_000_000 },
    { id: "atv", title: "Srivalli", channel: "Javed Ali - Topic", seconds: 224, studio: true },
  ])?.id,
  "atv",
  "studio ATV audio wins over viral film video song",
);
