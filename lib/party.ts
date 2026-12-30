// Listen Together (Spotify Jam style): up to 10 people hear the same song at the same moment.
// No audio goes through the network: each phone plays the same YouTube video itself (the host sends its video
// id, so guests need no YouTube key). Supabase Realtime only relays small messages on a channel per room:
//  · presence  — who's in the room (the host is marked)
//  · "state"   — host → guests: the song, its video, position, playing/paused, the host's clock, Up Next
//  · "ping"/"pong" — guests measure the clock difference to the host
//  · "request" / "decision" — guests send songs; the host approves (→ Up Next) or declines
// What the host sends is signed, and the code says who the host is (lib/hostKey.ts), so a guest can't pose as the host.
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { useLibrary } from "./library";
import { codeOf, listener, newHost, sameHost, sign, type HostKey } from "./hostKey";
import { setGuestGuard, usePlayer, type Track } from "./store";
import { toast } from "@/components/Swipe";

export const MAX_MEMBERS = 10;
const HEARTBEAT = 3000; // host re-sends its state this often (covers seeks, drift, late joiners)
const TOLERANCE = 1.0; // pure helper default (tested in party.check.ts)
const ALIGN_TOLERANCE = 0.8; // seconds: snap cleanly on a new control
const DRIFT_TOLERANCE = 1.8; // seconds: tolerate normal decoder/network jitter between controls
const DRIFT_STRIKES = 2; // consecutive over-limit checks before seeking (avoids rebuffer loops)
const DRIFT_COOLDOWN = 6000; // ms between drift seeks so YouTube IFrame can settle
const PAUSED_TOLERANCE = 0.8; // seconds: keep paused playhead aligned too

// ── pure helpers (tested in party.check.ts) ────────────────────────────────────

export type HostState = { track: Track | null; videoId: string | null; pos: number; playing: boolean; at: number; upNext: Track[]; seq?: number };

/** Where the host's song is right now, in seconds: its last reported position plus the time since. */
export const expectedPos = (s: HostState, now: number, offset: number) =>
  s.playing ? s.pos + Math.max(0, now + offset - s.at) / 1000 : s.pos;

/** ms until a scheduled playback start, or 0 if already under way. */
export const msUntilStart = (s: HostState, now: number, offset: number) =>
  s.playing ? Math.max(0, s.at - (now + offset)) : 0;

/** Jump only for real drift (buffering, an ad, a late join); small differences are left alone (no stutter). */
export const needsSeek = (actual: number, expected: number, tolerance = TOLERANCE) => Math.abs(actual - expected) > tolerance;

/** Clock difference to the host (host time − my time, ms) from ping samples: the fastest round trip is the truest. */
export function pickOffset(samples: { rtt: number; offset: number }[]): number {
  if (!samples.length) return 0;
  return [...samples].sort((a, b) => a.rtt - b.rtt)[0].offset;
}

/** One ping's sample: sent at t0 (mine), host stamped hostT, came back at t1 (mine). */
export const sample = (t0: number, hostT: number, t1: number) => ({ rtt: t1 - t0, offset: hostT + (t1 - t0) / 2 - t1 });

export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

/** A song somebody else's phone sent: only what a song has, of the right kind and size. null = not a song. */
export function cleanTrack(v: unknown): Track | null {
  if (typeof v !== "object" || !v) return null;
  const o = v as Record<string, unknown>;
  const s = (k: string, max = 300) => (typeof o[k] === "string" ? (o[k] as string).slice(0, max) : "");
  if (!s("id") || !s("title")) return null;
  return {
    id: s("id", 80), title: s("title"), artist: s("artist"), artistId: s("artistId", 40), album: s("album"), albumId: s("albumId", 40),
    art: s("art", 600).startsWith("https://") ? s("art", 600) : "", src: "", duration: Number.isFinite(o.duration) ? Math.max(0, Number(o.duration)) : 0, explicit: o.explicit === true,
    ...(s("genre") ? { genre: s("genre", 60) } : {}),
  };
}
const cleanName = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 40) : "") || "Guest";
/** The host's state, checked the same way: a video id is only ever a video id. */
export function cleanState(v: unknown): HostState | null {
  if (typeof v !== "object" || !v) return null;
  const o = v as Record<string, unknown>;
  if (!Number.isFinite(o.pos) || !Number.isFinite(o.at)) return null;
  const seq = typeof o.seq === "number" && Number.isFinite(o.seq) && o.seq >= 0 ? o.seq : undefined;
  return {
    track: cleanTrack(o.track), videoId: typeof o.videoId === "string" && /^[\w-]{11}$/.test(o.videoId) ? o.videoId : null, pos: Number(o.pos), at: Number(o.at), playing: o.playing === true,
    upNext: (Array.isArray(o.upNext) ? o.upNext : []).slice(0, 10).map(cleanTrack).filter((t): t is Track => !!t),
    ...(seq !== undefined ? { seq } : {}),
  };
}

