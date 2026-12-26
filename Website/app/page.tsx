import { AboutAndFooter } from "@/components/AboutFooter";
import { DownloadCenter } from "@/components/DownloadCenter";
import { Experience } from "@/components/Experience";
import { Features } from "@/components/Features";
import { Hero } from "@/components/Hero";
import { InstallGuide } from "@/components/InstallGuide";
import { Navbar } from "@/components/Navbar";
import { Showcase } from "@/components/Showcase";
import { WhatsNew } from "@/components/WhatsNew";
import { fetchLatestRelease } from "@/lib/release";

export const revalidate = 300;

export default async function HomePage() {
  const release = await fetchLatestRelease();

  return (
    <main className="min-h-screen bg-paper text-ink">
      <Navbar apkUrl={release.apkUrl} />
      <Hero release={release} />
      <Showcase />
      <Features />
      <Experience />
      <DownloadCenter initialRelease={release} />
      <InstallGuide />
      <WhatsNew release={release} />
      <AboutAndFooter />
    </main>
  );
}
