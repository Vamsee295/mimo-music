import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appBooted, guardedStorage } from "./safeStorage";

let playerLoaded = false; // flips once saved data has been read; blocks writes before that

export type Track = {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  art: string;
  src: string; // ponytail: iTunes 30s previews; swap src for Jamendo full tracks later
  duration: number;
  explicit: boolean;
  n?: number; // track number on its album
  genre?: string; // Apple tags Indian songs by language: "Tamil", "Telugu", …
  year?: string;
  released?: string; // full release date (ISO), for "new for you"
};

export type Repeat = "off" | "all" | "one";

type State = {
  queue: Track[];
  index: number; // -1 = nothing loaded
  playing: boolean;
  shuffle: boolean;
  repeat: Repeat;
  volume: number;
  sleepAt: number | null; // epoch ms when playback pauses (sleep timer)
  sleepAfterTrack: boolean; // pause when the current song ends
  /** Play Next (inserted immediately after the current song). Plays first. */
  playNextCount: number;
  /** Next in Queue (added via Add to Queue / right-swipe). Plays after Play Next, before the playlist/shuffle. */
  queuedCount: number;
  /** Total manually queued songs (playNextCount + queuedCount) — kept in sync for cloud sync & undo helpers. */
  manual: number;
  /** Autoplay tracks appended at the very end of the queue. */
  autoCount: number;
  /** Pre-shuffle order of the upcoming playlist context so turning Shuffle off restores remaining tracks. */
  originalOrder: string[];
  /** Goes up every time a song is started. The player reloads on this, not on the queue position: removing
   *  or dragging other songs shifts positions and must not restart what's playing. */
  turn: number;
};

type Actions = {
  playList: (tracks: Track[], start: number, shuffle?: boolean) => void; // start -1 = first (or random if shuffling)
  playNext: (t: Track) => void;
  addToQueue: (t: Track) => void;
  appendMany: (ts: Track[]) => void; // autoplay: add songs to the end without changing what's playing
  removeAt: (i: number) => boolean;
  move: (from: number, to: number) => void;
  promoteNext: (i: number) => void;
  jumpTo: (i: number) => void;
  clearPlayNext: () => void;
  clearQueued: () => void;
  clearContext: () => void;
  clearAutoplay: () => void;
  clearUpcoming: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  setPlaying: (p: boolean) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setRepeat: (r: Repeat) => void;
  setVolume: (v: number) => void;
  setSleep: (s: number | "track" | null) => void; // minutes, end of song, or off
};

const shuffled = <T,>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

/** Restore unplayed context tracks back to their original order (skipping played/removed tracks). */
const restoreByOrder = (tracks: Track[], original: string[]): Track[] => {
  if (!original.length) return tracks;
  const buckets = new Map<string, number[]>();
  tracks.forEach((t, idx) => {
    const list = buckets.get(t.id);
    if (list) list.push(idx);
    else buckets.set(t.id, [idx]);
  });
  const used = new Array<boolean>(tracks.length).fill(false);
  const out: Track[] = [];
  for (const id of original) {
    const idx = buckets.get(id)?.shift();
    if (idx === undefined) continue;
    used[idx] = true;
    out.push(tracks[idx]);
  }
  tracks.forEach((t, idx) => {
    if (!used[idx]) out.push(t);
  });
  return out;
};

/** Listen Together: while you're a party guest the host picks the songs. lib/party.ts sets this guard; with it,
 *  picking a song anywhere (tap, Play, Play Next, Add to Queue, swipe) sends it to the host as a request instead
 *  of changing only your own queue (the host's next update used to wipe that out, so songs seemed to vanish),
 *  and skipping by hand is refused. Songs ending on their own still move on. */
type GuestGuard = {
  request: (t: Track) => void;
  refuse: (what?: "next" | "prev" | "seek" | "remove" | "clear" | "move" | "shuffle", value?: number, extra?: { to?: number; id?: string }) => boolean | void;
};
let guest: GuestGuard | null = null;
export const setGuestGuard = (g: GuestGuard | null) => void (guest = g);
export const guestActive = () => guest !== null;

