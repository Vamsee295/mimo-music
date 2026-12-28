"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { usePath } from "@/lib/usePath";
import { useEffect, useState } from "react";
import { useForeground } from "@/lib/appState";
import { newDay } from "@/lib/refresh";
import { useLibrary } from "@/lib/library";
import { useAccount, watchAccount } from "@/lib/account";
import { startCloud } from "@/lib/cloud";
import { usePlayer } from "@/lib/store";
import { Icon, type IconName } from "./Icon";
import { TabIcon, type TabIconName } from "./TabIcon";
import { LogoMark } from "./Logo";
import { comeBack, initNative, setSmooth } from "@/lib/native";
import { watchUpdates } from "@/lib/update";

type Item = readonly [href: string, label: string, icon: IconName];

const main: Item[] = [
  ["/search", "Search", "search"],
  ["/", "Home", "home"],
  ["/new", "Explore", "grid"],
  ["/party", "Party", "radio"], // Listen Together (same as the phone tab)
];
const library: Item[] = [
  ["/library?tab=library", "Library", "library"],
  ["/library?tab=recent", "Recently Played", "clock"],
  ["/liked", "Liked Songs", "heart"],
  ["/library?tab=artists", "Artists", "user"],
];
const tabs: [string, string, TabIconName][] = [
  ["/", "Home", "home"],
  ["/new", "Explore", "grid"],
  ["/library", "Library", "library"],
  ["/search", "Search", "search"],
  ["/party", "Party", "radio"], // Listen Together: one tap to start or join
];

function useActive() {
  const path = usePath();
  const tab = useSearchParams().get("tab");
  return (href: string) => {
    const [p, q] = href.split("?tab=");
    if (q) return path === p && tab === q;
    return href === "/" ? path === "/" : path.startsWith(p);
  };
}

/** Rehydrates persisted stores and applies appearance settings. */
const RAIL = 72; // collapsed width
const MIN = 200;
const MAX = 380;
const sbWidth = (collapsed: boolean, w: number) => `${collapsed ? RAIL : w}px`;