// ── the room ───────────────────────────────────────────────────────────────────

/** The host's own entry also carries the party's rules: how many may join, and whether everyone can control the music. */
export type Member = { id: string; name: string; host: boolean; max?: number; open?: boolean; key?: string /* host: public half of the party's key */ };
export type Request = { reqId: string; from: string; name: string; track: Track };
type Status = "idle" | "connecting" | "live" | "ended" | "error";

type PartyState = {
  code: string;
  role: "host" | "guest" | null;
  status: Status;
  error: string;
  members: Member[];
  requests: Request[]; // host: waiting for approve / decline
  sent: Record<string, { track: Track; status: "pending" | "approved" | "declined" }>; // guest: my requests
  host: HostState | null; // guest: the latest state from the host
  rtt: number | null; // guest: how far away the host is (ms there and back); null until measured
  clockSynced: boolean; // guest: at least one pong received so offset is measured
  locallyPaused: boolean; // guest: user paused their own phone in host-only mode
  audioBlocked: boolean; // guest: WebView/browser blocked autoplay; user tap needed to start sound
  hostLeftNotice: string; // guest: popup message when the host ended or left the party
  log: { at: number; text: string }[]; // this session on this phone, newest first
  hostAway: boolean; // guest: the host dropped (reload, lost signal); waiting for them to come back
};

export const useParty = create<PartyState>(() => ({ code: "", role: null, status: "idle", error: "", members: [], requests: [], sent: {}, host: null, rtt: null, clockSynced: false, locallyPaused: false, audioBlocked: false, hostLeftNotice: "", log: [], hostAway: false }));
export const dismissHostLeft = () => useParty.setState({ hostLeftNotice: "" });

/** The rules of the party you're in. */
export const partyRules = (members: Member[]) => {
  const h = members.find((m) => m.host);
  return { max: h?.max ?? MAX_MEMBERS, open: !!h?.open };
};
const note = (text: string) => useParty.setState((s) => ({ log: [{ at: Date.now(), text }, ...s.log].slice(0, 40) }));

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
// Supabase's newer "publishable" key, or the older "anon" key: either works for Realtime
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const partyReady = () => !!(URL_ && KEY);

let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let me = "";
let self: Member | null = null; // my own entry in the room
let offset = 0; // host clock − my clock (ms), guests only
const samples: { rtt: number; offset: number }[] = [];
const pings = new Map<string, number>();
const videos = new Map<string, string>(); // guest: track id → the host's video id
let timers: ReturnType<typeof setTimeout>[] = [];
let unsub: (() => void) | null = null;
let lastSeek = 0;
let lastHostTrackId = "";
let lastHostPos = -1;
let lastHostPosAt = 0;
let stateSeq = 0; // host: monotonic sequence counter
let lastHostSeq = -1; // guest: highest seq seen so far
let alignedSeq = -1; // guest: last seq we snapped to cleanly
let driftStrikes = 0; // guest: consecutive drift checks past threshold
let stash: { queue: Track[]; index: number; manual: number } | null = null; // guest's personal queue

/** Guest: songs you pick anywhere in the app go to the host as requests (lib/store.ts setGuestGuard). The toast
 *  waits a tick so it replaces the screen's own "Added to queue" message, which would be untrue in a party. */
const GUEST_GUARD = {
  request: (t: Track) => {
    requestSong(t);
    setTimeout(() => toast(`Sent “${t.title}” to the host`), 0);
  },
  // "Everyone can control": skipping / seeking / queue edits work for guests too, by asking the host's phone to do it
  refuse: (what?: "next" | "prev" | "seek" | "remove" | "clear" | "move" | "shuffle", value?: number, extra?: { to?: number; id?: string }) => {
    if (what && partyRules(useParty.getState().members).open) {
      if (what === "seek" && typeof value === "number") return (control("seek", { pos: value }), true);
      if (what === "next" || what === "prev" || what === "clear") return (control(what), true);
      if (what === "remove" && typeof value === "number" && value >= 0) return (control("remove", { pos: value, id: extra?.id }), true);
      if (what === "move" && typeof value === "number" && value >= 0 && typeof extra?.to === "number" && extra.to >= 0) {
        return (control("move", { pos: value, to: extra.to, id: extra.id }), true);
      }
    }
    setTimeout(() => toast("The host controls playback. Send a song request instead"), 0);
    return false;
  },
};
export type Control = "next" | "prev" | "toggle" | "play" | "pause" | "seek" | "playTrack" | "remove" | "clear" | "move";
export const control = (what: Control, extra: Record<string, unknown> = {}) =>
  void send("control", { from: me, name: myName(), what, ...extra });
