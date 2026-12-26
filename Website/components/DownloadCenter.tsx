"use client";

import { useState } from "react";
import { formatBytes, formatDate, RELEASES_PAGE_URL, type ReleaseInfo } from "@/lib/release";
import { LogoMark } from "./LogoMark";

export function DownloadCenter({ initialRelease }: { initialRelease: ReleaseInfo }) {
  const [release, setRelease] = useState<ReleaseInfo>(initialRelease);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const refresh = async () => {
    setLoading(true);
    setError("");
    setStatusMsg("");
    try {
      const res = await fetch("/api/release", { cache: "no-store" });
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const next = (await res.json()) as ReleaseInfo;
      setRelease(next);
      if (next.source === "fallback") {
        setError("Could not reach GitHub API right now. Showing direct latest release link.");
      } else {
        setStatusMsg(`Up to date — Mimo ${next.version} is the latest release.`);
      }
    } catch {
      setError("Could not refresh release metadata. Direct APK download link remains active.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="download" className="border-t border-line px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="glass-thick relative overflow-hidden rounded-[32px] p-7 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-radial from-white/15 to-transparent blur-3xl"
          />

          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="grid size-16 shrink-0 place-items-center rounded-[18px] border border-line bg-black">
                <LogoMark className="size-10 text-ink" />
              </div>
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink/50">Direct Android Release</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Download Mimo</h2>
                <p className="mt-1 text-[14px] text-ink/68">
                  Version <span className="font-semibold text-ink">{release.version}</span> ·{" "}
                  {formatBytes(release.sizeBytes)} · {formatDate(release.publishedAt)}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row md:flex-col lg:flex-row">
              <a
                href={release.apkUrl}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-[15px] font-semibold text-paper transition-transform active:scale-[0.98]"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M4 19h16" />
                </svg>
                Download {release.apkName}
              </a>
              <button
                type="button"
                onClick={refresh}
                disabled={loading}
                className="inline-flex h-12 items-center justify-center rounded-full border border-line bg-white/5 px-5 text-[14px] font-medium text-ink/85 transition hover:bg-white/10 disabled:opacity-50"
              >
                {loading ? "Checking…" : "Check latest"}
              </button>
            </div>
          </div>

          {error && (
            <p role="status" className="mt-4 text-[13px] text-amber-300">
              {error}
            </p>
          )}
          {!error && statusMsg && (
            <p role="status" className="mt-4 text-[13px] text-note">
              {statusMsg}
            </p>
          )}

          <div className="mt-8 grid gap-4 border-t border-line pt-6 text-[13px] text-ink/70 sm:grid-cols-3">
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink/45">Compatibility</span>
              <span className="mt-1 block font-medium text-ink">Android 7.0+ (API 24+)</span>
              <span className="text-ink/55">arm64-v8a &amp; armeabi-v7a</span>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink/45">Updates</span>
              <span className="mt-1 block font-medium text-ink">Built-in In-App Updater</span>
              <span className="text-ink/55">Signed APK verified via SHA-256</span>
            </div>
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink/45">Source</span>
              <a
                href={release.releaseUrl || RELEASES_PAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block font-medium text-ink underline underline-offset-4 hover:opacity-80"
              >
                GitHub Releases ({release.tag}) ↗
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
