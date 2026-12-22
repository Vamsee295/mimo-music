"use client";
// Replay as a story: one full-screen slide per fact, each in its own colour. It moves on by itself; tap the right side
// for the next slide, the left for the one before, hold to pause, pull down to close. With Reduce Motion it waits for you.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { pageTint, richer, useArtColor, type RGB } from "@/lib/artColor";
import { BACK_EVENT } from "@/lib/native";
import { clock, dayDate, hm, type Range, type replay } from "@/lib/replay";
import { usePlayer, type Track } from "@/lib/store";
import { ArtistAvatar } from "./ArtistAvatar";
import { Icon } from "./Icon";
import { calm, useBack } from "./playerMotion";

type Data = ReturnType<typeof replay>;
/** `song`: whose clip plays under it (neighbours with the same one play straight on) */
type Slide = { key: string; color: RGB; body: ReactNode; song?: Track };

const WHEN: Record<Range, string> = { week: "this week", month: "this month", year: "this year", all: "so far" };
const small = (art: string, px = 300) => art.replace("600x600", `${px}x${px}`);
const plays = (n: number) => `${n.toLocaleString()} ${n === 1 ? "play" : "plays"}`;
const late = (i: number): CSSProperties => ({ animationDelay: `${i * 140}ms` });

/** A number that runs up to its value once. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(() => (calm() ? to : 0));
  useEffect(() => {
    if (calm()) return;
    const start = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const p = Math.min(1, (now - start) / 1400);
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [to]);
  return <>{n.toLocaleString()}</>;
}

const Title = ({ children }: { children: ReactNode }) => <h2 className="np-swap text-[32px] font-bold leading-[1.1] tracking-tight">{children}</h2>;

/** Ranked list, last place first in, first place largest. */
function Ranks({ rows, from = 1 }: { rows: { key: string; pic: (size: string) => ReactNode; name: string; sub: string }[]; from?: number }) {
  return (
    <ol className="mt-8 space-y-4">
      {rows.map((r, i) => (
        <li key={r.key} className="np-swap flex items-center gap-4" style={late(rows.length - i)}>
          <span className={`w-9 shrink-0 text-center font-bold tabular-nums ${i ? "text-[26px] text-white/75" : "text-[44px]"}`}>{from + i}</span>
          {r.pic(i ? "size-14" : "size-24")}
          <span className="min-w-0">
            <span className={`block truncate font-semibold ${i ? "text-[17px]" : "text-[22px]"}`}>{r.name}</span>
            <span className="block truncate text-[14px] text-white/65">{r.sub}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The month of your biggest day: a dot per day, bigger and brighter the more you played. */
function MonthDots({ days, top }: { days: Data["days"]; top: number }) {
  const d = dayDate(top);
  const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const first = top - d.getDate() + 1;
  const lead = (dayDate(first).getDay() + 6) % 7; // weeks start on Monday, like everywhere else in Replay
  const by = new Map(days);
  const max = by.get(top) ?? 1;
  return (
    <div aria-hidden className="mx-auto mt-10 grid w-full max-w-[300px] grid-cols-7 gap-y-3">
      {Array.from({ length: count }, (_, i) => {
        const day = first + i;
        const k = (by.get(day) ?? 0) / max;
        return (
          <span key={day} className="np-swap grid h-9 place-items-center" style={{ ...late(i / 5), gridColumnStart: i ? undefined : lead + 1 }}>
            <span className={`grid place-items-center rounded-full ${day === top ? "bg-white text-[13px] font-bold text-black" : "bg-white"}`} style={{ width: day === top ? 36 : 8 + 16 * k, height: day === top ? 36 : 8 + 16 * k, opacity: day === top ? 1 : 0.22 + 0.5 * k }}>
              {day === top && d.getDate()}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** A day as a clock face: a ray per hour, longer the more you played then. Midnight is at the top. */
function DayClock({ hours, best }: { hours: number[]; best: number }) {
  const max = hours[best] || 1;
  return (
    <div aria-hidden className="relative mx-auto aspect-square w-full max-w-[300px]">
      {hours.map((n, h) => (
        <span key={h} className="absolute left-1/2 top-1/2 h-0 w-0" style={{ transform: `rotate(${h * 15}deg)` }}>
          <span className="clock-ray absolute bottom-[86px] left-[-5px] w-[10px] rounded-full bg-white" style={{ height: 8 + 52 * (n / max), opacity: h === best ? 1 : 0.25 + 0.45 * (n / max), animationDelay: `${300 + h * 35}ms` }} />
        </span>
      ))}
      <span className="np-swap absolute inset-0 grid place-items-center text-[38px] font-bold tracking-tight" style={late(6)}>{clock(best)}</span>
    </div>
  );
}

const partOf = (h: number) => (h < 5 ? ["You're a night owl", "The best songs came after midnight."] : h < 9 ? ["You're an early bird", "Music first, everything else after."] : h < 12 ? ["Mornings are yours", "You press play before lunch."] : h < 17 ? ["Afternoons are your time", "Music carries you through the day."] : h < 21 ? ["Evenings are your time", "The day ends and the music starts."] : ["You come alive at night", "The later it gets, the louder it gets."]);

/** The clip under the story. It fades between songs; the music you had on waits until the story closes. */
function useClip(src: string | undefined, on: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const p = usePlayer.getState();
    const was = p.playing;
    p.setPlaying(false);
    const a = (audio.current = new Audio());
    a.loop = true;
    return () => {
      a.pause();
      a.removeAttribute("src");
      if (was) usePlayer.getState().setPlaying(true);
    };
  }, []);
  useEffect(() => {
    const a = audio.current!;
    if (src && a.src !== src) {
      a.src = src;
      a.volume = 0;
    }
    const goal = on && src ? 0.8 : 0;
    if (goal) a.play().catch(() => {}); // no network or no clip: the story just stays silent
    const id = setInterval(() => {
      const next = a.volume + Math.sign(goal - a.volume) * 0.05;
      a.volume = Math.abs(goal - next) < 0.05 ? goal : Math.min(1, Math.max(0, next));
      if (a.volume !== goal) return;
      clearInterval(id);
      if (!goal) a.pause();
    }, 40);
    return () => clearInterval(id);
  }, [src, on]);
}

export function ReplayStory({ data, range, onClose, onShare }: { data: Data; range: Range; onClose: () => void; onShare: () => void }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false); // finger down
  const [paused, setPaused] = useState(false); // the pause button
  const [auto] = useState(() => !calm());
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; t: number } | null>(null);
  const top = data.songs[0];
  const artist = data.artists[0];
  const songColor = useArtColor(top.track.art);
  const [sound, setSound] = useState(true);
  const best = data.hours.indexOf(Math.max(...data.hours));
  const timed = data.hours.reduce((a, b) => a + b, 0);
  const clips = data.songs.map((s) => s.track).filter((t) => t.src);
  const opener = clips.find((t) => t.id !== top.track.id) ?? clips[0];
  const theirs = clips.find((t) => t.artist.startsWith(artist.name)) ?? opener;
  const when = WHEN[range];

  useBack(BACK_EVENT, onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  const arts = [...new Set(data.songs.map((s) => s.track.art).filter(Boolean))].slice(0, 12);
  const [day, dayPlays] = data.days[0];
  const slides: Slide[] = [
    {
      key: "intro",
      song: opener,
      color: [214, 40, 74],
      body: (
        <>
          <div aria-hidden className="absolute inset-x-[-18%] top-[4%] grid -rotate-6 grid-cols-3 gap-3 [mask-image:linear-gradient(#000_55%,transparent)]">
            {Array.from({ length: 12 }, (_, i) => (
              <img key={i} src={small(arts[i % arts.length] ?? "")} alt="" className="np-swap aspect-square w-full rounded-2xl object-cover" style={late(i / 2)} />
            ))}
          </div>
          <div aria-hidden className="absolute inset-x-[-50vw] top-0 h-36 bg-gradient-to-b from-black/70 to-transparent" />
          <div className="relative mt-auto pr-16">
            <h2 className="np-swap text-[60px] font-bold leading-[0.95] tracking-[-0.04em]" style={late(3)}>Your Replay</h2>
            <p className="np-swap mt-3 text-[19px] text-white/80" style={late(4)}>Everything you played {when}, one slide at a time.</p>
          </div>
        </>
      ),
    },
    {
      key: "time",
      song: opener,
      color: [224, 108, 20],
      body: (
        <>
          <Title>You listened for</Title>
          <div className="my-auto">
            <p className="text-[clamp(72px,26vw,128px)] font-bold leading-[0.9] tracking-[-0.06em] tabular-nums"><CountUp to={data.minutes} /></p>
            <p className="np-swap mt-2 text-[28px] font-semibold" style={late(3)}>{data.minutes === 1 ? "minute" : "minutes"} {when}</p>
          </div>
          <p className="np-swap text-[18px] text-white/80" style={late(6)}>
            {plays(data.plays)} of {data.songs.length.toLocaleString()} {data.songs.length === 1 ? "song" : "songs"} by {data.artists.length.toLocaleString()} {data.artists.length === 1 ? "artist" : "artists"}.
          </p>
        </>
      ),
    },
    {
      key: "day",
      song: opener,
      color: [20, 132, 70],
      body: (
        <>
          <Title>Your biggest day was {dayDate(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</Title>
          <div className="my-auto"><MonthDots days={data.days} top={day} /></div>
          <p className="np-swap text-[28px] font-bold" style={late(6)}>{plays(dayPlays)} in one day</p>
        </>
      ),
    },
    // only once enough plays have a time: Mimo has kept the hour since December 2026
    ...(timed >= 5
      ? [{
          key: "hour",
          color: [58, 66, 190] as RGB,
          song: opener,
          body: (
            <>
              <Title>{partOf(best)[0]}</Title>
              <div className="my-auto"><DayClock hours={data.hours} best={best} /></div>
              <p className="np-swap pr-16 text-[20px] font-semibold" style={late(8)}>{partOf(best)[1]}</p>
            </>
          ),
        }]
      : []),
    {
      key: "artist",
      song: theirs,
      color: [30, 92, 200],
      body: (
        <>
          <Title>Your top artist {when} was…</Title>
          <div className="np-swap my-auto flex justify-center" style={late(6)}>
            <ArtistAvatar name={artist.name} className="aspect-square w-[72%] max-w-[320px] bg-white/15 shadow-[0_24px_70px_rgb(0_0_0/0.45)]" textClass="text-[96px] font-bold" />
          </div>
          <div className="np-swap" style={late(8)}>
            <p className="text-[40px] font-bold leading-[1.05] tracking-tight">{artist.name}</p>
            <p className="mt-2 text-[18px] text-white/80">{plays(artist.n)}{artist.minutes > 0 && ` · ${hm(artist.minutes)}`}</p>
          </div>
        </>
      ),
    },
    ...(data.artists.length > 1
      ? [{
          key: "artists",
          song: theirs,
          color: [122, 48, 176] as RGB,
          body: (
            <>
              <Title>Your top artists</Title>
              <Ranks rows={data.artists.slice(0, 5).map((a) => ({ key: a.name, name: a.name, sub: plays(a.n), pic: (size) => <ArtistAvatar name={a.name} className={`${size} bg-white/15`} textClass="text-[20px] font-bold" /> }))} />
            </>
          ),
        }]
      : []),
    {
      key: "song",
      song: top.track.src ? top.track : opener,
      color: songColor ? richer(songColor) : [90, 60, 200],
      body: (
        <>
          <Title>And your top song…</Title>
          <img src={top.track.art} alt="" className="np-swap mx-auto my-auto aspect-square w-[82%] max-w-[340px] rounded-2xl object-cover shadow-[0_28px_80px_rgb(0_0_0/0.5)]" style={late(5)} />
          <div className="np-swap" style={late(8)}>
            <p className="line-clamp-2 text-[36px] font-bold leading-[1.05] tracking-tight">{top.track.title}</p>
            <p className="mt-2 truncate text-[18px] text-white/80">{top.track.artist} · {plays(top.n)}</p>
          </div>
        </>
      ),
    },
    ...(data.songs.length > 1
      ? [{
          key: "songs",
          song: top.track.src ? top.track : opener,
          color: [16, 128, 140] as RGB,
          body: (
            <>
              <Title>The rest of your top songs</Title>
              <Ranks from={2} rows={data.songs.slice(1, 6).map((s) => ({ key: s.track.id, name: s.track.title, sub: s.track.artist, pic: (size) => <img src={small(s.track.art)} alt="" className={`${size} shrink-0 rounded-xl object-cover`} /> }))} />
            </>
          ),
        }]
      : []),
    {
      key: "end",
      song: top.track.src ? top.track : opener,
      color: [214, 40, 74],
      body: (
        <>
          <Title>That&apos;s your Replay</Title>
          <dl className="my-auto space-y-6">
            {[
              ["Listened", hm(data.minutes)],
              ["Top artist", artist.name],
              ["Top song", top.track.title],
            ].map(([k, v], i) => (
              <div key={k} className="np-swap" style={late(i + 1)}>
                <dt className="text-[15px] text-white/70">{k}</dt>
                <dd className="line-clamp-2 text-[32px] font-bold leading-tight tracking-tight">{v}</dd>
              </div>
            ))}
          </dl>
          <button
            onClick={() => {
              setSound(false);
              usePlayer.getState().playList(data.songs.slice(0, 25).map((s) => s.track), 0);
              onClose();
            }}
            className="mr-16 flex h-14 items-center justify-center gap-2 rounded-full bg-white text-[17px] font-semibold text-black"
          >
            <Icon name="play" className="size-5" /> Play my top songs
          </button>
        </>
      ),
    },
  ];

  const last = slides.length - 1;
  const go = (d: number) => {
    if (at + d > last) onClose();
    else setAt(Math.max(0, at + d));
  };
  const slide = slides[Math.min(at, last)];
  useClip(slide.song?.src, sound && !paused);
  const deep = pageTint(slide.color, true, 34).join(" ");

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label="Your Replay"
      tabIndex={-1}
      className="theme-dark fade-in fixed inset-0 z-[70] touch-none select-none overflow-hidden bg-black text-white outline-none"
      onKeyDown={(e) => {
        e.stopPropagation(); // the player's own shortcuts (space, arrows) stay out of it
        if (e.key === "Escape") onClose();
        else if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else if (e.key === "Tab") {
          // keep focus inside the story
          const f = [...box.current!.querySelectorAll("button")];
          const end = e.shiftKey ? f[0] : f[f.length - 1];
          if (document.activeElement === end || (e.shiftKey && document.activeElement === box.current)) {
            e.preventDefault();
            (e.shiftKey ? f[f.length - 1] : f[0]).focus();
          }
        }
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button")) return;
        press.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        setHeld(true);
      }}
      onPointerUp={(e) => {
        const p = press.current;
        press.current = null;
        setHeld(false);
        if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (dy > 90 && dy > Math.abs(dx)) onClose();
        else if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        else if (e.timeStamp - p.t < 300 && Math.hypot(dx, dy) < 12) go(e.clientX < innerWidth / 3 ? -1 : 1);
      }}
      onDragStart={(e) => e.preventDefault()} // a mouse would pick up the cover instead of pulling the story down
      onPointerCancel={() => {
        press.current = null;
        setHeld(false);
      }}
    >
      <div key={`bg${slide.key}`} aria-hidden className="fade-in absolute inset-0" style={{ background: `radial-gradient(120% 70% at 85% 12%, rgb(${slide.color.join(" ")} / 0.95), transparent 75%), linear-gradient(200deg, rgb(${pageTint(slide.color, true, 90).join(" ")}), rgb(${deep}) 78%)` }} />
      <div className="relative mx-auto flex h-full max-w-md flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="relative z-10 flex gap-1" aria-hidden>
          {slides.map((s, i) => (
            <span key={s.key} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              {i <= at && (
                <span
                  className={`block h-full origin-left rounded-full bg-white ${i === at && auto ? "story-bar" : ""}`}
                  style={{ animationPlayState: held || paused ? "paused" : "running" }}
                  onAnimationEnd={() => at < last && go(1)}
                />
              )}
            </span>
          ))}
        </div>
        <div className="relative z-10 mt-2 flex items-center">
          <p aria-live="polite" className="flex-1 text-[15px] font-semibold">Mimo Replay<span className="sr-only">, slide {at + 1} of {slides.length}</span></p>
          {auto && (
            <button onClick={() => setPaused(!paused)} aria-label={paused ? "Resume" : "Pause"} className="grid size-11 place-items-center rounded-full">
              <Icon name={paused ? "play" : "pause"} className="size-5" />
            </button>
          )}
          {clips.length > 0 && (
            <button onClick={() => setSound(!sound)} aria-label={sound ? "Mute" : "Unmute"} className="grid size-11 place-items-center rounded-full">
              <Icon name={sound ? "volume" : "mute"} className="size-6" />
            </button>
          )}
          <button onClick={onClose} aria-label="Close" className="-mr-2.5 grid size-11 place-items-center rounded-full">
            <Icon name="close" className="size-6" />
          </button>
        </div>
        <div key={slide.key} className="flex min-h-0 flex-1 flex-col pb-1 pt-4">{slide.body}</div>
        <button onClick={onShare} aria-label="Share my Replay" className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-6 z-10 grid size-14 place-items-center rounded-full bg-white/20">
          <Icon name="share" className="size-6" />
        </button>
        <button onClick={() => go(-1)} className="sr-only">Previous slide</button>
        <button onClick={() => go(1)} className="sr-only">Next slide</button>
      </div>
    </div>,
    document.body,
  );
}