let awayTimer: ReturnType<typeof setTimeout> | null = null;
const HOST_GRACE = 45_000; // how long guests wait for a dropped host before the party ends

// The party you're in, remembered on the device: after a reload or the app restarting, Mimo rejoins it
// (the host keeps the same code; the same member id means nobody shows up twice). Leave / End forgets it.
const SAVE_KEY = "mimo-party";
type Saved = { code: string; role: "host" | "guest"; me: string; max?: number; open?: boolean; key?: JsonWebKey /* host */ };
const save = (v: Saved | null) => {
  try {
    if (v) localStorage.setItem(SAVE_KEY, JSON.stringify(v));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    /* storage blocked: the party just won't survive a reload */
  }
};
const saved = (): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
  } catch {
    return null;
  }
};

/** PlayerBar registers how to read / move the playhead and which video it's playing (host). */
type Binding = { pos: () => number; seek: (t: number) => void; video: () => string | undefined; ready?: () => boolean };
let player: Binding | null = null;
export const bindPlayer = (b: Binding) => void (player = b);

export const isGuest = () => useParty.getState().role === "guest" && useParty.getState().status === "live";
export const isHost = () => useParty.getState().role === "host" && useParty.getState().status === "live";
/** Guests play the host's exact video (and need no YouTube key for it). */
export const partyVideo = (trackId: string) => (isGuest() ? videos.get(trackId) : undefined);
/** Guests start loading a track right at the host's live timestamp instead of 0:00. */
export function partyStartAt(trackId: string): { pos: number; playing: boolean } | null {
  if (!isGuest()) return null;
  const p = useParty.getState();
  const h = p.host;
  if (!h?.track || h.track.id !== trackId) return null;
  const pos = expectedPos(h, Date.now(), offset);
  return { pos: h.track.duration ? Math.min(pos, Math.max(0, h.track.duration - 0.5)) : pos, playing: h.playing && !p.locallyPaused };
}
export const setAudioBlocked = (audioBlocked: boolean) => {
  if (useParty.getState().audioBlocked !== audioBlocked) useParty.setState({ audioBlocked });
};

/** Guest Play/Pause tap: controls the room when open, or pauses/rejoins locally when host-only. */
export function guestTogglePlay() {
  if (!isGuest()) {
    const st = usePlayer.getState();
    st.setPlaying(!st.playing);
    return;
  }
  const p = useParty.getState();
  const rules = partyRules(p.members);
  if (rules.open) {
    const wantPlay = !(p.host?.playing ?? usePlayer.getState().playing);
    control(wantPlay ? "play" : "pause");
    return;
  }
  // Host-only mode: allow local mute/pause on your own device; resuming catches up to live host position
  const nextLocalPause = !p.locallyPaused;
  useParty.setState({ locallyPaused: nextLocalPause, audioBlocked: false });
  if (nextLocalPause) {
    usePlayer.setState({ playing: false });
  } else if (p.host?.track) {
    const playing = p.host.playing;
    usePlayer.setState({ playing });
    if (playing && player?.ready?.()) {
      const want = expectedPos(p.host, Date.now(), offset);
      player.seek(want);
      lastSeek = Date.now();
    }
  }
}

export function guestSeek(t: number) {
  if (!isGuest()) return;
  if (partyRules(useParty.getState().members).open) control("seek", { pos: t });
  else toast("Only the host can seek right now");
}

export function guestPlayTrack(track: Track) {
  if (!isGuest()) return false;
  if (partyRules(useParty.getState().members).open) {
    control("playTrack", { track });
    toast(`Playing “${track.title}” for everyone`);
    return true;
  }
  return requestSong(track);
}

const send = (event: string, payload: Record<string, unknown>) => channel?.send({ type: "broadcast", event, payload });
let hostKey: HostKey | null = null; // host: signs what I say
let keyToKeep: JsonWebKey | undefined; // host: the same key after a reload
let hostPub = ""; // the real host's public key (it matches the code)
let speaking: Promise<unknown> = Promise.resolve();
let count = 0;
/** Host → everyone, signed, in order. */
function tell(event: string, payload: Record<string, unknown>) {
  const [key, room] = [hostKey, channel];
  if (!key || !room) return Promise.resolve();
  count = Math.max(count + 1, Date.now()); // goes on rising after a reload
  const n = count;
  const said = speaking.then(async () => {
    await room.send({ type: "broadcast", event, payload: await sign(key, event, n, payload) });
  });
  speaking = said.catch(() => {});
  return speaking;
}
const myName = () => useLibrary.getState().name.trim() || "Guest";

