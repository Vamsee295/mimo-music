"use client";

import { useState } from "react";

const STEPS = [
  {
    title: "Download the APK",
    detail: "Tap Download Mimo.apk above to save the latest signed release directly from GitHub Releases.",
  },
  {
    title: "Open the downloaded file",
    detail: "Tap Mimo.apk in your browser downloads or Android notification shade.",
  },
  {
    title: "Allow installation if prompted",
    detail: "Android may ask you to allow your browser or file manager to install apps from this source.",
  },
  {
    title: "Install the application",
    detail: "Confirm Install on Android's system package installer prompt. Future updates can install from inside Mimo.",
  },
  {
    title: "Open Mimo and start listening",
    detail: "Launch Mimo, optionally sign in with Google or add your YouTube key in Settings, and start playing.",
  },
];

export function InstallGuide() {
  const [active, setActive] = useState(0);

  return (
    <section className="border-t border-line px-4 py-20 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">Installation Guide</p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-4xl">
              Install on Android in five quick steps.
            </h2>
          </div>
          <span className="font-mono text-[13px] text-note">
            Step {active + 1} of {STEPS.length}
          </span>
        </div>

        <ol className="mt-10 space-y-3">
          {STEPS.map((step, idx) => {
            const done = idx < active;
            const current = idx === active;
            return (
              <li key={step.title}>
                <button
                  type="button"
                  onClick={() => setActive(idx)}
                  className={`flex w-full items-start gap-4 rounded-[22px] border p-5 text-left transition ${
                    current
                      ? "border-white/30 bg-card"
                      : "border-line bg-card/55 hover:bg-card/80"
                  }`}
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-full text-[14px] font-bold transition ${
                      done
                        ? "bg-note text-black"
                        : current
                          ? "bg-ink text-paper"
                          : "bg-white/10 text-ink/70"
                    }`}
                  >
                    {done ? "✓" : idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-ink/68">{step.detail}</p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 rounded-[20px] border border-line bg-bar px-5 py-4 text-[13px] leading-relaxed text-ink/70">
          <strong className="font-semibold text-ink">Safety note:</strong> Only install Mimo APKs downloaded directly
          from this official website or the official GitHub Releases repository. Do not install modified APKs from
          third-party mirrors.
        </div>
      </div>
    </section>
  );
}
