"use client";
// "Update available": what's new, one button, and the download's progress (lib/update.ts does the work).
import { useEffect, useRef, useState } from "react";
import { checkForUpdate, installUpdate, later, useUpdate, VERSION } from "@/lib/update";
import { isNative } from "@/lib/native";
import { Icon } from "./Icon";
import { LogoMark } from "./Logo";

export function UpdatePopup() {
  const ref = useRef<HTMLDialogElement>(null);
  const { release, open, step, done, problem } = useUpdate();
  const show = open && !!release;
  useEffect(() => {
    if (!show || ref.current?.open) return;
    ref.current?.showModal();
    ref.current?.focus(); // not its button: Android draws an orange ring around that
  }, [show]);
  if (!show) return null;
  const busy = step === "downloading";
  return (
    <dialog ref={ref} tabIndex={-1} onClose={later} aria-labelledby="update-title" className="ask outline-none glass-thick m-auto w-[min(84vw,340px)] overflow-hidden rounded-[28px] p-0 text-ink backdrop:bg-black/50">
      <div className="px-5 pb-5 pt-6">
        <LogoMark className="mx-auto size-14" />
        <h2 id="update-title" className="mt-4 text-center text-[19px] font-semibold tracking-tight">Update available</h2>
        <p className="mt-1 text-center text-[14px] text-ink/65">
          Mimo {release.version}
          {release.size > 0 && ` · ${Math.round(release.size / 1e6)} MB`}
        </p>
        {release.notes.length > 0 && (
          <ul className="no-scrollbar mt-4 max-h-[32vh] list-disc space-y-1.5 overflow-y-auto pl-5 text-[15px] leading-snug">
            {release.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
        <button
          onClick={installUpdate}
          disabled={busy}
          className={`relative mt-5 h-[52px] w-full overflow-hidden rounded-full text-[16px] font-semibold ${
            busy ? "bg-[#223028] text-white" : "bg-ink text-paper active:opacity-90"
          }`}
        >
          {/* the button fills up as it downloads; dark track keeps white text legible even at 0% */}
          {busy && <span aria-hidden className="absolute inset-0 origin-left bg-[#30a852] transition-transform duration-200" style={{ transform: `scaleX(${Math.max(0, Math.min(1, done))})` }} />}
          <span className="relative tabular-nums" role="status">{busy ? `Downloading… ${Math.round(done * 100)}%` : step === "installing" ? "Install" : "Update"}</span>
        </button>
        <p role="alert" className={`mt-3 text-center text-[13px] leading-snug ${problem ? "text-danger" : "text-ink/65"}`}>
          {problem || (step === "installing" ? "If Android asks, allow Mimo to install apps, then tap Install again. Mimo closes when it's done; open it again from the notification." : "Your songs and sign-in stay. Music stops while it installs.")}
        </p>
        {(problem || step === "installing") && (
          <a
            href={`https://github.com/Vamsee295/mimo-music/releases/download/v${release.version}/Mimo.apk`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block text-center text-[13px] font-semibold text-ink underline underline-offset-2"
          >
            Download APK directly
          </a>
        )}
      </div>
      <button onClick={() => ref.current?.close()} className="h-[52px] w-full border-t border-[var(--line)] text-[16px] active:bg-ink/10">
        {busy ? "Hide" : "Later"}
      </button>
    </dialog>
  );
}

/** Beside your profile picture while a newer version waits, so "Later" never loses it. Also shows a download's progress. */
export function UpdateButton() {
  const { release, step, done } = useUpdate();
  if (!release) return null;
  const busy = step === "downloading";
  return (
    <button onClick={() => useUpdate.setState({ open: true })} aria-label={busy ? "Update downloading" : `Update available: Mimo ${release.version}`} className="tap grid size-10 shrink-0 place-items-center rounded-full bg-ink/10 active:bg-ink/20">
      <Icon name="download" className="size-[22px]" />
      <span aria-hidden className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#e0212f] px-1 text-[12px] font-bold tabular-nums leading-none text-white ring-2 ring-[var(--page)]">
        {busy ? `${Math.round(done * 100)}%` : 1}
      </span>
    </button>
  );
}

/** Settings → About: the version, and a button that looks for a newer one. */
export function VersionStatus() {
  const newer = useUpdate((s) => s.release);
  const [state, setState] = useState<"" | "busy" | "latest" | "offline">("");
  const look = async () => {
    if (newer) return useUpdate.setState({ open: true });
    setState("busy");
    const ok = await checkForUpdate();
    const found = !!useUpdate.getState().release;
    if (found) useUpdate.setState({ open: true });
    setState(!ok ? "offline" : found ? "" : "latest");
  };
  if (!isNative()) return <span className="text-sm text-ink/62">{VERSION}</span>;
  return (
    <button onClick={look} disabled={state === "busy"} className="tap h-9 shrink-0 whitespace-nowrap rounded-full bg-ink/10 px-4 text-[14px] font-semibold active:bg-ink/20">
      <span role="status">{newer ? "Update" : state === "busy" ? "Checking…" : state === "latest" ? "Up to date" : state === "offline" ? "Can't check now" : "Check for updates"}</span>
    </button>
  );
}