function stateNow(explicitPos?: number): HostState {
  const st = usePlayer.getState();
  const track = st.queue[st.index] ?? null;
  stateSeq++;
  return {
    track,
    videoId: player?.video() ?? null,
    pos: explicitPos !== undefined ? explicitPos : (player?.pos() ?? 0),
    playing: st.playing,
    at: Date.now(),
    upNext: st.queue.slice(st.index + 1, st.index + 11),
    seq: stateSeq,
  };
}

/** Host: tell everyone what's playing (also called right after a seek or video resolve). */
export function broadcastNow(explicitPos?: number) {
  if (!isHost()) return;
  const s = stateNow(explicitPos);
  if (s.track) void tell("state", s);
}

function readMembers() {
  const raw = channel?.presenceState<Member>() ?? {};
  // "host" is only believed of whoever has the party's key
  const members = Object.values(raw).map((list) => list[0]).filter(Boolean).map((m) => ({ ...m, name: cleanName(m.name), host: !!m.host && !!hostPub && m.key === hostPub }));
  members.sort((a, b) => Number(b.host) - Number(a.host) || a.name.localeCompare(b.name));
  return members;
}

/** Guest: is somebody in the room the host this code belongs to? */
async function findHost(code: string) {
  const keys = new Set(Object.values(channel?.presenceState<Member>() ?? {}).flatMap((l) => l.filter((m) => m.host && typeof m.key === "string" && m.key.length < 200).map((m) => m.key!)));
  for (const k of [...keys].slice(0, 20)) if ((await codeOf(k).catch(() => "")) === code) return k;
  return "";
}

