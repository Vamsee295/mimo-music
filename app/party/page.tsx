"use client";
// Listen Together: start a party or join one with a code; inside, who's here and the song requests.
import { useState } from "react";
import { PageHeader } from "@/components/ui";
import { PageTint } from "@/components/PageTint";
import type { RGB } from "@/lib/artColor";
import { useLibrary } from "@/lib/library";
import { usePlayer } from "@/lib/store";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Swipe";
import { askConfirm } from "@/components/Ask";
import { MAX_MEMBERS, cleanCode, control, decide, guestTogglePlay, joinParty, leaveParty, partyReady, partyRules, removeMember, setRules, startParty, useParty } from "@/lib/party";
import { shareText } from "@/lib/native";
import { PartyAddSongs, PartyNowPlaying, PartyUpNext } from "@/components/PartyMusic";

const VIOLET: RGB = [124, 58, 214];

/** A radar looking for friends: while you're about to start a party, and in one until the first friend connects. */
function Radar() {
  return (
    <div aria-hidden className="radar relative mx-auto grid aspect-square w-[min(74vw,300px)] place-items-center overflow-hidden rounded-full border border-ink/30 bg-ink/[0.05]">
      <span className="absolute inset-[17%] rounded-full border border-ink/20" />
      <span className="absolute inset-[34%] rounded-full border border-ink/20" />
      <span className="absolute inset-x-0 top-1/2 h-px bg-ink/12" />
      <span className="absolute inset-y-0 left-1/2 w-px bg-ink/12" />
      <span className="radar-sweep absolute inset-0 rounded-full" />
      <span className="grid size-[74px] place-items-center rounded-full bg-ink text-paper shadow-[0_0_60px_color-mix(in_srgb,var(--ink)_35%,transparent)]">
        <Icon name="radio" className="size-9" />
      </span>
    </div>
  );
}

