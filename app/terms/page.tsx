import type { Metadata } from "next";
import { Out, Part } from "@/components/Policy";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Terms of Use · Mimo", description: "What to expect from Mimo, and what it asks of you." };

export default function TermsPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Terms of Use" />
      <p className="mb-8 text-[14px] text-ink/62">Last updated 25 December 2026</p>

      <Part title="What Mimo is">
        <p>Mimo is a free, personal music project. It isn&apos;t made by, or connected to, Google, YouTube, Apple, Deezer or Spotify.</p>
      </Part>
      <Part title="The music">
        <p>Mimo doesn&apos;t host or sell music. Songs and videos play from YouTube and belong to their artists and labels.</p>
        <p>
          By using Mimo you also agree to the <Out href="https://www.youtube.com/t/terms">YouTube Terms of Service</Out>.
        </p>
      </Part>
      <Part title="Using it fairly">
        <p>Mimo is for your own listening. Please don&apos;t use it to copy or sell music, to overload the service, or to get around the daily search limit. Accounts used that way may be removed.</p>
      </Part>
      <Part title="No guarantees">
        <p>Mimo is provided as it is. Songs, lyrics or features may be missing, wrong or stop working, and the service may change or end at any time. Back up your library from the Account page if it matters to you.</p>
      </Part>
      <Part title="Questions">
        <p>
          Ask on <Out href="https://github.com/Vamsee295/mimo-music/issues">GitHub</Out>.
        </p>
      </Part>
    </div>
  );
}
