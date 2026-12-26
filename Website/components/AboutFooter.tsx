import Link from "next/link";
import { REPO_URL, RELEASES_PAGE_URL } from "@/lib/release";
import { LogoMark } from "./LogoMark";

export function AboutAndFooter() {
  return (
    <>
      <section id="about" className="border-t border-line px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-4xl">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">About the Project</p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-4xl">
            Music without subscriptions, ads, or noise.
          </h2>
          <p className="mt-5 text-[16px] leading-relaxed text-ink/70 sm:text-[18px]">
            Mimo is an independent music player built for the web and Android. It pairs a clean, dark editorial
            interface with native Android audio playback, synced Listen Together rooms, offline downloads, and local
            listening stats — while keeping your library under your control.
          </p>
          <p className="mt-4 text-[14px] leading-relaxed text-ink/50">
            Mimo is an independent project and is not affiliated with, endorsed by, or officially connected to Spotify,
            Apple Music, YouTube, or any third-party music service.
          </p>
        </div>
      </section>

      <footer className="border-t border-line px-4 py-12 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <LogoMark className="size-7 text-ink" />
            <div>
              <span className="block text-[15px] font-bold text-ink">Mimo</span>
              <span className="block text-[12px] text-ink/50">© {new Date().getFullYear()} Mimo Music</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-[14px] text-ink/68">
            <Link href="/#about" className="hover:text-ink">
              About
            </Link>
            <Link href="/#download" className="hover:text-ink">
              Download
            </Link>
            <Link href="/privacy" className="hover:text-ink">
              Privacy Policy
            </Link>
            <a href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
              Contact
            </a>
            <a href={RELEASES_PAGE_URL} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
