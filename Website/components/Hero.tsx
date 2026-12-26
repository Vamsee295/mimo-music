import { formatBytes, type ReleaseInfo } from "@/lib/release";
import { DeviceFrame } from "./DeviceFrame";
import { LogoMark } from "./LogoMark";

export function Hero({ release }: { release: ReleaseInfo }) {
  return (
    <section className="relative overflow-hidden px-4 pb-20 pt-32 sm:px-6 sm:pt-40 lg:pb-28">
      {/* Subtle ambient glow inspired by Mimo's album-tinted Now Playing canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-16 -z-10 h-[520px] w-[760px] -translate-x-1/2 rounded-full bg-radial from-orange-600/20 via-purple-700/10 to-transparent blur-3xl"
      />

      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="text-center lg:text-left">
          <div className="mb-6 inline-flex items-center gap-2.5 rounded-full border border-line bg-card/80 px-3.5 py-1.5 text-[13px] font-medium text-ink/85">
            <LogoMark live className="size-4 text-ink" />
            <span>Mimo {release.version} for Android</span>
            <span className="text-ink/40">·</span>
            <span className="text-note">Free &amp; Ad-Free</span>
          </div>

          <h1 className="text-[clamp(2.75rem,6vw,4.75rem)] font-bold leading-[1.02] tracking-[-0.04em] text-ink">
            Your Music.
            <br />
            <span className="text-ink/55">Your World.</span>
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-ink/70 lg:mx-0 sm:text-[19px]">
            Every chart, every album, every artist — wrapped in a pitch-black player where the artwork brings the color.
            Listen solo with native audio, or start a Listen Together party in seconds.
          </p>

          <div className="mt-9 flex flex-col items-center gap-3.5 sm:flex-row sm:justify-center lg:justify-start">
            <a
              href={release.apkUrl}
              className="inline-flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-ink px-7 text-[16px] font-semibold text-paper transition-transform active:scale-[0.98] sm:w-auto"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.1}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v11m0 0l-4-4m4 4l4-4M4 19h16" />
              </svg>
              Download for Android
            </a>
            <a
              href="#experience"
              className="glass inline-flex h-13 w-full items-center justify-center rounded-full px-7 text-[16px] font-semibold text-ink transition hover:bg-white/10 sm:w-auto"
            >
              Explore the Experience
            </a>
          </div>

          <p className="mt-4 text-[13px] text-ink/50">
            {release.apkName} · {formatBytes(release.sizeBytes)} · Android 7.0+ · Direct GitHub Release
          </p>
        </div>

        {/* Layered authentic device showcase */}
        <div className="relative mx-auto flex w-full max-w-[440px] items-center justify-center lg:max-w-none">
          <DeviceFrame
            src="/screenshots/home.png"
            alt="Mimo Home screen showing Top Picks and New for You"
            glow="from-amber-500/20 via-red-500/10 to-transparent"
            className="hidden w-[235px] -rotate-6 opacity-85 sm:block lg:-mr-10"
          />
          <DeviceFrame
            src="/screenshots/player.png"
            alt="Mimo Now Playing screen with full-bleed artwork and playback controls"
            glow="from-orange-500/30 via-rose-500/15 to-transparent"
            className="z-10 w-[265px] sm:w-[285px]"
          />
        </div>
      </div>
    </section>
  );
}