async function open(code: string, role: "host" | "guest", rejoinAs?: string, rules: Pick<Member, "max" | "open"> = {}) {
  if (!partyReady()) throw new Error("Listen Together isn't set up in this build yet.");
  client ??= createClient(URL_, KEY, { auth: { persistSession: false } });
  me = rejoinAs ?? crypto.randomUUID();
  samples.length = 0;
  offset = 0;
  lastSeek = 0;
  stateSeq = 0;
  lastHostSeq = -1;
  alignedSeq = -1;
  driftStrikes = 0;
  videos.clear();
  if (role === "guest" && !stash) {
    const p = usePlayer.getState();
    if (p.queue.length) stash = { queue: p.queue, index: p.index, manual: p.manual };
  }
  hostPub = role === "host" ? hostKey!.pub : "";
  let heard: Awaited<ReturnType<typeof listener>> | null = null; // guest: tells the host's own words from others'
  useParty.setState({ code, role, status: "connecting", error: "", members: [], requests: [], sent: {}, host: null, rtt: null, clockSynced: false, locallyPaused: false, audioBlocked: false, log: [], hostAway: false });
  channel = client.channel(`mimo-party:${code}`, { config: { broadcast: { self: false }, presence: { key: me } } });

  let onPresenceWait: (() => void) | null = null;
  channel.on("presence", { event: "sync" }, () => {
    const members = readMembers();
    const before = useParty.getState().members;
    useParty.setState({ members });
    onPresenceWait?.();
    if (before.length) {
      for (const m of members) if (m.id !== me && !before.some((x) => x.id === m.id)) note(`${m.name} joined`);
      for (const m of before) if (m.id !== me && !members.some((x) => x.id === m.id)) note(`${m.name} left`);
    }
    // guests: the host dropped (reload, lost signal) → wait a while for them to come back before ending
    if (role !== "guest" || useParty.getState().status !== "live") return;
    const hostHere = members.some((m) => m.host);
    if (hostHere && awayTimer) {
      clearTimeout(awayTimer);
      awayTimer = null;
      useParty.setState({ hostAway: false });
      send("hello", { from: me }); // ask for the state again
    } else if (!hostHere && !awayTimer) {
      useParty.setState({ hostAway: true });
      awayTimer = setTimeout(() => end("The host left the party.", "host-left"), HOST_GRACE);
    }
  });

  if (role === "host") {
    channel.on("broadcast", { event: "ping" }, ({ payload }) => void tell("pong", { id: String(payload.id).slice(0, 60), to: String(payload.from).slice(0, 60), hostT: Date.now() }));
    channel.on("broadcast", { event: "request" }, ({ payload }) => {
      const track = cleanTrack(payload.track);
      if (!track || typeof payload.reqId !== "string" || useParty.getState().requests.length >= 50) return;
      const r: Request = { reqId: payload.reqId.slice(0, 60), from: String(payload.from).slice(0, 60), name: cleanName(payload.name), track };
      if (self?.open) {
        const st = usePlayer.getState();
        if (st.index < 0) st.playList([r.track], 0);
        else st.addToQueue(r.track);
        void tell("decision", { reqId: r.reqId, ok: true });
        setTimeout(() => broadcastNow(), 100);
        return note(`${r.name} added “${r.track.title}”`);
      }
      note(`${r.name} asked for “${r.track.title}”`);
      if (!useParty.getState().requests.some((x) => x.reqId === r.reqId)) useParty.setState((s) => ({ requests: [...s.requests, r] }));
    });
    channel.on("broadcast", { event: "control" }, ({ payload }) => {
      if (!self?.open) return; // my own rules, not what the room says they are
      const st = usePlayer.getState();
      const who = cleanName(payload.name);
      if (payload.what === "next") {
        st.next();
        note(`${who} skipped`);
        setTimeout(() => broadcastNow(), 100);
      } else if (payload.what === "prev") {
        st.prev();
        note(`${who} went back a song`);
        setTimeout(() => broadcastNow(), 100);
      } else if (payload.what === "toggle") {
        const next = !st.playing;
        st.setPlaying(next);
        note(`${who} ${next ? "pressed play" : "paused"}`);
        setTimeout(() => broadcastNow(), 50);
      } else if (payload.what === "play") {
        st.setPlaying(true);
        note(`${who} pressed play`);
        setTimeout(() => broadcastNow(), 50);
      } else if (payload.what === "pause") {
        st.setPlaying(false);
        note(`${who} paused`);
        setTimeout(() => broadcastNow(), 50);
      } else if (payload.what === "seek" && typeof payload.pos === "number" && Number.isFinite(payload.pos) && payload.pos >= 0) {
        const to = Math.max(0, payload.pos);
        player?.seek(to);
        note(`${who} seeked`);
        broadcastNow(to);
      } else if (payload.what === "playTrack") {
        const track = cleanTrack(payload.track);
        if (!track) return;
        st.playList([track], 0);
        note(`${who} played “${track.title}”`);
        setTimeout(() => broadcastNow(), 100);
      } else if (payload.what === "remove" && typeof payload.pos === "number" && Number.isInteger(payload.pos) && payload.pos >= 0) {
        let target = st.index + 1 + payload.pos;
        if (typeof payload.id === "string" && st.queue[target]?.id !== payload.id) {
          const found = st.queue.findIndex((t, idx) => idx > st.index && t.id === payload.id);
          if (found < 0) return;
          target = found;
        }
        const removed = st.queue[target];
        if (removed && st.removeAt(target)) {
          note(`${who} removed “${removed.title}”`);
          setTimeout(() => broadcastNow(), 100);
        }
      } else if (payload.what === "clear") {
        st.clearUpcoming();
        note(`${who} cleared the queue`);
        setTimeout(() => broadcastNow(), 100);
      } else if (
        payload.what === "move" &&
        typeof payload.pos === "number" &&
        Number.isInteger(payload.pos) &&
        payload.pos >= 0 &&
        typeof payload.to === "number" &&
        Number.isInteger(payload.to) &&
        payload.to >= 0
      ) {
        const from = st.index + 1 + payload.pos;
        const to = st.index + 1 + payload.to;
        if (typeof payload.id === "string" && st.queue[from]?.id !== payload.id) return;
        st.move(from, to);
        setTimeout(() => broadcastNow(), 100);
      }
    });
    channel.on("broadcast", { event: "hello" }, () => broadcastNow()); // a guest just joined: send the state now
  } else {
    const host = <T,>(event: string, then: (p: T, at: number) => void) =>
      channel!.on("broadcast", { event }, async ({ payload }) => {
        const at = Date.now(); // before the checking, which takes a moment
        const p = await heard?.(event, payload);
        if (p && useParty.getState().code === code && channel) then(p as T, at);
      });
    host<{ id: string; to: string; hostT: number }>("pong", (payload, at) => {
      if (payload.to !== me) return;
      const t0 = pings.get(payload.id);
      if (t0 == null) return;
      pings.delete(payload.id);
      samples.push(sample(t0, payload.hostT, at));
      if (samples.length > 12) samples.shift();
      offset = pickOffset(samples);
      useParty.setState({ rtt: Math.min(...samples.map((x) => x.rtt)), clockSynced: true });
    });
    host("state", (payload) => {
      const s = cleanState(payload);
      if (s) follow(s);
    });
    host<{ to: string }>("removed", (payload) => payload.to === me && end("The host removed you from the party.", "removed"));
    host("ended", () => end("The host ended the party.", "host-left"));
    host<{ reqId: string; ok: boolean }>("decision", (payload) => {
      const mine = useParty.getState().sent[payload.reqId];
      if (mine) useParty.setState((s) => ({ sent: { ...s.sent, [payload.reqId]: { ...mine, status: payload.ok ? "approved" : "declined" } } }));
    });
  }

  await new Promise<void>((resolve, reject) => {
    // the first connection after opening the app can report a brief error while the socket is still opening;
    // Supabase retries by itself, so only this overall timeout gives up
    const t = setTimeout(() => reject(new Error(navigator.onLine ? "The party server isn't answering right now. Your internet is fine; try again later." : "You're offline. Connect to the internet and try again.")), 15_000);
    channel!.subscribe(async (st) => {
      if (st === "SUBSCRIBED") {
        clearTimeout(t);
        if (role === "guest") {
          // Wait for presence sync (up to 4.5s normally, 15s on rejoin) so a slightly slow sync never falsely fails
          const deadline = Date.now() + (rejoinAs ? 15_000 : 4_500);
          while (Date.now() < deadline) {
            hostPub = await findHost(code);
            const currentMembers = readMembers().filter((m) => m.id !== me);
            if (hostPub && currentMembers.some((m) => m.host)) break;
            await new Promise<void>((r) => {
              const step = setTimeout(() => {
                onPresenceWait = null;
                r();
              }, 350);
              onPresenceWait = () => {
                onPresenceWait = null;
                clearTimeout(step);
                r();
              };
            });
          }
          onPresenceWait = null;
        }
        const members = readMembers().filter((m) => m.id !== me); // my own old connection (rejoin) doesn't count
        if (role === "guest" && (!hostPub || !members.some((m) => m.host))) return reject(new Error(`No party with code ${code}. Check the code with the host.`));
        if (role === "guest") heard = await listener(code, hostPub);
        const max = partyRules(members).max;
        if (role === "guest" && members.length >= max) return reject(new Error(`This party is full (${max} people).`));
        self = { id: me, name: myName(), host: role === "host", ...rules, ...(role === "host" ? { key: hostPub } : {}) };
        await channel!.track(self);
        resolve();
      }
      // CHANNEL_ERROR / TIMED_OUT here are retried by Supabase; the 15 s timeout above decides
    });
  });

  useParty.setState({ status: "live" });
  save({ code, role, me, ...rules, ...(role === "host" ? { key: keyToKeep } : {}) });
  if (role === "host") {
    // every change on the host goes out at once; PlayerBar also calls broadcastNow() once video resolves/starts
    let last = "";
    unsub = usePlayer.subscribe((st) => {
      const k = `${st.turn}:${st.playing}:${st.queue.length}:${st.index}`;
      if (k === last) return;
      last = k;
      broadcastNow();
    });
    timers.push(setInterval(() => broadcastNow(), HEARTBEAT));
    broadcastNow();
  } else {
    const ping = () => {
      const id = crypto.randomUUID();
      pings.set(id, Date.now());
      send("ping", { id, from: me });
    };
    for (let i = 0; i < 4; i++) timers.push(setTimeout(ping, i * 250));
    timers.push(setInterval(ping, 15_000)); // clocks drift and networks change: re-measure now and then
    timers.push(setInterval(correct, 1000));
    setGuestGuard(GUEST_GUARD);
    send("hello", { from: me });
    timers.push(setTimeout(() => !useParty.getState().host && send("hello", { from: me }), 800));
    timers.push(setTimeout(() => !useParty.getState().host && send("hello", { from: me }), 2000));
  }
}

