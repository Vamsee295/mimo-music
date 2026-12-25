import type { Metadata } from "next";
import { Out, Part } from "@/components/Policy";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy Policy · Mimo", description: "What Mimo keeps, where, and what it never does." };

/** Google's sign-in screen links here, so it has to say exactly what lib/account.ts and supabase/functions/youtube do. */
export default function PrivacyPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Privacy Policy" />
      <p className="mb-8 text-[14px] text-ink/62">Last updated 25 December 2026</p>

      <Part title="On your device">
        <p>Your likes, playlists, history, listening time and settings are stored on your device. If you don&apos;t sign in, they stay there. Mimo has no ads and no tracking.</p>
      </Part>
      <Part title="If you sign in with Google">
        <p>Mimo receives your name, email address and profile photo from Google. It can&apos;t see your password, your YouTube account or anything else in your Google account.</p>
        <p>They are used only to keep you signed in, show your account in the app, and give each person a fair daily number of song searches. They are never sold, used for ads or shared with anyone else.</p>
        <p>While you&apos;re signed in, a private copy of your library is kept online so that it follows you to any phone: your profile picture, likes, playlists and their covers, history, listening time, recent searches, queue and settings. Other people can&apos;t see it. Keys and tokens you enter in Settings are never part of it.</p>
        <p>All of this is stored with Supabase, the service that runs Mimo&apos;s sign-in, together with a count of your searches for each day. Counts older than a week are deleted the next time you search.</p>
      </Part>
      <Part title="Finding songs">
        <p>Songs come from YouTube through YouTube API Services. Search words go to Mimo&apos;s server and to YouTube. The answers are kept for up to 30 days so that others don&apos;t have to repeat the search, with nothing that says who searched.</p>
        <p>
          YouTube&apos;s player follows the <Out href="https://policies.google.com/privacy">Google Privacy Policy</Out> and the <Out href="https://www.youtube.com/t/terms">YouTube Terms of Service</Out>.
        </p>
        <p>Song details, artwork, lyrics and artist photos come from services such as Apple, Deezer, Wikipedia and lyrics sites. They receive the song or artist being looked up, not your name or email. If you import a playlist, Mimo opens its public page at Spotify or Apple. The Android app asks GitHub whether there is a newer Mimo. ListenBrainz is contacted with your details only if you connect it in Settings.</p>
      </Part>
      <Part title="Listen Together">
        <p>In a party, the people in the room see your chosen name, what&apos;s playing and the songs you request. Mimo doesn&apos;t store any of it on a server.</p>
      </Part>
      <Part title="Signing out and deleting your account">
        <p>You can sign out on the Account page at any time. To have your account deleted, write to the support address shown on Google&apos;s sign-in screen. Everything stored about you on the server is deleted with it.</p>
        <p>
          You can also remove Mimo&apos;s access in your <Out href="https://myaccount.google.com/connections">Google account</Out>. Other questions: <Out href="https://github.com/Vamsee295/mimo-music/issues">GitHub</Out>.
        </p>
      </Part>
    </div>
  );
}
