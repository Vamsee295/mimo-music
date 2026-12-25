"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { clearAudioCache, deleteAllDownloads, engine, isNative, storageUse, type EqState } from "@/lib/native";
import { Icon, type IconName } from "@/components/Icon";
import { toast } from "@/components/Swipe";
import { LANGUAGES } from "@/lib/translate";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cleanKey, looksLikeKey, testKey } from "@/lib/youtube";
import { testListenBrainz } from "@/lib/scrobble";
import { useLibrary } from "@/lib/library";
import { canSignIn, useAccount } from "@/lib/account";
import { GoogleButton } from "@/components/GoogleSignIn";
import { usePlayer } from "@/lib/store";
import { PageHeader } from "@/components/ui";
import { askConfirm } from "@/components/Ask";
import { Segments } from "@/components/playerMotion";
import { Avatar } from "@/components/Nav";

const COUNTRIES = [
  ["in", "India"],
  ["us", "United States"],
  ["gb", "United Kingdom"],
  ["ca", "Canada"],
  ["au", "Australia"],
  ["de", "Germany"],
  ["fr", "France"],
  ["jp", "Japan"],
  ["kr", "South Korea"],
  ["br", "Brazil"],
  ["mx", "Mexico"],
  ["ae", "UAE"],
] as const;

// black is fine: on the dark theme <Boot> lifts it to a light warm grey (readableAccent), so it never disappears
const ACCENTS = ["#ffffff", "#c8603a", "#2f6f6a", "#d9a21b", "#3c5fb0", "#b8325e", "#4f7a3a", "#fa2d48"];

function Group({ title, id, children }: { title?: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-8 scroll-mt-6">
      {title && <h2 className="mb-2 px-4 text-[14px] font-medium text-ink/55">{title}</h2>}
      <div className="rows overflow-hidden rounded-[22px] bg-card [--inset:3.25rem]">{children}</div>
    </section>
  );
}

/** One setting: icon, name and hint, control on the right. `below`: the control gets its own full-width line. */
function Row({ icon, label, hint, below, children }: { icon?: IconName; label: string; hint?: string; below?: boolean; children?: ReactNode }) {
  return (
    <div className="flex min-h-[54px] flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-2.5">
      {icon && <Icon name={icon} className="size-[22px] shrink-0 text-ink/85" />}
      <div className="min-w-0 flex-1">
        <p className="text-[16px] leading-snug">{label}</p>
        {hint && <p className="mt-0.5 text-[13px] leading-snug text-ink/50">{hint}</p>}
      </div>
      {below ? <div className="w-full pb-1">{children}</div> : children}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => (navigator.vibrate?.(8), onChange(!on))}
      className={`tap group relative h-[30px] w-[60px] shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-[#30d158]" : "bg-ink/20"}`}
    >
      {/* the thumb swells while pressed, then slides across with a little overshoot */}
      <span className={`absolute left-[2px] top-[2px] h-[26px] w-[37px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.25)] transition-transform duration-300 ease-[cubic-bezier(0.3,1.35,0.5,1)] group-active:scale-110 ${on ? "translate-x-[19px]" : ""}`} />
    </button>
  );
}

type SectionId = "youtube" | "playback" | "player" | "content" | "appearance" | "connections" | "storage" | "data" | "about";

// The Settings home list. `words` is what the search box matches (every option inside the section).
const SECTIONS: { id: SectionId; title: string; hint: string; icon: IconName; words: string }[] = [
  { id: "youtube", title: "Full songs (YouTube)", hint: canSignIn ? "Google sign-in, or your own YouTube key" : "Your free key that plays whole songs", icon: "key", words: "sign in signin login account youtube key api full songs google test" },
  { id: "playback", title: "Playback", hint: "Autoplay, queue, crossfade, loudness, equalizer", icon: "waves", words: "autoplay repeat swipe play next queue history crossfade equalizer sound bass loudness volume level normalize normalise" },
  { id: "content", title: "Content", hint: "Region, explicit songs, what Home shows", icon: "globe", words: "country region explicit home sections featured your artists made for you find your mood study sleep recently played top songs charts genre mixes hide" },
  { id: "appearance", title: "Appearance", hint: "Theme, colour, motion", icon: "sun", words: "theme dark light system accent colour color motion animation blur smooth refresh rate hz 120 144" },
  { id: "player", title: "Player and lyrics", hint: "Translation, text size, what the player shows", icon: "lyricsBubble", words: "lyrics synced translate translation language size bigger smaller focus fade buttons line playing from total time length status bar english letters romanize telugu tamil hindi" },
  { id: "connections", title: "Connections", hint: "ListenBrainz scrobbling, Spotify playlist import", icon: "share", words: "listenbrainz scrobble scrobbling last.fm lastfm stats spotify import playlist connect token client id secret" },
  { id: "storage", title: "Storage", hint: "Cache, history, reset", icon: "download", words: "cache clear storage space history recently played playing next reset erase library downloads" },
  { id: "data", title: "Your data", hint: "Replay, backup and restore", icon: "chart", words: "replay history played top songs artists stats backup restore export import" },
  { id: "about", title: "About", hint: "Mimo · free music app", icon: "info", words: "about version catalog" },
];

