"use client";
// Phones, Spotify-style: on the detail pages (album, artist, playlist, genre) a back arrow floats at the top-left over
// the page and stays there while you scroll. Once the page's title scrolls under it, a solid bar fades in with that
// title. Desktop has the sidebar and the browser's back button, so it stays hidden there.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

const PAGES = ["/album", "/artist", "/playlist", "/genre"];
const BAR = 56; // px below the safe area: the page title counts as "under the bar" once it's above this

export function BackButton() {
  const path = usePathname();
  const router = useRouter();
  const show = PAGES.some((p) => path === p || path.startsWith(p + "/"));
  // set = the bar is solid; stamped with the page, so a new page starts see-through
  const [bar, setBar] = useState<{ path: string; title: string | null }>({ path, title: null });
  const title = bar.path === path ? bar.title : null;

  useEffect(() => {
    const main = document.querySelector("main");
    if (!show || !main) return;
    const onScroll = () => {
      const h1 = main.querySelector("h1");
      const top = main.getBoundingClientRect().top;
      const under = h1 ? h1.getBoundingClientRect().bottom - top < BAR : main.scrollTop > 200;
      setBar({ path, title: under ? (h1?.textContent?.trim() ?? "") : null });
    };
    main.addEventListener("scroll", onScroll, { passive: true });
    // a page that opens already scrolled (reload, back) gets the right bar without waiting for a scroll
    const first = setTimeout(onScroll, 600);
    return () => {
      clearTimeout(first);
      main.removeEventListener("scroll", onScroll);
    };
  }, [show, path]);

  if (!show) return null;
  const solid = title !== null;
  return (
    <div
      className={`fixed inset-x-0 top-0 z-40 flex items-center gap-1 px-2 pb-1.5 pt-[max(0.5rem,env(safe-area-inset-top))] transition-colors duration-200 md:hidden ${
        solid ? "border-b-2 border-[var(--line)] bg-paper" : "pointer-events-none"
      }`}
    >
      <button
        // opened straight from a link (no history in this tab): go Home instead of leaving the app
        onClick={() => (history.length > 1 ? router.back() : router.push("/"))}
        aria-label="Back"
        // over the artwork it needs its own backing to stay visible; on the solid bar it's a bare arrow
        className={`pointer-events-auto grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-200 ${
          solid ? "" : "bg-paper/75 shadow-sm backdrop-blur-sm"
        }`}
      >
        <Icon name="left" className="size-7" />
      </button>
      <p className={`label-cond truncate text-[19px] transition-opacity duration-200 ${solid ? "opacity-100" : "opacity-0"}`}>{title}</p>
    </div>
  );
}
