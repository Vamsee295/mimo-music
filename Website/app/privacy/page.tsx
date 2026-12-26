import type { Metadata } from "next";
import Link from "next/link";
import { AboutAndFooter } from "@/components/AboutFooter";
import { Navbar } from "@/components/Navbar";
import { FALLBACK_APK_URL, REPO_URL } from "@/lib/release";

export const metadata: Metadata = {
  title: "Privacy Policy · Mimo",
  description: "What Mimo keeps, where it stays, and what it never does.",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-paper text-ink">
      <Navbar apkUrl={FALLBACK_APK_URL} />
      <article className="mx-auto max-w-3xl px-4 pb-20 pt-32 sm:px-6">
        <Link href="/" className="text-[14px] font-medium text-ink/60 hover:text-ink">
          ← Back to Mimo
        </Link>
        <h1 className="mt-5 text-4xl font-bold tracking-tight text-ink">Privacy Policy</h1>
        <p className="mt-2 text-[14px] text-ink/55">Last updated 25 December 2026</p>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-ink/78">
          <section>
            <h2 className="text-[19px] font-semibold text-ink">On your device</h2>
            <p className="mt-2">
              Your likes, playlists, history, listening time and settings are stored on your device. If you don&apos;t
              sign in, they stay there. Mimo has no ads and no tracking.
            </p>
          </section>

          <section>
            <h2 className="text-[19px] font-semibold text-ink">If you sign in with Google</h2>
            <p className="mt-2">
              Mimo receives your name, email address and profile photo from Google. It can&apos;t see your password,
              your YouTube account or anything else in your Google account.
            </p>
            <p className="mt-2">
              They are used only to keep you signed in, show your account in the app, and give each person a fair daily
              number of song searches. They are never sold, used for ads or shared with anyone else.
            </p>
            <p className="mt-2">
              While you&apos;re signed in, a private copy of your library is kept online so that it follows you to any
              phone: your profile picture, likes, playlists and their covers, history, listening time, recent searches,
              queue and settings. Other people can&apos;t see it. Keys and tokens you enter in Settings are never part of
              it.
            </p>
            <p className="mt-2">
              All of this is stored with Supabase, the service that runs Mimo&apos;s sign-in, together with a count of
              your searches for each day. Counts older than a week are deleted the next time you search.
            </p>
          </section>

          <section>
            <h2 className="text-[19px] font-semibold text-ink">Finding songs</h2>
            <p className="mt-2">
              Songs come from YouTube through YouTube API Services. Search words go to Mimo&apos;s server and to
              YouTube. The answers are kept for up to 30 days so that others don&apos;t have to repeat the search, with
              nothing that says who searched.
            </p>
            <p className="mt-2">
              YouTube&apos;s player follows the{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-4"
              >
                Google Privacy Policy
              </a>{" "}
              and the{" "}
              <a
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-4"
              >
                YouTube Terms of Service
              </a>
              .
            </p>
            <p className="mt-2">
              Song details, artwork, lyrics and artist photos come from services such as Apple, Deezer, Wikipedia and
              lyrics sites. They receive the song or artist being looked up, not your name or email. If you import a
              playlist, Mimo opens its public page at Spotify or Apple. The Android app asks GitHub whether there is a
              newer Mimo. ListenBrainz is contacted with your details only if you connect it in Settings.
            </p>
          </section>

          <section>
            <h2 className="text-[19px] font-semibold text-ink">Listen Together</h2>
            <p className="mt-2">
              In a party, the people in the room see your chosen name, what&apos;s playing and the songs you request.
              Mimo doesn&apos;t store any of it on a server.
            </p>
          </section>

          <section>
            <h2 className="text-[19px] font-semibold text-ink">Signing out and deleting your account</h2>
            <p className="mt-2">
              You can sign out on the Account page at any time. To have your account deleted, write to the support
              address shown on Google&apos;s sign-in screen. Everything stored about you on the server is deleted with
              it. You can also remove Mimo&apos;s access in your{" "}
              <a
                href="https://myaccount.google.com/connections"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-4"
              >
                Google account
              </a>
              . Other questions:{" "}
              <a
                href={`${REPO_URL}/issues`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-4"
              >
                GitHub
              </a>
              .
            </p>
          </section>
        </div>
      </article>
      <AboutAndFooter />
    </main>
  );
}
