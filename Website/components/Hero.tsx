"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatBytes, type ReleaseInfo } from "@/lib/release";
import { LogoMark } from "./LogoMark";

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
const DURATION = 216;

const RIBBON_ITEMS = [
  "Media3 ExoPlayer",
  "50s Ahead Buffer",
  "200 MB Disk Cache",
  "Listen Together Sync",
  "On-Device ML Kit Lyrics",
  "5-Band Hardware EQ",
  "Android Auto Ready",
  "Zero Ads · Zero Tracking",
];

export function Hero({ release }: { release: ReleaseInfo }) {
  const [playing, setPlaying] = useState(true);
  const [pos, setPos] = useState(58);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setPos((p) => (p + 1 >= DURATION ? 0 : p + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [playing]);

  // Crisp 60fps Canvas2D mirrored spectrum + waveform (silent, zero blurry backdrop)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let t = 0;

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

      t += playing ? 0.032 : 0.004;
      const bars = 42;
      const gap = w / bars;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.55, "#d4d4d8");
      grad.addColorStop(1, "#30d158");

      ctx.fillStyle = grad;
      for (let i = 0; i < bars; i++) {
        const wave =
          0.3 +
          0.26 * Math.sin(t * 2.1 + i * 0.42) +
          0.18 * Math.cos(t * 1.4 - i * 0.27);
        const amp = playing ? Math.max(0.14, Math.min(0.95, wave)) : 0.12;
        const bh = amp * h * 0.78;
        const x = i * gap + gap * 0.24;
        const bw = Math.max(3, gap * 0.52);
        const y = (h - bh) / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, bh, bw / 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  return (
    <section className="relative overflow-hidden pt-28 sm:pt-32">
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 lg:pb-24">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-white/[0.04] px-3.5 py-1.5 text-[13px] font-medium text-ink/85">
          <LogoMark live={playing} className="size-4 text-ink" />
          <span>Mimo {release.version} for Android</span>
          <span className="text-ink/35">·</span>
          <span className="text-note">Free &amp; Ad-Free</span>
        </div>

        <div className="mt-8 grid items-center gap-12 lg:grid-cols-[1.12fr_0.88fr]">
          <div>
            <h1 className="text-[clamp(3rem,7.2vw,5.8rem)] font-bold leading-[0.95] tracking-[-0.045em] text-ink">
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
              <a
                href="#playground"
                className="inline-flex h-13 items-center justify-center gap-2 rounded-full border border-line bg-card px-6 text-[15px] font-semibold text-ink transition hover:bg-card-2"
              >
                Explore Experience
              </a>
            </div>

            <p className="mt-4 text-[13px] text-ink/50">
              {release.apkName} · {formatBytes(release.sizeBytes)} · Android 7.0+ · Signed GitHub Release
            </p>
          </div>

          {/* Crisp 3D-Tilt Audio Stage */}
          <div
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = (e.clientX - r.left) / r.width - 0.5;
              const y = (e.clientY - r.top) / r.height - 0.5;
              setTilt({ rx: Math.round(-y * 8), ry: Math.round(x * 10) });
            }}
            onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
            style={{
              transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 0.25s ease-out",
            }}
            className="rounded-[32px] border border-line bg-bar p-6 sm:p-7"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-black">
                  <LogoMark live={playing} className="size-7 text-ink" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-note">
                    Mimo Audio Engine
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold tracking-tight text-ink">Media3 ExoPlayer</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                aria-label={playing ? "Pause visualizer" : "Play visualizer"}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-paper shadow-lg transition active:scale-95"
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
                max={DURATION}
                value={pos}
                onChange={(e) => setPos(Number(e.target.value))}
                aria-label="Track scrubber"
                className="mimo-range w-full"
                style={{ "--p": `${(pos / DURATION) * 100}%` } as CSSProperties}
              />
              <div className="mt-1.5 flex justify-between text-[12px] tabular-nums text-ink/50">
                <span>{fmt(pos)}</span>
                <span>-{fmt(Math.max(0, DURATION - pos))}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Kinetic Feature Marquee Ribbon */}
      <div className="overflow-hidden border-y border-line bg-white/[0.02] py-3.5">
        <div className="marquee-track flex items-center gap-8 text-[13px] font-medium tracking-wide text-ink/55">
          {[...RIBBON_ITEMS, ...RIBBON_ITEMS].map((item, idx) => (
            <span key={`${item}-${idx}`} className="flex shrink-0 items-center gap-8">
              <span>{item}</span>
              <span className="size-1 rounded-full bg-ink/25" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