/** Guest: make the local player match the host's song and play state. */
function follow(s: HostState) {
  if (s.seq !== undefined) {
    if (s.seq < lastHostSeq) return;
    lastHostSeq = s.seq;
  }
  const prevState = useParty.getState();
  // Host paused or unlocked controls -> lift any local-only pause on guest
  let locallyPaused = prevState.locallyPaused;
  if (!s.playing || partyRules(prevState.members).open) locallyPaused = false;
  useParty.setState({ host: s, locallyPaused });
  if (!s.track) return;
  if (s.videoId) videos.set(s.track.id, s.videoId);
  const st = usePlayer.getState();
  const cur = st.queue[st.index];
  const newSong = cur?.id !== s.track.id;
  const wantPlaying = s.playing && !locallyPaused;
  if (newSong) {
    // a new song: the host's, with its Up Next. Inbound door (setState directly): never triggers outbound intent.
    alignedSeq = -1;
    driftStrikes = 0;
    lastSeek = Date.now();
    usePlayer.setState({ queue: [s.track, ...s.upNext], index: 0, playing: wantPlaying, manual: 0, playNextCount: 0, queuedCount: 0, autoCount: 0, originalOrder: [], turn: st.turn + 1 });
    useParty.setState({ audioBlocked: false });
    note(`Now playing “${s.track.title}”`);
  } else {
    // keep Up Next in step without restarting the song
    const ids = (q: Track[]) => q.map((t) => t.id).join();
    if (ids(st.queue.slice(st.index + 1)) !== ids(s.upNext)) {
      usePlayer.setState({ queue: [...st.queue.slice(0, st.index + 1), ...s.upNext], manual: 0, playNextCount: 0, queuedCount: 0, autoCount: 0, originalOrder: [] });
    }
    // Always sync against actual local player state unless the guest intentionally paused locally
    if (!locallyPaused && st.playing !== wantPlaying) {
      const wait = wantPlaying ? msUntilStart(s, Date.now(), offset) : 0;
      if (wait > 20) {
        timers.push(
          setTimeout(() => {
            const nowP = useParty.getState();
            if (nowP.status === "live" && nowP.host?.playing && !nowP.locallyPaused) {
              usePlayer.setState({ playing: true });
            }
          }, wait),
        );
      } else {
        usePlayer.setState({ playing: wantPlaying });
      }
    }
  }
  // If we received a new control (seq changed) and the same song is already ready, snap cleanly now
  if (!newSong && !locallyPaused && s.seq !== undefined && s.seq !== alignedSeq && player?.ready?.()) {
    const want = expectedPos(s, Date.now(), offset);
    const have = player.pos();
    if (Math.abs(have - want) > ALIGN_TOLERANCE && Date.now() - lastSeek > 1200) {
      player.seek(want);
      lastSeek = Date.now();
    }
    alignedSeq = s.seq;
    driftStrikes = 0;
  }
}

