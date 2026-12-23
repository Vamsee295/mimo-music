"use client";
// Replay → Month: a bar for every month you've listened, and the chosen one next to the month before it.
// Tapping a bar also turns the rest of the page into that month's Replay.
import { useEffect, useRef } from "react";
import { hm, type MonthRow } from "@/lib/replay";
import { cleanTitle } from "@/lib/extras";

const name = (ym: string, style: "short" | "long") => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: style });

export function MonthCompare({ months, at, onPick }: { months: MonthRow[]; at: number; onPick: (i: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.scrollTo({ left: 1e5 }); // newest months in sight. In braces: newer browsers return a promise here, which React would take for a clean-up function
  }, []);
  const m = months[at];
  const before = months[at - 1];
  const peak = Math.max(1, ...months.map((x) => x.minutes));
  const now = at === months.length - 1;
  const diff = before ? m.minutes - before.minutes : 0;
  const lines: [string, (x: MonthRow) => string][] = [
    ["Listened", (x) => hm(x.minutes)],
    ["A day", (x) => hm(x.perDay)],
    ["Plays", (x) => x.plays.toLocaleString()],
    ["Artists", (x) => x.artists.toLocaleString()],
    ["Top artist", (x) => x.topArtist ?? "–"],
    ["Top song", (x) => (x.topSong ? cleanTitle(x.topSong) : "–")],
  ];
  return (
    <section aria-label="Month by month" className="mb-6 rounded-[28px] bg-ink/10 p-5">
      <p className="text-[15px] text-ink/75">{name(m.ym, "long")} {m.ym.slice(0, 4)}{now && ", so far"}</p>
      <p className="mt-0.5 text-[34px] font-bold leading-tight tracking-[-0.02em]">{hm(m.minutes)}</p>
      <p role="status" className="text-[15px] text-ink/75">
        {!before ? "Your first month in Mimo" : diff ? `${hm(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than ${name(before.ym, "long")}` : `The same as ${name(before.ym, "long")}`}
      </p>

      <div ref={row} className="no-scrollbar -mx-5 mt-5 flex overflow-x-auto px-5">
        {months.map((x, i) => (
          <button
            key={x.ym}
            onClick={() => onPick(i)}
            aria-pressed={i === at}
            aria-label={`${name(x.ym, "long")} ${x.ym.slice(0, 4)}: ${hm(x.minutes)}`}
            className={`flex min-w-[62px] flex-1 flex-col items-center text-[13px] transition-opacity duration-200 ${i === at ? "font-semibold" : "text-ink/70"}`}
          >
            <span className="flex h-[132px] w-full flex-col items-center justify-end border-b border-ink/25">
              <span className="mb-1.5 whitespace-nowrap tabular-nums">{hm(x.minutes)}</span>
              <span className={`w-6 rounded-t ${i === at ? "bg-ink" : "bg-ink/40"}`} style={{ height: x.minutes ? Math.max(3, (x.minutes / peak) * 100) : 0 }} />
            </span>
            <span className="pt-2">{name(x.ym, "short")}</span>
          </button>
        ))}
      </div>

      {before && (
        <table className="mt-5 w-full table-fixed text-[15px]">
          <thead>
            <tr className="text-[13px] text-ink/70">
              <td className="w-[27%]" />
              <th scope="col" className="pb-1.5 text-right font-medium">{name(before.ym, "long")}</th>
              <th scope="col" className="pb-1.5 pl-3 text-right font-medium">{name(m.ym, "long")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(([label, show]) => (
              <tr key={label} className="border-t border-ink/15 align-top">
                <th scope="row" className="py-2 text-left text-[14px] font-normal text-ink/70">{label}</th>
                <td className="py-2 text-right tabular-nums text-ink/80">{show(before)}</td>
                <td className="py-2 pl-3 text-right font-semibold tabular-nums">{show(m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
