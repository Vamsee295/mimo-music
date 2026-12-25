"use client";
// Phones: on every page you open from a tab, a glass back button floats at the top-left and stays while you scroll.
// Once the page's title has scrolled under it, that title appears beside it over a soft fade. Desktop has the sidebar
// and the browser's back button, so it stays hidden there.
import { useRouter, useSearchParams } from "next/navigation";
import { usePath } from "@/lib/usePath";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

const PAGES = ["/album", "/artist", "/playlist", "/genre", "/mix", "/liked", "/settings", "/account", "/replay", "/history", "/privacy", "/terms"];
const BAR = 56; // px from the top: the page title counts as "under the button" once it's above this

export function BackButton() {
  const tab = useSearchParams().get("tab");
  const page = usePath();
  const path = tab ? `${page}?${tab}` : page; // each Library tab is a page of its own
  const router = useRouter();
  const show = PAGES.some((p) => path === p || path.startsWith(p + "/")) || (page === "/library" && !!tab && tab !== "library" && tab !== "device");
  // set = the title is under the button; stamped with the page, so a new page starts without it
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
  const under = title !== null;
  return (
    <div data-back className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 pb-5 pt-[max(0.5rem,env(safe-area-inset-top))] md:hidden">
      <div aria-hidden className={`fade-top absolute inset-x-0 top-0 -z-10 h-[calc(100%+1.25rem)] transition-opacity duration-300 ${under ? "" : "opacity-0"}`} />
      <div className="flex h-11 items-center">
        <button
          // opened straight from a link (no history in this tab): go Home instead of leaving the app
          onClick={() => (history.length > 1 ? router.back() : router.push("/"))}
          aria-label="Back"
          className="glass pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full"
        >
          <Icon name="left" className="size-6 -translate-x-px" />
        </button>
        <p className={`mr-11 flex-1 truncate px-3 text-center text-[17px] font-semibold transition-[opacity,translate] duration-300 ${under ? "" : "translate-y-2 opacity-0"}`}>{title}</p>
      </div>
    </div>
  );
}
