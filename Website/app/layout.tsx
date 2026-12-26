import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mimo — Your Music. Your World.",
  description:
    "Every chart, every album, every artist. Free, no ads. Stream full songs, listen together in real time, and bring your library to Android.",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-512.png",
  },
  openGraph: {
    title: "Mimo — Your Music. Your World.",
    description:
      "A pure, ad-free music player with Listen Together, synced lyrics, offline downloads, and native Android playback.",
    type: "website",
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: "Mimo" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-paper text-ink antialiased selection:bg-white selection:text-black">
        {children}
      </body>
    </html>
  );
}