export default function SettingsPage() {
  const section = useSearchParams().get("s") as SectionId | null;
  const [q, setQ] = useState("");
  const name = useLibrary((s) => s.name);
  const open = SECTIONS.find((x) => x.id === section);

  if (open)
    return (
      <div className="max-w-2xl">
        <Link prefetch={false} href="/settings" className="tap font-semibold mb-3 hidden md:inline-flex items-center gap-1 text-[14px] text-ink/60 hover:text-ink">
          <Icon name="left" className="size-5" /> Settings
        </Link>
        <PageHeader title={open.title} />
        <SectionBody id={open.id} />
      </div>
    );

  const needle = q.trim().toLowerCase();
  // single options first: "crossfade" should land on Crossfade, not just on its section
  const options = needle ? OPTIONS.filter(([label, , , extra]) => `${label} ${extra ?? ""}`.toLowerCase().includes(needle)).slice(0, 8) : [];
  const shown = SECTIONS.filter((x) => !needle || `${x.title} ${x.hint} ${x.words}`.toLowerCase().includes(needle));
  const policies = "privacy policy terms of use policies".includes(needle);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <label className="mb-6 flex h-12 items-center gap-3 rounded-full bg-card px-4">
        <Icon name="search" className="size-5 shrink-0 text-ink/50" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search settings"
          aria-label="Search settings"
          className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink/40"
        />
      </label>
      {!needle && (
        <Group>
          <Link prefetch={false} href="/account" className="flex items-center gap-3.5 px-4 py-3 active:bg-ink/10">
            <Avatar name={name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[18px] font-semibold">{name || "Your account"}</span>
              <span className="block text-[13px] text-ink/50">Listening time, top songs, backup</span>
            </span>
            <Icon name="right" className="size-5 shrink-0 text-ink/35" />
          </Link>
        </Group>
      )}
      {options.length > 0 && (
        <Group title="Options">
          {options.map(([label, at, icon]) => (
            <LinkRow key={label} icon={icon} href={`/settings?s=${at}`} label={label} hint={SECTIONS.find((x) => x.id === at)!.title} />
          ))}
        </Group>
      )}
      {!shown.length && (options.length > 0 || policies) ? null : shown.length ? (
        // two cards: how Mimo plays and looks, then everything about your data
        [shown.slice(0, needle ? 99 : 5), needle ? [] : shown.slice(5)].map(
          (part, i) =>
            part.length > 0 && (
              <Group key={i}>
                {part.map((x) => (
                  <LinkRow key={x.id} icon={x.icon} href={`/settings?s=${x.id}`} label={x.title} hint={x.hint} />
                ))}
              </Group>
            ),
        )
      ) : (
        <p className="py-10 text-center text-ink/45">No setting matches “{q}”.</p>
      )}
      {policies && (
        <Group title="Policies">
          <LinkRow icon="info" href="/privacy" label="Privacy Policy" hint="What Mimo keeps, and where" />
          <LinkRow icon="list" href="/terms" label="Terms of Use" hint="What to expect from Mimo" />
        </Group>
      )}
    </div>
  );
}

const OPTIONS: [label: string, at: SectionId, icon: IconName, extra?: string][] = [
  ["Save mobile data", "playback", "signal", "data saver"],
  ["Smoothest Screen", "appearance", "signal", "refresh rate hz 90 120 144 fps smooth"],
  ["History", "data", "clock", "played songs"],
  ["Autoplay", "playback", "infinity", "similar songs"],
  ["Don't repeat songs", "playback", "repeat"],
  ["Show queue history", "playback", "clock", "played"],
  ["Swipe a song right", "playback", "swipe", "play next add to queue"],
  ["Crossfade", "playback", "waves", "transition"],
  ["Fade out the sleep timer", "playback", "moon"],
  ["Loudness levelling", "playback", "volume", "volume normalise"],
  ["Equalizer", "playback", "chart", "bass sound"],
  ["Country / Region", "content", "globe"],
  ["Allow explicit content", "content", "eye"],
  ["Show on Home", "content", "home", "hide top picks videos playlists moods charts recently played"],
  ["Theme", "appearance", "moon", "dark light system"],
  ["Accent colour", "appearance", "drop", "color"],
  ["Reduce motion", "appearance", "motion", "animation"],
  ["Reduce blur", "appearance", "sparkle", "glass transparent"],
  ["Synced lyrics", "player", "lyricsBubble"],
  ["Translate lyrics", "player", "translate", "language english telugu hindi tamil"],
  ["Lyrics size", "player", "text", "text bigger smaller font"],
  ["Focus mode", "player", "sparkle", "lyrics hide buttons fade"],
  ["Blur unfocused lyrics", "player", "eye"],
  ["Lyrics line in the player", "player", "lyrics"],
  ["Show “Playing from”", "player", "library", "album name"],
  ["Show total time", "player", "clock", "length duration remaining"],
  ["ListenBrainz", "connections", "share", "scrobble last.fm"],
  ["Spotify import", "connections", "upload", "playlist"],
  ["Clear Recently Played", "storage", "clock", "history"],
  ["Reset Library", "storage", "trash", "erase delete"],
  ["Back up or restore", "data", "download", "export import"],
];

