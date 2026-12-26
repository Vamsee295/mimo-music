"use client";
// The music part of the party page: what's playing (→ the full player and lyrics), adding songs (search or
// quick picks: the host adds straight to Up Next, guests send requests), and Up Next for everyone to see.
import { useEffect, useState } from "react";
import { usePlayer, type Track } from "@/lib/store";
import { useLibrary } from "@/lib/library";
import { searchSongs } from "@/lib/api";
import { loadForYou } from "@/lib/forYou";
import { useData } from "@/lib/useData";
import { guestPlayTrack, partyRules, partyStartAt, requestSong, useParty } from "@/lib/party";
import { Icon } from "./Icon";
import { fmt } from "./TrackRow";
import { Swipe, toast } from "./Swipe";
import { PlayingBars } from "./playerMotion";

const small = (art: string) => art.replace("600x600", "100x100");

/** Opens the full Now Playing screen (lyrics, queue, controls) from anywhere: PlayerBar listens for this. */
export const openPlayer = () =>
  window.dispatchEvent(new Event("mimo:open-player"));

/** Live ticking position bar on the Party page (BitChord style) so two phones side-by-side visibly confirm sync. */
function PartyProgress({ host, track }: { host: boolean; track: Track }) {
  const [pos, setPos] = useState(0);
  const dur = track.duration || 0;
  useEffect(() => {
    const tick = () => {
      if (host) {
        const st = useParty.getState();
        void st;
        // Host reads current clock from PlayerBar's MediaSession/DOM indirectly via partyStartAt fallback or 0
      }
      const ps = partyStartAt(track.id);
      if (ps) setPos(ps.pos);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [host, track.id]);
  if (host || !dur) return null;
  const pct = Math.max(0, Math.min(100, (pos / dur) * 100));
  return (
    <div className="mx-auto mt-4 w-[min(74vw,300px)] tabular-nums">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/15">
        <div className="h-full rounded-full bg-ink transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[12px] text-ink/60">
        <span>{fmt(pos)}</span>
        <span>{fmt(dur)}</span>
      </div>
    </div>
  );
}

export function PartyNowPlaying({ host }: { host: boolean }) {
  const mine = usePlayer((s) => s.queue[s.index]);
  const hostTrack = useParty((p) => p.host?.track);
  const playing = usePlayer((s) => s.playing);
  const now = host ? mine : (hostTrack ?? mine);
  if (!now)
    return (
      <p className="mb-8 text-center text-[15px] text-ink/60">
        {host
          ? "Nothing playing yet. Add a song below to start the party."
          : "Waiting for the host to play something…"}
      </p>
    );
  return (
    <div className="mb-8 text-center">
      <button onClick={openPlayer} className="block w-full text-center">
        <img src={now.art} alt="" className={`cover mx-auto aspect-square w-[min(66vw,280px)] rounded-2xl object-cover shadow-[0_18px_50px_rgb(0_0_0/0.45)] transition-transform duration-500 ${playing ? "" : "scale-90"}`} />
        <span className="mt-5 block truncate text-[22px] font-bold leading-tight tracking-tight">{now.title}</span>
        <span className="mt-1 block truncate text-[16px] text-ink/70">{now.artist}</span>
        <span className="mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-ink/[0.13] px-4 text-[14px] font-medium">
          {playing ? <PlayingBars on /> : <Icon name="lyricsBubble" className="size-[18px]" />}
          Open player & lyrics
        </span>
      </button>
      <PartyProgress host={host} track={now} />
    </div>
  );
}

function SongRow({
  t,
  action,
  label,
  done,
}: {
  t: Track;
  action: () => void;
  label: string;
  done?: boolean;
}) {
  return (
    <li>
      <Swipe
        dir="right"
        label={label === "Add" ? "Add to queue" : "Request"}
        icon="queue"
        tone="note"
        onSwipe={() => !done && action()}
      >
        <div className="flex items-center gap-3 bg-card px-3 py-2">
          <img
            src={small(t.art)}
            alt=""
            className="size-11 shrink-0 rounded-lg border border-[var(--line)] object-cover"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium">
              {t.title}
            </span>
            <span className="block truncate text-xs text-ink/62">
              {t.artist}
            </span>
          </span>
          <button
            onClick={action}
            disabled={done}
            className={`font-semibold flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-[14px] ${done ? "text-note" : "bg-accent text-paper"}`}
          >
            {done ? (
              <Icon name="check" className="size-4" />
            ) : (
              <Icon name="plus" className="size-4" />
            )}
            {done ? "Done" : label}
          </button>
        </div>
      </Swipe>
    </li>
  );
}

export function PartyAddSongs({ host }: { host: boolean }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Track[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const members = useParty((p) => p.members);
  const open = partyRules(members).open;
  // quick picks when the box is empty: today's For You (cached, so it costs nothing to show)
  const picks = useData("for-you", () => loadForYou(useLibrary.getState()));

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let live = true;
    const id = setTimeout(async () => {
      setBusy(true);
      const r = await searchSongs(term, 15).catch(() => null);
      if (!live) return;
      setFound(r);
      setBusy(false);
    }, 400);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [q]);

  const add = (t: Track) => {
    if (host) {
      const st = usePlayer.getState();
      if (st.index < 0)
        st.playList([t], 0); // nothing playing yet: start the party with it
      else st.addToQueue(t);
      toast(
        st.index < 0 ? `Playing “${t.title}”` : `“${t.title}” added to Up Next`,
      );
    } else if (open) {
      const st = usePlayer.getState();
      if (st.index < 0) guestPlayTrack(t);
      else {
        requestSong(t);
        toast(`Added “${t.title}” to Up Next`);
      }
    } else {
      requestSong(t);
      toast(`Sent “${t.title}” to the host`);
    }
    setAdded((s) => new Set(s).add(t.id));
  };

  const searching = q.trim().length >= 2;
  const list = searching
    ? found
    : [...(picks.data?.newForYou ?? []), ...(picks.data?.trending ?? [])].slice(
        0,
        8,
      );

  return (
    <section className="mb-6">
      <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">
        {host || open ? "Add songs" : "Request songs"}
      </h2>
      <label className="mb-3 flex items-center gap-3 rounded-2xl bg-card px-4 py-3">
        <Icon name="search" className="size-5 shrink-0 text-ink/50" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search any song"
          aria-label="Search songs to add"
          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink/62"
        />
        {q && (
          <button
            onClick={() => (setQ(""), setFound(null))}
            aria-label="Clear search"
          >
            <Icon name="close" className="size-4 text-ink/50" />
          </button>
        )}
      </label>
      {!searching && (
        <p className="mb-2 px-1 text-xs text-ink/62">
          Quick picks from your artists
        </p>
      )}
      {searching && busy && !found && <p className="text-[14px] text-ink/62 px-1">Searching…</p>}
      {list && list.length > 0 ? (
        <ul className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
          {list.map((t) => (
            <SongRow
              key={t.id}
              t={t}
              action={() => add(t)}
              label={host || open ? "Add" : "Request"}
              done={added.has(t.id)}
            />
          ))}
        </ul>
      ) : (
        searching &&
        !busy &&
        found && <p className="text-[14px] text-ink/62 px-1">Nothing found for “{q.trim()}”</p>
      )}
      {!host && !open && (
        <p className="mt-2 px-1 text-xs text-ink/62">
          The host approves requests; approved songs join Up Next.
        </p>
      )}
    </section>
  );
}

export function PartyUpNext({ host }: { host: boolean }) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const remote = useParty((p) => p.host?.upNext);
  const next = host ? queue.slice(index + 1, index + 11) : (remote ?? []);
  return (
    <section className="mb-6">
      <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">
        Up next {next.length ? `· ${next.length}` : ""}
      </h2>
      {next.length ? (
        <ol className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
          {next.map((t, i) => {
            const row = (
              <div className="flex items-center gap-3 bg-card px-3 py-2">
                <span className="w-5 shrink-0 text-center tabular-nums text-xs text-ink/62">
                  {i + 1}
                </span>
                <img
                  src={small(t.art)}
                  alt=""
                  className="size-10 shrink-0 rounded-lg border border-[var(--line)] object-cover"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{t.title}</span>
                  <span className="block truncate text-xs text-ink/62">
                    {t.artist}
                  </span>
                </span>
                {host && (
                  <button
                    onClick={() => usePlayer.getState().removeAt(index + 1 + i)}
                    aria-label={`Remove ${t.title}`}
                    className="grid size-8 place-items-center rounded-full text-ink/62 hover:bg-ink/10"
                  >
                    <Icon name="close" className="size-4" />
                  </button>
                )}
              </div>
            );
            return (
              <li key={`${i}:${t.id}`}>
                {host ? (
                  <Swipe
                    dir="left"
                    label="Remove"
                    icon="trash"
                    tone="accent"
                    onSwipe={() => (
                      usePlayer.getState().removeAt(index + 1 + i),
                      toast(`Removed “${t.title}”`)
                    )}
                  >
                    {row}
                  </Swipe>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-[14px] text-ink/62 px-1">
          Nothing queued. {host ? "Add songs above." : "Request one above."}
        </p>
      )}
    </section>
  );
}