export const usePlayer = create<State & Actions>()(
  persist(
    (set, get) => ({
      queue: [],
      index: -1,
      playing: false,
      shuffle: false,
      repeat: "off",
      volume: 0.8,
      sleepAt: null,
      sleepAfterTrack: false,
      playNextCount: 0,
      queuedCount: 0,
      manual: 0,
      autoCount: 0,
      originalOrder: [],
      turn: 0,

      playList: (tracks, start, shuffle) => {
        if (!tracks.length) return;
        if (guest) return guest.request(tracks[start < 0 ? 0 : start] ?? tracks[0]);
        // Tapping a specific song (shuffle omitted) plays in list order instead of inheriting stale shuffle state.
        const shuf = shuffle ?? false;
        // the Shuffle button starts on a random song
        if (start < 0) start = shuf ? Math.floor(Math.random() * tracks.length) : 0;
        const first = tracks[start];
        const rest = tracks.filter((_, i) => i !== start);
        // shuffle on = keep clicked song first, shuffle the remainder (save original context order so Shuffle OFF restores it)
        const queue = shuf ? [first, ...shuffled(rest)] : tracks;
        const originalOrder = shuf ? rest.map((t) => t.id) : [];
        set({
          shuffle: shuf,
          queue,
          index: shuf ? 0 : start,
          playing: true,
          playNextCount: 0,
          queuedCount: 0,
          manual: 0,
          autoCount: 0,
          originalOrder,
          turn: get().turn + 1,
        });
      },

      // Play Next: straight after the current song (top priority)
      playNext: (t) => {
        if (guest) return guest.request(t);
        const { queue, index, playNextCount, queuedCount, turn } = get();
        if (index < 0) {
          return set({
            queue: [t],
            index: 0,
            playing: true,
            playNextCount: 0,
            queuedCount: 0,
            manual: 0,
            autoCount: 0,
            originalOrder: [],
            turn: turn + 1,
          });
        }
        const q = [...queue];
        q.splice(index + 1, 0, t);
        const pn = playNextCount + 1;
        set({ queue: q, playNextCount: pn, manual: pn + queuedCount });
      },

      // Add to Queue: after Play Next and existing queued songs, but BEFORE the playlist / shuffle / Autoplay.
      addToQueue: (t) => {
        if (guest) return guest.request(t);
        const { queue, index, playNextCount, queuedCount, turn } = get();
        if (index < 0) {
          return set({
            queue: [t],
            index: 0,
            playing: true,
            playNextCount: 0,
            queuedCount: 0,
            manual: 0,
            autoCount: 0,
            originalOrder: [],
            turn: turn + 1,
          });
        }
        const q = [...queue];
        const qc = queuedCount + 1;
        q.splice(index + 1 + playNextCount + queuedCount, 0, t);
        set({ queue: q, queuedCount: qc, manual: playNextCount + qc });
      },

      appendMany: (ts) => {
        if (ts.length) set((st) => ({ queue: [...st.queue, ...ts], autoCount: st.autoCount + ts.length }));
      },

      removeAt: (i) => {
        const { queue, index, playNextCount, queuedCount, autoCount } = get();
        if (i === index || i < 0 || i >= queue.length) return false; // can't remove what's playing
        if (guest) {
          if (i <= index || guest.refuse("remove", i - index - 1, { id: queue[i]?.id }) !== true) {
            if (i <= index) guest.refuse("remove");
            return false;
          }
        }
        const nextEnd = index + playNextCount;
        const queueEnd = nextEnd + queuedCount;
        const autoStart = Math.max(queueEnd + 1, queue.length - autoCount);
        const pn = playNextCount - Number(i > index && i <= nextEnd);
        const qc = queuedCount - Number(i > nextEnd && i <= queueEnd);
        const ac = autoCount - Number(i >= autoStart);
        set({
          queue: queue.filter((_, j) => j !== i),
          index: i < index ? index - 1 : index,
          playNextCount: pn,
          queuedCount: qc,
          manual: pn + qc,
          autoCount: Math.max(0, ac),
        });
        return true;
      },

      move: (from, to) => {
        const { queue, index, playNextCount, queuedCount, autoCount } = get();
        if (from === to || !queue[from] || to < 0 || to >= queue.length) return;
        if (guest) {
          if (from <= index || to <= index || guest.refuse("move", from - index - 1, { to: to - index - 1, id: queue[from]?.id }) !== true) {
            if (from <= index || to <= index) guest.refuse("move");
            return;
          }
        }
        const nextEnd = index + playNextCount;
        const queueEnd = nextEnd + queuedCount;
        const autoStart = Math.max(queueEnd + 1, queue.length - autoCount);
        const wasNext = from > index && from <= nextEnd;
        const wasQueued = from > nextEnd && from <= queueEnd;
        const wasAuto = from >= autoStart;

        const q = [...queue];
        const [t] = q.splice(from, 1);
        q.splice(to, 0, t);

        const ni = from === index ? to : from < index && to >= index ? index - 1 : from > index && to <= index ? index + 1 : index;
        let pn = playNextCount - Number(wasNext);
        let qc = queuedCount - Number(wasQueued);
        let ac = Math.max(0, autoCount - Number(wasAuto));

        if (from !== index && to > ni) {
          const pos = to - (ni + 1);
          const rem = Math.max(0, q.length - 1 - ni);
          if (pos < pn || (pos === pn && wasNext)) pn++;
          else if (pos <= pn + qc) qc++;
          else if (wasAuto && pos >= rem - ac) ac++;
        }
        const rem = Math.max(0, q.length - 1 - ni);
        pn = Math.max(0, Math.min(pn, rem));
        qc = Math.max(0, Math.min(qc, rem - pn));
        ac = Math.max(0, Math.min(ac, rem - pn - qc));
        set({ queue: q, index: ni, playNextCount: pn, queuedCount: qc, manual: pn + qc, autoCount: ac });
      },

      promoteNext: (i) => {
        const { queue, index, playNextCount, queuedCount, autoCount } = get();
        if (i <= index || i >= queue.length) return;
        if (guest && guest.refuse("move", i - index - 1, { to: 0, id: queue[i]?.id }) !== true) return;
        const nextEnd = index + playNextCount;
        const queueEnd = nextEnd + queuedCount;
        const autoStart = Math.max(queueEnd + 1, queue.length - autoCount);
        const wasNext = i <= nextEnd;
        const wasQueued = i > nextEnd && i <= queueEnd;
        const wasAuto = i >= autoStart;

        const q = [...queue];
        const [t] = q.splice(i, 1);
        q.splice(index + 1, 0, t);
        const pn = playNextCount - Number(wasNext) + 1;
        const qc = queuedCount - Number(wasQueued);
        const ac = Math.max(0, autoCount - Number(wasAuto));
        set({ queue: q, playNextCount: pn, queuedCount: qc, manual: pn + qc, autoCount: ac });
      },

      jumpTo: (i) => {
        if (guest) return guest.refuse();
        const { queue, index, playNextCount, queuedCount, autoCount, turn } = get();
        let pn = 0;
        let qc = 0;
        let ac = 0;
        if (i > index) {
          const step = i - index;
          const usedNext = Math.min(playNextCount, step);
          const usedQueued = Math.min(queuedCount, step - usedNext);
          pn = playNextCount - usedNext;
          qc = queuedCount - usedQueued;
          const rem = Math.max(0, queue.length - 1 - i);
          ac = Math.min(autoCount, Math.max(0, rem - pn - qc));
        }
        set({ index: i, playing: true, playNextCount: pn, queuedCount: qc, manual: pn + qc, autoCount: ac, turn: turn + 1 });
      },

      clearPlayNext: () => {
        if (guest && guest.refuse("clear") !== true) return;
        const { queue, index, playNextCount, queuedCount } = get();
        if (!playNextCount) return;
        const q = [...queue.slice(0, index + 1), ...queue.slice(index + 1 + playNextCount)];
        set({ queue: q, playNextCount: 0, manual: queuedCount });
      },

      clearQueued: () => {
        if (guest && guest.refuse("clear") !== true) return;
        const { queue, index, playNextCount, queuedCount } = get();
        if (!queuedCount) return;
        const start = index + 1 + playNextCount;
        const q = [...queue.slice(0, start), ...queue.slice(start + queuedCount)];
        set({ queue: q, queuedCount: 0, manual: playNextCount });
      },

      clearContext: () => {
        if (guest && guest.refuse("clear") !== true) return;
        const { queue, index, playNextCount, queuedCount, autoCount } = get();
        const ctxStart = index + 1 + playNextCount + queuedCount;
        const autoStart = Math.max(ctxStart, queue.length - autoCount);
        if (ctxStart >= autoStart) return;
        const q = [...queue.slice(0, ctxStart), ...queue.slice(autoStart)];
        set({ queue: q, originalOrder: [] });
      },

      clearAutoplay: () => {
        if (guest && guest.refuse("clear") !== true) return;
        const { queue, index, playNextCount, queuedCount, autoCount } = get();
        if (!autoCount) return;
        const minEnd = index + 1 + playNextCount + queuedCount;
        const cut = Math.max(minEnd, queue.length - autoCount);
        set({ queue: queue.slice(0, cut), autoCount: 0 });
      },

      clearUpcoming: () => {
        if (guest && guest.refuse("clear") !== true) return;
        const { queue, index } = get();
        set({ queue: queue.slice(0, index + 1), playNextCount: 0, queuedCount: 0, manual: 0, autoCount: 0, originalOrder: [] });
      },

      next: (auto = false) => {
        const { queue, index, repeat, sleepAfterTrack, playNextCount, queuedCount, autoCount, turn } = get();
        if (auto && sleepAfterTrack) return set({ playing: false, sleepAfterTrack: false });
        if (guest && !auto) return guest.refuse("next");
        if (index < queue.length - 1) {
          const pn = playNextCount > 0 ? playNextCount - 1 : 0;
          const qc = playNextCount === 0 && queuedCount > 0 ? queuedCount - 1 : queuedCount;
          const rem = Math.max(0, queue.length - 1 - (index + 1));
          const ac = Math.min(autoCount, Math.max(0, rem - pn - qc));
          return set({ index: index + 1, playing: true, playNextCount: pn, queuedCount: qc, manual: pn + qc, autoCount: ac, turn: turn + 1 });
        }
        if (repeat === "all" || !auto) {
          return set({ index: 0, playing: auto ? true : get().playing, playNextCount: 0, queuedCount: 0, manual: 0, autoCount: 0, turn: turn + 1 });
        }
        set({ playing: false });
      },

      prev: () =>
        guest
          ? guest.refuse("prev")
          : set((s) => {
              if (s.index <= 0) return {};
              const ni = s.index - 1;
              const rem = Math.max(0, s.queue.length - 1 - ni);
              const pn = s.playNextCount + 1;
              const qc = Math.min(s.queuedCount, Math.max(0, rem - pn));
              const ac = Math.min(s.autoCount, Math.max(0, rem - pn - qc));
              return { index: ni, playNextCount: pn, queuedCount: qc, manual: pn + qc, autoCount: ac, turn: s.turn + 1 };
            }),

      setPlaying: (playing) => set({ playing }),

      toggleShuffle: () => {
        if (guest) return void guest.refuse("shuffle");
        const { shuffle, queue, index, playNextCount, queuedCount, autoCount, originalOrder } = get();
        if (index < 0) return set({ shuffle: !shuffle });
        const keep = index + 1 + playNextCount + queuedCount;
        const autoStart = Math.max(keep, queue.length - autoCount);
        const head = queue.slice(0, keep);
        const ctx = queue.slice(keep, autoStart);
        const auto = queue.slice(autoStart);
        if (!shuffle) {
          // Shuffle only the remaining playlist — Play Next, Next in Queue, and Autoplay stay in order.
          const savedOrder = originalOrder.length ? originalOrder : ctx.map((t) => t.id);
          set({ queue: [...head, ...shuffled(ctx), ...auto], shuffle: true, originalOrder: savedOrder });
        } else {
          // Restore remaining unplayed playlist tracks back to their original pre-shuffle order.
          const restored = restoreByOrder(ctx, originalOrder);
          set({ queue: [...head, ...restored, ...auto], shuffle: false, originalOrder: [] });
        }
      },

      // off → this song → all → off. "Repeat" first means this song: with "all" first, one tap looped the whole
      // queue and the song moved on, which read as "repeat doesn't work".
      cycleRepeat: () =>
        set((s) => ({ repeat: s.repeat === "off" ? "one" : s.repeat === "one" ? "all" : "off" })),
      setRepeat: (repeat) => set({ repeat }),

      setVolume: (volume) => set({ volume }),

      setSleep: (v) =>
        set({ sleepAt: typeof v === "number" ? Date.now() + v * 60_000 : null, sleepAfterTrack: v === "track" }),
    }),
    {
      name: "player",
      skipHydration: true,
      storage: guardedStorage(() => playerLoaded),
      onRehydrateStorage: () => (state) => {
        playerLoaded = true; // saved data is in memory now → writes are safe
        // Migrate legacy persisted saves that only stored `manual`
        if (state && state.manual > 0 && state.playNextCount === 0 && state.queuedCount === 0) {
          usePlayer.setState({ queuedCount: state.manual });
        }
      },
      partialize: (st) => ({ ...st, playing: false, sleepAt: null, sleepAfterTrack: false }),
    },
  ),
);

// dev hot-reload re-creates this module with default state: reload saved data instead of overwriting it
if (appBooted()) usePlayer.persist.rehydrate();
