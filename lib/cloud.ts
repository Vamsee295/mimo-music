// Your Mimo follows your Google account: library, history, Replay, settings and queue are kept online, one private copy per
// account (Supabase table `libraries`), and in step with this phone. Everything still works offline: the phone has it all,
// and catches up when it can. On a shared phone each account sees only its own things.
import { create } from "zustand";
import { isBackground, onAppState } from "./appState";
import { accountDb, useAccount } from "./account";
import { useLibrary } from "./library";
import { useParty } from "./party";
import { usePlayer } from "./store";
import { merge, portable, same, whole, type Portable } from "./sync";

export const useCloud = create<{ status: "off" | "saving" | "saved" | "waiting"; at: number }>(() => ({ status: "off", at: 0 }));

const META = "mimo-sync"; // whose things are on this phone, and what the online copy last held
const STASH = "mimo-account:"; // + user id: an account's things while someone else uses the phone
const POSITION = "mimo:position"; // PlayerBar: where the current song was
type Meta = { uid: string; rev: number; base: Portable | null };
const EVERY = 60_000; // while things change (a song playing counts every few seconds), save once a minute
const SOON = 4000;

const get = <T,>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null");
  } catch {
    return null;
  }
};
const put = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

const mine = (): Portable => {
  const { queue, index, manual, shuffle, repeat } = usePlayer.getState();
  return JSON.parse(JSON.stringify(portable(useLibrary.getState(), { queue, index, manual, shuffle, repeat, pos: get(POSITION) })));
};

/** Put a library on this phone. What's playing right now is never interrupted: then the queue stays as it is. */
function show(p: Portable) {
  const { settings, player, ...rest } = p;
  useLibrary.setState((s) => ({ ...rest, settings: { ...s.settings, ...settings } }));
  const now = usePlayer.getState();
  if (now.playing || useParty.getState().status === "live" || same([now.queue, now.index], [player.queue, player.index])) return;
  if (player.pos) put(POSITION, player.pos);
  usePlayer.setState({ queue: player.queue, index: player.index, manual: player.manual, playNextCount: 0, queuedCount: player.manual, autoCount: 0, originalOrder: [], shuffle: player.shuffle, repeat: player.repeat as typeof now.repeat, turn: now.turn + 1 });
}

/** An empty Mimo that still looks like this phone's (theme, region): for a new account, or nobody. */
function empty() {
  usePlayer.setState({ queue: [], index: -1, manual: 0, playNextCount: 0, queuedCount: 0, autoCount: 0, originalOrder: [], playing: false, turn: usePlayer.getState().turn + 1 });
  useLibrary.setState((s) => ({ ...useLibrary.getInitialState(), settings: { ...s.settings, ytKey: "", listenBrainzToken: "" } }));
}

/** Set this account's things aside on the phone (saved online or not, nothing is lost) … */
function stash(meta: Meta) {
  const { settings, downloads } = useLibrary.getState();
  put(STASH + meta.uid, { meta, data: mine(), settings, downloads });
  localStorage.removeItem(META);
}
/** … and bring them back. */
function unstash(uid: string): boolean {
  const s = get<{ meta: Meta; data: unknown; settings: object; downloads: [] }>(STASH + uid);
  if (!s?.meta) return false;
  const data = whole(s.data);
  show(data);
  useLibrary.setState((l) => ({ settings: { ...l.settings, ...s.settings }, downloads: s.downloads ?? [] }));
  put(META, s.meta);
  localStorage.removeItem(STASH + uid);
  return true;
}

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let last = 0;
let quiet = false;
/** Our own changes to the stores don't count as yours. */
const quietly = (f: () => void) => {
  quiet = true;
  try {
    f();
  } finally {
    quiet = false;
  }
};

/** Bring phone and online copy together. One at a time; asked again meanwhile = once more after. */
export function sync(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  clearTimeout(timer);
  timer = undefined;
  running = once()
    .then(
      () => useCloud.setState({ status: "saved", at: Date.now() }),
      (e) => {
        if (useAccount.getState().user) useCloud.setState({ status: "waiting" });
        console.warn("sync", (e as Error)?.message);
        later(EVERY);
      },
    )
    .finally(() => {
      last = Date.now();
      running = null;
      if (again) {
        again = false;
        later(SOON);
      }
    });
  return running;
}

