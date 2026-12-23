"use client";
// Everything you've played, newest first, by day. Same plays as Replay (lib/library playLog).
import { useLibrary } from "@/lib/library";
import { dayDate, dayOf } from "@/lib/replay";
import { useGrow } from "@/components/Lazy";
import { TrackRow } from "@/components/TrackRow";
import { usePlayer } from "@/lib/store";
import { PageHeader } from "@/components/ui";

const dayName = (day: number) => {
  const ago = dayOf() - day;
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : dayDate(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
};

export default function HistoryPage() {
  const log = useLibrary((s) => s.playLog);
  const meta = useLibrary((s) => s.playMeta);
  const { count, more } = useGrow(log.length, 30, 60);
  const plays = log.map(([id, day], at) => ({ t: meta[id], day, at })).filter((p) => p.t).reverse();
  return (
    <div className="max-w-2xl">
      <PageHeader title="History" />
      {!plays.length && <p className="py-16 text-center text-ink/60">Songs you play show up here.</p>}
      {plays.slice(0, count).map((p, i) => (
        <div key={p.at}>
          {p.day !== plays[i - 1]?.day && <h2 className="mb-1 mt-6 text-[20px] font-bold tracking-tight first:mt-0">{dayName(p.day)}</h2>}
          <TrackRow track={p.t} n={i + 1} onPlay={() => usePlayer.getState().playList([p.t], 0)} onRemove={() => useLibrary.getState().removePlay(p.at)} removeLabel="Remove from History" />
        </div>
      ))}
      {more}
    </div>
  );
}
