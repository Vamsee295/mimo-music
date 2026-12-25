"use client";
// A page you open fades in over 160 ms; the five tabs swap at once (each fading frame redraws the blurred bars on top).
// This used to be a browser view transition, which holds the old screen still until the new
// page is completely built: that pause was the lag you felt on every tap. A plain fade starts the moment the page is there.
// Opacity only: a page's own fixed parts (the colour behind an album) would jump if the page itself moved.
import { useEffect, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { usePath } from "@/lib/usePath";

const TABS = ["/", "/new", "/library", "/search", "/party"];
let started = false; // the first page is the app opening (behind the launch screen), not a change of page

export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePath();
  const q = useSearchParams();
  useEffect(() => {
    started = true;
  }, []);
  // new album/artist/playlist or Library tab = new page; typing in Search (?q=) is not.
  // scroll-mt: Next scrolls to a new page's first element, which hid the space above it and part of the title
  return (
    <div key={`${path}|${q.get("id") ?? ""}|${q.get("tab") ?? ""}`} className={`[&>*]:scroll-mt-40 ${started && (q.get("tab") || !TABS.includes(path)) ? "page-in" : ""}`}>
      {children}
    </div>
  );
}
