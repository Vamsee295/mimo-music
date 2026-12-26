import { AboutAndFooter } from "@/components/AboutFooter";
import { DownloadCenter } from "@/components/DownloadCenter";
import { Features } from "@/components/Features";
import { Hero } from "@/components/Hero";
import { InstallGuide } from "@/components/InstallGuide";
import { CursorGlow } from "@/components/MotionShell";
import { Navbar } from "@/components/Navbar";
import { Playground } from "@/components/Playground";
import { WhatsNew } from "@/components/WhatsNew";
import { fetchLatestRelease } from "@/lib/release";

export const revalidate = 60;

export default async function HomePage() {
  const release = await fetchLatestRelease();

  return (
    <main className="relative min-h-screen bg-paper text-ink">
      <CursorGlow />
      <Navbar apkUrl={release.apkUrl} />
      <Hero release={release} />
      <Playground />
      <Features />
      <DownloadCenter initialRelease={release} />
      <InstallGuide />
      <WhatsNew release={release} />
      <AboutAndFooter />
    </main>
  );
}
