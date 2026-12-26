const FEATURES = [
  {
    name: "Native Android Audio Engine",
    detail:
      "Streams audio through Media3 ExoPlayer with a 50-second buffer, 200 MB disk cache, lock-screen media controls, Android Auto support, and a home-screen widget.",
  },
  {
    name: "Listen Together",
    detail:
      "Host a synchronized room with a six-letter code for up to 10 listeners. Guests queue requests for approval or share playback controls in real time.",
  },
  {
    name: "Synced Lyrics & Translation",
    detail:
      "Follow word-by-word and line-by-line synced lyrics with inactive lines softly blurred, plus on-device ML Kit translation on Android without sending lyrics to a server.",
  },
  {
    name: "Offline Downloads & Your Music",
    detail:
      "Save tracks inside the app for offline listening or play your own local audio files with gapless playback.",
  },
  {
    name: "Audio Shaping",
    detail:
      "5-band hardware Equalizer presets, DynamicsProcessing loudness levelling, crossfade transitions, and a sleep timer that gently fades out over the final 15 seconds.",
  },
  {
    name: "Replay & Library Sync",
    detail:
      "Track weekly, monthly, yearly, and all-time Replay stats, import public Spotify or Apple Music playlists, scrobble to ListenBrainz, and optionally sync across phones with Google Sign-In.",
  },
];

export function Features() {
  return (
    <section id="features" className="border-t border-line px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">Capabilities</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              Built like a native flagship player.
            </h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-ink/65">
              Every control is tuned for distraction-free listening — whether you are online, offline, or listening
              together with friends.
            </p>
          </div>

          <div className="divide-y divide-line border-y border-line">
            {FEATURES.map((f, i) => (
              <div key={f.name} className="grid gap-2 py-6 sm:grid-cols-[52px_1fr] sm:gap-4">
                <span className="font-mono text-[13px] text-ink/40">0{i + 1}</span>
                <div>
                  <h3 className="text-[18px] font-semibold tracking-tight text-ink">{f.name}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-ink/68">{f.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