const HOME_SECTIONS = [
  ["homeTopPicks", "Top Picks for You", "sparkle"],
  ["homeVideos", "Music videos", "video"],
  ["homePlaylists", "Playlists", "list"],
  ["homeFeatured", "Your Artists", "mic"],
  ["homeMadeForYou", "Made for You", "sparkle"],
  ["homeMoods", "Find Your Mood", "moon"],
  ["homeRecent", "Recently Played", "clock"],
  ["homeCharts", "Top Songs", "chart"],
  ["homeGenres", "Genre mixes", "grid"],
] as const;

function SectionBody({ id }: { id: SectionId }) {
  const { settings, setSettings, clearHistory, resetAll } = useLibrary();
  const danger = "text-[15px] text-red-500";
  const native = isNative();

  if (id === "youtube")
    return (
      <>
        {canSignIn && <SignInCard />}
        {canSignIn ? (
          <details className="group mb-8 overflow-hidden rounded-[22px] bg-card" open={!!settings.ytKey}>
            <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-3.5 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
              <Icon name="key" className="size-[22px] shrink-0 text-ink/85" />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] leading-snug">Use my own YouTube key</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink/50">Advanced. Your own 100 searches a day, for heavy listening</span>
              </span>
              <Icon name="right" className="size-5 shrink-0 text-ink/35 transition-transform group-open:rotate-90" />
            </summary>
            <KeySetup />
          </details>
        ) : (
          <Group title="Full Songs (YouTube)" id="full-songs">
            <KeySetup />
          </Group>
        )}
        <SaveBar />
      </>
    );

  if (id === "playback")
    return (
      <>
        <Group title="Data">
          <Row icon="signal" label="Save mobile data" hint="Keeps the hidden video as small as possible, so each song uses far less data. Recommended">
            <Toggle label="Save mobile data" on={settings.dataSaver} onChange={(dataSaver) => setSettings({ dataSaver })} />
          </Row>
        </Group>
        <Group title="Queue">
          <Row icon="infinity" label="Autoplay" hint="When your queue ends, keep playing similar songs">
            <Toggle label="Autoplay" on={settings.autoplay} onChange={(autoplay) => setSettings({ autoplay })} />
          </Row>
          <Row icon="repeat" label="Don't repeat songs" hint="Autoplay won't suggest a song already played or suggested since you opened Mimo">
            <Toggle label="Don't repeat songs" on={settings.noRepeatAutoplay} onChange={(noRepeatAutoplay) => setSettings({ noRepeatAutoplay })} />
          </Row>
          <Row icon="clock" label="Show queue history" hint="Up Next also shows the last 25 songs played; tap one to go back">
            <Toggle label="Show queue history" on={settings.queueHistory} onChange={(queueHistory) => setSettings({ queueHistory })} />
          </Row>
          <Row icon="swipe" label="Swipe a song right" below hint={settings.swipePlayNext ? "Plays it right after the current song" : "Adds it to the end of your queue"}>
            <Segments
              label="Swipe a song right"
              value={settings.swipePlayNext ? "next" : "queue"}
              options={[["queue", "Add to queue"], ["next", "Play next"]] as const}
              onChange={(v) => setSettings({ swipePlayNext: v === "next" })}
            />
          </Row>
        </Group>
        <Group title="Sleep timer">
          <Row icon="moon" label="Fade out before stopping" hint="The last 15 seconds get quieter, so a sudden stop doesn't wake you">
            <Toggle label="Fade out before stopping" on={settings.sleepFade} onChange={(sleepFade) => setSettings({ sleepFade })} />
          </Row>
        </Group>
        <Group title="Transitions">
          <Row icon="waves" label="Crossfade" below hint={settings.crossfade ? `Each song fades out over its last ${settings.crossfade}s and the next fades in` : "Songs change straight away"}>
            <Segments
              label="Crossfade"
              value={String(settings.crossfade) as "0" | "5" | "6" | "7" | "8"}
              options={[["0", "Off"], ["5", "5s"], ["6", "6s"], ["7", "7s"], ["8", "8s"]] as const}
              onChange={(v) => setSettings({ crossfade: Number(v) })}
            />
          </Row>
        </Group>
        {native ? (
          <Group title="Sound (Your Music & downloads)">
            <Row icon="volume" label="Loudness levelling" hint="Plays every song at about the same volume (Android 9 and newer)">
              <Toggle label="Loudness levelling" on={settings.loudness} onChange={(loudness) => setSettings({ loudness })} />
            </Row>
            <EqualizerRows />
          </Group>
        ) : (
          <p className="px-1 text-sm text-ink/45">Loudness levelling and the equalizer are in the Android app (for Your Music and downloads).</p>
        )}
      </>
    );

  if (id === "content")
    return (
      <>
        <Group title="Music">
          <Row icon="globe" label="Country / Region" hint="Charts, new music and search results">
            <select
              value={settings.country}
              onChange={(e) => setSettings({ country: e.target.value })}
              className="rounded-lg border border-[var(--line)] bg-paper px-3 py-1.5 text-sm outline-none"
            >
              {COUNTRIES.map(([c, n]) => (
                <option key={c} value={c} className="bg-card">
                  {n}
                </option>
              ))}
            </select>
          </Row>
          <Row icon="eye" label="Allow Explicit Content" hint="Hides songs marked E when off">
            <Toggle label="Allow explicit content" on={settings.explicit} onChange={(explicit) => setSettings({ explicit })} />
          </Row>
        </Group>
        <Group title="Show on Home">
          {HOME_SECTIONS.map(([key, label, icon]) => (
            <Row key={key} icon={icon} label={label}>
              <Toggle label={`Show ${label} on Home`} on={settings[key]} onChange={(v) => setSettings({ [key]: v })} />
            </Row>
          ))}
        </Group>
      </>
    );

  if (id === "appearance")
    return (
      <>
        <Group title="Look">
          <Row icon="moon" label="Theme" below hint="System follows your phone">
            <Segments
              label="Theme"
              value={settings.themeSystem ? "system" : settings.theme}
              options={[["system", "System"], ["dark", "Dark"], ["editorial", "Light"]] as const}
              onChange={(v) => setSettings(v === "system" ? { themeSystem: true } : { themeSystem: false, theme: v })}
            />
          </Row>
          <Row icon="drop" label="Accent Colour" below>
            <div className="flex justify-between">
              {ACCENTS.map((c) => (
                <button
                  key={c}
                  aria-label={c === "#ffffff" ? "Accent white (black on light)" : `Accent ${c}`}
                  aria-pressed={settings.accent === c}
                  onClick={() => setSettings({ accent: c })}
                  className={`tap size-8 rounded-full border border-ink/20 transition ${settings.accent === c ? "ring-2 ring-ink ring-offset-2 ring-offset-card" : ""}`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </Row>
          {isNative() && (
            <Row icon="signal" label="Smoothest Screen" hint="Runs the screen at its fastest (90, 120 or 144 Hz) while Mimo is open. Uses a little more battery">
              <Toggle label="Smoothest screen" on={settings.smooth} onChange={(smooth) => setSettings({ smooth })} />
            </Row>
          )}
          <Row icon="motion" label="Reduce Motion" hint="Swaps the moving parts for simple fades">
            <Toggle label="Reduce motion" on={settings.reduceMotion} onChange={(reduceMotion) => setSettings({ reduceMotion })} />
          </Row>
          <Row icon="sparkle" label="Reduce Blur" hint="Solid fills instead of frosted glass; lighter on slower phones">
            <Toggle label="Reduce blur" on={settings.reduceBlur} onChange={(reduceBlur) => setSettings({ reduceBlur })} />
          </Row>
        </Group>
      </>
    );

  if (id === "player")
    return (
      <>
        <Group title="Lyrics">
          <Row icon="lyricsBubble" label="Synced Lyrics" hint="Lights up the words as they're sung">
            <Toggle label="Synced lyrics" on={settings.syncedLyrics} onChange={(syncedLyrics) => setSettings({ syncedLyrics })} />
          </Row>
          <Row icon="eye" label="Blur Unfocused Lyrics" hint="Keeps the spotlight on the current line">
            <Toggle label="Blur unfocused lyrics" on={settings.blurLyrics} onChange={(blurLyrics) => setSettings({ blurLyrics })} />
          </Row>
          <Row icon="sparkle" label="Focus Mode" hint="The buttons fade away after a few seconds, so the words fill the screen. Touch to bring them back">
            <Toggle label="Focus mode" on={settings.lyricFocus} onChange={(lyricFocus) => setSettings({ lyricFocus })} />
          </Row>
          <Row icon="text" label="Text Size" below>
            <Segments label="Lyrics text size" value={settings.lyricSize} options={[["s", "Small"], ["m", "Medium"], ["l", "Large"]] as const} onChange={(lyricSize) => setSettings({ lyricSize })} />
          </Row>
        </Group>
        <Group title="Translation">
          <Row icon="translate" label="Translate Lyrics" hint={native ? "Shows each line's meaning under it. Works on the phone itself; the first song in a language downloads about 30 MB" : "Shows each line's meaning under it. The words are sent to Google Translate"}>
            <Toggle label="Translate lyrics" on={settings.translate} onChange={(translate) => setSettings({ translate })} />
          </Row>
          <Row icon="globe" label="Translate Into">
            <select value={settings.translateTo} onChange={(e) => setSettings({ translateTo: e.target.value })} aria-label="Translate into" className="rounded-lg border border-[var(--line)] bg-paper px-3 py-1.5 text-sm outline-none">
              {LANGUAGES.map(([c, n]) => (
                <option key={c} value={c} className="bg-card">
                  {n}
                </option>
              ))}
            </select>
          </Row>
        </Group>
        <Group title="Player">
          <Row icon="lyrics" label="Lyrics Line" hint="The line being sung, above the time bar">
            <Toggle label="Lyrics line in the player" on={settings.lyricLine} onChange={(lyricLine) => setSettings({ lyricLine })} />
          </Row>
          <Row icon="library" label="Show “Playing from”" hint="The album's name at the top of the player">
            <Toggle label="Show Playing from" on={settings.playingFrom} onChange={(playingFrom) => setSettings({ playingFrom })} />
          </Row>
          <Row icon="clock" label="Show Total Time" hint="The song's full length instead of the time left">
            <Toggle label="Show total time" on={settings.totalTime} onChange={(totalTime) => setSettings({ totalTime })} />
          </Row>
          {native && (
            <Row icon="device" label="Hide Status Bar in Player" hint="No clock or battery icons while Now Playing is open">
              <Toggle label="Hide status bar in player" on={settings.hideStatusBar} onChange={(hideStatusBar) => setSettings({ hideStatusBar })} />
            </Row>
          )}
        </Group>
      </>
    );

  if (id === "connections")
    return (
      <>
        <Group title="ListenBrainz scrobbling">
          <ListenBrainzSetup />
        </Group>
        <Group title="Spotify playlist import">
          <SpotifySetup />
        </Group>
        <SaveBar />
      </>
    );

  if (id === "storage")
    return (
      <>
        {native && <StorageRows />}
        <Group title="History">
          <Row icon="clock" label="Clear Recently Played" hint="Also clears your Replay stats">
            <button className={danger} onClick={async () => (await askConfirm("Clear listening history and Replay?", "Clear")) && clearHistory()}>
              Clear
            </button>
          </Row>
          <Row icon="list" label="Clear Playing Next">
            <button className={danger} onClick={() => usePlayer.getState().clearUpcoming()}>
              Clear
            </button>
          </Row>
          <Row icon="trash" label="Reset Library" hint="Loved songs, albums, playlists and settings">
            <button className={danger} onClick={async () => (await askConfirm(useAccount.getState().user ? "Erase your whole library, on every phone you use it on?" : "Erase your whole library on this device?", "Erase")) && (deleteAllDownloads(), resetAll())}>
              Reset
            </button>
          </Row>
        </Group>
      </>
    );

  if (id === "data")
    return (
      <Group title="Your data">
        <LinkRow icon="chart" href="/replay" label="Replay" hint="Your top songs and artists" />
        <LinkRow icon="clock" href="/history" label="History" hint="Everything you've played, day by day" />
        <LinkRow icon="download" href="/account" label="Back up or restore" hint="Save your library to a file, or load one (on your Account page)" />
      </Group>
    );

  return (
    <Group title="About">
      <Row icon="note" label="Mimo" hint="Free music app">
        <span className="text-sm text-ink/40">v0.3.0</span>
      </Row>
      <Row icon="search" label="Music catalog" hint="Apple iTunes public API · full songs via YouTube or Your Music" />
    </Group>
  );
}

function LinkRow({ icon, href, label, hint }: { icon: IconName; href: string; label: string; hint: string }) {
  return (
    <Link prefetch={false} href={href} className="block hover:bg-ink/5 active:bg-ink/10">
      <Row icon={icon} label={label} hint={hint}>
        <Icon name="right" className="size-5 shrink-0 text-ink/35" />
      </Row>
    </Link>
  );
}

const mb = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(bytes >= 1e7 ? 0 : 1)} MB`);

/** Android: how much space the streaming cache and the songs kept in the app take, with a way to empty the cache. */
function StorageRows() {
  const [use, setUse] = useState<{ cache: number; downloads: number } | null>(null);
  const load = () => storageUse().then(setUse);
  useEffect(() => {
    load();
  }, []);
  return (
    <Group title="On this phone">
      <Row icon="waves" label="Streaming cache" hint="Recently played audio, kept so replays use no data (up to 200 MB)">
        <span className="flex items-center gap-3">
          <span className="text-sm tabular-nums text-ink/50">{use ? mb(use.cache) : "…"}</span>
          <button
            className="text-[15px] text-red-500"
            onClick={async () => {
              await clearAudioCache();
              toast("Cache cleared");
              load();
            }}
          >
            Clear
          </button>
        </span>
      </Row>
      <Row icon="download" label="Songs kept in the app" hint="Downloads and Your Music; remove them from the Library">
        <span className="text-sm tabular-nums text-ink/50">{use ? mb(use.downloads) : "…"}</span>
      </Row>
    </Group>
  );
}

/** Explicit Save: writes settings, then reads them back from storage to prove they'll survive a reload. */
function SaveBar() {
  const settings = useLibrary((s) => s.settings);
  const [state, setState] = useState<{ at: string; ok: boolean } | null>(null);
  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    // a setting changed since the last Save → ask again (adjusting state during render, no effect needed)
    setSeen(settings);
    setState(null);
  }

  const save = () => {
    useLibrary.setState({}); // triggers a write of the current state
    let ok = false;
    try {
      const stored = JSON.parse(localStorage.getItem("library") ?? "{}")?.state?.settings;
      ok = JSON.stringify(stored) === JSON.stringify(useLibrary.getState().settings);
    } catch {
      ok = false;
    }
    setState({ ok, at: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) });
  };

  return (
    <div className="-mt-4 mb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3">
        <p role="status" aria-live="polite" className={`text-sm ${state ? (state.ok ? "text-note" : "text-red-500") : "text-ink/65"}`}>
          {!state && "Changes apply right away — press Save to lock them in."}
          {state?.ok && `✓ Saved at ${state.at} · kept after reload`}
          {state && !state.ok && "Couldn't save — this browser is blocking storage (private window or storage turned off)."}
        </p>
        <button onClick={save} className="font-semibold rounded-full bg-accent px-5 py-2 text-[16px] text-paper">
          Save settings
        </button>
      </div>
    </div>
  );
}

const STEPS = [
  ["Open Google Cloud Console and sign in", "https://console.cloud.google.com/projectcreate"],
  ["Enable “YouTube Data API v3”", "https://console.cloud.google.com/apis/library/youtube.googleapis.com"],
  ["Credentials → Create credentials → API key, then copy it", "https://console.cloud.google.com/apis/credentials"],
] as const;

function SignInCard() {
  const user = useAccount((s) => s.user);
  return (
    <Group title="Google account">
      {user ? (
        <LinkRow icon="user" href="/account" label={user.email || user.name} hint="Signed in. Full songs are on" />
      ) : (
        <div className="px-4 py-4">
          <p className="mb-4 text-[15px] text-ink/70">Sign in once and every song plays in full. Nothing to set up.</p>
          <GoogleButton className="w-full" />
        </div>
      )}
    </Group>
  );
}

/** Step-by-step key setup with a live test, so "previews only" is never a mystery. */
function KeySetup() {
  const key = useLibrary((s) => s.settings.ytKey);
  const setSettings = useLibrary((s) => s.setSettings);
  const builtIn = !!process.env.NEXT_PUBLIC_YT_KEY;
  const [status, setStatus] = useState<{ kind: "idle" | "testing" | "ok" | "bad"; text?: string }>({ kind: "idle" });
  const [show, setShow] = useState(false);
  const active = key || builtIn;

  const test = async () => {
    const k = cleanKey(key || process.env.NEXT_PUBLIC_YT_KEY || "");
    // catch the common wrong pastes before asking Google (OAuth client ID, a saved password, half a key)
    if (!looksLikeKey(k)) {
      const what = /apps\.googleusercontent\.com/.test(k)
        ? "That's an OAuth Client ID, not an API key."
        : k.startsWith("GOCSPX")
          ? "That's an OAuth client secret, not an API key."
          : k.startsWith("AIza")
            ? `That key is ${k.length} characters; a full key is 39. Part of it may be missing — copy it again.`
            : "That isn't an API key (they start with “AIza” and are 39 characters). Tap Show to see what's in the box.";
      return setStatus({ kind: "bad", text: `${what} In Google Cloud → Credentials, use the “API key” row's Show key → copy.` });
    }
    setStatus({ kind: "testing" });
    const r = await testKey(k);
    setStatus(r.ok ? { kind: "ok", text: `Working: found “${r.title}”. Full songs are on.` } : { kind: "bad", text: r.message });
  };

  return (
    <div className="space-y-4 px-4 py-4">
      <div className={`flex items-center gap-2 text-sm font-medium ${active ? "text-note" : canSignIn ? "text-ink/60" : "text-red-500"}`}>
        <span className={`size-2 rounded-full ${active ? "bg-note" : canSignIn ? "bg-ink/30" : "bg-red-500"}`} />
        {active ? "Key added: songs play in full" : canSignIn ? "No key added. You don't need one when you're signed in" : "No key yet: add one to play songs (downloads still play)"}
      </div>

      {!key && (
        <ol className="space-y-2.5">
          {STEPS.map(([label, href], i) => (
            <li key={href} className="flex items-start gap-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink/10 text-xs font-semibold">{i + 1}</span>
              <a href={href} target="_blank" rel="noreferrer" className="pt-0.5 text-ink/80 underline decoration-ink/20 underline-offset-4 hover:text-ink hover:decoration-ink">
                {label} ↗
              </a>
            </li>
          ))}
          <li className="flex items-start gap-3 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink/10 text-xs font-semibold">4</span>
            <span className="pt-0.5 text-ink/80">Paste the key below and press Test</span>
          </li>
        </ol>
      )}

      <div>
        <label htmlFor="ytkey" className="mb-1.5 block text-[15px]">
          YouTube Data API key
        </label>
        <div className="flex gap-2">
          {/* type="text" + CSS masking: a password field makes browsers auto-fill a saved password into it */}
          <input
            id="ytkey"
            type="text"
            name="yt-api-key"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            data-1p-ignore
            data-lpignore="true"
            spellCheck={false}
            value={key}
            onChange={(e) => {
              setSettings({ ytKey: cleanKey(e.target.value) });
              setStatus({ kind: "idle" });
            }}
            style={show ? undefined : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)}
            placeholder={builtIn ? "Using the app's built-in key" : "AIza…"}
            className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-paper px-3 py-2 tabular-nums text-sm outline-none focus:border-accent"
          />
          {key && (
            <button type="button" onClick={() => setShow(!show)} className="font-semibold rounded-xl border border-[var(--line)] px-3 text-[14px] text-ink/70">
              {show ? "Hide" : "Show"}
            </button>
          )}
          <button
            onClick={test}
            disabled={!active || status.kind === "testing"}
            className="font-semibold rounded-full bg-accent px-4 text-[15px] text-paper disabled:opacity-40"
          >
            {status.kind === "testing" ? "Testing…" : "Test"}
          </button>
        </div>
        <p role="status" aria-live="polite" className={`mt-2 text-xs ${status.kind === "ok" ? "text-note" : status.kind === "bad" ? "text-red-500" : "text-ink/40"}`}>
          {status.text ?? "Free. Stays on this device. About 100 new songs a day; songs you've played before don't count again."}
        </p>
      </div>
    </div>
  );
}