export function Boot() {
  const router = useRouter();
  // the pages you open from a tab: their code is fetched once things are quiet, so the first visit is quick too
  useEffect(() => {
    const id = setTimeout(() => ["/album", "/artist", "/playlist", "/mix", "/genre", "/liked", "/settings"].forEach((p) => router.prefetch(p)), 5000);
    return () => clearTimeout(id);
  }, [router]);
  const { reduceMotion, reduceBlur, sidebarCollapsed, sidebarWidth, theme, themeSystem } = useLibrary((s) => s.settings);
  useEffect(() => {
    usePlayer.persist.rehydrate();
    useAccount.persist.rehydrate();
    useLibrary.persist.rehydrate();
    watchAccount();
    startCloud();
    watchUpdates();
    (window as { __mimoBooted?: boolean }).__mimoBooted = true;
    // launch screen: leave once the app is up, but not before its whole sequence has played (owner's choice). The tagline
    // comes in last, so its own animation says when: right even if the page was slow or Android held the start back.
    let live = true;
    let done = 0;
    const last = document.querySelector(".splash-tag")?.getAnimations()[0];
    const limit = new Promise((r) => setTimeout(r, 6500));
    Promise.race([last?.finished ?? limit, limit]).then(
      () => new Promise((r) => setTimeout(r, 150)) /* the phone draws Home now, behind the finished name (data-cover) */,
      () => {}, // the page was left meanwhile
    ).then(() => {
      if (!live) return;
      document.documentElement.dataset.ready = "1";
      // after the 520ms exit, remove the splash from the page (its looping animations would otherwise run on)
      done = window.setTimeout(() => (document.documentElement.dataset.splashDone = "1"), 700);
    });
    // Another tab changed the library (e.g. pasted a YouTube key in Settings) → reload it here too.
    // Without this, this tab's next save (listening time every 10s) would overwrite it with stale data.
    const onStorage = (e: StorageEvent) => {
      if (e.key === "library") useLibrary.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      live = false;
      clearTimeout(done);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  useEffect(() => comeBack((path) => router.replace(path)), [router]);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
    document.documentElement.classList.toggle("reduce-blur", reduceBlur);
  }, [reduceMotion, reduceBlur]);
  // back in Mimo on a new day (it can stay open for days): Home and the charts load again
  const onScreen = useForeground();
  useEffect(() => {
    if (onScreen) newDay();
    const seen = () => void (document.visibilityState === "visible" && newDay()); // the website
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [onScreen]);
  const smooth = useLibrary((s) => s.settings.smooth);
  useEffect(() => void setSmooth(smooth), [smooth]);
  // "System" theme: follow the phone's light / dark setting, now and whenever it changes
  useEffect(() => {
    if (!themeSystem) return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => {
      const want = mq.matches ? "dark" : "editorial";
      if (useLibrary.getState().settings.theme !== want) useLibrary.getState().setSettings({ theme: want });
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [themeSystem]);
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("theme-dark", theme === "dark");
    html.classList.toggle("theme-editorial", theme !== "dark");
    html.dataset.theme = theme; // kept in sync with the pre-paint script in layout.tsx
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
  }, [theme]);
  // --sb drives the sidebar width and the desktop player bar's left edge
  useEffect(() => {
    document.documentElement.style.setProperty("--sb", sbWidth(sidebarCollapsed, sidebarWidth));
  }, [sidebarCollapsed, sidebarWidth]);
  // Android app only (no-op on the web): back button, background state, theme-coloured status bar.
  // (The "Now playing" notification is driven by PlayerBar, which knows the position and duration.)
  useEffect(() => {
    let live = true;
    let unsub = () => {};
    initNative().then((app) => {
      if (!app || !live) return;
      const syncTheme = () => {
        const dark = useLibrary.getState().settings.theme === "dark";
        app.setTheme(dark, dark ? "#000000" : "#ffffff");
      };
      syncTheme();
      unsub = useLibrary.subscribe((s, prev) => {
        if (s.settings.theme !== prev.settings.theme) syncTheme();
      });
    });
    return () => {
      live = false;
      unsub();
    };
  }, []);
  // Ctrl/Cmd + B toggles the sidebar (same shortcut as most desktop apps)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        const st = useLibrary.getState();
        st.setSettings({ sidebarCollapsed: !st.settings.sidebarCollapsed });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}

export function Sidebar() {
  const active = useActive();
  const path = usePath();
  const playlistId = useSearchParams().get("id");
  const playing = usePlayer((s) => s.playing && s.index >= 0); // the logo comes alive while music plays
  const name = useLibrary((s) => s.name);
  const playlists = useLibrary((s) => s.playlists);
  const { sidebarCollapsed: collapsed, sidebarWidth: width } = useLibrary((s) => s.settings);
  const setSettings = useLibrary((s) => s.setSettings);
  const [dragging, setDragging] = useState(false);
  const toggle = () => setSettings({ sidebarCollapsed: !collapsed });

  const link = ([href, label, icon]: Item) => (
    <Link prefetch={false}
      key={href}
      href={href}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={`font-semibold flex h-10 items-center gap-3 rounded-xl text-[15px] transition-colors ${collapsed ? "justify-center" : "px-3"} ${
        active(href) ? "bg-ink text-paper" : "text-ink/70 hover:bg-ink/[0.06] hover:text-ink"
      }`}
    >
      <Icon name={icon} className={`size-[18px] shrink-0 ${active(href) ? "text-paper" : "text-accent"}`} />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );

  // drag the right edge: live-update --sb while moving, save on release. Drag past MIN/1.4 → collapse.
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const widthAt = (x: number) => (x < MIN / 1.4 ? null : Math.min(MAX, Math.max(MIN, Math.round(x))));
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const w = widthAt(e.clientX);
    document.documentElement.style.setProperty("--sb", sbWidth(w === null, w ?? width));
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    const w = widthAt(e.clientX);
    setSettings(w === null ? { sidebarCollapsed: true } : { sidebarCollapsed: false, sidebarWidth: w });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key === "ArrowLeft") setSettings(collapsed ? {} : width - step < MIN ? { sidebarCollapsed: true } : { sidebarWidth: width - step });
    else if (e.key === "ArrowRight") setSettings(collapsed ? { sidebarCollapsed: false } : { sidebarWidth: Math.min(MAX, width + step) });
    else if (e.key === "Enter") toggle();
    else return;
    e.preventDefault();
  };

  return (
    <nav
      aria-label="Sidebar"
      style={{ width: "var(--sb, 240px)" }}
      className={`relative z-[1] hidden shrink-0 border-r border-[var(--line)] bg-paper/70 md:block ${dragging ? "select-none" : "transition-[width] duration-200 ease-out"}`}
    >
      <div className={`no-scrollbar flex h-full flex-col gap-0.5 overflow-y-auto overflow-x-hidden pb-4 pt-4 ${collapsed ? "px-3" : "px-4"}`}>
        <div className={`mb-5 flex items-center ${collapsed ? "flex-col gap-3" : "h-9 justify-between pl-1.5"}`}>
          {collapsed ? (
            <Link prefetch={false} href="/" aria-label="Mimo home" title="Home">
              <LogoMark live={playing} className="size-9 text-ink" />
            </Link>
          ) : (
            <Link prefetch={false} href="/" className="flex items-center gap-2">
              <LogoMark live={playing} className="size-8 text-ink" />
              <span className="font-bold tracking-tight text-[20px]">Mimo</span>
                          </Link>
          )}
          <button
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
            className="grid size-9 place-items-center rounded-lg text-ink/60 transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <Icon name="sidebar" className="size-5" />
          </button>
        </div>

        {main.map(link)}

        {collapsed ? <hr className="mx-2 my-3 border-t border-ink/20" /> : <p className="text-[13px] text-ink/62 mb-1.5 mt-7 px-3">Library</p>}
        {library.map(link)}

        {!collapsed && playlists.length > 0 && (
          <div className="mt-4 flex flex-col gap-0.5">
            <p className="mb-1 px-3 text-[12px] font-medium text-ink/45">Playlists</p>
            {playlists.map((p) => {
              const isCurrent = path === "/playlist" && playlistId === p.id;
              return (
                <Link
                  prefetch={false}
                  key={p.id}
                  href={`/playlist?id=${p.id}`}
                  className={`flex h-9 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors ${
                    isCurrent ? "bg-ink text-paper" : "text-ink/68 hover:bg-ink/[0.06] hover:text-ink"
                  }`}
                >
                  <Icon name="note" className={`size-4 shrink-0 ${isCurrent ? "text-paper" : "text-ink/45"}`} />
                  <span className="truncate">{p.name}</span>
                </Link>
              );
            })}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-0.5 pt-6">
          {link(["/settings", "Settings", "settings"])}
          <Link prefetch={false}
            href="/account"
            title={collapsed ? name || "Account" : undefined}
            aria-label={collapsed ? name || "Account" : undefined}
            className={`font-semibold flex h-11 items-center gap-3 rounded-xl text-[15px] text-ink/70 hover:bg-ink/[0.06] hover:text-ink ${collapsed ? "justify-center" : "px-3"}`}
          >
            <Avatar name={name} />
            {!collapsed && <span className="truncate">{name || "Account"}</span>}
          </Link>
        </div>
      </div>

      {/* resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        aria-valuemin={RAIL}
        aria-valuemax={MAX}
        aria-valuenow={collapsed ? RAIL : width}
        tabIndex={0}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={toggle}
        onKeyDown={onKey}
        title="Drag to resize · double-click to collapse"
        className="group absolute inset-y-0 -right-1.5 z-10 w-3 cursor-col-resize touch-none outline-none"
      >
        <span
          className={`absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 transition-colors ${
            dragging ? "bg-accent" : "bg-transparent group-hover:bg-accent/60 group-focus-visible:bg-accent"
          }`}
        />
      </div>
    </nav>
  );
}

/** Your own picture, else the one from Google, else your initial. */
export function Avatar({ name, big, className = big ? "size-24" : "size-8" }: { name: string; big?: boolean; className?: string }) {
  const own = useLibrary((s) => s.photo);
  const google = useAccount((s) => s.user?.photo);
  const photo = own || google;
  const [broken, setBroken] = useState("");
  if (photo && photo !== broken)
    return <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(photo)} className={`shrink-0 rounded-full object-cover ${className}`} />;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full border border-transparent bg-accent font-bold text-paper ${className} ${big ? "text-5xl" : "text-sm"}`}
    >
      {name ? name[0].toUpperCase() : <Icon name="user" className={big ? "size-12" : "size-4"} />}
    </span>
  );
}

/** Phones: a floating glass pill. One highlight slides to the tab you pick; the page shows through, blurred. */
export function TabBar() {
  const active = useActive();
  const path = usePath();
  const here = tabs.findIndex(([href]) => active(href));
  // the highlight moves the moment you tap, not once the page has arrived
  const [tapped, setTapped] = useState<{ from: string; to: number } | null>(null);
  if (tapped && tapped.from !== path) setTapped(null); // it has arrived
  // pages without a tab (an album, Settings, Replay) keep the highlight on the tab you came from
  const [last, setLast] = useState(0);
  if (here >= 0 && here !== last) setLast(here);
  const at = tapped?.from === path ? tapped.to : here < 0 ? last : here;
  return (
    <>
      <div aria-hidden className="fade-bottom pointer-events-none fixed inset-x-0 bottom-0 z-[39] h-[calc(var(--toast-b)+0.5rem)] md:left-[var(--sb)] md:z-[25] md:h-24" />
      <nav aria-label="Tabs" className="tab-bar glass fixed inset-x-[19px] bottom-[var(--tab-b)] z-40 h-[62px] rounded-full p-1 md:hidden">
        <div className="relative grid h-full grid-cols-5">
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-1/5 transition-transform duration-[420ms] ease-[cubic-bezier(0.77,0,0.175,1)]"
            style={{ transform: `translateX(${at * 100}%)` }}
          >
            {/* it stretches a little on the way, like a drop */}
            <span key={at} className="tab-drop block size-full rounded-full bg-ink/15" />
          </span>
          {tabs.map(([href, label, icon], i) => (
            <Link
              key={href} // the five tabs are fetched ahead (no prefetch={false} here), so they open straight away
              href={href}
              aria-current={i === (tapped?.from === path ? tapped.to : here) ? "page" : undefined}
              onClick={() => {
                if (i === at) return;
                navigator.vibrate?.(8);
                setTapped({ from: path, to: i });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-ink transition-[opacity,scale] duration-200 active:scale-95 ${i === at ? "" : "opacity-60"}`} // fades as one shape: a see-through colour showed the icon's inner edges
            >
              <TabIcon name={icon} on={i === at} className={`size-6 transition-transform duration-[420ms] ease-[cubic-bezier(0.3,1.6,0.4,1)] ${i === at ? "scale-110" : ""}`} />
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
