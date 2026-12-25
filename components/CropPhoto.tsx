"use client";
// "Move and zoom", before a photo is saved: drag it, pinch it, turn it; what's in the frame is what you get.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { maxZoom, moveView, openPhoto, savePhoto, sideOf, startView, turnPhoto, type View } from "@/lib/picture";
import { Icon } from "./Icon";

type Job = { photo: HTMLCanvasElement; size: number; round: boolean; done: (url: string | null) => void };
const useCrop = create<{ job: Job | null }>(() => ({ job: null }));

/** Let someone choose the part of a photo to keep. null = they changed their mind. Throws when it isn't a photo. */
export async function cropPhoto(file: Blob, size: number, round = false): Promise<string | null> {
  const photo = await openPhoto(file);
  return new Promise((done) => useCrop.setState({ job: { photo, size, round, done } }));
}

export function CropPhoto() {
  const job = useCrop((s) => s.job);
  return job && <Cropper job={job} />;
}

function Cropper({ job }: { job: Job }) {
  const ref = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState(job.photo);
  const { width: w, height: h } = photo;
  const [view, setView] = useState<View>(() => startView(w, h));
  const [size, setSize] = useState(0); // the frame, in px on this screen
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const result = useRef<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    ref.current?.focus();
    const see = new ResizeObserver(() => setSize(frame.current?.clientWidth ?? 0));
    if (frame.current) see.observe(frame.current);
    return () => see.disconnect();
  }, []);

  // one finger moves; two move and zoom around the point between them
  const spot = () => {
    const p = [...fingers.current.values()];
    const box = frame.current!.getBoundingClientRect();
    const [x, y] = [0, 1].map((i) => p.reduce((n, f) => n + (i ? f.y : f.x), 0) / p.length);
    return { x: (x - box.left) / box.width - 0.5, y: (y - box.top) / box.height - 0.5, apart: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const move = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    const a = spot();
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const b = spot();
    setView((v) => moveView(v, w, h, b.x - a.x, b.y - a.y, a.apart && b.apart ? (v.zoom * b.apart) / a.apart : v.zoom, a.x, a.y));
  };
  const up = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);
  const zoomTo = (zoom: number) => setView((v) => moveView(v, w, h, 0, 0, zoom));
  const turn = () => {
    const next = turnPhoto(photo);
    setPhoto(next);
    // the same part stays in the frame
    setView((v) => ({ zoom: v.zoom, x: h - v.y, y: v.x }));
  };

  const k = size / sideOf(view, w, h);
  const max = maxZoom(w, h);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      onClose={() => (useCrop.setState({ job: null }), job.done(result.current))}
      onKeyDown={(e) => {
        const by = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
        if (!by || (e.target as HTMLElement).matches("input")) return; // the zoom slider has its own arrows
        e.preventDefault();
        setView((v) => moveView(v, w, h, by[0], by[1]));
      }}
      aria-labelledby="crop-title"
      className="theme-dark m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-black p-0 text-white outline-none"
    >
      <div className="flex h-full flex-col pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-[calc(env(safe-area-inset-top)+1rem)]">
        <div className="relative z-10 text-center">
          <h2 id="crop-title" className="text-[18px] font-semibold tracking-tight">Move and zoom</h2>
          <p className="mt-0.5 text-[14px] text-white/70">Drag the photo, or pinch to zoom</p>
        </div>
        <div
          className="my-4 grid min-h-0 flex-1 cursor-grab touch-none overflow-hidden place-items-center active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={(e) => zoomTo(view.zoom * Math.exp(-e.deltaY / 500))}
        >
          <div ref={frame} className="relative aspect-square w-[min(calc(100vw-2.5rem),55dvh,440px)]">
            <Photo photo={photo} style={{ transform: `translate(${size / 2 - view.x * k}px, ${size / 2 - view.y * k}px) scale(${k})` }} />
            {/* everything outside the frame is dimmed by its shadow */}
            <span aria-hidden className={`pointer-events-none absolute inset-0 shadow-[0_0_0_200vmax_rgb(0_0_0/0.62)] ring-2 ring-white/90 ${job.round ? "rounded-full" : "rounded-xl"}`} />
          </div>
        </div>
        <div className="relative z-10 mx-auto w-full max-w-md px-5">
          <div className="mb-5 flex items-center gap-4">
            <input type="range" aria-label="Zoom" min={1} max={max} step={0.01} value={view.zoom} disabled={max <= 1} onChange={(e) => zoomTo(+e.target.value)} className="h-8 min-w-0 flex-1 accent-white disabled:opacity-40" />
            <button onClick={turn} aria-label="Turn the photo" className="grid size-12 shrink-0 place-items-center rounded-full bg-white/15 active:bg-white/25">
              <Icon name="turn" className="size-6" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => ref.current?.close()} className="h-[52px] rounded-full bg-white/15 text-[16px] font-semibold active:bg-white/25">Cancel</button>
            <button onClick={() => ((result.current = savePhoto(photo, view, job.size)), ref.current?.close())} className="h-[52px] rounded-full bg-white text-[16px] font-semibold text-black active:bg-white/80">Done</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** The photo itself: a canvas that already exists, put into the page. */
function Photo({ photo, style }: { photo: HTMLCanvasElement; style: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.replaceChildren(photo), [photo]);
  return <div ref={ref} style={style} className="absolute left-0 top-0 origin-top-left will-change-transform [&>canvas]:block [&>canvas]:max-w-none" />;
}
