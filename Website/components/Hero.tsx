"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatBytes, type ReleaseInfo } from "@/lib/release";
import { LogoMark } from "./LogoMark";

const MOODS = [
  {
    id: "midnight",
    label: "Night Drive",
    title: "Midnight Telemetry",
    artist: "Synth & Sub-Bass",
    duration: 216,
    color: "#fb7185",
    color2: "#f97316",
    freqs: [130.81, 164.81, 196.0, 246.94], // Cmaj7 warm pad
  },
  {
    id: "lofi",
    label: "Study Lofi",
    title: "Rain on Glass",
    artist: "Chillhop · Focus",
    duration: 184,
    color: "#38bdf8",
    color2: "#6366f1",
    freqs: [146.83, 174.61, 220.0, 261.63], // Dm7
  },
  {
    id: "party",
    label: "Party Sync",
    title: "Same Second Live",
    artist: "Room MIMO-9X · 4 Listeners",
    duration: 232,
    color: "#c084fc",
    color2: "#30d158",
    freqs: [164.81, 196.0, 246.94, 293.66], // Em7
  },
];

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export function Hero({ release }: { release: ReleaseInfo }) {
  const [moodIdx, setMoodIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [pos, setPos] = useState(58);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<{
    ctx: AudioContext;
    gain: GainNode;
    oscs: OscillatorNode[];
    analyser: AnalyserNode;
  } | null>(null);

  const mood = MOODS[moodIdx];

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setPos((p) => (p + 1 >= mood.duration ? 0 : p + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [playing, mood.duration]);

  // Web Audio API warm synth engine (real browser audio when user enables Sound)
  useEffect(() => {
    if (!soundOn || !playing) {
      if (audioRef.current) {
        audioRef.current.gain.gain.setTargetAtTime(0, audioRef.current.ctx.currentTime, 0.08);
      }
      return;
    }

    const startSynth = async () => {
      if (!audioRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 620;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        filter.connect(gain);
        gain.connect(analyser);
        analyser.connect(ctx.destination);

        const oscs = mood.freqs.map((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx % 2 === 0 ? "sine" : "triangle";
          osc.frequency.value = f;
          osc.connect(filter);
          osc.start();
          return osc;
        });
        audioRef.current = { ctx, gain, oscs, analyser };
      }

      const rig = audioRef.current;
      if (rig.ctx.state === "suspended") await rig.ctx.resume();
      rig.oscs.forEach((osc, i) => {
        osc.frequency.setTargetAtTime(mood.freqs[i] || mood.freqs[0], rig.ctx.currentTime, 0.15);
      });
      rig.gain.gain.setTargetAtTime(0.055, rig.ctx.currentTime, 0.18);
    };

    void startSynth();
  }, [soundOn, playing, mood]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.oscs.forEach((o) => {
          try {
            o.stop();
          } catch {}
        });
        void audioRef.current.ctx.close();
        audioRef.current = null;
      }
    };
  }, []);

  // 60fps Canvas2D fluid frequency visualizer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const data = new Uint8Array(32);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (soundOn && playing && audioRef.current) {
        audioRef.current.analyser.getByteFrequencyData(data);
      }

      t += playing ? 0.032 : 0.004;
      const bars = 36;
      const gap = w / bars;

      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, mood.color);
      grad.addColorStop(1, mood.color2);
      ctx.fillStyle = grad;

      for (let i = 0; i < bars; i++) {
        const fft = soundOn && playing ? (data[i % data.length] || 0) / 255 : 0;
        const wave =
          0.32 +
          0.26 * Math.sin(t * 2.1 + i * 0.42) +
          0.18 * Math.cos(t * 1.4 - i * 0.27) +
          fft * 0.48;
        const amp = playing ? Math.max(0.14, Math.min(0.95, wave)) : 0.12;
        const bh = amp * h * 0.78;
        const x = i * gap + gap * 0.22;
        const bw = Math.max(3, gap * 0.56);
        const y = h - bh;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, bw / 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mood.color, mood.color2, playing, soundOn]);

  return (
    <section className="relative flex min-h-[92vh] flex-col justify-center overflow-hidden px-4 pb-16 pt-28 sm:px-6 sm:pt-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 -z-10 h-[560px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-[120px] transition-colors duration-700"
        style={{ background: `radial-gradient(circle, ${mood.color}, ${mood.color2}, transparent 70%)` }}
      />

      <div className="mx-auto w-full max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-white/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-ink/85">
            <LogoMark live={playing} className="size-4 text-ink" />
            <span>Mimo {release.version} for Android</span>
            <span className="text-ink/35">·</span>
            <span className="text-note">Free &amp; Ad-Free</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {MOODS.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMoodIdx(idx);
                  setPlaying(true);
                }}
                className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                  idx === moodIdx ? "bg-ink text-paper" : "bg-white/[0.06] text-ink/70 hover:text-ink"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid items-end gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <h1 className="text-[clamp(3rem,7.2vw,5.8rem)] font-bold leading-[0.96] tracking-[-0.045em] text-ink">
              Your Music.
              <br />
              <span className="text-ink/45">Your World.</span>
            </h1>

            <p className="mt-6 max-w-xl text-[18px] leading-relaxed text-ink/70 sm:text-[20px]">
              Pitch-black editorial design where the artwork brings the color. Native ExoPlayer streaming, real-time
              Listen Together rooms, and on-device lyrics translation.
            </p>

            <div className="mt-9 flex flex-col items-stretch gap-3.5 sm:flex-row sm:items-center">
              <a
                href={release.apkUrl}
                className="inline-flex h-13 items-center justify-center gap-2.5 rounded-full bg-ink px-8 text-[16px] font-semibold text-paper transition-transform active:scale-[0.98]"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M4 19h16" />
                </svg>
                Download APK ({release.version})
              </a>
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                className={`glass inline-flex h-13 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition ${
                  soundOn ? "border border-note/50 text-note" : "text-ink hover:bg-white/10"
                }`}
              >
                <span>{soundOn ? "Live Synth: On" : "Hear Web Synth"}</span>
              </button>
            </div>

            <p className="mt-4 text-[13px] text-ink/50">
              {release.apkName} · {formatBytes(release.sizeBytes)} · Android 7.0+ · Signed GitHub Release
            </p>
          </div>

          {/* Real-time Canvas2D Audio Stage (No Generic Card Border) */}
          <div className="relative pt-4">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                  Interactive Audio Stage
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink">{mood.title}</h2>
                <p className="text-[14px] text-ink/60">{mood.artist}</p>
              </div>
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? "Pause visualizer" : "Play visualizer"}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-95"
              >
                {playing ? (
                  <svg viewBox="0 0 24 24" className="size-5 fill-current">
                    <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="size-5 translate-x-0.5 fill-current">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                )}
              </button>
            </div>

            <canvas ref={canvasRef} className="mt-6 h-40 w-full" aria-label="Live audio spectrum canvas" />

            <div className="mt-4">
              <input
                type="range"
                min={0}
                max={mood.duration}
                value={pos}
                onChange={(e) => setPos(Number(e.target.value))}
                aria-label="Track scrubber"
                className="mimo-range w-full"
                style={{ "--p": `${(pos / mood.duration) * 100}%` } as CSSProperties}
              />
              <div className="mt-1.5 flex justify-between text-[12px] tabular-nums text-ink/50">
                <span>{fmt(pos)}</span>
                <span>-{fmt(Math.max(0, mood.duration - pos))}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
