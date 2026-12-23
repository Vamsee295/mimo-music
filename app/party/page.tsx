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
import { MAX_MEMBERS, cleanCode, control, decide, joinParty, leaveParty, partyReady, partyRules, removeMember, setRules, startParty, useParty } from "@/lib/party";
import { shareText } from "@/lib/native";
import { PartyAddSongs, PartyNowPlaying, PartyUpNext } from "@/components/PartyMusic";

const VIOLET: RGB = [124, 58, 214];

/** Sound rings around the party icon, with covers you played lately circling them. */
function PartyRings() {
  const history = useLibrary((s) => s.history);
  const arts = [...new Set(history.map((t) => t.art).filter(Boolean))].slice(0, 5);
  return (
    <div aria-hidden className="relative mx-auto grid aspect-square w-[min(74vw,300px)] place-items-center">
      {[0, 1.5, 3].map((s) => (
        <span key={s} className="party-ring absolute inset-0 rounded-full border-2 border-ink/50 bg-ink/[0.06]" style={{ animationDelay: `${s}s` }} />
      ))}
      <div className="party-orbit absolute inset-0">
        {arts.map((art, i) => {
          const a = (i / arts.length) * 2 * Math.PI - Math.PI / 2;
          return (
            <span key={art} className="absolute size-14 -translate-x-1/2 -translate-y-1/2" style={{ left: `${50 + 41 * Math.cos(a)}%`, top: `${50 + 41 * Math.sin(a)}%` }}>
              <img src={art.replace("600x600", "200x200")} alt="" className="cover size-full rounded-full object-cover shadow-[0_8px_24px_rgb(0_0_0/0.4)]" />
            </span>
          );
        })}
      </div>
      <span className="grid size-24 place-items-center rounded-full bg-ink text-paper shadow-[0_0_70px_color-mix(in_srgb,var(--ink)_35%,transparent)]">
        <Icon name="radio" className="size-12" />
      </span>
    </div>
  );
}

export default function PartyPage() {
  const p = useParty();
  const mine = usePlayer((s) => s.queue[s.index]);
  const [code, setCode] = useState("");
  const [tried, setTried] = useState<"start" | "join" | null>(null); // which button the error belongs to
  const [size, setSize] = useState(MAX_MEMBERS);
  const name = useLibrary((s) => s.name);
  const join = () => (setTried("join"), joinParty(code));
  const start = () => (setTried("start"), startParty(size));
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
        {p.status === "connecting" && tried === "start" && <p className="text-[14px] text-ink/50 mb-4">Connecting…</p>}
        {p.status === "connecting" && !tried && <p className="text-[14px] text-ink/50 mb-4">Rejoining your party {p.code}…</p>}
        {failed && tried !== "join" && <p className="mb-5 rounded-2xl bg-red-600 px-4 py-3 text-[15px] font-medium text-white">{p.error}</p>}

        <section className="mb-9 text-center">
          <PartyRings />
          <h2 className="mt-6 text-[28px] font-bold tracking-tight">Start a party</h2>
          <p className="mx-auto mt-2 max-w-sm text-[15px] leading-snug text-ink/75">Friends join with a code. Your songs play on their phones in sync, and they can send you requests to approve.</p>
          <label className="mt-6 flex h-[52px] items-center gap-3 rounded-full bg-ink/10 px-5 text-left text-[16px]">
            <span className="shrink-0 text-ink/65">Your name</span>
            <input value={name} onChange={(e) => useLibrary.getState().setName(e.target.value.slice(0, 40))} placeholder="Guest" className="min-w-0 flex-1 bg-transparent text-right font-semibold outline-none placeholder:text-ink/40" />
          </label>
          <div className="mt-3 flex h-[52px] items-center gap-3 rounded-full bg-ink/10 pl-5 pr-1.5 text-[16px]">
            <span className="flex-1 text-left text-ink/65">Room for</span>
            <button aria-label="Fewer people" disabled={size <= 2} onClick={() => setSize((n) => Math.max(2, n - 1))} className="grid size-10 place-items-center rounded-full bg-ink/10 text-[20px] disabled:opacity-35">−</button>
            <span role="status" className="w-20 text-center font-semibold tabular-nums">{size} people</span>
            <button aria-label="More people" disabled={size >= MAX_MEMBERS} onClick={() => setSize((n) => Math.min(MAX_MEMBERS, n + 1))} className="grid size-10 place-items-center rounded-full bg-ink/10 text-[20px] disabled:opacity-35">+</button>
          </div>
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
          <p className="mt-3 text-center text-[13px] text-ink/60">You don&apos;t need a YouTube key to join: you hear the host&apos;s songs.</p>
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

      {p.hostAway && (
        <p role="status" className="mb-6 flex items-center gap-2 rounded-2xl bg-card px-4 py-3 text-[14px]">
          <span className="size-2 animate-pulse rounded-full bg-accent" />
          Host reconnecting… the party carries on when they&apos;re back.
        </p>
      )}

      <PartyNowPlaying host={host} />

      {!host && rules.open && now && (
        <div className="-mt-3 mb-8 flex items-center justify-center gap-8">
          <button onClick={() => control("prev")} aria-label="Previous song for everyone" className="grid size-12 place-items-center"><Icon name="prev" className="size-8" /></button>
          <button onClick={() => control("toggle")} aria-label="Play or pause for everyone" className="grid size-16 place-items-center rounded-full bg-ink text-paper"><Icon name={p.host?.playing ? "pause" : "play"} className="size-8" /></button>
          <button onClick={() => control("next")} aria-label="Next song for everyone" className="grid size-12 place-items-center"><Icon name="next" className="size-8" /></button>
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
                    <span className="block truncate text-xs text-ink/50">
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
            <p className="text-[14px] text-ink/50 px-1">No requests yet. Friends send them from this page or any song&apos;s ⋯ menu.</p>
          )}
        </section>
      )}

      <PartyAddSongs host={host} />
      <PartyUpNext host={host} />

      {!host && (
        <section className="mb-6">
          <h2 className="mb-2.5 text-[20px] font-bold tracking-tight">Your requests</h2>
          {sent.length ? (
            <ul className="divide-y divide-ink/10 overflow-hidden rounded-[22px] bg-card">
              {sent.map(([id, r]) => (
                <li key={id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[15px]">{r.track.title}</span>
                  <span className={`font-semibold text-[13px] ${r.status === "approved" ? "text-note" : r.status === "declined" ? "text-ink/40" : "text-accent"}`}>
                    {r.status === "approved" ? "✓ Added" : r.status === "declined" ? "Declined" : "Waiting"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-ink/50 px-1">Search above and tap Request, or use ⋯ → Send to party on any song.</p>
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
          <p className="mt-3 px-1 text-[13px] text-ink/55">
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
                <time className="shrink-0 tabular-nums text-ink/50">{new Date(e.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
