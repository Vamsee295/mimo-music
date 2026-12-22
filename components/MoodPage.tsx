"use client";
// A mood (Love, Party, Study Lofi…): a mixed list of songs on a page in the mood's own colour. Study and Sleep also
// have one-tap timed sessions (play now and stop on its own after a focus block or once you've fallen asleep).
import { MOODS, loadMood, type MoodId } from "@/lib/moods";
import { useData } from "@/lib/useData";
import { usePlayer } from "@/lib/store";
import { editorPlaylists } from "@/lib/deezer";
import { PlaylistShelf } from "./Discover";
import { TrackList } from "./TrackRow";
import { Icon } from "./Icon";
import { CoverHero, ErrorNote, PlayShuffle, Skeleton } from "./ui";
import { toast } from "./Swipe";

// One line drawing per mood, on a 100×100 grid; `n` copies nest inside each other
const DRAWINGS: Record<MoodId, { d: string; n: number }> = {
  love: { d: "M50 80C24 62 16 50 16 38a17 17 0 0134-5 17 17 0 0134 5c0 12-8 24-34 42z", n: 4 },
  party: { d: "M50 10l8 22 19-14-6 23 24 1-20 13 16 18-23-4 1 24-19-15-19 15 1-24-23 4 16-18L5 42l24-1-6-23 19 14z", n: 3 },
  happy: { d: "M50 32a18 18 0 100 36 18 18 0 000-36zM50 10v12M50 78v12M10 50h12M78 50h12M21.7 21.7l8.5 8.5M69.8 69.8l8.5 8.5M78.3 21.7l-8.5 8.5M30.2 69.8l-8.5 8.5", n: 1 },
  blue: { d: "M50 12S24 42 24 62a26 26 0 0052 0C76 42 50 12 50 12z", n: 4 },
  drive: { d: "M8 34h84M34 34a16 16 0 0132 0M42 34L16 90M58 34l26 56M50 90V76M50 66v-9M50 50v-6", n: 1 },
  gym: { d: "M6 52h22l9-24 14 48 11-34 6 10h26", n: 1 },
  study: { d: "M50 12a38 38 0 100 76 38 38 0 000-76z", n: 5 },
  sleep: { d: "M80 62A34 34 0 1138 18a28 28 0 0042 44z", n: 3 },
};

/** Cover tile for a mood: flat colour, one line drawing. */
export function MoodCover({ id }: { id: MoodId }) {
  const { d, n } = DRAWINGS[id];
  const [r, g, b] = MOODS[id].color;
  return (
    <div className="cover grid aspect-square w-full place-items-center rounded-xl text-white" style={{ background: `linear-gradient(150deg, rgb(${r} ${g} ${b}), rgb(${r * 0.72} ${g * 0.72} ${b * 0.72}))` }}>
      <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="size-[62%]" aria-hidden>
        {Array.from({ length: n }, (_, i) => {
          const k = 1 - i / (n + 0.5);
          return <path key={i} d={d} vectorEffect="non-scaling-stroke" opacity={1 - i * 0.17} transform={`translate(${50 - 50 * k} ${50 - 50 * k}) scale(${k})`} />;
        })}
      </svg>
    </div>
  );
}

export function MoodPage({ id }: { id: MoodId }) {
  const m = MOODS[id];
  const songs = useData(`mood:${id}`, () => loadMood(id));
  const tracks = songs.data ?? [];
  const lists = useData(`mood-lists:${id}`, () => editorPlaylists(m.lists));

  const session = (min: number) => {
    if (!tracks.length) return;
    const p = usePlayer.getState();
    p.playList(tracks, -1, true);
    p.setSleep(min);
    toast(id === "study" ? `Focus session: music stops in ${min} min` : `Sleep timer: music stops in ${min} min`);
  };

  return (
    <>
      <CoverHero color={m.color} cover={<MoodCover id={id} />} title={m.title} sub={<p className="mx-auto mt-1.5 max-w-sm text-[15px] leading-snug text-ink/75 md:mx-0">{m.blurb}</p>} meta={tracks.length ? `${tracks.length} songs` : "Mixing songs…"}>
        <PlayShuffle tracks={tracks} />
        {m.timers && (
          <div className="mt-3.5 grid grid-cols-2 gap-3.5">
            {m.timers.map((min) => (
              <button key={min} disabled={!tracks.length} onClick={() => session(min)} className="flex h-11 items-center justify-center gap-2 rounded-full bg-ink/[0.13] text-[15px] font-medium disabled:opacity-40">
                <Icon name={id === "study" ? "clock" : "moon"} className="size-[18px]" />
                {id === "study" ? `Focus ${min} min` : `Sleep in ${min} min`}
              </button>
            ))}
          </div>
        )}
      </CoverHero>

      <PlaylistShelf title="Playlists for This Mood" lists={lists.data} />
      {songs.error ? <ErrorNote /> : songs.data ? <TrackList tracks={tracks} /> : <Skeleton rows={1} className="h-96 w-full" />}
    </>
  );
}