async function once() {
  const uid = useAccount.getState().user?.id;
  const meta = get<Meta>(META);
  if (!uid || meta?.uid !== uid) return;
  const db = accountDb().from("libraries");
  const still = () => useAccount.getState().user?.id === uid && get<Meta>(META)?.uid === uid; // not signed out meanwhile
  for (let i = 0; i < 4; i++) {
    const { data: row, error } = await db.select("rev").eq("user_id", uid).maybeSingle();
    if (error) throw error;
    let { rev, base } = get<Meta>(META)!;
    if (row && (row.rev !== rev || !base)) {
      // another phone saved something (or this is the first time here)
      useCloud.setState({ status: "saving" });
      const { data: full, error: e } = await db.select("data, rev").eq("user_id", uid).single();
      if (e) throw e;
      if (!still()) return;
      if (typeof full.data !== "object" || !full.data) throw new Error("unreadable copy");
      const theirs = whole(full.data, base ? whole(base) : undefined);
      const now = mine();
      const both = merge(base && whole(base), now, theirs);
      quietly(() => show(both));
      // their copy is what both have agreed on; what this phone adds to it is saved below
      [rev, base] = [full.rev, theirs];
      put(META, { uid, rev, base });
    }
    const now = mine();
    if (row && base && same(now, base)) return;
    if (!still()) return;
    useCloud.setState({ status: "saving" });
    const saved = row
      ? await db.update({ data: now, rev: rev + 1, updated_at: new Date().toISOString() }).eq("user_id", uid).eq("rev", rev).select("rev")
      : await db.upsert({ user_id: uid, data: now, rev: 1 }, { onConflict: "user_id", ignoreDuplicates: true }).select("rev");
    if (saved.error) throw saved.error;
    if (saved.data?.length) {
      if (still()) put(META, { uid, rev: saved.data[0].rev, base: now });
      return;
    }
    // another phone was a moment faster: look again
  }
  throw new Error("busy");
}

function later(ms: number) {
  if (!useAccount.getState().user) return;
  timer ??= setTimeout(() => {
    timer = undefined;
    sync();
  }, ms);
}
const changed = () => {
  if (!quiet) later(Math.max(SOON, last + EVERY - Date.now()));
};

/** Someone is signed in: make sure the phone shows their things. */
function enter(uid: string) {
  const meta = get<Meta>(META);
  if (meta?.uid !== uid) {
    quietly(() => {
      if (meta) {
        stash(meta);
        empty();
      }
      // nobody's things so far (used before signing in): they join this account
      if (!unstash(uid)) put(META, { uid, rev: 0, base: null } satisfies Meta);
    });
  }
  sync();
}

/** Signing out: save, then leave an empty Mimo for whoever is next. */
export async function leave() {
  const meta = get<Meta>(META);
  if (!meta) return;
  await Promise.race([sync(), new Promise((r) => setTimeout(r, 5000))]);
  clearTimeout(timer);
  timer = undefined;
  quietly(() => {
    stash(get<Meta>(META) ?? meta); // throws if the phone is full: then nothing is emptied
    empty();
    localStorage.removeItem(POSITION);
  });
  useCloud.setState({ status: "off", at: 0 });
}

/** Once, from <Boot>, after everything saved on the phone has been read. */
export function startCloud() {
  const { user } = useAccount.getState();
  if (user) enter(user.id);
  useAccount.subscribe((now, before) => {
    if (now.user && now.user.id !== before.user?.id) enter(now.user.id);
    if (!now.user) useCloud.setState({ status: "off" });
  });
  useLibrary.subscribe(changed);
  usePlayer.subscribe((now, before) => (now.queue !== before.queue || now.index !== before.index) && changed());
  // leaving the app: save now. Back in it: see what other phones did
  const turn = (away: boolean) => useAccount.getState().user && (away ? timer !== undefined && sync() : Date.now() - last > 30_000 && sync());
  onAppState(() => turn(isBackground()));
  document.addEventListener("visibilitychange", () => turn(document.visibilityState === "hidden"));
  window.addEventListener("online", () => turn(false));
}
