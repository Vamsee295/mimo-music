"use client";
import Link from "next/link";
import { usePath } from "@/lib/usePath";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useLibrary, ytKey } from "@/lib/library";
import { canSignIn, useAccount } from "@/lib/account";
import { askSignIn, GoogleButton } from "./GoogleSignIn";
import { hasVersions, openVersions, VERSION_EVENT } from "./Versions";
import { askText } from "./Ask";
import { flow, rowAt, sung, type Row } from "@/lib/lyricFlow";
import { quietEnd, type Ending } from "@/lib/quietEnd";
import { QuotaError, EXPIRED, findVideo, forgetVideo, lengthOff, loadYT, markChecked, savedVersion, wasChecked } from "@/lib/youtube";
import { isLocal, localBlob, localUrl } from "@/lib/local";
import { usePlayer, type Track } from "@/lib/store";
import { LibraryPicker, PlaylistPicker } from "./AddToLibrary";
import { LyricShare } from "./LyricShare";
import { Icon, type IconName } from "./Icon";
import { fmt } from "./TrackRow";
import { Swipe, toast } from "./Swipe";
import { btnPrimary, btnSecondary } from "./ui";
import { hasIndic, romanize } from "@/lib/romanize";
import { cleanTitle, getBio } from "@/lib/extras";
import { lyricsFor } from "@/lib/twin";
import { LANGUAGES, translate } from "@/lib/translate";
import { listenAfter, scrobble } from "@/lib/scrobble";
import { bindPlayer, broadcastNow, dismissHostLeft, guestSeek, guestTogglePlay, isGuest, isHost, partyRules, partyStartAt, partyVideo, resumeParty, setAudioBlocked, useParty } from "@/lib/party";
import { useShallow } from "zustand/react/shallow";
import { create } from "zustand";
import { useData } from "@/lib/useData";
import { BACK_EVENT, cameBack, engine, isNative, nativeLocalCopy, nativeMedia, offlineStream, output, pageWasLost, setStatusBarHidden, shareSong, youtubeAudio, type Stream } from "@/lib/native";
import { isBackground, useForeground } from "@/lib/appState";
import { rankPicks } from "@/lib/taste";
import { director, radioAfter } from "@/lib/radio";
import { inkTone, pageTint, richer, useArtColor, useArtMesh } from "@/lib/artColor";
import { Backdrop, Marquee, PlayPause, SkipButton, useBack, useMorph } from "./playerMotion";

// k = the song key the clock must belong to (null: nothing playable → 0:00). The time itself lives in useClock so
// only the bits that show it (scrubbers, mini bar, lyrics) re-render 4×/s, not the whole 2,000-line player.
type Seek = { k: string | null; dur: number; seek: (t: number) => void };
const useClock = create<{ key: string; time: number }>(() => ({ key: "", time: 0 }));
const useSongTime = (k: string | null) => useClock((c) => (k !== null && c.key === k && Number.isFinite(c.time) ? c.time : 0));

export type Mode = "audio" | "yt" | "finding";


// ── Resume after the app was closed: the current song's last position ──
const POS_KEY = "mimo:position";
// "music was playing a moment ago": written every few seconds while playing, removed on pause. If the page comes
// back within 20 s of it, the page crashed (Android reloads it, see MainActivity) → carry on playing. Android closed the
// whole app for its memory while a song played (cameBack) → the same, for an hour.
const ALIVE_KEY = "mimo:playing-at";
const resumeAfterCrash = (() => {
  try {
    const t = Number(localStorage.getItem(ALIVE_KEY));
    return t > 0 && Date.now() - t < (cameBack() ? 3600_000 : 20_000);
  } catch {
    return false;
  }
})();
// The page died behind another app while music played, and Mimo rebuilt it when you came back (minutes later,
// so the 20 s check above can't tell): the Android side remembers and says so once.
const resumeAfterLoss = typeof window === "undefined" ? Promise.resolve(false) : pageWasLost();
const safeSet = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked: it just starts from the beginning next time */
  }
};
function savedPosition(): { id: string; t: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
    return v && typeof v.id === "string" && Number.isFinite(v.t) ? v : null;
  } catch {
    return null;
  }
}

// ── Autoplay + "what plays after this song" (plain functions: they only read the stores) ──
let radioJob: { id: string; done: Promise<void> } | null = null;
const suggested = new Set<string>(); // everything Autoplay has lined up since the app opened

/** Line up songs after `seed` (the last song in the queue). One job per song; a failed fetch is retried
 *  (2s, 8s); if it still fails, the end-of-song check in advance() tries once more. */
function lineUp(seed: Track) {
  if (radioJob?.id === seed.id) return radioJob.done;
  const done = (async () => {
    for (const pause of [0, 2000, 8000]) {
      if (pause) await new Promise((r) => setTimeout(r, pause));
      const st = usePlayer.getState();
      if (st.queue[st.index]?.id !== seed.id || st.index !== st.queue.length - 1) return; // moved on, or songs were queued
      const lib = useLibrary.getState();
      // normally: not what's queued or among your last 50 plays. "Don't repeat songs" (Settings → Playback):
      // also nothing from your whole recent history, nor anything Autoplay already suggested since the app opened
      const noRepeat = lib.settings.noRepeatAutoplay;
      const played = new Set([...st.queue, ...lib.history.slice(0, noRepeat ? 100 : 50)].map((t) => t.id));
      if (noRepeat) suggested.forEach((id) => played.add(id));
      // ordered by what you listen to and skip (lib/taste.ts): skipped-twice songs out, liked artists first
      const more = rankPicks(await radioAfter(seed, played).catch(() => [] as Track[]), useLibrary.getState().taste ?? { songs: {}, artists: {} });
      const now = usePlayer.getState();
      if (now.queue[now.index]?.id !== seed.id) return;
      if (more.length) {
        more.forEach((t) => suggested.add(t.id));
        now.appendMany(more);
        return toast(`Autoplay: more like ${director(seed.artist)} added to Up Next`);
      }
    }
    // Nothing similar could be fetched (offline to the catalogue, or an artist with nothing else): the music
    // still shouldn't stop — shuffle songs you already have (liked, saved, recently played) instead.
    const lib = useLibrary.getState();
    const now = usePlayer.getState();
    if (now.queue[now.index]?.id !== seed.id || now.index !== now.queue.length - 1) return;
    const have = new Map([...lib.liked, ...lib.songs, ...lib.history].filter((t) => t.id !== seed.id && !isLocal(t)).map((t) => [t.id, t]));
    const mine = [...have.values()].sort(() => Math.random() - 0.5).slice(0, 10);
    if (mine.length) {
      now.appendMany(mine);
      toast("Autoplay: shuffling songs from your library");
    }
  })();
  radioJob = { id: seed.id, done };
  // finished either way → forget it, so the same song can ask again later (e.g. after you clear Up Next)
  done.finally(() => radioJob?.done === done && (radioJob = null));
  return done;
}

/** A song ended (or had to be skipped) → the next one. If it was the last in the queue and Autoplay hasn't
 *  lined anything up yet (its fetch failed earlier, e.g. no network for a moment), get songs now first —
 *  otherwise the music just stopped there, which is exactly what you don't want while falling asleep. */
function advance() {
  const st = usePlayer.getState();
  const t = st.queue[st.index];
  const atEnd = st.index === st.queue.length - 1 && st.repeat === "off" && !st.sleepAfterTrack;
  if (!atEnd || !t || isLocal(t) || !useLibrary.getState().settings.autoplay) return st.next(true);
  const turn = st.turn;
  lineUp(t).then(() => usePlayer.getState().turn === turn && usePlayer.getState().next(true));
}

const NO_KEY = canSignIn ? "Sign in to play full songs." : "Add your free YouTube key in Settings to play full songs.";