/** A masked text field for a token (type="text" + CSS dots: password fields make browsers auto-fill passwords). */
function SecretField({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px]">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          data-1p-ignore
          data-lpignore="true"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          style={show ? undefined : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-paper px-3 py-2 tabular-nums text-sm outline-none focus:border-accent"
        />
        {value && (
          <button type="button" onClick={() => setShow(!show)} className="font-semibold rounded-xl border border-[var(--line)] px-3 text-[14px] text-ink/70">
            {show ? "Hide" : "Show"}
          </button>
        )}
      </div>
    </div>
  );
}

/** ListenBrainz: paste the user token, test it. */
function ListenBrainzSetup() {
  const token = useLibrary((s) => s.settings.listenBrainzToken);
  const setSettings = useLibrary((s) => s.setSettings);
  const [status, setStatus] = useState<{ kind: "idle" | "testing" | "ok" | "bad"; text?: string }>({ kind: "idle" });
  return (
    <div className="space-y-3 px-4 py-4">
      <p className="text-sm text-ink/70">
        Free, open listening stats. Copy your user token from{" "}
        <a href="https://listenbrainz.org/settings/" target="_blank" rel="noreferrer" className="underline decoration-ink/20 underline-offset-4">
          listenbrainz.org/settings ↗
        </a>
        . A song is sent after you&apos;ve heard half of it (or 4 minutes).
      </p>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <SecretField id="lbtoken" label="User token" value={token} onChange={(v) => (setSettings({ listenBrainzToken: v }), setStatus({ kind: "idle" }))} placeholder="xxxxxxxx-xxxx-…" />
        </div>
        <button
          onClick={async () => {
            setStatus({ kind: "testing" });
            const r = await testListenBrainz(token);
            setStatus({ kind: r.ok ? "ok" : "bad", text: r.text });
          }}
          disabled={!token || status.kind === "testing"}
          className="font-semibold h-[42px] rounded-full bg-accent px-4 text-[15px] text-paper disabled:opacity-40"
        >
          {status.kind === "testing" ? "Testing…" : "Test"}
        </button>
      </div>
      <p role="status" aria-live="polite" className={`text-xs ${status.kind === "ok" ? "text-note" : status.kind === "bad" ? "text-red-500" : "text-ink/40"}`}>
        {status.text ?? (token ? "Scrobbling is on." : "Off until you add a token. It stays on this device and is never in a backup.")}
      </p>
    </div>
  );
}