/** Guest, every second: keep aligned cleanly without causing YouTube IFrame seek-rebuffer loops. */
function correct() {
  const p = useParty.getState();
  const s = p.host;
  if (!s?.track || !player || p.locallyPaused) return;
  const st = usePlayer.getState();
  const cur = st.queue[st.index];
  if (cur?.id !== s.track.id) return;
  if (!player.ready?.()) return;

  if (!s.playing) {
    if (st.playing) usePlayer.setState({ playing: false });
    if (Date.now() - lastSeek > 1500 && Math.abs(player.pos() - s.pos) > PAUSED_TOLERANCE) {
      player.seek(s.pos);
      lastSeek = Date.now();
    }
    return;
  }

  if (!st.playing) {
    usePlayer.setState({ playing: true });
  }
  // Wait for first pong unless we already fell well behind
  if (!p.clockSynced && samples.length === 0) return;

  const want = expectedPos(s, Date.now(), offset);
  if (s.track.duration > 0 && want >= s.track.duration - 1) return; // song ending: host's next state moves together
  // If host is stuck at 0:00 across heartbeats while marked playing, don't repeatedly seek guest back to 0:00
  if (s.track.id !== lastHostTrackId || Math.abs(s.pos - lastHostPos) > 0.25) {
    lastHostTrackId = s.track.id;
    lastHostPos = s.pos;
    lastHostPosAt = Date.now();
  } else if (s.pos < 0.5 && Date.now() - lastHostPosAt > 2000) {
    return;
  }
  const have = player.pos();
  const diff = Math.abs(have - want);

  // Stage 1: initial alignment for the latest control/track
  if (s.seq !== undefined && s.seq !== alignedSeq) {
    if (diff > ALIGN_TOLERANCE) {
      if (Date.now() - lastSeek >= 1500) {
        player.seek(want);
        lastSeek = Date.now();
        alignedSeq = s.seq;
        driftStrikes = 0;
      }
    } else {
      alignedSeq = s.seq;
      driftStrikes = 0;
    }
    return;
  }

  // Stage 2: steady-state drift (2 strikes over 1.8s, 6s cooldown so IFrame buffers settle)
  if (diff <= DRIFT_TOLERANCE) {
    driftStrikes = 0;
    return;
  }
  if (Date.now() - lastSeek < DRIFT_COOLDOWN) return;
  if (++driftStrikes < DRIFT_STRIKES) return;
  driftStrikes = 0;
  lastSeek = Date.now();
  player.seek(want);
}

