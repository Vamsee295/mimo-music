import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Inter } from "next/font/google";
import { PlayerBar } from "@/components/PlayerBar";
import { VideoPlayer } from "@/components/VideoPlayer";
import { Boot, Sidebar, TabBar } from "@/components/Nav";
import { Versions } from "@/components/Versions";
import { Toaster } from "@/components/Swipe";
import { AskDialog } from "@/components/Ask";
import { SignInPopup } from "@/components/GoogleSignIn";
import { CropPhoto } from "@/components/CropPhoto";
import { UpdatePopup } from "@/components/UpdatePopup";
import { Splash } from "@/components/Splash";
import { PageTransition } from "@/components/PageTransition";
import { BackButton } from "@/components/BackButton";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Mimo",
  description: "Music, everywhere. Free.",
  manifest: "/manifest.webmanifest", // a static file (public/), so it works in the APK's static export too
};

export const viewport: Viewport = {
  themeColor: "#000000",
  viewportFit: "cover",
};

// Runs before the first paint: apply the saved theme now, so the splash (and the app) never flash the
// wrong colours while JavaScript loads. <Boot> keeps it in sync afterwards. Static string, no user input.
// In the Android app the launch animation waits (data-hold) until Android's own launch screen is gone, and the app
// behind it isn't drawn until the animation is running (data-cover): both at once left a blank moment (MainActivity).
// Coming back after Android closed Mimo for its memory isn't an opening: no launch screen then (MimoStart, MainActivity).
// Saves from before version 8 are about to move to the dark theme (lib/library.ts migrate), so they start dark too.
const THEME_SCRIPT = `var h=document.documentElement;h.dataset.theme="dark";if(window.androidBridge){h.dataset.hold=h.dataset.cover="1";setTimeout(function(){delete h.dataset.hold;delete h.dataset.cover},4500)}if(window.MimoStart&&MimoStart.restored()){delete h.dataset.hold;delete h.dataset.cover;h.dataset.ready=h.dataset.splashDone="1"}try{var j=JSON.parse(localStorage.getItem("library")||"{}"),s=j.state.settings,o=j.version<8,t=o?"dark":s.theme;h.dataset.theme=t;if(s.reduceMotion)h.classList.add("reduce-motion");if(t!=="dark"){h.classList.replace("theme-dark","theme-editorial");document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#ffffff")}}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT may swap the theme class before React hydrates
    <html lang="en" className={`${inter.variable} theme-dark h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex h-full">
        <Splash />
        <Boot />
        <Suspense>
          <Sidebar />
        </Suspense>
        {/* phones: the page fades out under the clock and battery */}
        <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(env(safe-area-inset-top)+1.5rem)] fade-top md:hidden" />
        {/* scroll-padding = the top padding: Next scrolls a new page's first element to the top of this box, and without
            it a page opened after scrolling started under the status bar */}
        <main className="max-md:no-scrollbar relative isolate flex-1 overflow-y-auto overflow-x-hidden overscroll-none px-4 pb-60 pt-[var(--pt)] scroll-pt-[var(--pt)] md:px-8 md:pb-28 md:pt-8 md:scroll-pt-8">
          <Suspense>
            <PageTransition>{children}</PageTransition>
          </Suspense>
        </main>
        <Suspense>
          <BackButton />
        </Suspense>
        <PlayerBar />
        <VideoPlayer />
        <SignInPopup />
        <UpdatePopup />
        <Toaster />
        <AskDialog />
        <CropPhoto />
        <Suspense>
          <TabBar />
          <Versions />
        </Suspense>
      </body>
    </html>
  );
}
