"use client";

import { useState } from "react";

const FEATURES = [
  {
    name: "Native Android Audio Engine",
    badge: "Media3 ExoPlayer",
    detail:
      "Streams audio through Media3 ExoPlayer with a 50-second ahead buffer, 200 MB disk cache, lock-screen media controls, Android Auto support, and a home-screen widget.",
    specs: ["50s read-ahead buffer", "200 MB disk cache", "Lock screen + Android Auto"],
  },
  {
    name: "Listen Together",
    badge: "Supabase Realtime",
    detail:
      "Host a synchronized room with a six-letter code for up to 10 listeners. Guests queue requests for approval or share playback controls in real time.",
    specs: ["6-letter room codes", "Up to 10 synced listeners", "Live drift correction"],
  },
  {
    name: "Synced Lyrics & Translation",
    badge: "On-Device ML Kit",
    detail:
      "Follow word-by-word and line-by-line synced lyrics with inactive lines softly blurred, plus on-device ML Kit translation on Android without sending lyrics to a server.",
    specs: ["Word & line sync", "Offline translation", "Adjustable lyric timing"],
  },
  {
    name: "Offline Downloads & Your Music",
    badge: "Local + Cached",
    detail:
      "Save tracks inside the app for offline listening or play your own MP3, M4A, FLAC, and WAV audio files with gapless playback.",
    specs: ["App-private downloads", "FLAC / MP3 / M4A / WAV", "Gapless transitions"],
  },
  {
    name: "Audio Shaping",
    badge: "Hardware DSP",
    detail:
      "5-band hardware Equalizer presets, DynamicsProcessing loudness levelling, crossfade transitions, and a sleep timer that gently fades out over the final 15 seconds.",
    specs: ["5-band EQ", "DynamicsProcessing", "15s sleep fade-out"],
  },
  {
    name: "Replay & Library Sync",
    badge: "Optional Google Sync",
    detail:
      "Track weekly, monthly, yearly, and all-time Replay stats, import public Spotify or Apple Music playlists, scrobble to ListenBrainz, and optionally sync across phones.",
    specs: ["Playlist URL import", "ListenBrainz scrobbling", "Local-first or synced"],
  },
];

export function Features() {
  const [selected, setSelected] = useState(0);
  const current = FEATURES[selected];

  return (
    <section id="features" className="border-t border-line px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">Capabilities</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              Built like a native flagship player.
            </h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-ink/65">
              Select any subsystem to inspect how Mimo handles audio, sync, lyrics, and your library.
            </p>

            <div className="glass-thick mt-8 rounded-[26px] p-6">
              <span className="inline-block rounded-full border border-line bg-black/50 px-3 py-1 text-[12px] font-semibold text-note">
                {current.badge}
              </span>
              <h3 className="mt-3 text-xl font-bold text-ink">{current.name}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/75">{current.detail}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {current.specs.map((s) => (
                  <span key={s} className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-medium text-ink/85">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {FEATURES.map((f, i) => {
              const active = i === selected;
              return (
                <button
                  key={f.name}
                  type="button"
                  aria-label={`0${i + 1} ${f.name}`}
                  onClick={() => setSelected(i)}
                  className={`grid w-full gap-2 px-3 py-6 text-left transition sm:grid-cols-[52px_1fr_auto] sm:items-center sm:gap-4 ${
                    active ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <span className={`font-mono text-[13px] ${active ? "text-note" : "text-ink/40"}`}>0{i + 1}</span>
                  <div>
                    <h3 className="text-[18px] font-semibold tracking-tight text-ink">{f.name}</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink/65">{f.detail}</p>
                  </div>
                  <span className="hidden text-[12px] font-semibold text-ink/50 sm:block">
                    {active ? "Active" : "Inspect →"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