export function PlayerBar() {
  const audio = useRef<HTMLAudioElement>(null);
  // The song's clock. Every reading is stamped with the song it belongs to, so when the song changes the screen and
  // the notification show 0:00 at once, not the previous song's position and length (the bar that flickered and
  // "started half way"). keyRef holds the current song's key.
  const [clock, setClock] = useState({ key: "", dur: 0 });
  const setTime = (t: number) => useClock.setState({ key: keyRef.current, time: t });
  // same length again (every poll) → keep the same object, so React skips the re-render
  const setDur = (d: number) => setClock((c) => (c.key === keyRef.current && c.dur === d ? c : { key: keyRef.current, dur: d }));
  const [panel, setPanel] = useState<"none" | "queue" | "full">("none");
  const ytMount = useRef<HTMLDivElement>(null); // the iframe goes in here, under the album-art cover
  // ONE YouTube player only. A second hidden "gapless" player was tried and removed: two players roughly
  // doubled the WebView's memory (Android then killed the page mid-song) and YouTube paused the song you were
  // hearing when the hidden one started buffering.
  const yt = useRef<YT.Player | null>(null);
  const ytReady = useRef<Promise<YT.Player> | null>(null);
  const wantVideo = useRef<string | undefined>(undefined); // the YouTube video the CURRENT song should be playing
  const retry = useRef({ key: "", n: 0 }); // connection errors on this song so far
  const tried = useRef({ key: "", ids: [] as string[] }); // blocked/broken YouTube video IDs already tried for this play
  const [retryTick, setRetryTick] = useState(0); // bumped when the network is back, to look the song up again
  const onScreen = useForeground(); // false while the Android app is in the background / screen off

  // Android back button closes Now Playing / the queue before it navigates (see lib/native.ts)
  useEffect(() => {
    const onBack = (e: Event) => {
      if (panel !== "none") {
        e.preventDefault();
        setPanel("none");
      }
    };
    window.addEventListener(BACK_EVENT, onBack);
    return () => window.removeEventListener(BACK_EVENT, onBack);
  }, [panel]);
  // back into the party you were in before a reload / the app restarting (lib/party.ts)
  useEffect(() => {
    resumeParty();
  }, []);
  // "Open player & lyrics" on the party page (components/PartyMusic.tsx)
  useEffect(() => {
    const open = () => setPanel("full");
    window.addEventListener("mimo:open-player", open);
    return () => window.removeEventListener("mimo:open-player", open);
  }, []);
  // yt = YouTube video id (official player) · url = Your Music file in the page's <audio> · stream = a downloaded
  // song in Android's native engine · none = no full version → why + what to do (skip this song / stop)
  const [src, setSrc] = useState<{ key: string; yt?: string; url?: string; stream?: Stream; why?: string; fail?: "skip" | "stop" | "wait" }>();
  const srcRef = useRef(src);
  // on Settings the banner would cover the key field it points to
  const onSettings = usePath() === "/settings";
  // the banner's ✕: hides that message (a different message, e.g. a new problem, still shows)
  const [dismissed, setDismissed] = useState("");
  // "add a key" is the same news on every song: it shows once for a few seconds, then stays on the player only
  const noKey = src?.why === NO_KEY;
  useEffect(() => {
    if (!noKey) return;
    const t = setTimeout(() => setDismissed(NO_KEY), 7000);
    return () => clearTimeout(t);
  }, [noKey]);
  // shallow: a fresh object every render would re-render forever (zustand v5)
  const party = useParty(useShallow((p) => ({ live: p.status === "live", code: p.code, n: p.members.length, host: p.role === "host", asks: p.requests.length })));
  const onParty = usePath() === "/party";
  const s = usePlayer();
  const cur = s.queue[s.index];
  const partyVid = useParty((p) => (p.role === "guest" && cur && p.host?.track?.id === cur.id ? p.host.videoId : null));
  const hostExtraVid = useRef<{ id: string; yt?: string }>({ id: "" });
  // keyed on the play counter, not the queue position: queueing, removing or dragging other songs shifts
  // positions, and that must never restart the song that's playing
  const curKey = cur ? `${s.turn}:${cur.id}` : "";
  const keyRef = useRef(curKey);
  useEffect(() => {
    keyRef.current = curKey;
    wantVideo.current = src?.key === curKey ? src.yt : undefined;
    srcRef.current = src;
  });
  const fresh = clock.key === curKey; // false right after a song change, until the player reports this song
  const dur = fresh ? clock.dur : 0;
  // which song the YouTube player was last told to load, and when (see "3. play / pause" and the PAUSED event)
  const loaded = useRef({ key: "", at: 0 });
  const resumeAt = useRef({ key: "", t: 0 });
  const reopened = useRef(false); // the first song after opening the app has been loaded
  // seconds of this play actually heard (play counting, Replay minutes, and what Autoplay learns)
  const heardRef = useRef<{ key: string; sec: number; logged: boolean; extra: number; track?: Track; scrobbled?: boolean }>({ key: "", sec: 0, logged: false, extra: 0 });
  const mode: Mode = !cur ? "audio" : src?.key === curKey ? (src.stream || src.url ? "audio" : src.yt ? "yt" : "audio") : "finding";
  // the stream the native engine is playing for the current song (Android), and its clock (from "time" events)
  const stream = src?.key === curKey ? src.stream : undefined;
  const nativeTime = useRef(0);
  const streamKey = useRef("");
  const streamRetry = useRef("");
  const [ytPlaying, setYtPlaying] = useState("");

  const makePlayer = (api: typeof YT) =>
        new Promise<YT.Player>((resolve) => {
          const el = document.createElement("div");
          ytMount.current!.appendChild(el);
          const p = new api.Player(el, {
            width: "100%",
            height: "100%",
            // origin: YouTube rejects embeds whose origin it can't verify (errors 152/153), e.g. inside the APK.
            // The player is small (200px), so YouTube streams a low-res picture: little data, light decoding.
            playerVars: { playsinline: 1, rel: 0, origin: location.origin } as YT.PlayerVars,
            events: {
              onReady: () => resolve(p),
              onStateChange: (e) => {
                const st = usePlayer.getState();
                if (e.data === api.PlayerState.ENDED) {
                  setYtPlaying("");
                  // Party guests wait for the host's next state so nobody jumps ahead and bounces back
                  if (isGuest()) return;
                  // "End of this song" sleep timer beats Repeat One
                  if (st.repeat === "one" && !st.sleepAfterTrack) {
                    p.seekTo(0, true);
                    p.playVideo();
                  } else advance();
                } else if (e.data === api.PlayerState.PLAYING) {
                  setYtPlaying(keyRef.current);
                  setAudioBlocked(false);
                  if (!st.playing || streamKey.current) {
                    // Your Play/Pause is the boss, and if native ExoPlayer is active YouTube must stay silent
                    // so two songs can never play simultaneously.
                    p.pauseVideo();
                  } else if (isHost()) {
                    setTimeout(() => broadcastNow(), 50);
                  }
                } else if (e.data === api.PlayerState.PAUSED) {
                  setYtPlaying("");
                  if (!st.playing) return;
                  // Only a real pause (YouTube's own button, another app taking the audio) pauses Mimo. YouTube also
                  // says "paused" while one video is swapped for the next and just before a video ends.
                  const left = (p.getDuration?.() || 0) - (p.getCurrentTime?.() || 0);
                  const swapping = Date.now() - loaded.current.at < 1500 || loaded.current.key !== keyRef.current;
                  // When the connection runs dry YouTube reports "paused" too. That's a stall, not YOU pausing: keep
                  // wanting to play, and the "online" handler / stall watchdog resume it (before this, the song stayed
                  // paused for good after a signal drop and needed an app restart).
                  const ahead = (p.getVideoLoadedFraction?.() ?? 1) * (p.getDuration?.() || 0) - (p.getCurrentTime?.() || 0);
                  const dried = !navigator.onLine || ahead < 2;
                  if (!swapping && !dried && !(p.getDuration?.() > 0 && left < 1.5)) {
                    st.setPlaying(false);
                    if (isHost()) setTimeout(() => broadcastNow(), 50);
                  }
                } else {
                  setYtPlaying("");
                }
              },
              onError: (e) => {
                const st = usePlayer.getState();
                const t = st.queue[st.index];
                const key = keyRef.current;
                // 100 removed · 101/150 the owner blocks playback outside YouTube · 2 bad id: this song can't be
                // played → remember that, skip it
                if ([100, 101, 150, 2].includes(e.data)) {
                  const giveUp = () => {
                    if (t) forgetVideo(t.id);
                    if (keyRef.current === key) setSrc({ key, why: "This song isn't available on YouTube — skipping.", fail: "skip" });
                  };
                  // one upload is blocked, another usually isn't: try up to 3 distinct uploads before giving up
                  const bad = wantVideo.current;
                  const k = ytKey();
                  const seen = tried.current.key === key ? tried.current : (tried.current = { key, ids: [] });
                  if (bad && !seen.ids.includes(bad)) seen.ids.push(bad);
                  if (!t || !bad || !k || seen.ids.length >= 3) return giveUp();
                  findVideo(t, k, { exclude: seen.ids, force: true }).then(async (id) => {
                    if (!id || keyRef.current !== key) return giveUp();
                    if (isNative()) {
                      const stream = await youtubeAudio(id).catch(() => null);
                      if (keyRef.current === key && stream) return setSrc({ key, stream, yt: id });
                    }
                    if (keyRef.current === key) setSrc({ key, yt: id });
                  }, giveUp);
                  return;
                }
                // 5 and anything else is almost always the connection (weak mobile data), not the song. Try again
                // from the same second, a few times, and NEVER remember the song as unplayable (that used to
                // blacklist good songs for good after one hiccup).
                const r = retry.current.key === key ? retry.current : (retry.current = { key, n: 0 });
                r.n++;
                const id = wantVideo.current;
                if (!id || r.n > 4) {
                  const online = navigator.onLine;
                  setSrc({ key, why: online ? "Couldn't play this song — skipping." : "No connection — waiting for it to come back…", fail: online ? "skip" : "wait" });
                  return;
                }
                const at = p.getCurrentTime?.() || 0;
                setTimeout(() => {
                  if (keyRef.current !== key) return;
                  loaded.current = { key, at: Date.now() };
                  p.loadVideoById({ videoId: id, startSeconds: at });
                }, r.n * 2000);
              },
            },
          });
        });
  const ensurePlayer = () =>
    (ytReady.current ??= loadYT().then(async (api) => {
      const p = await makePlayer(api);
      yt.current = p;
      p.setVolume(Math.round(usePlayer.getState().volume * 100));
      return p;
    }));

  // 1. pick a full-length source: Your Music file, a download, else the song on YouTube. Never the 30s preview.
  useEffect(() => {
    if (!cur) return;
    let live = true;
    (async (): Promise<{ yt?: string; url?: string; stream?: Stream; why?: string; fail?: "skip" | "stop" | "wait" }> => {
      const resolveYt = async (id: string) => {
        if (isNative()) {
          // Android: play audio-only stream in native ExoPlayer (avoids WebView mute/AudioHardening/rebuffer loops)
          const stream = await youtubeAudio(id).catch(() => null);
          if (stream) return { stream, yt: id };
        }
        return { yt: id };
      };
      // Party guest: always play the host's exact video (never a stale local file or wrong version).
      if (isGuest()) {
        const pv = partyVideo(cur.id);
        if (pv) return resolveYt(pv);
        // Host hasn't sent a videoId yet (still finding, or playing a local/downloaded track): try local cache/search if key exists, else wait
        const k = ytKey();
        if (k && !isLocal(cur)) {
          const cached = savedVersion(cur.id);
          if (cached) return resolveYt(cached);
        }
        return { why: "Waiting for host's song…", fail: "wait" };
      }
      const shareVideoForLocal = () => {
        if (!isHost() || isLocal(cur)) return;
        const cached = savedVersion(cur.id);
        if (cached) {
          hostExtraVid.current = { id: cur.id, yt: cached };
          setTimeout(() => broadcastNow(), 30);
          return;
        }
        const k = ytKey();
        if (k) {
          void findVideo(cur, k).then((id) => {
            if (id && live && keyRef.current === curKey) {
              hostExtraVid.current = { id: cur.id, yt: id };
              broadcastNow();
            }
          }).catch(() => {});
        }
      };
      // Your Music: play the stored file — no YouTube, no data. Android: in the native engine (ExoPlayer, like
      // BitChord), so it plays on through screen off / on; the first play copies the file there once.
      if (isLocal(cur)) {
        const blob = await localBlob(cur.id);
        const native = blob && (await nativeLocalCopy(cur.id, blob).catch(() => null));
        if (native) return { stream: native };
        const url = await localUrl(cur.id);
        return url ? { url } : { why: "This song was removed from Your Music — skipping.", fail: "skip" };
      }
      // Downloaded earlier: play the copy inside the app (no internet). File gone? YouTube instead.
      if (useLibrary.getState().downloads.some((t) => t.id === cur.id)) {
        const off = await offlineStream(cur.id);
        if (off) {
          shareVideoForLocal();
          return { stream: off };
        }
        useLibrary.getState().setDownloaded(cur, false);
      }
      const k = ytKey();
      if (!k) return { why: NO_KEY, fail: "stop" };
      for (const pause of [0, 2000, 6000]) {
        if (pause) await new Promise((r) => setTimeout(r, pause));
        if (!live) break;
        try {
          const id = await findVideo(cur, k);
          return id ? resolveYt(id) : { why: "Not on YouTube — skipping to the next song.", fail: "skip" };
        } catch (e) {
          if (!(e instanceof QuotaError)) continue; // network blip (common while the phone sleeps): try again
          const m = e.message;
          const why = e.plain
            ? m
            : /quota/i.test(m)
            ? "Today's free YouTube limit is used up (~100 new songs/day). It resets at 1:30 PM IST — songs you've played before still work."
            : `YouTube refused the request: ${m}`;
          return { why, fail: "stop" }; // quota / bad key / referrer: retrying won't help
        }
      }
      // still failing after 3 tries. No connection: wait for it (skipping would burn through the whole queue);
      // otherwise move on rather than leave the night silent
      return navigator.onLine
        ? { why: "Couldn't reach YouTube for this song — skipping to the next.", fail: "skip" }
        : { why: "No connection — waiting for it to come back…", fail: "wait" };
    })().then((r) => live && setSrc({ key: curKey, ...r }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curKey, retryTick, partyVid]);

  // The song changed: stop the old WebView players NOW. Loading the new one can take many seconds on weak data, and until
  // then you'd hear the previous song under the new song's title (and see its time on the new song).
  useEffect(() => {
    if (cur) {
      yt.current?.pauseVideo?.();
      audio.current?.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curKey]);

  // Another version was picked for the song that's on (components/Versions.tsx): look it up again
  useEffect(() => {
    const changed = (e: Event) => (e as CustomEvent<string>).detail === cur?.id && setRetryTick((n) => n + 1);
    window.addEventListener(VERSION_EVENT, changed);
    return () => window.removeEventListener(VERSION_EVENT, changed);
  }, [cur?.id]);

  // Signed in while a song was waiting for exactly that: it starts right away
  // (only if you had pressed play: the song merely on screen from last time stays paused).
  const asked = useRef("");
  const signedIn = useAccount((a) => !!a.user);
  const waiting = src?.key === curKey && (src.why === NO_KEY || src.why === EXPIRED);
  useEffect(() => {
    if (!signedIn || !waiting) return;
    const id = setTimeout(() => {
      if (asked.current === curKey) usePlayer.getState().setPlaying(true);
      setRetryTick((n) => n + 1);
    }, 0);
    return () => clearTimeout(id);
  }, [signedIn, waiting, curKey]);

  // You pressed play and can't play full songs yet: ask, each time you press it
  const needsSignIn = canSignIn && s.playing && src?.key === curKey && src.why === NO_KEY;
  useEffect(() => {
    if (!needsSignIn) return;
    asked.current = curKey;
    usePlayer.getState().setPlaying(false);
    askSignIn();
  }, [needsSignIn, curKey]);

  // The connection came back: carry on where it stopped (a lookup that was waiting, or a song that stalled).
  useEffect(() => {
    const back = () => {
      if (src?.key === curKey && src.fail === "wait") return setRetryTick((n) => n + 1);
      const p = yt.current;
      const id = wantVideo.current;
      if (!p || !id || !usePlayer.getState().playing || p.getPlayerState?.() === 1) return;
      loaded.current = { key: keyRef.current, at: Date.now() };
      p.loadVideoById({ videoId: id, startSeconds: p.getCurrentTime?.() || 0 });
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [src, curKey]);

  // 2. load it into the right engine
  useEffect(() => {
    const a = audio.current;
    if (!cur) {
      yt.current?.stopVideo?.();
      engine.unload();
      a?.pause();
      a?.removeAttribute("src");
      return;
    }
    if (!a || src?.key !== curKey) return;
    const playing = usePlayer.getState().playing;
    let at = resumeAt.current.key === curKey ? resumeAt.current.t : 0; // fresh link after an error: pick up there
    resumeAt.current = { key: "", t: 0 };
    if (!reopened.current) {
      // first song after the app opened: continue where it was left, if it's the same song (never overwrite a party guest)
      reopened.current = true;
      if (!isGuest()) {
        const saved = savedPosition();
        if (saved?.id === cur.id) at = saved.t;
        if (saved?.id === cur.id && !usePlayer.getState().playing) {
          if (resumeAfterCrash) usePlayer.getState().setPlaying(true);
          else resumeAfterLoss.then((yes) => yes && usePlayer.getState().setPlaying(true));
        }
      }
    }
    const guestStart = isGuest() ? partyStartAt(cur.id) : null;
    if (guestStart) at = guestStart.pos;
    streamKey.current = src.stream?.key ?? "";
    if (isHost() && src.yt) setTimeout(() => broadcastNow(), 30);
    if (src.stream) {
      yt.current?.stopVideo();
      a.pause();
      a.removeAttribute("src");
      nativeTime.current = at;
      setTime(at);
      engine.play(src.stream, at, playing); // already rolled into this song by itself (gapless)? then a no-op
    } else if (src.yt) {
      a.pause();
      a.removeAttribute("src");
      engine.unload();
      const id = src.yt;
      ensurePlayer().then((p) => {
        if (keyRef.current !== curKey || streamKey.current) return;
        const startPos = (isGuest() ? partyStartAt(cur.id)?.pos : undefined) ?? at;
        loaded.current = { key: curKey, at: Date.now() };
        setTime(startPos);
        if (usePlayer.getState().playing) p.loadVideoById({ videoId: id, startSeconds: startPos }); // read now, not when the lookup started
        else p.cueVideoById({ videoId: id, startSeconds: startPos });
      });
    } else if (src.url) {
      yt.current?.stopVideo();
      engine.unload();
      a.src = src.url;
      if (at) a.currentTime = at;
      if (playing) a.play().catch(() => usePlayer.getState().setPlaying(false));
    } else {
      // no full version: never fall back to the 30-second clip
      yt.current?.stopVideo();
      engine.unload();
      a.pause();
      a.removeAttribute("src");
      if (src.fail === "stop") {
        if (usePlayer.getState().playing) asked.current = curKey;
        usePlayer.getState().setPlaying(false);
      }
      else if (src.fail === "wait") {
        /* no connection or waiting for host's video */
      } else if (!isGuest()) {
        const id = setTimeout(() => keyRef.current === curKey && usePlayer.getState().playing && advance(), 1800);
        return () => clearTimeout(id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // If user presses Play again on a track that already stopped with an error (e.g. quota), don't leave a fake Pause icon
  useEffect(() => {
    if (!s.playing || src?.key !== curKey || src.fail !== "stop" || src.why === NO_KEY) return;
    if (src.why) toast(src.why);
    usePlayer.getState().setPlaying(false);
  }, [s.playing, src, curKey]);

  useEffect(() => {
    const url = src?.url;
    return () => {
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    };
  }, [src]);

  // 3. play / pause
  useEffect(() => {
    const a = audio.current;
    if (!a || !cur) return;
    if (mode === "yt") {
      // Until the player has THIS song, leave it alone: "play" would restart the song that just ended, and
      // loading the new one over it reports a pause. Loading (step 2) starts the new song by itself.
      if (loaded.current.key !== curKey) return;
      if (s.playing) yt.current?.playVideo();
      else yt.current?.pauseVideo();
    } else if (stream) engine.setPlaying(s.playing);
    else if (mode === "audio" && a.getAttribute("src")) {
      if (s.playing) a.play().catch(() => usePlayer.getState().setPlaying(false));
      else a.pause();
    }
  }, [s.playing, mode, cur, curKey, stream]);

  // YouTube has no timeupdate event → poll. Off screen nobody sees the time (the lock screen draws its own
  // progress from the media session), so no re-renders there.
  useEffect(() => {
    if (mode !== "yt" || !onScreen) return;
    const read = () => {
      const p = yt.current;
      if (!p?.getCurrentTime) return;
      // safety net for the same thing: sound while Mimo says paused → pause it
      if (!usePlayer.getState().playing && p.getPlayerState?.() === 1) p.pauseVideo();
      // the previous song's video is still loaded: its time and length aren't this song's
      const want = wantVideo.current;
      const vid = p.getVideoData?.()?.video_id;
      if (!want || (vid && vid !== want)) return;
      setTime(p.getCurrentTime());
      setDur(p.getDuration() || 0);
    };
    read();
    const id = setInterval(read, 250);
    return () => clearInterval(id);
  }, [mode, onScreen]);

  // sleep timer: the music fades out over the last 15 s, then pauses (a sudden cut can wake you up)
  useEffect(() => {
    if (!s.sleepAt) return;
    const FADE = 15_000;
    let fading = false;
    const level = (k: number) => {
      const v = usePlayer.getState().volume * k;
      yt.current?.setVolume(Math.round(v * 100));
      if (audio.current) audio.current.volume = v;
    };
    const id = setInterval(() => {
      const st = usePlayer.getState();
      if (!st.sleepAt) return;
      const left = st.sleepAt - Date.now();
      if (left <= 0) {
        st.setPlaying(false);
        st.setSleep(null);
      } else if (left <= FADE && st.playing && useLibrary.getState().settings.sleepFade) {
        fading = true;
        level((left / FADE) ** 2); // eases out: most of the drop at the end
      }
    }, 250);
    return () => {
      clearInterval(id);
      if (fading) setTimeout(() => level(1), 400); // back to normal for next time (after the pause lands)
    };
  }, [s.sleepAt]);

  // monthly listening time: count only seconds where sound is really coming out (not buffering/finding).
  // Saved in 10s batches so we don't write to storage every second.
  useEffect(() => {
    if (!s.playing || !cur || mode === "finding") return;
    const artist = cur.artist.split(/,|&/)[0].trim();
    let pending = 0;
    let last = Date.now();
    const flush = () => {
      if (pending >= 1) useLibrary.getState().addListening(Math.round(pending), artist);
      pending = 0;
      const h = heardRef.current; // listening after the play counted goes onto that play (Replay minutes)
      if (h.logged && h.extra >= 1 && h.key === curKey) useLibrary.getState().addPlaySeconds(cur.id, h.extra);
      h.extra = 0;
    };
    // Add real elapsed time, not "1 per tick": browsers slow timers to ~1/min in background tabs,
    // so counting ticks lost most listening. Gaps over 2 min (sleep/suspend) aren't trusted.
    const id = setInterval(() => {
      const now = Date.now();
      const gap = (now - last) / 1000;
      last = now;
      const sounding = mode === "yt" ? yt.current?.getPlayerState?.() === 1 : !!streamKey.current || (!!audio.current && !audio.current.paused);
      if (sounding && gap < 120) {
        pending += gap;
        // Recently Played, Replay and top artists: a play counts once the song has really played for 30s (or half
        // of a shorter song), like Spotify — not skips, not songs that failed to load. Once per play (turn).
        const heard = heardRef.current;
        if (heard.key !== curKey) heardRef.current = { key: curKey, sec: 0, logged: false, extra: 0, track: cur };
        // Repeat One: every time round is a play of its own (it used to count as one play, however long it looped)
        const once = (mode === "yt" && yt.current?.getDuration?.()) || cur.duration;
        if (heardRef.current.logged && once > 0 && heardRef.current.sec >= once && usePlayer.getState().repeat === "one") {
          flush();
          heardRef.current = { key: curKey, sec: 0, logged: false, extra: 0, track: cur };
        }
        const h = heardRef.current;
        h.sec += gap;
        if (h.logged) h.extra += gap;
        else if (h.sec >= Math.max(10, Math.min(30, (cur.duration || 60) / 2))) {
          h.logged = true;
          useLibrary.getState().logPlay(cur, h.sec); // the seconds heard so far; the rest is added as it plays
        }
        // ListenBrainz (Settings → Connections): once per play, after half the song or 4 minutes
        const lb = useLibrary.getState().settings.listenBrainzToken;
        if (lb && !h.scrobbled && h.sec >= listenAfter(cur.duration)) {
          h.scrobbled = true;
          scrobble(lb, cur, Date.now() - h.sec * 1000);
        }
      }
      if (pending >= (isBackground() ? 60 : 10)) flush(); // screen off: save less often, leave the CPU to the audio
    }, 1000);
    window.addEventListener("pagehide", flush);
    return () => {
      clearInterval(id);
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.playing, cur, mode]);

  // Smarter Autoplay learns from how the last song ended: moved on within 15s = a skip, 30s+ = a listen.
  // (Songs that never made a sound, e.g. failed to load, teach nothing.)
  useEffect(() => {
    const h = heardRef.current;
    if (!h.key || h.key === curKey || !h.track) return;
    if (h.logged) useLibrary.getState().learnTaste(h.track, "done");
    else if (h.sec >= 1 && h.sec < 15) useLibrary.getState().learnTaste(h.track, "skip");
    heardRef.current = { key: "", sec: 0, logged: false, extra: 0 };
  }, [curKey]);

  // Autoplay: when the last song in the queue starts (and repeat is off), line up similar songs so the music
  // doesn't stop. Skipped when looping (repeat !== "off") so Loop replays the library/playlist from song 1.
  const autoplay = useLibrary((st) => st.settings.autoplay);
  useEffect(() => {
    const st = usePlayer.getState();
    if (autoplay && st.repeat === "off" && cur && !isLocal(cur) && st.index === st.queue.length - 1 && !isGuest()) lineUp(cur);
  }, [cur, s.index, s.queue.length, s.repeat, autoplay]);

  // Look the next song up while this one plays: the change-over is then instant and doesn't depend on a
  // network call at that exact moment (the phone may be asleep by then). Cached, so it costs nothing twice.
  // Android: the run of upcoming songs the native engine can play by itself (Your Music, downloads; up to 10,
  // stopping at the first YouTube song) goes to it too, so it rolls through them even if this page stalls.
  const upNext = s.queue[s.index + 1];
  const gapless = s.repeat !== "one" && !s.sleepAfterTrack;
  const ahead = s.queue
    .slice(s.index + 1, s.index + 11)
    .map((t) => t.id)
    .join(",");
  useEffect(() => {
    const k = ytKey();
    if (!s.playing || !upNext) return;
    let live = true;
    const id = setTimeout(async () => {
      try {
        const st = usePlayer.getState();
        const chain: Stream[] = [];
        for (const t of st.queue.slice(st.index + 1, st.index + 11)) {
          const blob = isLocal(t) ? await localBlob(t.id) : null;
          const n = blob ? await nativeLocalCopy(t.id, blob) : await offlineStream(t.id);
          if (!n) break; // a YouTube song: the page plays that one, the chain stops here
          chain.push(n);
        }
        if (live && gapless && stream) engine.setNext(chain);
        if (!chain.length && k && !isLocal(upNext)) {
          const nextId = await findVideo(upNext, k);
          if (live && nextId && isNative()) void youtubeAudio(nextId).catch(() => {});
        }
      } catch {
        /* the change-over looks it up again */
      }
    }, 4000); // not for songs you skip straight past
    return () => {
      live = false;
      clearTimeout(id);
      engine.setNext(); // the queue changed (or playback paused): whatever was preloaded may be the wrong song now
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahead, s.playing, gapless, stream?.key]);

  // Stall watchdog. If a YouTube song should be playing but the player is stuck (buffering forever, stopped by
  // itself, a dropped connection), recover without a restart: after ~6 s nudge it, after ~12 s reload the song at
  // the same second, after ~24 s move on to the next song. Runs with the screen off too.
  useEffect(() => {
    if (mode !== "yt" || !s.playing || src?.key !== curKey || !src.yt) return;
    const id = src.yt;
    let stuck = 0;
    const timer = setInterval(() => {
      const p = yt.current;
      if (!usePlayer.getState().playing || loaded.current.key !== curKey) return (stuck = 0);
      if (Date.now() - loaded.current.at < 6000) return; // still starting up
      const state = p?.getPlayerState?.();
      const vid = p?.getVideoData?.()?.video_id;
      if (p && vid && vid !== id && (state === 1 || state === 3)) {
        // a different video than this song's is playing (banner says one song, you hear another): put the right one back
        loaded.current = { key: curKey, at: Date.now() };
        p.loadVideoById({ videoId: id, startSeconds: 0 });
        return;
      }
      if (state === 1 || state === 0) return void (stuck = 0, setAudioBlocked(false)); // playing, or ended
      if (!navigator.onLine) return; // no connection: wait for it ("online" picks the song up), never skip
      stuck++;
      if (stuck === 2) {
        p?.playVideo();
        if (isGuest() && (state === -1 || state === 2 || state === 5)) setAudioBlocked(true);
      } else if (stuck === 5 && p) {
        const t = p.getCurrentTime?.() || 0;
        loaded.current = { key: curKey, at: Date.now() };
        p.loadVideoById({ videoId: id, startSeconds: t });
      } else if (stuck >= 20) {
        stuck = 0; // a full minute of nothing: weak data can need a while, so be patient before giving up on the song
        if (!isGuest()) advance();
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [mode, s.playing, curKey, src]);

  // Double-check the match while it plays, using what the player itself reports (free: no API call). If the video's
  // length is far from the album track it's a different cut (film video with an intro, a jukebox …), so look
  // for a better video ONCE per song and switch to it. Party guests play exactly the host's video.
  useEffect(() => {
    if (mode !== "yt" || !s.playing || src?.key !== curKey || !src.yt || !cur || isGuest() || wasChecked(cur.id)) return;
    const key = curKey;
    const track = cur;
    const loadedId = src.yt;
    const timer = setInterval(async () => {
      const p = yt.current;
      if (!p || keyRef.current !== key || p.getPlayerState?.() !== 1 || p.getVideoData?.()?.video_id !== loadedId) return;
      const secs = p.getDuration?.() || 0;
      if (!secs) return;
      clearInterval(timer);
      markChecked(track.id); // whatever happens, a song is re-searched at most once, ever
      if (!lengthOff(secs, track.duration)) return;
      const k = ytKey();
      if (!k) return;
      try {
        const better = await findVideo(track, k, { exclude: [loadedId], force: true });
        if (better && better !== loadedId && keyRef.current === key) setSrc({ key, yt: better });
      } catch {
        /* quota or network: keep what's playing */
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [mode, s.playing, curKey, src, cur]);

  // Repeat One for native songs loops inside the native engine ("End of this song" sleep beats it)
  useEffect(() => {
    engine.setRepeatOne(s.repeat === "one" && !s.sleepAfterTrack);
  }, [s.repeat, s.sleepAfterTrack]);

  // the sleep timer also runs natively, so it fires on time with the screen off
  useEffect(() => {
    engine.setSleep(s.sleepAt);
  }, [s.sleepAt]);

  // Android, optional: no clock / battery bar while Now Playing is open
  const hideStatusBar = useLibrary((st) => st.settings.hideStatusBar);
  useEffect(() => {
    if (!hideStatusBar || panel !== "full") return;
    setStatusBarHidden(true);
    return () => void setStatusBarHidden(false);
  }, [hideStatusBar, panel]);

  const dataSaver = useLibrary((st) => st.settings.dataSaver);
  const crossfade = useLibrary((st) => st.settings.crossfade);
  useEffect(() => {
    engine.setFade(crossfade);
  }, [crossfade]);
  // The silence at the end of official uploads is left out (lib/quietEnd.ts). Not with crossfade (it has its own ending),
  // Repeat One or "End of this song", not for the last song, and not in a party, where everyone has to hear the same.
  const skipQuietEnds = useLibrary((st) => st.settings.skipQuietEnds);
  useEffect(() => {
    if (mode !== "yt" || !skipQuietEnds || crossfade || !s.playing || party.live || !gapless || !cur) return;
    const album = cur.duration;
    const full = () => yt.current?.setVolume(Math.round(usePlayer.getState().volume * 100));
    let end: Ending = { armed: false, t: 0 };
    let faded = false;
    const id = setInterval(() => {
      const p = yt.current;
      const st = usePlayer.getState();
      if (loaded.current.key !== curKey || p?.getPlayerState?.() !== 1 || !(st.queue[st.index + 1] || st.repeat === "all")) return;
      const now = quietEnd(end, p.getCurrentTime() || 0, p.getDuration() || 0, album);
      end = now;
      if (now.level < 1) p.setVolume(Math.round(st.volume * 100 * now.level));
      else if (faded) full();
      faded = now.level < 1;
      if (!now.over) return;
      clearInterval(id);
      advance();
    }, 100);
    return () => {
      clearInterval(id);
      if (faded) setTimeout(full, 150); // once the old song has really stopped
    };
  }, [mode, skipQuietEnds, crossfade, s.playing, party.live, gapless, cur, curKey]);

  // Crossfade for YouTube songs: the last N seconds fade out and the first N fade in, on the one player.
  // ponytail: a fade, not an overlap — overlapping needs a second hidden player (two videos streaming at once,
  // double data / battery, and the screen-off glitch risk), so it was left out on purpose.
  useEffect(() => {
    if (mode !== "yt" || !crossfade || !s.playing) return;
    const id = setInterval(() => {
      const p = yt.current;
      if (!p?.getCurrentTime) return;
      const t = p.getCurrentTime() || 0;
      const d = p.getDuration() || 0;
      let k = Math.min(1, t / crossfade);
      if (d > crossfade * 3) k = Math.min(k, (d - t) / crossfade);
      p.setVolume(Math.round(usePlayer.getState().volume * 100 * Math.max(0, Math.min(1, k)))); // YouTube wants whole numbers
    }, 200);
    return () => {
      clearInterval(id);
      yt.current?.setVolume(Math.round(usePlayer.getState().volume * 100));
    };
  }, [mode, crossfade, s.playing, curKey]);

  const loudness = useLibrary((st) => st.settings.loudness);
  useEffect(() => {
    engine.setLevel(loudness);
  }, [loudness]);


  useEffect(() => {
    if (audio.current) audio.current.volume = s.volume;
    yt.current?.setVolume(Math.round(s.volume * 100));
    engine.setVolume(s.volume);
  }, [s.volume]);

  const position = () => {
    if (mode === "yt") {
      const p = yt.current;
      const want = wantVideo.current;
      const vid = p?.getVideoData?.()?.video_id;
      if (!p || !want || (vid && vid !== want)) return 0; // the previous song's video is still loaded
      return p.getCurrentTime() ?? 0;
    }
    return stream ? nativeTime.current : (audio.current?.currentTime ?? 0);
  };
  const [media] = useState(nativeMedia);
  const pushMedia = (at?: number) => {
    if (!media) return;
    if (!cur) return void media.stop();
    const ready =
      mode !== "finding" &&
      !(src?.key === curKey && !src.yt && !src.url && !src.stream) &&
      (mode === "yt" ? ytPlaying === curKey : stream ? true : !!audio.current && !audio.current.paused);
    media.update({
      title: cur.title,
      artist: cur.artist,
      album: cur.album,
      artwork: cur.art,
      duration: dur || cur.duration,
      position: at ?? position(),
      playing: s.playing,
      buffering: s.playing && !ready,
      liked: useLibrary.getState().liked.some((t) => t.id === cur.id),
    });
  };
  const seek = (t: number) => {
    if (isGuest()) {
      guestSeek(t);
      return;
    }
    if (mode === "yt") yt.current?.seekTo(t, true);
    else if (stream) {
      nativeTime.current = t;
      engine.seek(t);
    } else if (audio.current) audio.current.currentTime = t;
    setTime(t);
    pushMedia(t);
    broadcastNow(t); // Listen Together: everyone jumps with the host's exact target timestamp
  };
  const prev = () => (position() > 3 ? seek(0) : s.prev());

  // Where the song was: saved every few seconds while playing (and when the app is left), so after Android
  // closes the app — or you do — reopening carries on from the same second instead of the start.
  useEffect(() => {
    if (!cur || !s.playing) return;
    const save = () => {
      const t = position();
      if (t > 1) safeSet(POS_KEY, JSON.stringify({ id: cur.id, t }));
      safeSet(ALIVE_KEY, String(Date.now()));
    };
    const left = () => {
      save();
      try {
        localStorage.removeItem(ALIVE_KEY); // a normal close isn't a crash: don't auto-play next time
      } catch {
        /* storage blocked */
      }
    };
    const id = setInterval(save, 5000);
    window.addEventListener("pagehide", left);
    return () => {
      left(); // paused / song changed (the next song's run writes it again right away)
      clearInterval(id);
      window.removeEventListener("pagehide", left);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id, s.playing, mode]);

  // OS media controls + lock screen (web only — native Android uses MimoMediaPlugin's MediaSession)
  useEffect(() => {
    if (media || !cur || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cur.title,
      artist: cur.artist,
      album: cur.album,
      artwork: [{ src: cur.art, sizes: "600x600" }],
    });
    const st = usePlayer.getState();
    navigator.mediaSession.setActionHandler("play", () => st.setPlaying(true));
    navigator.mediaSession.setActionHandler("pause", () => st.setPlaying(false));
    navigator.mediaSession.setActionHandler("nexttrack", () => st.next());
    navigator.mediaSession.setActionHandler("previoustrack", prev);
    navigator.mediaSession.setActionHandler("seekto", (d) => d.seekTime != null && seek(d.seekTime));
    const length = dur || cur.duration;
    if (length > 0 && isFinite(length)) {
      try {
        navigator.mediaSession.setPositionState({ duration: length, position: Math.min(useClock.getState().key === curKey ? useClock.getState().time || 0 : 0, length) });
      } catch {
        /* position briefly past the end while a song changes */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media, cur?.id, cur?.title, cur?.artist, cur?.album, cur?.art, dur]);

  // a downloaded / Your Music / native stream that won't play → refresh YT stream once or fall back to IFrame, else skip
  const onError = () => {
    if (!cur || src?.key !== curKey || !(src.url || src.stream)) return;
    if (src.stream && src.yt && !src.stream.key.startsWith("dl:") && !src.stream.key.startsWith("local:")) {
      const key = curKey;
      const ytId = src.yt;
      resumeAt.current = { key, t: nativeTime.current };
      if (streamRetry.current === key) {
        setSrc({ key, yt: ytId });
        return;
      }
      streamRetry.current = key;
      void youtubeAudio(ytId, true)
        .then((fresh) => keyRef.current === key && setSrc({ key, stream: fresh, yt: ytId }))
        .catch(() => keyRef.current === key && setSrc({ key, yt: ytId }));
      return;
    }
    setSrc({ key: curKey, why: "Couldn't play this song — skipping to the next.", fail: "skip" });
  };

  const onEnded = () => {
    if (isGuest()) return;
    const a = audio.current!;
    if (s.repeat === "one" && !s.sleepAfterTrack) {
      if (stream) return seek(0); // the native engine plays on from there
      a.currentTime = 0;
      a.play();
    } else advance();
  };

  // Android app: the "Now playing" notification + lock screen (seek bar, art, ⏮ ⏯ ⏭), like Spotify.
  // Pushed on song / play-pause / duration / seek changes; Android moves the seek bar itself in between.
  const pushRef = useRef(pushMedia);
  const actions = useRef({ seek, prev, onEnded: () => {}, onError: () => {} });
  useEffect(() => {
    pushRef.current = pushMedia;
    actions.current = { seek, prev, onEnded, onError };
    bindPlayer({
      pos: position,
      ready: () => {
        if (mode === "yt") {
          const p = yt.current;
          const st = p?.getPlayerState?.();
          const vid = p?.getVideoData?.()?.video_id;
          return !!p && !!wantVideo.current && (!vid || vid === wantVideo.current) && loaded.current.key === curKey && st !== undefined && st !== 3 && st !== -1;
        }
        return src?.key === curKey && (!!src.stream || !!src.url);
      },
      seek: (t) => {
        if (mode === "yt") {
          if (yt.current && loaded.current.key === curKey) yt.current.seekTo(t, true);
          else resumeAt.current = { key: curKey, t };
        } else if (stream) {
          nativeTime.current = t;
          engine.seek(t);
        } else if (audio.current) audio.current.currentTime = t;
        setTime(t);
        pushMedia(t);
      },
      video: () => (src?.key === curKey ? (src.yt ?? (hostExtraVid.current.id === cur?.id ? hostExtraVid.current.yt : undefined)) : undefined),
    });
  });
  const durSec = Math.round(dur);
  const curLiked = useLibrary((st) => !!cur && st.liked.some((t) => t.id === cur.id));
  useEffect(() => pushRef.current(), [cur?.id, s.playing, durSec, mode, curLiked, ytPlaying]);
  // renew every 5 min while playing: keeps the native CPU/Wi-Fi locks (15-min safety timeout) alive through
  // very long tracks and corrects any drift in the lock-screen seek bar
  useEffect(() => {
    if (!media || !s.playing) return;
    const id = setInterval(() => pushRef.current(), 5 * 60_000);
    return () => clearInterval(id);
  }, [media, s.playing]);
  useEffect(() => {
    if (!media) return;
    const handle = media.onAction((a) => {
      const st = usePlayer.getState();
      if (a.type === "play") st.setPlaying(true);
      else if (a.type === "pause") {
        st.setPlaying(false);
        if (st.sleepAt && Date.now() >= st.sleepAt - 1000) st.setSleep(null); // the native sleep timer fired
      }
      else if (a.type === "next") st.next();
      else if (a.type === "prev") actions.current.prev();
      else if (a.type === "seek" && a.position != null) {
        actions.current.seek(a.position);
        pushRef.current(a.position); // tell the notification where we landed
      } else if (a.type === "time") {
        if (a.key !== streamKey.current || a.position == null) return; // a tick from the song before / after
        nativeTime.current = a.position;
        setTime(a.position);
        if (a.duration) setDur(a.duration);
      } else if (a.type === "like") {
        const t = st.queue[st.index];
        if (t) useLibrary.getState().toggleLike(t); // ♥ from the notification / lock screen
      } else if (a.type === "ended") actions.current.onEnded();
      else if (a.type === "error") actions.current.onError();
    });
    return () => {
      handle.then((h) => h.remove());
    };
  }, [media]);

  // Space = play/pause (outside inputs)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || (e.target as HTMLElement).closest("input,textarea,button,a")) return;
      e.preventDefault();
      if (usePlayer.getState().index >= 0) guestTogglePlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Listen Together: warm up the YouTube player inside the Start/Join tap so browsers allow unmuted audio,
  // and recover immediately when a guest taps "Tap to start audio".
  useEffect(() => {
    const unlock = () => {
      void ensurePlayer().then((p) => {
        try {
          p.unMute?.();
          p.setVolume?.(Math.round(usePlayer.getState().volume * 100));
        } catch {}
      });
    };
    const retryAudio = () => {
      setAudioBlocked(false);
      const st = usePlayer.getState();
      const t = st.queue[st.index];
      const ps = t ? partyStartAt(t.id) : null;
      const curSrc = srcRef.current;
      if (curSrc?.key === keyRef.current && curSrc.stream) {
        if (ps) {
          nativeTime.current = ps.pos;
          setTime(ps.pos);
          engine.seek(ps.pos);
        }
        engine.setPlaying(true);
        if (!st.playing) usePlayer.setState({ playing: true });
        return;
      }
      void ensurePlayer().then((p) => {
        try {
          p.unMute?.();
          p.setVolume?.(Math.round(usePlayer.getState().volume * 100));
          if (ps && wantVideo.current) {
            loaded.current = { key: keyRef.current, at: Date.now() };
            p.loadVideoById({ videoId: wantVideo.current, startSeconds: ps.pos });
            setTime(ps.pos);
          } else {
            p.playVideo?.();
          }
          if (!usePlayer.getState().playing) usePlayer.setState({ playing: true });
        } catch {}
      });
    };
    window.addEventListener("mimo:unlock-audio", unlock);
    window.addEventListener("mimo:retry-audio", retryAudio);
    return () => {
      window.removeEventListener("mimo:unlock-audio", unlock);
      window.removeEventListener("mimo:retry-audio", retryAudio);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // no full version → show an empty time bar instead of the last song's position
  const unavailable = src?.key === curKey && !src.yt && !src.url && !src.stream;
  const sk: Seek = unavailable ? { k: null, dur: 0, seek } : { k: curKey, dur, seek };
  const toggle = () => cur && guestTogglePlay();

  return (
    <>
      <audio
        ref={audio}
        onPlay={() => pushRef.current()}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        onEnded={onEnded}
        onError={onError}
      />

      {/* Official YouTube player, never seen: Mimo shows the album art instead. It stays inside the window at opacity 0,
          because a browser may pause a frame that is fully off-screen.
          ponytail: hiding the player goes against YouTube's API terms — a personal-APK choice, not for a store.
          YouTube picks the video quality from the player's size, so with Save mobile data on (default) it stays at
          YouTube's 200×200 minimum. */}
      <div
        aria-label="YouTube player"
        aria-hidden
        className={`pointer-events-none fixed left-0 top-0 -z-50 overflow-hidden opacity-0 ${dataSaver ? "size-[205px]" : "size-[min(100vw,28rem)]"}`}
      >
        <div ref={ytMount} className={dataSaver ? "size-[200px] [&>iframe]:size-full" : "size-full [&>iframe]:size-full"} />
      </div>

      {panel === "queue" && (
        <aside className="fixed bottom-24 right-4 top-4 z-40 hidden w-96 flex-col rounded-[22px] glass-thick [--row:var(--card)] p-4 md:flex">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-bold tracking-tight text-2xl">Playing Next</h2>
            <button onClick={() => setPanel("none")} aria-label="Close queue">
              <Icon name="close" />
            </button>
          </div>
          <QueueList />
        </aside>
      )}

      {panel === "full" && cur && <NowPlaying cur={cur} sk={sk} prev={prev} mode={mode} why={src?.key === curKey ? src.why : undefined} onClose={() => setPanel("none")} />}

      <HostLeftModal />

      {/* in a party: a small pill at the top, back to the party page (requests waiting show on it) */}
      {party.live && !onParty && panel !== "full" && (
        <Link prefetch={false}
          href="/party"
          className="font-semibold fixed left-1/2 top-[max(0.6rem,env(safe-area-inset-top))] z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-3.5 py-1.5 text-[13px] text-paper"
        >
          <span className="size-2 animate-pulse rounded-full bg-accent" />
          Party {party.code} · {party.n}
          {party.host && party.asks > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px]">{party.asks} new</span>}
        </Link>
      )}

      {/* why there's no full song (and what happens next) — visible without opening Now Playing */}
      {cur && src?.key === curKey && src.why && src.why !== dismissed && !src.yt && !src.url && !src.stream && !onSettings && !(noKey && canSignIn) && (
        <div
          role="status"
          className="glass-thick mini-in fixed inset-x-4 bottom-[var(--toast-b)] z-[41] flex items-center gap-3 rounded-[22px] px-4 py-2.5 text-[13px] font-medium text-ink md:bottom-[100px] md:left-[calc(var(--sb,240px)+1rem)] md:right-auto md:max-w-xl"
        >
          <Icon name="info" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">{src.why}</span>
          {src.fail === "stop" && (
            <Link prefetch={false} href={canSignIn ? "/account" : "/settings?s=youtube"} className="font-semibold shrink-0 rounded-lg border border-transparent bg-paper px-2.5 py-1 text-[13px] text-ink">
              {canSignIn ? "Account" : "Settings"}
            </Link>
          )}
          <button onClick={() => setDismissed(src.why!)} aria-label="Dismiss" className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-full hover:bg-paper/15">
            <Icon name="close" className="size-4" />
          </button>
        </div>
      )}

      {/* Desktop: floating glass pill (Apple Music web) */}
      <div className="fixed bottom-4 left-[calc(var(--sb,240px)+1rem)] transition-[left] duration-200 right-4 z-30 hidden h-[70px] grid-cols-[auto_1fr_auto] items-center gap-6 rounded-[22px] glass-thick px-5 md:grid">
        <Controls prev={prev} />
        <div className="flex min-w-0 items-center gap-3">
          {cur ? (
            <>
              <button onClick={() => setPanel("full")} aria-label="Open Now Playing" className="shrink-0">
                <img src={cur.art} alt="" className="size-12 rounded-lg border border-[var(--line)] transition-transform" />
              </button>
              <div className="min-w-0 flex-1">
                <button onClick={() => setPanel("full")} className="group block w-full text-center" title="Open Now Playing">
                  <span className="block truncate text-[14px] font-semibold group-hover:underline">{cur.title}</span>
                  <span className="block truncate text-[13px] text-ink/62">
                    {cur.artist} — {cur.album}
                  </span>
                </button>
                <Scrubber sk={sk} thin />
              </div>
              <button
                onClick={() => setPanel("full")}
                aria-label="Open Now Playing"
                title="Lyrics, artist & sleep timer"
                className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--line)] hover:bg-ink"
              >
                <Icon name="down" className="size-5 rotate-180" />
              </button>
            </>
          ) : (
            <p className="flex-1 text-center text-sm text-ink/62">Pick something to play</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Btn label="Playing Next" icon="queue" on={panel === "queue"} onClick={() => setPanel(panel === "queue" ? "none" : "queue")} />
          <Volume />
        </div>
      </div>

      {/* Phone: mini player above the tab bar */}
      {cur && (
        <div
          data-mini
          className="mini-in glass fixed inset-x-4 bottom-[var(--mini-b)] z-[41] h-14 overflow-hidden rounded-full [--row:var(--bar)] md:hidden"
        >
          {/* swipe left for the next song, right for the previous one (Spotify / Apple Music) */}
          <Swipe dir="left" label="Next" icon="next" tone="accent" onSwipe={() => s.next()} alt={{ label: "Previous", icon: "prev", tone: "accent", onSwipe: prev }}>
            <div className="flex h-14 items-center gap-1 pl-[9px] pr-3">
              <button onClick={() => setPanel("full")} aria-label="Open Now Playing" className="flex min-w-0 flex-1 items-center gap-3 text-left">
                {/* 40px at 9 / 8: useMorph flies the big cover to exactly this spot */}
                <img src={cur.art} alt="" className="cover size-10 rounded-full object-cover" />
                <span key={cur.id} className="np-swap min-w-0 flex-1">
                  <Marquee text={cur.title} className="text-[15px] font-semibold leading-tight" />
                  <span className="block truncate text-[13px] text-ink/60">{cur.artist}</span>
                </span>
              </button>
              <button onClick={toggle} aria-label={s.playing ? "Pause" : "Play"} className="grid size-11 place-items-center">
                <PlayPause playing={s.playing} className="size-7" />
              </button>
              <SkipButton label="Next" onClick={() => s.next()} className="grid size-10 place-items-center" icon="size-7" />
            </div>
          </Swipe>
          <div className="pointer-events-none absolute inset-x-7 bottom-0 h-0.5 overflow-hidden rounded-full bg-ink/10">
            <MiniProgress k={sk.k} dur={dur} />
          </div>
        </div>
      )}
    </>
  );
}

function Controls({ prev, big }: { prev: () => void; big?: boolean }) {
  const s = usePlayer(
    useShallow((st) => ({
      hasCur: !!st.queue[st.index],
      shuffle: st.shuffle,
      playing: st.playing,
      repeat: st.repeat,
      toggleShuffle: st.toggleShuffle,
      next: st.next,
      cycleRepeat: st.cycleRepeat,
    })),
  );
  const sz = big ? "size-9" : "size-5";
  return (
    <div className={`flex items-center ${big ? "w-full justify-between" : "gap-4"}`}>
      <Btn
        label={s.shuffle ? "Shuffle on" : "Shuffle off"}
        icon="shuffle"
        on={s.shuffle}
        onClick={() => {
          s.toggleShuffle();
          toast(s.shuffle ? "Shuffle off" : "Shuffle on — up next is mixed");
        }}
      />
      <Btn label="Previous" icon="prev" onClick={prev} size={sz} />
      <button
        onClick={() => s.hasCur && guestTogglePlay()}
        aria-label={s.playing ? "Pause" : "Play"}
        disabled={!s.hasCur}
        className={`grid place-items-center rounded-full transition active:scale-90 disabled:opacity-40 ${big ? "size-16 border border-transparent bg-accent text-paper" : "size-10 rounded-full bg-ink text-paper"}`}
      >
        <PlayPause playing={s.playing} className={big ? "size-9" : "size-5"} />
      </button>
      <Btn label="Next" icon="next" onClick={() => s.next()} size={sz} />
      <span className="relative">
        <Btn
          label={s.repeat === "off" ? "Repeat off" : s.repeat === "all" ? "Repeat all" : "Repeat this song"}
          icon="repeat"
          on={s.repeat !== "off"}
          onClick={() => {
            s.cycleRepeat();
            // cycle is off → this song → all → off
            toast(REPEAT_NEXT[s.repeat]);
          }}
        />
        {s.repeat === "one" && (
          // "this song" vs "all": both fill the button, so the 1 has to be easy to see
          <span className="pointer-events-none absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border border-transparent bg-accent tabular-nums text-[11px] font-bold text-paper">
            1
          </span>
        )}
      </span>
    </div>
  );
}

function Btn({ label, icon, onClick, on, size = "size-5" }: { label: string; icon: IconName; onClick: () => void; on?: boolean; size?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-pressed={on}
      // toggles (shuffle/repeat) show "on" as a filled ink circle — readable with any accent, in any theme
      className={`tap grid place-items-center rounded-full transition active:scale-90 ${
        on === undefined ? "text-ink/80 hover:text-ink" : on ? "size-8 bg-ink text-paper" : "size-8 text-ink/62 hover:text-ink"
      }`}
    >
      <Icon name={icon} className={size} />
    </button>
  );
}

function MiniProgress({ k, dur }: { k: string | null; dur: number }) {
  const time = useSongTime(k);
  return <div className="h-full bg-[var(--accent)]" style={{ width: `${(time / (dur || 1)) * 100}%` }} />;
}

/** Themed popup when the party host ends or leaves the party — stops music and notifies the listener anywhere in Mimo. */
function HostLeftModal() {
  const notice = useParty((p) => p.hostLeftNotice);
  if (!notice) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="host-left-title"
      className="fade-in fixed inset-0 z-[80] grid place-items-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={dismissHostLeft}
    >
      <div
        className="pop-in w-[min(92vw,360px)] rounded-[28px] border border-[var(--line)] bg-card p-6 text-center text-ink shadow-[0_24px_60px_rgb(0_0_0/0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-ink/10 text-ink">
          <Icon name="radio" className="size-7" />
        </div>
        <h2 id="host-left-title" className="text-[22px] font-bold tracking-tight">
          Party ended
        </h2>
        <p className="mt-2 text-[15px] leading-snug text-ink/70">{notice}</p>
        <div className="mt-6 flex gap-2.5">
          <Link
            prefetch={false}
            href="/party"
            onClick={dismissHostLeft}
            className="grid h-11 flex-1 place-items-center rounded-full bg-ink/12 text-[15px] font-semibold text-ink"
          >
            Party page
          </Link>
          <button
            onClick={dismissHostLeft}
            className="h-11 flex-1 rounded-full bg-ink text-[15px] font-semibold text-paper"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

function Scrubber({ sk: raw, thin, apple }: { sk: Seek; thin?: boolean; apple?: boolean }) {
  // the YouTube player returns undefined/NaN times before it's ready → keep the input controlled.
  // While dragging (`scrub !== null`), ignore the 250ms player poll so the thumb never snaps back under the finger.
  const time = useSongTime(raw.k);
  const [scrub, setScrub] = useState<number | null>(null);
  const dragging = useRef(false);
  const scrubVal = useRef<number | null>(null);
  const lockedGuest = useParty((p) => p.role === "guest" && p.status === "live" && !partyRules(p.members).open);
  const dur = Number.isFinite(raw.dur) ? raw.dur : 0;
  const shown = scrub ?? time;
  const sk = { ...raw, time: shown, dur };
  const p = `${(sk.time / (sk.dur || 1)) * 100}%`;
  const total = useLibrary((s) => s.settings.totalTime);
  const idle = !sk.dur; // no playable song (no key / not found yet): a dim, untouchable bar, no fake 0:00
  const startDrag = () => {
    if (lockedGuest || idle) return;
    dragging.current = true;
  };
  const onMove = (val: number) => {
    if (lockedGuest || idle) return;
    scrubVal.current = val;
    setScrub(val);
    if (!dragging.current) raw.seek(val);
  };
  const endDrag = () => {
    if (!dragging.current) return;
    dragging.current = false;
    const target = scrubVal.current;
    scrubVal.current = null;
    setScrub(null);
    if (target !== null && !lockedGuest) raw.seek(target);
  };
  const rangeProps = {
    type: "range" as const,
    min: 0,
    max: sk.dur || 1,
    step: 0.1,
    value: sk.time,
    disabled: idle || lockedGuest,
    "aria-label": "Seek",
    onPointerDown: startDrag,
    onTouchStart: startDrag,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onMove(Number(e.target.value)),
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onTouchEnd: endDrag,
    onTouchCancel: endDrag,
  };
  if (apple)
    return (
      <div className={`tabular-nums transition-opacity ${idle ? "pointer-events-none" : lockedGuest ? "pointer-events-none" : ""}`}>
        <input
          {...rangeProps}
          className={`range range-apple w-full ${idle ? "opacity-35" : ""}`}
          style={{ "--p": p } as CSSProperties}
        />
        <div className={`-mt-1 flex justify-between text-[12px] font-medium ${idle ? "text-white/70" : "text-white/90"}`}>
          <span>{idle ? "--:--" : fmt(sk.time)}</span>
          <span>{idle ? "--:--" : total ? fmt(sk.dur) : `-${fmt(Math.max(0, sk.dur - sk.time))}`}</span>
        </div>
      </div>
    );
  return (
    <div className={`flex items-center gap-2 tabular-nums text-ink/62 ${thin ? "text-[10px]" : "text-xs"} ${lockedGuest ? "pointer-events-none" : ""}`}>
      {!thin && <span className="w-9">{fmt(sk.time)}</span>}
      <input
        {...rangeProps}
        className="range flex-1"
        style={{ "--p": p } as CSSProperties}
      />
      {!thin && <span className="w-9 text-right">-{fmt(Math.max(0, sk.dur - sk.time))}</span>}
    </div>
  );
}

function Volume() {
  const volume = usePlayer((s) => s.volume);
  const setVolume = usePlayer((s) => s.setVolume);
  return (
    <div className="flex items-center gap-2">
      <Icon name="volume" className="size-4 text-ink/60" />
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        aria-label="Volume"
        onChange={(e) => setVolume(Number(e.target.value))}
        className="range w-24"
        style={{ "--p": `${volume * 100}%` } as CSSProperties}
      />
    </div>
  );
}

// what one tap on Repeat turns on, said out loud: a silent change looked like repeat not working
const REPEAT_NEXT = { off: "Repeat this song — it plays again and again", one: "Repeat all — the whole queue loops", all: "Repeat off" } as const;

function QueuePill({ icon, label, on, badge, onClick }: { icon: IconName; label: string; on: boolean; badge?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={on} title={label} className={`relative grid h-10 flex-1 place-items-center rounded-full transition-[background-color,color,scale] duration-200 ${on ? "bg-ink/85 text-paper" : "bg-ink/15 text-ink"}`}>
      <Icon name={icon} className="size-5" />
      {badge && <span className="absolute right-[26%] top-1 text-[10px] font-bold">1</span>}
    </button>
  );
}

/** The line being sung, above the time bar. Tap it for all the lyrics. */
function LyricLine({ cur, sk, onOpen }: { cur: Track; sk: Seek; onOpen: () => void }) {
  const { data } = useData(`lyrics:${cur.id}`, () => lyricsFor(cur));
  const follow = useLibrary((st) => st.settings.syncedLyrics);
  const t = useSongTime(sk.k) - useLibrary((st) => st.lyricShift[cur.id] ?? 0);
  const now = follow && data?.synced?.findLast((l) => l.t <= t + 0.25);
  const text = !data ? "" : data.instrumental ? "Instrumental" : !follow || !data.synced ? "Lyrics" : now ? now.text || "♪" : "♪";
  // the height is kept while there is nothing to show, so the controls never jump
  if (!text) return <div className="h-9 md:hidden" />;
  return (
    <button onClick={onOpen} aria-label="Open lyrics" className="flex h-9 w-full items-center gap-1 text-left text-[16px] font-medium opacity-80 md:hidden">
      <span key={text} className="np-swap truncate">
        {hasIndic(text) ? romanize(text) : text}
      </span>
      <Icon name="right" className="size-4 shrink-0 opacity-70" />
    </button>
  );
}

function QueueList() {
  const s = usePlayer(
    useShallow((st) => ({
      queue: st.queue,
      index: st.index,
      turn: st.turn,
      playNextCount: st.playNextCount,
      queuedCount: st.queuedCount,
      autoCount: st.autoCount,
      shuffle: st.shuffle,
      repeat: st.repeat,
      toggleShuffle: st.toggleShuffle,
      cycleRepeat: st.cycleRepeat,
      clearPlayNext: st.clearPlayNext,
      clearQueued: st.clearQueued,
      clearContext: st.clearContext,
      clearAutoplay: st.clearAutoplay,
      clearUpcoming: st.clearUpcoming,
      jumpTo: st.jumpTo,
      removeAt: st.removeAt,
      move: st.move,
      promoteNext: st.promoteNext,
    })),
  );
  // reorder by dragging the ⠿ handle (touch or mouse): the row follows the finger, the others slide aside
  const [drag, setDrag] = useState<{ from: number; y0: number; dy: number; h: number } | null>(null);
  const live = useRef(drag); // the drag as of the latest pointer event (state can lag a frame behind)
  const update = (d: typeof drag) => {
    live.current = d;
    setDrag(d);
  };
  const upcoming = s.queue.map((t, i) => ({ t, i })).slice(s.index + 1);
  // Select: tick songs, then act on all of them. Places in the queue, not ids: the same song can be in it twice.
  // `turn` is when they were ticked; the song changing moves every place, so the ticks are dropped with it.
  const [sel, setSel] = useState<{ turn: number; at: number[]; adding?: boolean } | null>(null);
  const picking = sel?.turn === s.turn && upcoming.length > 0 ? sel : null;
  const songs = picking ? picking.at.map((i) => s.queue[i]).filter(Boolean) : [];
  const count = `${songs.length} ${songs.length === 1 ? "song" : "songs"}`;
  const tick = (i: number) => setSel((p) => p && { ...p, at: p.at.includes(i) ? p.at.filter((x) => x !== i) : [...p.at, i].sort((a, b) => a - b) });
  const removePicked = () => [...picking!.at].reverse().forEach((i) => usePlayer.getState().removeAt(i)); // last first, so the places before it stay right
  const nextPicked = () => {
    removePicked();
    [...songs].reverse().forEach((t) => usePlayer.getState().playNext(t));
    toast(`${count} up next`);
    setSel(null);
  };
  // queue history: the last songs played (they stay in the queue before the current one), oldest first
  const showHistory = useLibrary((st) => st.settings.queueHistory);
  const autoplay = useLibrary((st) => st.settings.autoplay);
  const partyGuest = useParty((p) => p.role === "guest" && p.status === "live");
  const partyOpen = useParty((p) => partyRules(p.members).open);
  const canEditQueue = !partyGuest || partyOpen;
  const played = showHistory ? s.queue.map((t, i) => ({ t, i })).slice(Math.max(0, s.index - 25), Math.max(0, s.index)) : [];
  const cur = s.queue[s.index];
  const nowRow = useRef<HTMLLIElement>(null);
  // open on "Now playing", with the history above it (scroll up to see it)
  useEffect(() => {
    nowRow.current?.scrollIntoView({ block: "start" });
  }, [s.index]);
  const first = s.index + 1;
  const last = s.queue.length - 1;
  const target = drag ? Math.min(last, Math.max(first, drag.from + Math.round(drag.dy / drag.h))) : -1;
  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < i && i <= target) return -drag.h; // rows the dragged song passes move up…
    if (target <= i && i < drag.from) return drag.h; // …or down
    return 0;
  };
  const pnEnd = Math.min(s.playNextCount, upcoming.length);
  const qcEnd = Math.min(pnEnd + s.queuedCount, upcoming.length);
  const autoStart = Math.max(qcEnd, upcoming.length - s.autoCount);
  const playNextRows = upcoming.slice(0, pnEnd);
  const queuedRows = upcoming.slice(pnEnd, qcEnd);
  const contextRows = upcoming.slice(qcEnd, autoStart);
  const autoRows = upcoming.slice(autoStart);

  const contextAlbum = cur?.album && contextRows.every(({ t }) => t.album === cur.album) ? cleanTitle(cur.album) : "";
  const contextHeading = s.shuffle
    ? contextAlbum
      ? `Shuffled · ${contextAlbum}`
      : "Shuffled Playlist"
    : contextAlbum
      ? `Next from ${contextAlbum}`
      : "Continue Playing";

  const renderSectionHeader = (key: string, title: string, countN: number, onClear?: () => void, icon?: IconName) => (
    <li key={key} className="mt-3 flex items-center gap-2 px-2 pb-1 pt-1 first:mt-1">
      {icon && <Icon name={icon} className="size-3.5 shrink-0 text-accent" />}
      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold uppercase tracking-wider text-ink/65">
        {title} · {countN}
      </span>
      {canEditQueue && !picking && onClear && (
        <button onClick={onClear} className="tap shrink-0 text-[12px] font-medium text-ink/65 hover:text-ink">
          Clear
        </button>
      )}
    </li>
  );

  const renderRow = ({ t, i }: { t: Track; i: number }, badge?: string) => {
    const dragging = drag?.from === i;
    const rowContent = (
      <div className="group flex items-center gap-1 rounded-lg px-2 hover:bg-ink/5">
        <button className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left" aria-pressed={picking ? picking.at.includes(i) : undefined} onClick={() => (picking ? tick(i) : s.jumpTo(i))}>
          {picking && (
            <span aria-hidden className={`pop-in !origin-center grid size-6 shrink-0 place-items-center rounded-full ${picking.at.includes(i) ? "bg-ink text-paper" : "border-2 border-ink/35"}`}>
              {picking.at.includes(i) && <Icon name="check" className="size-4" />}
            </span>
          )}
          <img src={t.art.replace("600x600", "100x100")} alt="" draggable={false} className="cover size-12 rounded-lg object-cover" />
          <span className="min-w-0">
            <span className="block truncate text-[16px]">{t.title}</span>
            <span className="block truncate text-[14px] text-ink/60">
              {badge && <span className="font-semibold mr-1.5 text-[11px] text-accent">{badge} ·</span>}
              {t.artist}
            </span>
          </span>
        </button>
        {canEditQueue && (
          <span
            aria-label="Drag to reorder"
            title="Drag to reorder"
            className={`${picking ? "invisible" : ""} grid size-10 shrink-0 cursor-grab touch-none select-none place-items-center text-ink/62 hover:text-ink active:cursor-grabbing`}
            onPointerDown={(e) => {
              e.stopPropagation(); // the handle drags vertically; don't start the row's sideways swipe
              try {
                e.currentTarget.setPointerCapture(e.pointerId); // keep the moves if the finger leaves the handle
              } catch {}
              const h = e.currentTarget.closest("li")?.getBoundingClientRect().height ?? 56;
              update({ from: i, y0: e.clientY, dy: 0, h });
            }}
            onPointerMove={(e) => {
              const d = live.current;
              if (d?.from === i) update({ ...d, dy: e.clientY - d.y0 });
            }}
            onPointerUp={() => {
              const d = live.current;
              if (d) {
                const to = Math.min(last, Math.max(first, d.from + Math.round(d.dy / d.h)));
                if (to !== d.from) s.move(d.from, to);
              }
              update(null);
            }}
            onPointerCancel={() => update(null)}
          >
            <Icon name="drag" className="size-6" />
          </span>
        )}
      </div>
    );
    return (
      <li
        key={`${i}:${t.id}`}
        className={`relative ${dragging ? "z-10 scale-[1.03] rounded-xl bg-[var(--row,var(--page))] shadow-[0_8px_24px_rgba(0,0,0,0.35)]" : "transition-transform duration-200"}`}
        style={{ transform: `translateY(${dragging ? drag.dy : shift(i)}px)` }}
      >
        {canEditQueue ? (
          <Swipe
            dir="right"
            label="Remove"
            icon="trash"
            tone="ink"
            onSwipe={() => {
              if (s.removeAt(i)) toast(`“${t.title}” removed`, { art: t.art });
            }}
            alt={{
              label: "Play next",
              icon: "queue",
              tone: "accent",
              onSwipe: () => {
                s.promoteNext(i);
                toast(`“${t.title}” plays next`);
              },
            }}
          >
            {rowContent}
          </Swipe>
        ) : (
          rowContent
        )}
      </li>
    );
  };

  return (
    <>
      {!partyGuest && (
        <div className="mb-4 flex gap-2.5">
          <QueuePill icon="shuffle" label="Shuffle" on={s.shuffle} onClick={() => (s.toggleShuffle(), toast(s.shuffle ? "Shuffle off — original order restored" : "Shuffle on — playlist shuffled"))} />
          <QueuePill icon="repeat" label={s.repeat === "off" ? "Repeat off" : s.repeat === "one" ? "Repeat this song" : "Repeat all"} on={s.repeat !== "off"} badge={s.repeat === "one"} onClick={() => (s.cycleRepeat(), toast(REPEAT_NEXT[s.repeat]))} />
          <QueuePill icon="infinity" label="Autoplay similar songs" on={autoplay} onClick={() => (useLibrary.getState().setSettings({ autoplay: !autoplay }), toast(autoplay ? "Autoplay off" : "Autoplay on — similar songs follow your queue"))} />
        </div>
      )}
      <div className="mb-1 flex items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-tight">{picking ? (songs.length ? `${count} selected` : "Select songs") : "Up Next"}</span>
          {!picking && upcoming.length > 0 && (
            <span className="block truncate text-[14px] text-ink/60">
              {upcoming.length} {upcoming.length === 1 ? "song" : "songs"}
            </span>
          )}
        </span>
        {upcoming.length > 0 && canEditQueue && (
          <>
            {picking ? (
              <button onClick={() => setSel({ ...picking, at: songs.length === upcoming.length ? [] : upcoming.map(({ i }) => i) })} className="tap shrink-0 text-[15px] text-ink/75">
                {songs.length === upcoming.length ? "None" : "All"}
              </button>
            ) : (
              <button onClick={s.clearUpcoming} className="tap shrink-0 text-[15px] text-ink/75">
                Clear All
              </button>
            )}
            <button onClick={() => setSel(picking ? null : { turn: s.turn, at: [] })} className="tap shrink-0 text-[15px] font-medium">
              {picking ? "Done" : "Select"}
            </button>
          </>
        )}
      </div>
      <ol className="no-scrollbar -mx-2 min-h-0 flex-1 overflow-y-auto pb-6 [mask-image:linear-gradient(#000_88%,transparent)]">
        {played.length > 0 && <li className="font-semibold px-3 pb-1 pt-1 text-[12px] text-ink/62">Played</li>}
        {played.map(({ t, i }) => (
          <li key={`h${i}:${t.id}`}>
            <button onClick={() => s.jumpTo(i)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left opacity-55 hover:bg-ink/5 hover:opacity-100">
              <img src={t.art.replace("600x600", "100x100")} alt="" draggable={false} className="cover size-12 rounded-lg object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-[16px]">{t.title}</span>
                <span className="block truncate text-[14px] text-ink/60">{t.artist}</span>
              </span>
            </button>
          </li>
        ))}
        {cur && (played.length > 0 || upcoming.length > 0) && (
          <li ref={nowRow} className="px-2 md:pb-1 md:pt-2">
            {/* phones: the song is already at the top of the player */}
            <span className="hidden pb-1 text-[12px] font-semibold text-accent md:block">Now playing</span>
            <span className="hidden items-center gap-3 md:flex">
              <img src={cur.art.replace("600x600", "100x100")} alt="" className="cover size-12 rounded-lg object-cover" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{cur.title}</span>
                <span className="block truncate text-[14px] text-ink/60">{cur.artist}</span>
              </span>
            </span>
          </li>
        )}
        {!upcoming.length && <li className="py-8 text-center text-sm text-ink/62">Nothing up next. Use “Play Next” on any song.</li>}
        {playNextRows.length > 0 && (
          <>
            {renderSectionHeader("sec-next", "Play Next", playNextRows.length, s.clearPlayNext, "queue")}
            {playNextRows.map((row) => renderRow(row, "Next"))}
          </>
        )}
        {queuedRows.length > 0 && (
          <>
            {renderSectionHeader("sec-queue", "Next in Queue", queuedRows.length, s.clearQueued, "queueLast")}
            {queuedRows.map((row) => renderRow(row, "Queued"))}
          </>
        )}
        {contextRows.length > 0 && (
          <>
            {renderSectionHeader("sec-ctx", contextHeading, contextRows.length, s.clearContext, s.shuffle ? "shuffle" : undefined)}
            {contextRows.map((row) => renderRow(row))}
          </>
        )}
        {autoRows.length > 0 && (
          <>
            {renderSectionHeader("sec-auto", "Autoplay · Similar Songs", autoRows.length, s.clearAutoplay, "infinity")}
            {autoRows.map((row) => renderRow(row))}
          </>
        )}
      </ol>
      {picking && (
        <div className="mini-in flex shrink-0 gap-2 pb-2 pt-1">
          {(
            [
              ["queue", "Play next", nextPicked],
              ["plus", "Add to…", () => setSel({ ...picking, adding: true })],
              ["trash", "Remove", () => (removePicked(), toast(`Removed ${count}`), setSel(null))],
            ] as const
          ).map(([icon, label, run]) => (
            <button key={label} disabled={!songs.length} onClick={run} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink/15 text-[14px] font-medium transition-opacity disabled:opacity-40">
              <Icon name={icon} className="size-[18px]" /> {label}
            </button>
          ))}
        </div>
      )}
      {picking?.adding && (
        <>
          <button aria-label="Close menu" className="fade-in fixed inset-0 z-[70] cursor-default bg-black/30" onClick={() => setSel({ ...picking, adding: false })} />
          <div className="pop-in !origin-bottom glass-thick no-scrollbar fixed inset-x-6 bottom-[max(6rem,env(safe-area-inset-bottom))] z-[71] mx-auto max-h-[60vh] max-w-xs overflow-y-auto rounded-[28px] py-2">
            <PlaylistPicker tracks={songs} row="flex w-full items-center gap-3.5 px-5 py-3 text-left text-[16px] active:bg-ink/10" onDone={() => setSel(null)} />
          </div>
        </>
      )}
    </>
  );
}

type Tab = "lyrics" | "queue" | "artist";

/** Now Playing. Phones: the cover runs edge to edge and melts into its own colours; Lyrics and Playing Next shrink it
 *  into the corner. Computers: cover on the left, lyrics / queue / artist on the right. Shuffle and repeat are in the
 *  queue; sleep timer, radio, album / artist and share in the ⋯ menu. Motion: playerMotion.tsx. */
function NowPlaying({ cur, sk, prev, mode, why, onClose }: { cur: Track; sk: Seek; prev: () => void; mode: Mode; why?: string; onClose: () => void }) {
  const user = useAccount((a) => a.user);
  const hasKey = useLibrary((s) => !!(s.settings.ytKey || process.env.NEXT_PUBLIC_YT_KEY)) || (canSignIn && !!user);
  const playing = usePlayer((st) => st.playing);
  const liked = useLibrary((st) => st.liked.some((t) => t.id === cur.id));
  const rgb = useArtColor(cur.art);
  const mesh = useArtMesh(cur.art);
  const [tab, setTab] = useState<Tab>("lyrics");
  const [panelOpen, setPanelOpen] = useState(false); // phone: the panel takes the cover's place
  const [menu, setMenu] = useState(false);
  const [opened] = useState(cur.art); // a new cover fades in; the one you opened with must be there for the flight
  const fade = cur.art === opened ? "" : "np-mesh";
  const showLine = useLibrary((st) => st.settings.lyricLine);
  const showFrom = useLibrary((st) => st.settings.playingFrom);
  const focus = useLibrary((st) => st.settings.lyricFocus);
  const [speaker, setSpeaker] = useState<string | null>(null); // where the sound comes out; null on the website
  useEffect(() => output.watch(setSpeaker), []);
  const { root, close, handlers } = useMorph(panelOpen, !panelOpen && !menu, onClose);
  useBack(BACK_EVENT, () => (menu ? setMenu(false) : panelOpen ? setPanelOpen(false) : close()));
  const escRef = useRef(() => {});
  useEffect(() => {
    escRef.current = () => (menu ? setMenu(false) : close());
  });
  useEffect(() => {
    document.documentElement.setAttribute("data-np-open", "1");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && escRef.current();
    addEventListener("keydown", onKey);
    return () => {
      document.documentElement.removeAttribute("data-np-open");
      removeEventListener("keydown", onKey);
    };
  }, []);
  // Lyrics on a phone: a few seconds without a touch and the buttons fade away, so the words get the whole screen
  const [still, setStill] = useState(false);
  const singing = focus && panelOpen && tab === "lyrics" && playing && !menu;
  useEffect(() => {
    if (!singing) return;
    let t = 0;
    const wake = () => {
      clearTimeout(t);
      setStill(false);
      t = window.setTimeout(() => setStill(true), 4500);
    };
    wake();
    const events = ["pointerdown", "keydown", "wheel"] as const;
    events.forEach((e) => addEventListener(e, wake, { passive: true }));
    return () => {
      clearTimeout(t);
      events.forEach((e) => removeEventListener(e, wake));
    };
  }, [singing]);
  const quiet = singing && still;
  const openTab = (t: Tab) => {
    if (panelOpen && tab === t) setPanelOpen(false);
    else {
      setTab(t);
      setPanelOpen(true);
    }
  };
  const round = "grid size-9 shrink-0 place-items-center rounded-full bg-white/15 text-white";
  // "Hukum (From "Jailer")" → title "Hukum", and "Jailer" goes in the line above; "… - Single" albums lose the suffix
  const title = cleanTitle(cur.title);
  const from = cur.title.match(/\(from\s+["“]?([^"”)]+)["”]?\)/i)?.[1] ?? cleanTitle(cur.album);
  const big = cur.art.replace("600x600", "1000x1000"); // edge to edge on a phone is over 1000 real pixels

  const meta = (small?: boolean) => (
    <div className="flex items-center gap-3">
      {/* the cover lands here (useMorph) */}
      {small && <button data-corner onClick={() => setPanelOpen(false)} aria-label="Show the cover" className="size-16 shrink-0" />}
      <div key={cur.id} className="np-swap min-w-0 flex-1">
        <Marquee text={title} className={`font-semibold tracking-tight text-white ${small ? "text-[17px]" : "text-[22px] leading-tight"}`} />
        {cur.artistId ? (
          <Link prefetch={false} href={`/artist?id=${cur.artistId}`} onClick={onClose} className={`block truncate text-[color:var(--tone)] opacity-75 hover:underline ${small ? "text-[15px]" : "text-[19px]"}`}>
            {cur.artist}
          </Link>
        ) : (
          // imported songs (Spotify) have no artist page in Apple's catalogue
          <p className={`truncate text-[color:var(--tone)] opacity-75 ${small ? "text-[15px]" : "text-[19px]"}`}>{cur.artist}</p>
        )}
      </div>
      {!small && (
        <button onClick={() => (navigator.vibrate?.(12), useLibrary.getState().toggleLike(cur))} aria-label={liked ? "Unlove" : "Love"} aria-pressed={liked} className={round}>
          <Icon key={String(liked)} name={liked ? "heart" : "heartOutline"} className={`size-5 ${liked ? "pop-in !origin-center" : ""}`} />
        </button>
      )}
      <button onClick={() => setMenu(true)} aria-label="More options" className={round}>
        <Icon name="more" className="size-5" />
      </button>
    </div>
  );
  const panel = (
    <>
      {tab === "lyrics" && <LyricsPanel cur={cur} sk={sk} synced={mode !== "finding"} quiet={quiet} />}
      {tab === "queue" && <QueueList />}
      {tab === "artist" && <ArtistPanel cur={cur} onClose={onClose} />}
    </>
  );

  return (
    <div
      ref={root}
      // phones: the sheet owns vertical touches while it can be pulled (nothing scrolls in it then)
      // --cover / --drop: framed Spotify-style square artwork centered below "Playing from …" and above the title
      style={{ "--cover": "min(calc(100vw - 3.5rem), 44dvh)", "--drop": "clamp(calc(env(safe-area-inset-top) + 48px), calc(50dvh - var(--cover) * 0.5 - 125px), calc(env(safe-area-inset-top) + 88px))", "--tone": rgb ? `rgb(${inkTone(richer(rgb)).join(" ")})` : "#fff" } as CSSProperties}
      className={`theme-dark fixed inset-0 z-50 select-none overflow-clip text-white [--row:rgb(58_58_62)] ${!panelOpen && !menu ? "max-md:touch-none" : ""}`}
      {...handlers}
    >
      <div data-np="bg" className="absolute inset-0 overflow-hidden" style={{ backgroundColor: `rgb(${(rgb ? pageTint(rgb, true) : [18, 18, 18]).join(" ")})` }}>
        <Backdrop mesh={mesh} />
        {/* steady contrast for the controls, whatever the cover */}
        <div className={`absolute inset-0 bg-gradient-to-b from-black/10 via-black/15 to-black/40 transition-opacity duration-500 ${panelOpen ? "opacity-100" : "opacity-40"}`} />
      </div>

      <div data-np="cover" aria-hidden className="pointer-events-none absolute inset-x-0 top-[var(--drop)] mx-auto aspect-square w-[var(--cover)] origin-top-left will-change-transform md:hidden">
        <div className="absolute inset-0 overflow-hidden rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
          <img key={cur.art} src={big} alt="" className={`${fade} size-full bg-cover object-cover`} style={{ backgroundImage: `url("${cur.art}")` }} />
        </div>
        <img key={`s${cur.art}`} src={cur.art} alt="" className={`${fade} absolute inset-0 size-full rounded-[14%] object-cover`} />
      </div>

      <div data-np="ui" className="absolute inset-0 mx-auto flex max-w-6xl flex-col px-7 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.25rem,env(safe-area-inset-top))] md:px-10 md:pt-5">
        {/* phones: press and pull down to close (a mouse/finger tap does nothing; Enter/Space still closes) */}
        <button
          data-grab
          onClick={(e) => e.detail === 0 && close()}
          aria-label="Close Now Playing (pull down)"
          className="mx-auto flex h-7 w-32 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing md:hidden"
        >
          <span className="h-[5px] w-11 rounded-full bg-white/60" />
        </button>
        <div className={`relative flex shrink-0 items-center justify-center md:mb-4 ${panelOpen ? "max-md:hidden" : ""}`}>
          <Link
            prefetch={false}
            href={cur.albumId ? `/album?id=${cur.albumId}` : "#"}
            onClick={(e) => (cur.albumId ? onClose() : e.preventDefault())}
            className={`${showFrom ? "" : "invisible"} block max-w-[75%] truncate text-center text-[13px] font-medium text-white/85 [text-shadow:0_1px_8px_rgb(0_0_0/0.5)] ${cur.albumId ? "hover:underline" : "cursor-default"}`}
          >
            Playing from {from}
          </Link>
          <button
            onClick={() => close()}
            aria-label="Close Now Playing"
            title="Close (Esc)"
            className="hidden md:grid absolute right-0 size-9 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-14">
          <div className="flex min-h-0 flex-col">
            {panelOpen && (
              <div className="flex min-h-0 flex-1 flex-col pt-2 md:hidden">
                {/* the title row can be pulled down too: the panel under it scrolls */}
                <div data-grab className="mb-4 touch-none">
                  {meta(true)}
                </div>
                <div key={tab} className="np-swap flex min-h-0 flex-1 flex-col">
                  {panel}
                </div>
              </div>
            )}
            <div className={`flex min-h-0 flex-col justify-end max-md:max-h-[calc(var(--drop)_+_var(--cover)_+_4.5rem_-_env(safe-area-inset-top))] max-md:grow-[9999] max-md:basis-0 md:flex-1 md:justify-center ${panelOpen ? "max-md:hidden" : ""}`}>
              {/* computers: the cover sits in the page */}
              <img
                src={big}
                alt=""
                className={`mx-auto aspect-square w-full max-w-[min(100%,28rem,52vh)] rounded-xl object-cover shadow-[0_24px_60px_rgba(0,0,0,0.5)] transition-transform duration-500 ease-[cubic-bezier(0.215,0.61,0.355,1)] max-md:hidden ${playing ? "" : "scale-[0.88]"}`}
              />
              <div className="mx-auto w-full max-w-[28rem] md:mt-6">{meta()}</div>
            </div>

            {/* phones: the title stops right under the cover (max-h above); height left over is shared out between the controls */}
            <div className={`mx-auto mt-[2.2dvh] w-full max-w-[28rem] shrink-0 ${panelOpen ? "" : "max-md:flex max-md:grow max-md:flex-col max-md:justify-between"} text-[color:var(--tone)] transition-colors duration-700`}>
              <div inert={quiet} className={panelOpen ? `grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.3,0.7,0.2,1)] md:!grid-rows-[1fr] md:!opacity-100 ${quiet ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]"}` : "contents"}>
              <div className={panelOpen ? "min-h-0 overflow-hidden" : "contents"}>
              {!panelOpen && showLine && <LyricLine cur={cur} sk={sk} onOpen={() => openTab("lyrics")} />}
              <Scrubber sk={sk} apple />
              {mode === "finding" ? (
                <p className="mt-1 text-center text-[12px] text-white/65">Finding full song…</p>
              ) : (
                isLocal(cur) && <p className="mt-1 text-center text-[12px] text-white/65">On this device · offline</p>
              )}
              {why &&
                (!hasKey && canSignIn ? (
                  <GoogleButton className="mx-auto mt-3 h-11! text-[15px]!" />
                ) : !hasKey ? (
                  // one slim line instead of a box: the controls don't jump down
                  <Link prefetch={false} href="/settings?s=youtube" onClick={onClose} className="mx-auto mt-1 block w-fit max-w-full truncate whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-[12px] font-medium text-white/85">
                    Add YouTube key to play full songs →
                  </Link>
                ) : (
                  <p className="mt-1 truncate text-center text-[12px] text-white/65" title={why}>
                    {why}
                  </p>
                ))}
              {useParty.getState().audioBlocked && (
                <button
                  onClick={() => window.dispatchEvent(new Event("mimo:retry-audio"))}
                  className="mx-auto mt-2 flex items-center gap-2 rounded-full bg-accent px-4 py-1.5 text-[13px] font-semibold text-white"
                >
                  <Icon name="play" className="size-4" /> Tap to hear music in sync
                </button>
              )}
              <div className="my-[3.4dvh] flex items-center justify-between px-5">
                <SkipButton back label="Previous" onClick={prev} className="np-btn" icon="size-[52px]" />
                <button onClick={() => (navigator.vibrate?.(8), guestTogglePlay())} aria-label={playing ? "Pause" : "Play"} className="np-btn">
                  <PlayPause playing={playing} className="size-[64px]" />
                </button>
                <SkipButton label="Next" onClick={() => usePlayer.getState().next()} className="np-btn" icon="size-[52px]" />
              </div>
              {/* phones: these open in the cover's place */}
              <div className="pb-1 md:hidden">
                <div className="flex items-center justify-between px-9">
                  {(
                    [
                      ["lyrics", "lyricsBubble", "Lyrics"],
                      // the app has the output picker here ("About the artist" is in the ⋯ menu); the website can't have one
                      speaker === null ? ["artist", "mic", "About the artist"] : ["output", "output", `Sound output: ${speaker}`],
                      ["queue", "list", "Playing Next"],
                    ] as [Tab | "output", IconName, string][]
                  ).map(([t, icon, label]) => {
                    const on = panelOpen && tab === t;
                    return (
                      <button
                        key={t}
                        onClick={() => (t === "output" ? output.open() : openTab(t))}
                        aria-label={label}
                        aria-pressed={t === "output" ? undefined : on}
                        className={`grid size-11 place-items-center rounded-[13px] transition-[background-color,color,scale] duration-200 ${on ? "bg-[var(--tone)] text-black/80" : "opacity-80"}`}
                      >
                        <Icon name={icon} className="size-[26px]" />
                      </button>
                    );
                  })}
                </div>
                {speaker !== null && <p className="truncate text-center text-[12px] opacity-60">{speaker}</p>}
              </div>
              </div>
              </div>
            </div>
          </div>

          {/* right (desktop): lyrics / up next / artist */}
          <div className="hidden min-h-0 flex-col md:flex md:h-[min(80vh,44rem)] md:self-center">
            <div className="mb-4 flex items-center gap-2">
              {(
                [
                  ["lyrics", "Lyrics"],
                  ["queue", "Up Next"],
                  ["artist", "Artist"],
                ] as const
              ).map(([t, label]) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={`rounded-full px-4 py-1.5 text-[14px] font-medium transition ${tab === t ? "bg-white text-black" : "bg-white/10 text-white/75 hover:text-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex min-h-0 flex-1 flex-col">{panel}</div>
          </div>
        </div>
      </div>

      {menu && (
        <SongMenu
          cur={cur}
          onClose={() => setMenu(false)}
          closePlayer={onClose}
          showArtist={() => {
            setMenu(false);
            setTab("artist");
            setPanelOpen(true);
          }}
        />
      )}
    </div>
  );
}

/** The ⋯ menu in Now Playing: a frosted-glass sheet (Apple Music style). */
function SongMenu({ cur, onClose, closePlayer, showArtist }: { cur: Track; onClose: () => void; closePlayer: () => void; showArtist: () => void }) {
  const s = usePlayer(
    useShallow((st) => ({
      sleepAt: st.sleepAt,
      sleepAfterTrack: st.sleepAfterTrack,
      clearUpcoming: st.clearUpcoming,
      setSleep: st.setSleep,
    })),
  );
  const saved = useLibrary((st) => st.songs.some((t) => t.id === cur.id));
  const [sleepOpen, setSleepOpen] = useState(false);
  const [picking, setPicking] = useState(false); // "Add to Library" → where?
  const [now] = useState(Date.now); // when the menu opened: minutes left on the sleep timer
  const row = "flex w-full items-center gap-4 px-5 py-3 text-left text-[17px] text-white active:bg-white/10";
  const act = (fn: () => void) => () => (fn(), onClose());
  const line = <div className="mx-5 my-1 h-px bg-white/15" />;

  const share = () => void shareSong(cur);
  const shift = useLibrary((st) => st.lyricShift[cur.id] ?? 0);
  const inParty = useParty((p) => p.status === "live");
  const small = "rounded-full px-3 py-1.5 text-[14px] text-white active:bg-white/25";
  const radio = () => {
    // fresh songs like this one after it (Autoplay's picks), replacing what was up next
    s.clearUpcoming();
    toast("Starting radio…");
    lineUp(cur);
  };

  return (
    <>
      <button aria-label="Close menu" className="fade-in fixed inset-0 z-[70] cursor-default bg-black/30" onClick={onClose} />
      <div className="pop-in !origin-bottom-right glass-thick no-scrollbar fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-[71] max-h-[78vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-[28px] py-2 md:right-10">
        <button onClick={act(share)} className="flex w-full flex-col items-center gap-1 py-3 text-[15px] text-white active:bg-white/10">
          <Icon name="share" className="size-6" />
          Share
        </button>
        {line}
        <button onClick={act(radio)} className={row}>
          <Icon name="radio" className="size-6 text-white/80" /> Start radio
        </button>
        <button onClick={() => setPicking((o) => !o)} className={row}>
          <Icon name={saved ? "check" : "plus"} className="size-6 text-white/80" /> {saved ? "In Library" : "Add to Library"}
          <Icon name="right" className={`ml-auto size-5 text-white/50 transition ${picking ? "rotate-90" : ""}`} />
        </button>
        {picking && (
          <div className="mx-3 mb-1 rounded-2xl bg-white/10 py-1">
            <LibraryPicker track={cur} row="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] text-white active:bg-white/10" onDone={onClose} />
          </div>
        )}
        {line}
        <Link prefetch={false} href="/party" onClick={() => (onClose(), closePlayer())} className={row}>
          <Icon name="people" className="size-6 shrink-0 text-white/80" />
          <span className="min-w-0">
            Listen together
            <span className="block truncate text-[13px] text-white/50">Same song on friends&apos; phones, in sync</span>
          </span>
        </Link>
        {cur.albumId && (
          <Link prefetch={false} href={`/album?id=${cur.albumId}`} onClick={() => (onClose(), closePlayer())} className={row}>
            <Icon name="library" className="size-6 shrink-0 text-white/80" />
            <span className="min-w-0">
              Open album
              <span className="block truncate text-[13px] text-white/50">{cur.album}</span>
            </span>
          </Link>
        )}
        {cur.artistId && (
          <Link prefetch={false} href={`/artist?id=${cur.artistId}`} onClick={() => (onClose(), closePlayer())} className={row}>
            <Icon name="mic" className="size-6 shrink-0 text-white/80" />
            <span className="min-w-0">
              Open artist
              <span className="block truncate text-[13px] text-white/50">{cur.artist}</span>
            </span>
          </Link>
        )}
        <button onClick={showArtist} className={row}>
          <Icon name="info" className="size-6 text-white/80" /> About the artist
        </button>
        {line}
        {hasVersions(cur) && !inParty && (
          <button onClick={act(() => openVersions(cur))} className={row}>
            <Icon name="video" className="size-6 shrink-0 text-white/80" />
            <span className="min-w-0">
              Wrong version?
              <span className="block truncate text-[13px] text-white/50">Pick the right one from YouTube</span>
            </span>
          </button>
        )}
        <button onClick={act(() => (useLibrary.getState().dislike(cur), toast("Autoplay and radio will leave this song out")))} className={row}>
          <Icon name="mute" className="size-6 text-white/80" /> Suggest less
        </button>
        <div className="flex items-center gap-4 px-5 py-2 text-[17px] text-white">
          <Icon name="lyrics" className="size-6 shrink-0 text-white/80" />
          <span className="min-w-0 flex-1">
            Lyrics timing
            <span className="block truncate text-[13px] text-white/50">{shift ? `${Math.abs(shift)}s ${shift > 0 ? "later" : "earlier"}` : "As supplied"}</span>
          </span>
          <button aria-label="Lyrics half a second earlier" onClick={() => useLibrary.getState().setLyricShift(cur.id, Math.max(-15, shift - 0.5))} className="grid size-10 place-items-center rounded-full bg-white/15 text-[20px] active:bg-white/25">−</button>
          <button aria-label="Lyrics half a second later" onClick={() => useLibrary.getState().setLyricShift(cur.id, Math.min(15, shift + 0.5))} className="grid size-10 place-items-center rounded-full bg-white/15 text-[20px] active:bg-white/25">+</button>
        </div>
        <button onClick={() => setSleepOpen((o) => !o)} className={row}>
          <Icon name="moon" className="size-6 text-white/80" /> Sleep timer
          <span className="ml-auto text-[14px] text-white/50">{s.sleepAt ? `${Math.max(0, Math.ceil((s.sleepAt - now) / 60_000))}m` : s.sleepAfterTrack ? "End of song" : "Off"}</span>
        </button>
        {sleepOpen && (
          <div className="flex flex-wrap gap-2 px-5 pb-3">
            {SLEEP.map(([v, label]) => (
              <button
                key={label}
                onClick={act(() => {
                  s.setSleep(v);
                  toast(v === null ? "Sleep timer off" : `Stops after ${label.toLowerCase()}`);
                })}
                className="rounded-full bg-white/15 px-3 py-1.5 text-[14px] text-white active:bg-white/25"
              >
                {label}
              </button>
            ))}
            <button
              onClick={async () => {
                const m = Math.round(Number(await askText("Stop after how many minutes?", "90", "Start")));
                if (!(m > 0 && m <= 720)) return;
                s.setSleep(m);
                toast(`Stops after ${m} minutes`);
                onClose();
              }}
              className={`${small} bg-white/15`}
            >
              Custom
            </button>
          </div>
        )}
      </div>
    </>
  );
}

/** Apple Music–style lyrics: the current line is bright and each word fills as it's sung (lib/lyricFlow.ts has the timing),
 *  the rest are dimmed and softly blurred, and the whole sheet glides so the current line sits near the top. It moves
 *  with Reduce Motion on too (owner's choice: standing still, the words don't follow the song); Android's own setting stops it. */
function LyricsPanel({ cur, sk, synced, quiet }: { cur: Track; sk: Seek; synced: boolean; quiet?: boolean }) {
  const { data, error, loading } = useData(`lyrics:${cur.id}`, () => lyricsFor(cur));
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const playing = usePlayer((s) => s.playing);
  const lines = data?.synced;
  const shift = useLibrary((st) => st.lyricShift[cur.id] ?? 0); // your own timing for this song
  const time = useSongTime(sk.k) - shift;
  const opts = useLibrary((st) => st.settings);
  const live = synced && opts.syncedLyrics && !!lines;
  const blurOthers = opts.blurLyrics && !opts.reduceBlur;
  // Telugu / Tamil / Hindi… lyrics are always shown in English letters
  const show = (text: string) => (hasIndic(text) ? romanize(text) : text);
  const rows = useMemo(() => (live ? flow(lines) : []), [live, lines]);
  const active = useFlow(rows, time, playing, sheet);
  const nowSrc = Math.max(0, rows[active]?.src ?? 0);
  const words = lines ? lines.map((l) => l.text) : (data?.plain?.split("\n") ?? null);
  const to = opts.translateTo;
  const tr = useData(opts.translate && words ? `translate:${cur.id}:${to}` : null, () => translate(cur.id, words!, to));
  const said = tr.data && tr.data.from !== to ? tr.data.lines : null; // already in that language: nothing to add
  const [sharing, setSharing] = useState(false);
  const language = LANGUAGES.find(([id]) => id === to)?.[1] ?? "English";
  const duet = !!lines?.some((l) => l.right);
  const size = { s: "text-[23px] md:text-[30px]", m: "text-[28px] md:text-[36px]", l: "text-[34px] md:text-[42px]" }[opts.lyricSize];
  // "Sync": another cut of the song starts its singing earlier or later than the album. Tap the line you hear.
  const [syncing, setSyncing] = useState(false);
  const otherCut = live && sk.dur > 0 && Math.abs(sk.dur - cur.duration) > 1.5 && !shift;
  const syncTo = (l: { t: number }) => {
    const heard = timeNow(sk.k) - 0.4; // you tap a moment after you hear it
    useLibrary.getState().setLyricShift(cur.id, Math.round((heard - l.t) * 10) / 10);
    setSyncing(false);
    toast("Lyrics synced for this song");
  };

  // Apple-style line change: the sheet jumps to its new spot, then every visible line is animated
  // back from where it was (FLIP) with a small stagger down the list — the current line rises first
  // and the lines below ripple up after it. Web Animations, so a CSS transition can't be skipped.
  const lastY = useRef<number | null>(null);
  useEffect(() => {
    const b = box.current;
    const s = sheet.current;
    if (!b || !s || !live) return;
    const target = () => {
      const el = s.querySelector<HTMLElement>(`[data-i="${Math.max(0, active)}"]`);
      return el ? -(el.offsetTop - b.clientHeight * 0.28) : null;
    };
    const y = target();
    if (y === null) return;
    const from = lastY.current;
    s.style.transform = `translate3d(0, ${y}px, 0)`;
    lastY.current = y;

    const calm =
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delta = from === null ? 0 : from - y; // how far each line has to travel to land in its new spot
    if (!calm && delta && Math.abs(delta) < b.clientHeight * 1.5) {
      const lo = Math.max(0, active - 3);
      const hi = active + 9; // only lines that can be on screen
      const moving = [...s.querySelectorAll<HTMLElement>("[data-i]")].slice(lo, hi + 1).map((el) => {
        const old = el.getAnimations().find((a) => a.id === "lyric-glide");
        // still gliding from the line before: go on from where it is, or quick lines would jerk
        return { el, old, on: old ? parseFloat(getComputedStyle(el).translate.split(" ")[1]) || 0 : 0 };
      });
      moving.forEach(({ el, old, on }) => {
        const i = Number(el.dataset.i);
        old?.cancel();
        const anim = el.animate([{ translate: `0 ${delta + on}px` }, { translate: "0 0" }], {
          duration: 720,
          delay: Math.max(0, i - active + 1) * 45, // ripple: lines further down start a beat later
          easing: "cubic-bezier(0.25, 1, 0.5, 1)",
          fill: "backwards",
        });
        anim.id = "lyric-glide";
      });
    }

    // re-place without animating when the panel appears or changes size (phone "Lyrics" tap, resize)
    const ro = new ResizeObserver(() => {
      const ny = target();
      if (ny !== null) {
        s.style.transform = `translate3d(0, ${ny}px, 0)`;
        lastY.current = ny;
      }
    });
    ro.observe(b);
    return () => ro.disconnect();
  }, [active, live, data, said, size]);

  if (loading) return <p className="text-[14px] text-ink/62">finding the words…</p>;
  if (error) return <p className="text-[14px] text-ink/62">couldn&apos;t reach the lyrics service.</p>;
  if (!data) return <p className="text-[14px] text-ink/62">no lyrics found for this one.</p>;
  const under = (i: number) => said?.[i] && <span className="mt-1 block text-[0.62em] font-semibold leading-snug tracking-normal opacity-70">{said[i]}</span>;
  const round = "grid size-9 shrink-0 place-items-center rounded-full transition-colors";
  const tools = (
    <>
    <div inert={quiet} className={`flex shrink-0 items-center gap-2.5 transition-opacity duration-500 ${quiet ? "opacity-0 md:opacity-100" : ""}`}>
      <p role="status" className="min-w-0 flex-1 truncate text-[13px] text-ink/62">
        {syncing ? "Tap the line you hear" : otherCut ? "Words off? Tap the clock" : opts.translate && tr.loading ? "Translating…" : opts.translate && tr.error ? "Couldn't translate this one" : opts.translate && tr.data && !said ? `Already in ${language}` : said ? `Translated to ${language} by Google` : `Lyrics by ${data?.source ?? "LRCLIB"}`}
      </p>
      <button onClick={() => useLibrary.getState().setSettings({ translate: !opts.translate })} aria-pressed={opts.translate} aria-label={`Translate to ${language}`} className={`${round} ${opts.translate ? "bg-ink/85 text-paper" : "bg-ink/15"}`}>
        <Icon name="translate" className="size-5" />
      </button>
      {live && (
        <button onClick={() => setSyncing((v) => !v)} aria-pressed={syncing} aria-label="Sync the lyrics to the song" className={`${round} ${syncing ? "bg-ink/85 text-paper" : "bg-ink/15"}`}>
          <Icon name="clock" className="size-5" />
        </button>
      )}
      <button onClick={() => setSharing(true)} aria-label="Share lyrics" className={`${round} bg-ink/15`}>
        <Icon name="share" className="size-5" />
      </button>
    </div>
    {sharing && words && <LyricShare cur={cur} lines={words.map(show)} at={nowSrc} onClose={() => setSharing(false)} />}
    </>
  );
  if (data.instrumental) return <p className="text-[14px] text-ink/62">♪ instrumental — just vibe.</p>;

  if (syncing && lines)
    return (
      <>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-10 [mask-image:linear-gradient(#000_88%,transparent)]">
          {lines.map((l, i) => l.text && (
            <button key={i} ref={i === nowSrc ? (el) => el?.scrollIntoView({ block: "center" }) : undefined} onClick={() => syncTo(l)} className={`block w-full rounded-xl px-3 py-2.5 text-left text-[21px] font-bold leading-snug tracking-tight active:bg-ink/20 ${i === nowSrc ? "bg-ink/10" : "text-ink/80"}`}>
              {show(l.text)}
            </button>
          ))}
        </div>
        {tools}
      </>
    );
  if (!live)
    return (
      <>
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-10 pr-2 [mask-image:linear-gradient(#000_88%,transparent)]">
        {lines ? (
          lines.map((l, i) => (
            <p key={i} className={`py-1.5 font-extrabold leading-snug tracking-tight text-ink/80 ${size} ${l.right ? "text-right" : ""}`}>
              {show(l.text) || "♪"}
              {under(i)}
            </p>
          ))
        ) : (
          words?.map((l, i) => (
            <p key={i} className="min-h-[1em] text-[19px] font-medium leading-relaxed text-ink/85">
              {show(l)}
              {under(i)}
            </p>
          ))
        )}
        {lines && opts.syncedLyrics && <p className="text-[14px] text-ink/62 mt-3 text-[17px]">lyrics move with the music on full songs</p>}
      </div>
      {tools}
      </>
    );

  return (
    <>
      <div
        ref={box}
        className="relative min-h-0 flex-1 overflow-hidden [mask-image:linear-gradient(transparent,black_10%,black_75%,transparent)]"
      >
        <div ref={sheet} className="lyric-flow">
          {rows.map((l, i) => {
            const d = i - active;
            const isNow = d === 0;
            const near = Math.abs(d) <= 6; // blur is costly: only near lines get it
            const style: CSSProperties = {
              opacity: isNow ? 1 : d < 0 ? 0.28 : Math.max(0.22, 0.6 - d * 0.07),
              filter: blurOthers && !isNow && near ? `blur(${Math.min(2.2, Math.abs(d) * 0.55)}px)` : undefined,
              transform: `scale(${isNow ? 1 : 0.94})`,
            };
            return (
              <button
                key={i}
                data-i={i}
                onClick={() => sk.seek(Math.max(0, l.t + shift))}
                style={style}
                className={`block w-full py-2.5 font-extrabold leading-[1.18] tracking-tight transition-[opacity,filter,transform] duration-[600ms] ease-[cubic-bezier(0.25,1,0.5,1)] hover:!opacity-90 hover:![filter:none] ${size} ${l.right ? "origin-right pl-[14%] text-right" : `origin-left text-left ${duet ? "pr-[14%]" : ""}`}`}
              >
                {l.src >= 0 ? (
                  <span className={isNow ? "lyric-now" : undefined}>
                    {l.pieces.map((p, k) => <span key={k} data-p>{show(p.text)}</span>)}
                  </span>
                ) : (
                  // nobody sings: three dots that fill until the words come back
                  <span className={`inline-flex gap-2 py-2 ${isNow ? "lyric-now lyric-dots" : ""}`} aria-label="Instrumental break">
                    {l.pieces.map((_, k) => <span key={k} data-p className="size-3 rounded-full bg-ink" />)}
                  </span>
                )}
                {l.src >= 0 && under(l.src)}
              </button>
            );
          })}
          <div className="h-[60vh]" aria-hidden />
        </div>
      </div>
      {tools}
    </>
  );
}

/** The song's position right now, for a tap. */
const timeNow = (k: string | null) => (useClock.getState().key === k ? useClock.getState().time : 0);

/** Which row is on, and its words filling 60 times a second. The players report the time ~4 times a second, so it's carried
 *  on in between, at most 0.3 s (buffering can't make the words run ahead). The fill is written straight to the page: React
 *  draws the panel again only when the line changes. */
function useFlow(rows: Row[], time: number, playing: boolean, sheet: RefObject<HTMLDivElement | null>) {
  const [active, setActive] = useState(-1);
  const base = useRef({ time, at: 0 });
  const last = useRef(-1);
  const onScreen = useForeground(); // no 60fps lyric clock while the screen is off
  useLayoutEffect(() => {
    base.current = { time, at: performance.now() };
  }, [time]);
  useLayoutEffect(() => {
    if (!onScreen) return;
    let raf = 0;
    const draw = () => {
      const b = base.current;
      const guess = b.time + (playing ? Math.min(0.3, (performance.now() - b.at) / 1000) : 0);
      // only forward: a report landing a hair behind would flick the line back and forth. Real jumps (>1 s) still count
      const t = (last.current = last.current < 0 || guess > last.current || last.current - guess > 1 ? guess : last.current);
      const i = rowAt(rows, t);
      setActive(i);
      sheet.current?.querySelectorAll<HTMLElement>(`[data-i="${i}"] [data-p]`).forEach((el, k) => {
        const p = rows[i]?.pieces[k];
        if (p) el.style.setProperty("--p", sung(p, t).toFixed(3));
      });
      if (playing) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [rows, playing, onScreen, sheet, playing ? 0 : time]); // eslint-disable-line react-hooks/exhaustive-deps -- paused: once per report (a seek)
  return Math.min(active, rows.length - 1);
}

function ArtistPanel({ cur, onClose }: { cur: Track; onClose: () => void }) {
  const { data, loading } = useData(`bio:${cur.artist}`, () => getBio(cur.artist));
  const facts = [
    ["Album", cur.album],
    ["Released", cur.year],
    ["Genre", cur.genre],
    ["Length", fmt(cur.duration)],
  ].filter(([, v]) => v);

  return (
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-6">
      <div className="overflow-hidden rounded-2xl bg-card">
        {data?.image && <img src={data.image} alt="" className="h-56 w-full border-b border-[var(--line)] object-cover object-top" />}
        <div className="p-5">
          <p className="text-[13px] text-ink/62 mb-1">About the artist</p>
          <p className="font-bold tracking-tight mb-3 text-[24px]">{data?.title ?? cur.artist.split(/,|&/)[0]}</p>
          {loading ? (
            <p className="text-[14px] text-ink/62">reading up on them…</p>
          ) : data ? (
            <p className="line-clamp-[10] text-[15px] leading-relaxed text-ink/80">{data.extract}</p>
          ) : (
            <p className="text-[14px] text-ink/62">no bio found yet.</p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            {cur.artistId && (
              <Link prefetch={false} href={`/artist?id=${cur.artistId}`} onClick={onClose} className={btnPrimary}>
                All their songs <Icon name="right" className="size-4" />
              </Link>
            )}
            {data && (
              <a href={data.url} target="_blank" rel="noreferrer" className={btnSecondary}>
                Wikipedia ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-ink/20 p-3">
            <dt className="text-[13px] text-ink/62 !text-ink/62">{k}</dt>
            <dd className="truncate font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-ink/62">Credits: {cur.artist}</p>
    </div>
  );
}

const SLEEP = [
  [null, "Off"],
  [15, "15 minutes"],
  [30, "30 minutes"],
  [45, "45 minutes"],
  [60, "1 hour"],
  ["track", "End of this song"],
] as const;

