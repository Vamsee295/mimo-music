"use client";

import { useState } from "react";
import { DeviceFrame } from "./DeviceFrame";
import { LogoMark } from "./LogoMark";

const SCENES = [
  {
    id: "player",
    label: "Now Playing",
    headline: "Immersive, artwork-led canvas.",
    copy: "Cover art softly illuminates the background while transport controls, output picker, lyrics, and Up Next stay one tap away.",
    src: "/screenshots/player.png",
    glow: "from-orange-600/35 via-red-600/15 to-transparent",
  },
  {
    id: "party",
    label: "Listen Together",
    headline: "A shared room in one tap.",
    copy: "Start a room, choose room size up to 10 people, toggle shared controls, and keep every listener locked to the exact second.",
    src: "/screenshots/party.png",
    glow: "from-violet-600/35 via-indigo-500/15 to-transparent",
  },
  {
    id: "library",
    label: "Replay & Library",
    headline: "Your listening story, locally or synced.",
    copy: "See your total hours listened, top artists, pinned playlists, and offline downloads — stored privately on your device or synced via Google Sign-In.",
    src: "/screenshots/library.png",
    glow: "from-sky-600/30 via-blue-600/15 to-transparent",
  },
];

export function Experience() {
  const [active, setActive] = useState(0);
  const scene = SCENES[active];

  return (
    <section id="experience" className="relative overflow-hidden border-t border-line px-4 py-24 sm:px-6">
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-radial ${scene.glow} opacity-75 blur-3xl transition-all duration-700`}
      />

      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2.5 text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">
              <LogoMark live className="size-4 text-ink" />
              <span>Immersive Experience</span>
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              Feel every mode of Mimo.
            </h2>
          </div>

          <div className="glass inline-flex flex-wrap gap-1 rounded-full p-1">
            {SCENES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActive(idx)}
                className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${
                  idx === active ? "bg-ink text-paper" : "text-ink/70 hover:text-ink"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-14 grid items-center gap-12 rounded-[32px] border border-line bg-bar/70 p-6 sm:p-10 lg:grid-cols-[1fr_300px] lg:gap-16">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-[12px] font-medium text-ink/75">
              <span className="size-2 rounded-full bg-note" />
              {scene.label}
            </span>
            <h3 className="mt-5 text-2xl font-bold tracking-tight text-ink sm:text-4xl">{scene.headline}</h3>
            <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-ink/70 sm:text-[18px]">{scene.copy}</p>
          </div>

          <DeviceFrame
            src={scene.src}
            alt={`Mimo ${scene.label} preview`}
            glow={scene.glow}
            className="mx-auto w-[240px] sm:w-[270px]"
          />
        </div>
      </div>
    </section>
  );
}