/** Spotify: Client ID + secret of the user's own free developer app (needed by Spotify's official API). */
function SpotifySetup() {
  const id = useLibrary((s) => s.settings.spotifyId);
  const secret = useLibrary((s) => s.settings.spotifySecret);
  const setSettings = useLibrary((s) => s.setSettings);
  return (
    <div className="space-y-3 px-4 py-4">
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink/70">
        <li>
          Open{" "}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer" className="underline decoration-ink/20 underline-offset-4">
            developer.spotify.com/dashboard ↗
          </a>{" "}
          and Create app (any name; Redirect URI: http://127.0.0.1:8888/callback; tick Web API).
        </li>
        <li>In the app&apos;s Settings, copy the Client ID and View client secret.</li>
        <li>Paste both below, then use Library → Import on any public playlist.</li>
      </ol>
      <SecretField id="spid" label="Client ID" value={id} onChange={(v) => setSettings({ spotifyId: v })} placeholder="32 letters and numbers" />
      <SecretField id="spsecret" label="Client secret" value={secret} onChange={(v) => setSettings({ spotifySecret: v })} placeholder="32 letters and numbers" />
      <p className="text-xs text-ink/40">Stays on this device and is never in a backup. Spotify may require the developer account to have Premium.</p>
    </div>
  );
}

/** The phone's equalizer for native songs: on/off, its presets, and one slider per band. */
function EqualizerRows() {
  const [eq, setEq] = useState<EqState | null>(null);
  useEffect(() => {
    engine.eqInfo().then(setEq, () => setEq(null));
  }, []);
  const send = (o: { enabled?: boolean; preset?: number; levels?: number[] }) => engine.setEq(o).then((r) => r && setEq(r), () => {});

  if (!eq) return null;
  if (!eq.available)
    return (
      <Row icon="chart" label="Equalizer" hint="This phone doesn't offer an equalizer to apps" />
    );
  const min = eq.min ?? -1500;
  const max = eq.max ?? 1500;
  const bands = eq.bands ?? [];
  return (
    <>
      <Row icon="chart" label="Equalizer" hint="YouTube songs play in YouTube's own player and aren't affected">
        <Toggle label="Equalizer" on={eq.enabled} onChange={(enabled) => send({ enabled })} />
      </Row>
      {eq.enabled && (
        <div className="space-y-3 px-4 py-3">
          <select
            value={eq.preset}
            onChange={(e) => send({ preset: Number(e.target.value) })}
            aria-label="Equalizer preset"
            className="rounded-lg border border-[var(--line)] bg-paper px-3 py-1.5 text-sm outline-none"
          >
            <option value={-1} className="bg-card">Custom</option>
            {(eq.presets ?? []).map((name, i) => (
              <option key={name + i} value={i} className="bg-card">
                {name}
              </option>
            ))}
          </select>
          {bands.map((b, i) => (
            <label key={b.hz} className="flex items-center gap-3 text-xs text-ink/60">
              <span className="w-14 shrink-0 tabular-nums">{b.hz >= 1000 ? `${(b.hz / 1000).toFixed(b.hz % 1000 ? 1 : 0)} kHz` : `${b.hz} Hz`}</span>
              <input
                type="range"
                min={min}
                max={max}
                step={50}
                value={b.level}
                aria-label={`${b.hz} Hz`}
                onChange={(e) => {
                  const levels = bands.map((x, j) => (j === i ? Number(e.target.value) : x.level));
                  setEq({ ...eq, preset: -1, bands: bands.map((x, j) => ({ ...x, level: levels[j] })) });
                  send({ levels });
                }}
                className="range flex-1"
                style={{ "--p": `${((b.level - min) / (max - min || 1)) * 100}%` } as CSSProperties}
              />
              <span className="w-12 shrink-0 text-right tabular-nums">{b.level > 0 ? "+" : ""}{(b.level / 100).toFixed(1)} dB</span>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