function end(error = "", reason?: "host-left" | "removed" | "error") {
  const wasGuest = useParty.getState().role === "guest" && useParty.getState().status === "live";
  timers.forEach((t) => (clearInterval(t), clearTimeout(t)));
  timers = [];
  setGuestGuard(null); // out of the party: your picks play for you again
  if (awayTimer) clearTimeout(awayTimer);
  awayTimer = null;
  save(null); // a party that ended (or that you left) isn't rejoined after a reload
  unsub?.();
  unsub = null;
  const restored = stash;
  stash = null;
  if (restored) {
    const st = usePlayer.getState();
    usePlayer.setState({ queue: restored.queue, index: restored.index, manual: restored.manual, playNextCount: 0, queuedCount: restored.manual, autoCount: 0, originalOrder: [], playing: false, turn: st.turn + 1 });
  } else if (wasGuest) {
    // Guest had no personal queue before joining: stop and clear the party queue so host's songs don't keep playing
    const st = usePlayer.getState();
    usePlayer.setState({ queue: [], index: -1, manual: 0, playNextCount: 0, queuedCount: 0, autoCount: 0, originalOrder: [], playing: false, turn: st.turn + 1 });
  }
  const ch = channel;
  channel = null;
  if (ch) ch.untrack().finally(() => client?.removeChannel(ch));
  const notice = reason === "host-left" || reason === "removed" ? error : "";
  useParty.setState({
    status: error ? "ended" : "idle",
    error,
    role: null,
    members: [],
    requests: [],
    host: null,
    clockSynced: false,
    locallyPaused: false,
    audioBlocked: false,
    hostLeftNotice: notice,
    hostAway: false,
  });
}

// ── actions for the UI ─────────────────────────────────────────────────────────

export async function startParty(max = MAX_MEMBERS, openControl = true) {
  if (channel) end();
  try {
    if (!globalThis.crypto?.subtle) throw new Error("Parties need a secure (https) page.");
    const { key, saved: keep } = await newHost();
    [hostKey, keyToKeep] = [key, keep];
    await open(key.code, "host", undefined, { max, open: openControl });
  } catch (e) {
    end();
    useParty.setState({ status: "error", error: (e as Error).message });
  }
}

export async function joinParty(code: string) {
  if (channel) end();
  try {
    await open(cleanCode(code), "guest");
  } catch (e) {
    end();
    useParty.setState({ status: "error", error: (e as Error).message });
  }
}

export function leaveParty() {
  if (isHost()) {
    void tell("ended", {}).finally(() => setTimeout(() => end(), 150)); // flush "ended" before tearing down socket
  } else {
    end();
  }
}

/** On app start: back into the party you were in before a reload / restart (once per page load). */
let resumed = false;
export async function resumeParty() {
  if (resumed || !partyReady()) return;
  resumed = true;
  const s = saved();
  if (!s?.code || channel) return;
  try {
    if (s.role === "host") {
      if (!s.key) return save(null); // a party from before hosts had keys
      [hostKey, keyToKeep] = [await sameHost(s.key), s.key];
    }
    await open(s.code, s.role, s.me, s.role === "host" ? { max: s.max ?? MAX_MEMBERS, open: !!s.open } : {});
  } catch {
    end(); // the party is over (or unreachable for long): forget it quietly
  }
}

/** Host: change the rules while the party runs. */
export function setRules(p: Pick<Member, "max" | "open">) {
  if (!isHost() || !self || !channel) return;
  self = { ...self, ...p };
  void channel.track(self);
  save({ code: useParty.getState().code, role: "host", me, max: self.max, open: self.open, key: keyToKeep });
}

/** Host: ask someone to leave. */
export function removeMember(m: Member) {
  if (!isHost() || m.host) return;
  void tell("removed", { to: m.id });
  note(`You removed ${m.name}`);
}

/** Guest: send a song to the host's approval list. */
export function requestSong(track: Track) {
  if (!isGuest()) return false;
  const reqId = crypto.randomUUID();
  useParty.setState((s) => ({ sent: { ...s.sent, [reqId]: { track, status: "pending" } } }));
  send("request", { reqId, from: me, name: myName(), track } satisfies Request);
  return true;
}

/** Host: approve (it goes into Up Next, after the songs already queued) or decline a request. */
export function decide(reqId: string, ok: boolean) {
  const r = useParty.getState().requests.find((x) => x.reqId === reqId);
  if (!r) return;
  if (ok) usePlayer.getState().addToQueue(r.track);
  useParty.setState((s) => ({ requests: s.requests.filter((x) => x.reqId !== reqId) }));
  void tell("decision", { reqId, ok });
  if (ok) setTimeout(() => broadcastNow(), 100);
}