export default function PartyPage() {
  const p = useParty();
  const mine = usePlayer((s) => s.queue[s.index]);
  const myPlaying = usePlayer((s) => s.playing);
  const [code, setCode] = useState("");
  const [tried, setTried] = useState<"start" | "join" | null>(null); // which button the error belongs to
  const [size, setSize] = useState(MAX_MEMBERS);
  const [openControl, setOpenControl] = useState(true);
  const name = useLibrary((s) => s.name);
  const unlock = () => window.dispatchEvent(new Event("mimo:unlock-audio"));
  const join = () => (unlock(), setTried("join"), joinParty(code));
  const start = () => (unlock(), setTried("start"), startParty(size, openControl));
  const failed = (p.status === "error" || p.status === "ended") && !!p.error;
  const live = p.status === "live";

  if (!partyReady())
    return (
      <>
        <PageHeader title="Listen Together" />
        <p className="max-w-xl rounded-2xl bg-card p-5 text-ink/70">Listen Together isn&apos;t switched on in this build yet (it needs the party server&apos;s address).</p>
      </>
    );

  if (!live)
    return (
      <div className="mx-auto max-w-xl">
        <PageTint color={VIOLET} />
        <PageHeader title="Listen Together" />
        {p.status === "connecting" && tried === "start" && <p className="text-[14px] text-ink/62 mb-4">Connecting…</p>}
        {p.status === "connecting" && !tried && <p className="text-[14px] text-ink/62 mb-4">Rejoining your party {p.code}…</p>}
        {failed && tried !== "join" && <p className="mb-5 rounded-2xl bg-red-600 px-4 py-3 text-[15px] font-medium text-white">{p.error}</p>}

        <section className="mb-9 text-center">
          <Radar />
          <h2 className="mt-6 text-[28px] font-bold tracking-tight">Start a party</h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-snug text-ink/75">Friends join with a code. Your songs play on their phones in sync, and they can send you requests to approve.</p>
          <label className="mt-6 flex h-[52px] items-center gap-3 rounded-full bg-ink/10 px-5 text-left text-[16px]">
            <span className="shrink-0 text-ink/65">Your name</span>
            <input value={name} onChange={(e) => useLibrary.getState().setName(e.target.value.slice(0, 40))} placeholder="Guest" className="min-w-0 flex-1 bg-transparent text-right font-semibold outline-none placeholder:text-ink/62" />
          </label>
          <div className="mt-3 flex h-[52px] items-center gap-2 rounded-full bg-ink/10 pl-5 pr-1.5 text-[16px]">
            <span className="flex-1 whitespace-nowrap text-left text-ink/65">Room for</span>
            <button aria-label="Fewer people" disabled={size <= 2} onClick={() => setSize((n) => Math.max(2, n - 1))} className="grid size-10 place-items-center rounded-full bg-ink/10 text-[20px] disabled:opacity-35">−</button>
            <span role="status" className="w-20 text-center font-semibold tabular-nums">{size} people</span>
            <button aria-label="More people" disabled={size >= MAX_MEMBERS} onClick={() => setSize((n) => Math.min(MAX_MEMBERS, n + 1))} className="grid size-10 place-items-center rounded-full bg-ink/10 text-[20px] disabled:opacity-35">+</button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={openControl}
            onClick={() => setOpenControl((v) => !v)}
            className="mt-3 flex h-[52px] w-full items-center gap-3 rounded-full bg-ink/10 pl-5 pr-2 text-left text-[15px]"
          >
            <span className="flex-1 text-ink/75">Everyone can control</span>
            <span aria-hidden className={`flex h-8 w-[52px] shrink-0 rounded-full p-0.5 transition-colors ${openControl ? "justify-end bg-ink" : "bg-ink/20"}`}>
              <span className={`size-7 rounded-full ${openControl ? "bg-paper" : "bg-white"}`} />
            </span>
          </button>
          <button
            onClick={start}
            disabled={p.status === "connecting"}
            className="mt-3 h-[52px] w-full rounded-full bg-ink text-[17px] font-semibold text-paper disabled:opacity-50"
          >
            Start a party
          </button>
        </section>

        <section>
          <h2 className="mb-3 text-[20px] font-bold tracking-tight">Got a code?</h2>
          <input
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && code.length === 6 && join()}
            aria-invalid={failed && tried === "join"}
            placeholder="ABC234"
            aria-label="Party code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className={`h-16 w-full rounded-[22px] border bg-ink/10 px-4 text-center tabular-nums text-[26px] font-semibold tracking-[0.3em] placeholder:text-ink/30 outline-none ${failed && tried === "join" ? "border-red-600 text-red-600" : "border-transparent focus:border-ink/50"}`}
          />
          {/* right under the box you typed in, in red: a wrong code is obvious at a glance */}
          {failed && tried === "join" && (
            <p role="alert" ref={(el) => el?.scrollIntoView({ block: "center", behavior: "smooth" })} className="mt-2 flex items-start gap-2 text-[14px] font-semibold text-red-600">
              <Icon name="info" className="mt-0.5 size-4 shrink-0" />
              {p.error}
            </p>
          )}
          <button
            onClick={join}
            disabled={code.length !== 6 || p.status === "connecting"}
            className="mt-3 h-[52px] w-full rounded-full bg-ink/[0.16] text-[17px] font-semibold disabled:opacity-45"
          >
            {p.status === "connecting" && tried === "join" ? "Joining…" : "Join"}
          </button>
          <p className="mt-3 text-center text-[13px] text-ink/60">You don&apos;t need to sign in to join: you hear the host&apos;s songs.</p>
        </section>
      </div>
    );

  const host = p.role === "host";
  const rules = partyRules(p.members);
  const now = host ? mine : (p.host?.track ?? mine);
  const share = async () => {
    const text = `Join my Mimo party: open Mimo → Listen Together → code ${p.code}`;
    if (!(await shareText(text).catch(() => false))) {
      await navigator.clipboard?.writeText(p.code).catch(() => {});
      toast("Code copied");
    }
  };
  const sent = Object.entries(p.sent).reverse();

  return (
    <div className="mx-auto max-w-xl">
      {now ? <PageTint art={now.art} /> : <PageTint color={VIOLET} />}
      <PageHeader title={host ? "Your party" : "Party"} />

      <section className="mb-8 rounded-[28px] bg-ink/10 p-5">
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[14px] text-ink/65">Party code</p>
            <p className="select-text text-[40px] font-bold leading-none tracking-[0.08em]">{p.code}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span aria-hidden className="flex -space-x-2.5">
              {p.members.slice(0, 4).map((m) => (
                <span key={m.id} className="grid size-9 place-items-center rounded-full bg-ink text-[15px] font-bold text-paper ring-2 ring-[var(--card)]">{m.name[0]?.toUpperCase()}</span>
              ))}
            </span>
            <span className="text-[13px] text-ink/65">{p.members.length} of {rules.max} listening</span>
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <button onClick={share} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink text-[16px] font-semibold text-paper">
            <Icon name="share" className="size-5" /> Invite
          </button>
          <button onClick={() => leaveParty()} className="h-12 flex-1 rounded-full bg-ink/[0.13] text-[16px] font-semibold">
            {host ? "End party" : "Leave"}
          </button>
        </div>
      </section>

      {host && p.members.length < 2 && (
        <section className="mb-9 text-center">
          <Radar />
          <p role="status" className="mt-5 text-[20px] font-bold tracking-tight">Looking for friends…</p>
          <p className="mt-1 text-[15px] text-ink/65">Share the code. This stops when someone joins.</p>
        </section>
      )}

      {p.audioBlocked && !host && (
        <button
          onClick={() => window.dispatchEvent(new Event("mimo:retry-audio"))}
          className="mb-6 flex w-full items-center justify-center gap-2 rounded-[22px] bg-accent px-5 py-3.5 text-[15px] font-semibold text-paper shadow-sm active:scale-[0.99]"
        >
          <Icon name="play" className="size-5" />
          Tap to start audio in sync
        </button>
      )}

      {p.hostAway && (
        <p role="status" className="mb-6 flex items-center gap-2 rounded-2xl bg-card px-4 py-3 text-[14px]">
          <span className="size-2 animate-pulse rounded-full bg-accent" />
          Host reconnecting… the party carries on when they&apos;re back.
        </p>
      )}

      <p role="status" className="mb-5 flex items-center justify-center gap-2 text-[13px] font-medium text-ink/65">
        <span className={`size-2 rounded-full ${host ? (myPlaying && mine ? "bg-emerald-500" : "bg-ink/30") : p.clockSynced && p.host?.playing && !p.locallyPaused ? "bg-emerald-500" : "bg-ink/30"}`} />
        {host
          ? !mine
            ? "Pick a song to start playing together"
            : myPlaying
              ? "Live · Sharing playback"
              : "Paused · Tap play to resume for everyone"
          : p.locallyPaused
            ? "Paused on your phone"
            : !p.host?.track
              ? "Waiting for a song…"
              : !p.host.playing
                ? "Host paused"
                : p.clockSynced
                  ? `In sync · ${Math.round(p.rtt ?? 0)} ms round trip`
                  : "Measuring clock…"}
      </p>

      <PartyNowPlaying host={host} />

      {((!host && now) || (host && mine)) && (
        <div className="-mt-3 mb-8 flex items-center justify-center gap-8">
          {(host || rules.open) && (
            <button onClick={() => (host ? usePlayer.getState().prev() : control("prev"))} aria-label="Previous song for everyone" className="grid size-12 place-items-center">
              <Icon name="prev" className="size-8" />
            </button>
          )}
          <button
            onClick={() => guestTogglePlay()}
            aria-label={host ? (myPlaying ? "Pause for everyone" : "Play for everyone") : rules.open ? (p.host?.playing ? "Pause for everyone" : "Play for everyone") : p.locallyPaused ? "Rejoin live sync" : "Pause on my phone"}
            className="grid size-16 place-items-center rounded-full bg-ink text-paper"
          >
            <Icon name={(host ? myPlaying : !p.locallyPaused && !!p.host?.playing) ? "pause" : "play"} className="size-8" />
          </button>
          {(host || rules.open) && (
            <button onClick={() => (host ? usePlayer.getState().next() : control("next"))} aria-label="Next song for everyone" className="grid size-12 place-items-center">
              <Icon name="next" className="size-8" />
            </button>
          )}
        </div>
      )}

      {host && (
        <button role="switch" aria-checked={rules.open} onClick={() => setRules({ open: !rules.open })} className="mb-8 flex w-full items-center gap-4 rounded-[22px] bg-card px-5 py-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold">Everyone can control the music</span>
            <span className="block text-[13px] text-ink/60">{rules.open ? "Anyone can skip, pause and add songs without asking" : "Only you. Friends send requests for you to approve"}</span>
          </span>
          <span aria-hidden className={`flex h-8 w-[52px] shrink-0 rounded-full p-0.5 transition-colors ${rules.open ? "justify-end bg-ink" : "bg-ink/20"}`}><span className={`size-7 rounded-full ${rules.open ? "bg-paper" : "bg-white"}`} /></span>
        </button>
      )}

      {host && (!rules.open || p.requests.length > 0) && (
        <section className="mb-6">
          <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">Requests {p.requests.length ? `· ${p.requests.length}` : ""}</h2>
          {p.requests.length ? (
            <ul className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
              {p.requests.map((r) => (
                <li key={r.reqId} className="flex items-center gap-3 px-3 py-2.5">
                  <img src={r.track.art.replace("600x600", "100x100")} alt="" className="size-11 shrink-0 rounded-lg border border-[var(--line)] object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{r.track.title}</span>
                    <span className="block truncate text-xs text-ink/62">
                      {r.track.artist} · from {r.name}
                    </span>
                  </span>
                  <button onClick={() => decide(r.reqId, false)} aria-label="Decline" className="grid size-9 place-items-center rounded-full border border-[var(--line)] text-ink/60">
                    <Icon name="close" className="size-4" />
                  </button>
                  <button onClick={() => (decide(r.reqId, true), toast(`“${r.track.title}” added to Up Next`))} aria-label="Approve" className="grid size-9 place-items-center rounded-full bg-accent text-paper">
                    <Icon name="check" className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-ink/62 px-1">No requests yet. Friends send them from this page or any song&apos;s ⋯ menu.</p>
          )}
        </section>
      )}

      <PartyAddSongs host={host} />
      <PartyUpNext host={host} />

      {!host && (!rules.open || sent.length > 0) && (
        <section className="mb-6">
          <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">Your requests</h2>
          {sent.length ? (
            <ul className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
              {sent.map(([id, r]) => (
                <li key={id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{r.track.title}</span>
                  <span className={`font-semibold text-[13px] ${r.status === "approved" ? "text-note" : r.status === "declined" ? "text-ink/62" : "text-accent"}`}>
                    {r.status === "approved" ? "✓ Added" : r.status === "declined" ? "Declined" : "Waiting"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-ink/62 px-1">Search above and tap Request, or use ⋯ → Send to party on any song.</p>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">Listening</h2>
        <ul className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
          {p.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="grid size-9 place-items-center rounded-full border border-transparent bg-accent font-bold text-paper">{m.name[0]?.toUpperCase()}</span>
              <span className="flex-1 text-[15px]">{m.name}</span>
              {m.host && <span className="font-semibold rounded-md bg-ink px-2 py-0.5 text-[12px] text-paper">Host</span>}
              {host && !m.host && (
                <button onClick={async () => (await askConfirm(`Remove ${m.name} from the party?`, "Remove")) && removeMember(m)} aria-label={`Remove ${m.name}`} className="grid size-9 place-items-center rounded-full bg-ink/10 text-ink/70">
                  <Icon name="close" className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!host && (
          <p className="mt-3 px-1 text-[13px] text-ink/62">
            {rules.open ? "Everyone here can control the music." : "The host controls play, pause and skip. Your phone follows along."}
            {p.rtt !== null && ` In sync · ${Math.round(p.rtt)} ms round trip.`}
          </p>
        )}
      </section>

      {p.log.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">Recent activity</h2>
          <ul className="space-y-2.5 rounded-[22px] bg-card px-4 py-3.5 text-[14px]">
            {p.log.slice(0, 12).map((e, i) => (
              <li key={`${e.at}:${i}`} className="flex gap-3">
                <span className="min-w-0 flex-1">{e.text}</span>
                <time className="shrink-0 tabular-nums text-ink/62">{new Date(e.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
