"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Reveal } from "./MotionShell";

const LYRIC_LINES = [
  { line: "Turn the lights down low, let the bassline breathe", translated: "விளக்குகளைக் குறைத்து, இசையை சுவாசிக்க விடு" },
  { line: "Every frame in black, artwork paints the scene", translated: "கருமைப் பின்னணியில் வண்ணம் சேர்க்கும் இசை" },
  { line: "Ten friends in the room, locked on the same beat", translated: "ஒரே நொடியில் இணையும் பத்து நண்பர்கள்" },
  { line: "Fade out into sleep, zero noise on repeat", translated: "அமைதியான தூக்கத்தில் கரையும் இசை" },
];

const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0],
  "Bass Boost": [6, 4, 0, -1, 2],
  "Vocal Clarity": [-2, 1, 5, 4, 1],
};
const BANDS = ["60Hz", "230Hz", "910Hz", "3.6kHz", "14kHz"];

export function Playground() {
  const [activeLine, setActiveLine] = useState(1);
  const [translateOn, setTranslateOn] = useState(true);
  const [sleepFade, setSleepFade] = useState(false);

  const [openControl, setOpenControl] = useState(true);
  const [requests, setRequests] = useState<string[]>(["Alaakaa Loova"]);
  const [approved, setApproved] = useState<string[]>(["Veera Veera"]);
  const [reqIdx, setReqIdx] = useState(0);
  const [driftMs, setDriftMs] = useState(18);
  const [syncPos, setSyncPos] = useState(42);
  const CANDIDATES = ["Kannukulla", "Oorum Blood", "Theeraadhey", "Study Lofi"];

  const [eq, setEq] = useState<number[]>(EQ_PRESETS["Bass Boost"]);
  const [crossfade, setCrossfade] = useState(4);
  const [loudness, setLoudness] = useState(true);
  const eqCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setDriftMs(12 + Math.floor(Math.random() * 14));
      setSyncPos((p) => (p >= 96 ? 8 : p + 2));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // Real-time Bezier EQ response curve with studio grid & gradient fill on Canvas2D
  useEffect(() => {
    const canvas = eqCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Horizontal 0dB and +/-4dB grid lines
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((ratio) => {
      ctx.beginPath();
      ctx.moveTo(0, h * ratio);
      ctx.lineTo(w, h * ratio);
      ctx.stroke();
    });

    const pts = eq.map((db, i) => ({
      x: (i / (eq.length - 1)) * (w - 32) + 16,
      y: h / 2 - (db / 8) * (h * 0.36),
    }));

    // Vertical band grid lines
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.moveTo(p.x, 8);
      ctx.lineTo(p.x, h - 8);
      ctx.stroke();
    });

    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#30d158");
    grad.addColorStop(0.5, "#ffffff");
    grad.addColorStop(1, "#38bdf8");

    const traceCurve = () => {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        ctx.bezierCurveTo(mx, pts[i].y, mx, pts[i + 1].y, pts[i + 1].x, pts[i + 1].y);
      }
    };

    // Translucent area fill under curve
    const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
    fillGrad.addColorStop(0, "rgba(48, 209, 88, 0.22)");
    fillGrad.addColorStop(1, "rgba(48, 209, 88, 0.0)");
    ctx.beginPath();
    traceCurve();
    ctx.lineTo(pts[pts.length - 1].x, h);
    ctx.lineTo(pts[0].x, h);
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    traceCurve();
    ctx.stroke();

    pts.forEach((p) => {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }, [eq]);

  const sendRequest = () => {
    const next = CANDIDATES[reqIdx % CANDIDATES.length];
    setReqIdx((i) => i + 1);
    setRequests((r) => (r.includes(next) ? r : [...r, next]));
  };

  const approveRequest = (title: string) => {
    setRequests((r) => r.filter((x) => x !== title));
    setApproved((a) => [...a.slice(-2), title]);
  };

  return (
    <section id="playground" className="border-t border-line px-4 sm:px-6">
      <div className="mx-auto max-w-6xl divide-y divide-line">
        {/* Stage 1: Editorial Synced Lyrics */}
        <Reveal className="grid gap-10 py-24 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-16">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/45">
              01 · Synced Lyrics &amp; ML Kit
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              Focus on the line being sung.
            </h2>
            <p className="mt-4 text-[16px] leading-relaxed text-ink/68">
              Inactive lines dim softly out of the way. On Android, ML Kit translates lyrics right on your phone without
              sending text to a server.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setTranslateOn((v) => !v)}
                className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${
                  translateOn ? "bg-ink text-paper" : "bg-white/10 text-ink/75"
                }`}
              >
                On-Device Translate: {translateOn ? "On" : "Off"}
              </button>
              <button
                type="button"
                onClick={() => setSleepFade((v) => !v)}
                className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${
                  sleepFade ? "bg-note text-black" : "bg-white/10 text-ink/75"
                }`}
              >
                15s Sleep Fade: {sleepFade ? "On" : "Off"}
              </button>
            </div>
          </div>

          <div className={`space-y-4 transition-opacity duration-500 ${sleepFade ? "opacity-45" : "opacity-100"}`}>
            {LYRIC_LINES.map((item, idx) => {
              const active = idx === activeLine;
              return (
                <button
                  key={item.line}
                  type="button"
                  onClick={() => setActiveLine(idx)}
                  className={`block w-full text-left transition-all duration-300 ${
                    active ? "scale-[1.02] text-ink" : "text-ink/30 hover:text-ink/70"
                  }`}
                >
                  <span className="block text-[22px] font-bold leading-snug tracking-tight sm:text-[28px]">
                    {item.line}
                  </span>
                  {translateOn && (
                    <span className="mt-1 block text-[14px] font-medium text-ink/55">{item.translated}</span>
                  )}
                </button>
              );
            })}
          </div>
        </Reveal>

        {/* Stage 2: Listen Together Live Sync Rail */}
        <Reveal className="grid gap-10 py-24 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
          <div>
            <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/45">
              02 · Listen Together
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <span className="relative grid size-7 place-items-center rounded-full bg-violet-500/20">
                <span className="pulse-ring absolute inset-0 rounded-full border border-violet-400/60" />
                <span className="size-2 rounded-full bg-violet-400" />
              </span>
              <span className="font-mono text-[13px] font-bold tracking-wider text-ink">ROOM MIMO-9X</span>
              <span className="font-mono text-[12px] text-note">Drift ±{driftMs}ms</span>
            </div>

            <h2 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
              Same song. Same second.
            </h2>
            <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-ink/68">
              Each phone streams natively while Supabase Realtime keeps everyone aligned. Guests send track requests
              from anywhere in the app, and the host approves them into Up Next.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={sendRequest}
                className="rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper transition active:scale-95"
              >
                + Guest: Request Song
              </button>
              <button
                type="button"
                onClick={() => setOpenControl((v) => !v)}
                className={`rounded-full px-4 py-2.5 text-[13px] font-semibold transition ${
                  openControl ? "bg-white/15 text-ink" : "bg-white/5 text-ink/60"
                }`}
              >
                Everyone can control: {openControl ? "On" : "Host only"}
              </button>
            </div>
          </div>

          <div className="space-y-4 border-l border-line pl-6 sm:pl-8">
            {/* Live Dual-Device Sync Playhead */}
            <div className="space-y-2.5 border-b border-line pb-4">
              <div>
                <div className="mb-1 flex justify-between text-[11px] font-medium text-ink/60">
                  <span>Host Device</span>
                  <span className="font-mono text-note">Synced</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${syncPos}%` }} />
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[11px] font-medium text-ink/60">
                  <span>Guest Device</span>
                  <span className="font-mono text-ink/50">±{driftMs}ms</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-violet-400 transition-all duration-700" style={{ width: `${syncPos}%` }} />
                </div>
              </div>
            </div>

            <div className="text-[12px] font-semibold uppercase tracking-wider text-ink/45">
              Synced Queue · {approved.join(" → ")}
            </div>
            {requests.length === 0 ? (
              <p className="py-4 text-[14px] text-ink/50">
                All caught up. Tap “+ Guest: Request Song” to simulate another request.
              </p>
            ) : (
              requests.map((title) => (
                <div key={title} className="flex items-center justify-between gap-4 border-b border-line py-3">
                  <div>
                    <span className="block text-[16px] font-semibold text-ink">{title}</span>
                    <span className="block text-[12px] text-ink/50">Requested by Guest</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => approveRequest(title)}
                    className="rounded-full bg-note px-4 py-1.5 text-[12px] font-bold text-black transition active:scale-95"
                  >
                    Approve
                  </button>
                </div>
              ))
            )}
          </div>
        </Reveal>

        {/* Stage 3: Hardware-Style Audio DSP Curve */}
        <Reveal className="py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/45">
                03 · Hardware DSP &amp; Equalizer
              </p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
                Shape every frequency.
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {Object.keys(EQ_PRESETS).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setEq(EQ_PRESETS[name])}
                  className="rounded-full bg-white/10 px-4 py-1.5 text-[13px] font-semibold text-ink/85 hover:bg-white/20"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>

          <canvas ref={eqCanvasRef} className="mt-10 h-32 w-full" aria-label="Equalizer frequency response curve" />

          <div className="mt-6 grid grid-cols-5 gap-3 sm:gap-6">
            {eq.map((db, idx) => (
              <div key={BANDS[idx]} className="flex flex-col items-center gap-2 border-t border-line pt-4">
                <span className="font-mono text-[12px] text-note">{db > 0 ? `+${db}` : db} dB</span>
                <input
                  type="range"
                  min={-8}
                  max={8}
                  value={db}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setEq((prev) => prev.map((x, j) => (j === idx ? val : x)));
                  }}
                  aria-label={`${BANDS[idx]} band`}
                  className="mimo-range w-full max-w-[110px]"
                  style={{ "--p": `${((db + 8) / 16) * 100}%` } as CSSProperties}
                />
                <span className="text-[12px] text-ink/55">{BANDS[idx]}</span>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-6 border-t border-line pt-8 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-[14px]">
                <span className="font-semibold text-ink">Gapless Crossfade</span>
                <span className="font-mono text-ink/70">{crossfade}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                value={crossfade}
                onChange={(e) => setCrossfade(Number(e.target.value))}
                aria-label="Crossfade seconds"
                className="mimo-range mt-3 w-full"
                style={{ "--p": `${(crossfade / 12) * 100}%` } as CSSProperties}
              />
            </div>

            <button
              type="button"
              onClick={() => setLoudness((v) => !v)}
              className="flex items-center justify-between text-left"
            >
              <div>
                <span className="block text-[14px] font-semibold text-ink">Loudness Levelling</span>
                <span className="block text-[13px] text-ink/55">
                  Android DynamicsProcessing compressor + limiter
                </span>
              </div>
              <span
                className={`rounded-full px-4 py-1.5 text-[12px] font-bold ${
                  loudness ? "bg-note text-black" : "bg-white/10 text-ink/60"
                }`}
              >
                {loudness ? "ON" : "OFF"}
              </span>
            </button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
