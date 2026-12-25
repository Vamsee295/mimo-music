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

// Runs before the first paint: apply the saved theme and accent colour now, so the splash (and the app) never flash the
// wrong colours while JavaScript loads. <Boot> keeps it in sync afterwards. Static string, no user input.
// In the Android app the launch animation waits (data-hold) until Android's own launch screen is gone, and the app
// behind it isn't drawn until the animation is running (data-cover): both at once left a blank moment (MainActivity).
// Saves from before version 8 are about to move to the dark theme (lib/library.ts migrate), so they start dark too.
const THEME_SCRIPT = `var h=document.documentElement;h.dataset.theme="dark";if(window.androidBridge){h.dataset.hold=h.dataset.cover="1";setTimeout(function(){delete h.dataset.hold;delete h.dataset.cover},4500)}try{var j=JSON.parse(localStorage.getItem("library")||"{}"),s=j.state.settings,o=j.version<8,t=o?"dark":s.theme;h.dataset.theme=t;if(s.reduceMotion)h.classList.add("reduce-motion");var a=o&&s.accent==="#c8603a"?"#ffffff":s.accent||"";if(/^#[0-9a-f]{6}$/i.test(a)){var L=[1,3,5].map(function(i){var c=parseInt(a.slice(i,i+2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)}),l=.2126*L[0]+.7152*L[1]+.0722*L[2],d=l<.12?"#fff":a;h.style.setProperty("--accent-dark",d);h.style.setProperty("--accent",t==="dark"?d:l>.6?"#111":a)}if(t!=="dark"){h.classList.replace("theme-dark","theme-editorial");document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#ffffff")}}catch(e){}`;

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
        <main className="relative isolate flex-1 overflow-y-auto overflow-x-hidden overscroll-none px-4 pb-60 pt-[var(--pt)] scroll-pt-[var(--pt)] md:px-8 md:pb-28 md:pt-8 md:scroll-pt-8">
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
        <Toaster />
        <AskDialog />
        <Suspense>
          <TabBar />
          <Versions />
        </Suspense>
      </body>
    </html>
  );
}
