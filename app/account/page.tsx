"use client";
import Link from "next/link";
import { useRef } from "react";
import { monthKey, useLibrary, type MonthStats } from "@/lib/library";
import { hm, listened } from "@/lib/replay";
import { Avatar } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/ui";
import { askConfirm } from "@/components/Ask";
import { toast } from "@/components/Swipe";
import { makeBackup, readBackup } from "@/lib/backup";
import { saveTextFile } from "@/lib/native";
import { canSignIn, signOut, useAccount } from "@/lib/account";
import { leave, sync, useCloud } from "@/lib/cloud";
import { PhotoPick } from "@/components/PhotoPick";
import { GoogleButton } from "@/components/GoogleSignIn";

export default function AccountPage() {
  const lib = useLibrary();
  const user = useAccount((s) => s.user);
  const cloud = useCloud();
  const all = listened(lib, "all"); // the same numbers as Replay → All time
  const top = all.artists.slice(0, 5);
  const max = top[0]?.n ?? 1;

  const fileInput = useRef<HTMLInputElement>(null);

  // backup = the whole library minus the YouTube key (see lib/backup.ts)
  const exportLibrary = () => saveTextFile(`mimo-library-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(makeBackup(lib), null, 2));

  const importLibrary = async (file: File) => {
    try {
      const data = readBackup(await file.text());
      const count = `${data.liked.length} loved, ${data.songs.length} library songs, ${data.playlists.length} playlists`;
      if (!(await askConfirm(`Replace your library with this backup? (${count})`, "Replace"))) return;
      // keep this device's YouTube key; everything else comes from the backup
      useLibrary.setState((s) => ({ ...data, settings: { ...s.settings, ...data.settings, ytKey: s.settings.ytKey } }));
      toast("Library restored");
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const stats = [
    ["Plays", all.plays],
    ["Loved", lib.liked.length],
    ["Albums", lib.albums.length],
    ["Playlists", lib.playlists.length],
  ] as const;

  return (
    <div className="max-w-2xl">
      <PageHeader title="Account" />

      <div className="mb-8 flex flex-col items-center gap-4 text-center">
        <PhotoPick
          whole
          label="Change your profile picture"
          size={320}
          hasPhoto={!!lib.photo}
          onPick={(url) => (lib.setPhoto(url), toast("Profile picture changed"))}
          onRemove={() => (lib.setPhoto(""), toast("Profile picture removed"))}
        >
          <Avatar name={lib.name} big className="size-32" />
        </PhotoPick>
        {lib.photo && (
          <button onClick={() => lib.setPhoto("")} className="tap -my-2 px-3 py-1 text-[14px] text-ink/60">
            Remove picture
          </button>
        )}
        <input
          value={lib.name}
          onChange={(e) => lib.setName(e.target.value.slice(0, 40))}
          placeholder="Your name"
          aria-label="Your name"
          className="w-full max-w-xs rounded-lg bg-transparent py-1.5 text-center text-2xl font-bold outline-none placeholder:text-ink/30 focus:bg-ink/5"
        />
        {user && canSignIn ? (
          <>
            <p className="-mt-2 text-[15px] text-ink/62">{user.email}</p>
            <p className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-[14px] font-medium">
              <Icon name="check" className="size-4" /> Full songs are on
            </p>
          </>
        ) : (
          canSignIn && (
            <div className="w-full max-w-xs">
              <GoogleButton className="w-full" />
              <p className="mt-3 text-[14px] text-ink/62">Your songs, history and Replay stay with your account, on any phone.</p>
            </div>
          )
        )}
        {user && canSignIn ? (
          <button onClick={() => sync()} className="tap -my-1 px-3 py-1 text-[13px] text-ink/62">
            {cloud.status === "saving" ? "Saving to your account…" : cloud.status === "waiting" ? "Will save when you're online. Tap to try now" : "Saved to your account"}
          </button>
        ) : (
          <p className="text-[13px] text-ink/62">Your library is only on this phone.</p>
        )}
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-2xl bg-card p-4 text-center">
            <p className="font-bold tracking-tight text-[28px]">{n}</p>
            <p className="font-semibold text-[13px] text-ink/62">{label}</p>
          </div>
        ))}
      </div>

      <ListeningTime listening={lib.listening} />

      <p className="text-[13px] text-ink/62 mb-1.5">On repeat</p>
      <h2 className="font-bold tracking-tight mb-4 text-[24px]">Your Top Artists</h2>
      {top.length ? (
        <ol className="mb-8 space-y-2">
          {top.map(({ name: artist, n }, i) => (
            <li key={artist} className="flex items-center gap-3">
              <span className="w-5 text-right text-sm text-ink/62">{i + 1}</span>
              <div className="flex-1">
                <div className="flex justify-between text-sm">
                  <span>{artist}</span>
                  <span className="text-ink/62">{n} plays</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full border border-[var(--line)]">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(n / max) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mb-8 text-ink/62">Play some music to see your top artists.</p>
      )}

      <div className="divide-y divide-ink/15 overflow-hidden rounded-2xl bg-card">
        <Link prefetch={false} href="/replay" className="flex items-center justify-between px-4 py-3 hover:bg-ink/5">
          <span>
            Replay
            <span className="block text-xs text-ink/62">Your top songs and artists by week, month and year</span>
          </span>
          <Icon name="right" className="size-5 text-ink/30" />
        </Link>
        <Link prefetch={false} href="/settings" className="flex items-center justify-between px-4 py-3 hover:bg-ink/5">
          Settings <Icon name="right" className="size-5 text-ink/30" />
        </Link>
        <button onClick={exportLibrary} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-ink/5">
          <span>
            Back up my library
            <span className="block text-xs text-ink/62">Saves a file with your songs, playlists and stats</span>
          </span>
          <Icon name="right" className="size-5 text-ink/30" />
        </button>
        <button onClick={() => fileInput.current?.click()} className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-ink/5">
          <span>
            Restore from a backup
            <span className="block text-xs text-ink/62">New phone, reinstall or cleared storage</span>
          </span>
          <Icon name="upload" className="size-5 text-ink/30" />
        </button>
        {user && canSignIn && (
          <button
            onClick={async () => (await askConfirm("Sign out? Your library is kept in your account and comes back when you sign in.", "Sign out")) && (await leave(), await signOut())}
            className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-ink/5"
          >
            <span>
              Sign out
              <span className="block text-xs text-ink/62">Mimo is empty for the next person until you sign in again</span>
            </span>
            <Icon name="right" className="size-5 text-ink/30" />
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = ""; // so picking the same file again still fires
            if (f) importLibrary(f);
          }}
        />
      </div>
    </div>
  );
}

/** Written like Replay ("9h 5m", "42 min"); under a minute it shows seconds, not "0 min". */
const dur = (sec: number) => (sec < 60 ? `${Math.floor(sec)} sec` : hm(Math.floor(sec / 60)));
const monthName = (k: string, style: "long" | "short" = "long") => {
  const [y, m] = k.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en", { month: style, year: "numeric" });
};
const topArtist = (m?: MonthStats) => Object.entries(m?.artists ?? {}).sort((a, b) => b[1] - a[1])[0];

/** This month's listening time (resets on the 1st) + a timeline of every previous month. */
function ListeningTime({ listening }: { listening: Record<string, MonthStats> }) {
  const now = new Date();
  const thisKey = monthKey(now);
  const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const cur = listening[thisKey];
  const last = listening[lastKey];
  const secs = cur?.seconds ?? 0;
  const change = last?.seconds ? Math.round(((secs - last.seconds) / last.seconds) * 100) : null;
  const resetOn = new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleDateString("en", { month: "short", day: "numeric" });
  const tops = Object.entries(cur?.artists ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const months = Object.keys(listening).sort().reverse(); // newest first, current month included
  const peak = Math.max(1, ...months.map((k) => listening[k].seconds));

  return (
    <section className="mb-10">
      <p className="text-[13px] text-ink/62 mb-1.5">Listening time</p>
      <div className="relative overflow-hidden rounded-2xl bg-card p-5 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-semibold text-[14px] text-ink/60">{monthName(thisKey)}</p>
            <p className="font-bold tracking-tight text-[34px] leading-none md:text-[44px]">{dur(secs)}</p>
            <p className="mt-2 text-sm text-ink/60">
              {Math.floor(secs / 60).toLocaleString()} min {Math.floor(secs % 60)} sec this month
              {change !== null && (
                <span className={`ml-2 font-semibold ${change >= 0 ? "text-note" : "text-accent"}`}>
                  {change >= 0 ? "▲" : "▼"} {Math.abs(change)}% vs {monthName(lastKey, "short").split(" ")[0]}
                </span>
              )}
            </p>
          </div>
          <p className="text-[14px] text-ink/62 text-right">resets {resetOn} ↺</p>
        </div>

        {tops.length > 0 && (
          <ol className="mt-5 grid gap-2 sm:grid-cols-3">
            {tops.map(([artist, s], i) => (
              <li key={artist} className="rounded-xl border border-ink/20 px-3 py-2">
                <span className="text-[13px] text-ink/62">#{i + 1}</span>
                <span className="block truncate font-semibold">{artist}</span>
                <span className="tabular-nums text-xs text-ink/62">{dur(s)}</span>
              </li>
            ))}
          </ol>
        )}
        {!secs && <p className="text-[14px] text-ink/62 mt-4">Press play: every minute you listen counts here.</p>}
      </div>

      {months.length > 0 && (
        <>
          <h3 className="font-bold tracking-tight mb-3 mt-8 text-[20px]">Month by month</h3>
          <ol className="space-y-3">
            {months.map((k) => {
              const m = listening[k];
              const fav = topArtist(m);
              return (
                <li key={k} className="grid grid-cols-[5.5rem_1fr] items-center gap-3 md:grid-cols-[7rem_1fr]">
                  <span className="font-semibold text-[14px]">
                    {monthName(k, "short")}
                    {k === thisKey && <span className="block text-[11px] text-accent">so far</span>}
                  </span>
                  <div className="min-w-0">
                    <div className="h-5 overflow-hidden rounded-full border border-[var(--line)]">
                      <div className={`h-full rounded-full ${k === thisKey ? "bg-accent" : "bg-ink"}`} style={{ width: `${Math.max(3, (m.seconds / peak) * 100)}%` }} />
                    </div>
                    <p className="mt-1 truncate tabular-nums text-xs text-ink/60">
                      {dur(m.seconds)}
                      {fav && ` · top: ${fav[0]}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
