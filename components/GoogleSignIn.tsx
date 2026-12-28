"use client";
// "Continue with Google": the button, the popup and Home's card (lib/account.ts does the signing in).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { create } from "zustand";
import { canSignIn, signIn, useAccount } from "@/lib/account";
import { useLibrary } from "@/lib/library";
import { LogoMark } from "./Logo";
import { toast } from "./Swipe";

const G = () => (
  <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

export function GoogleButton({ onDone, className = "" }: { onDone?: () => void; className?: string }) {
  const busy = useAccount((s) => s.busy);
  const authError = useAccount((s) => s.authError);
  const [problem, setProblem] = useState(""); // shown here: a toast would be hidden under the popup
  const go = async () => {
    setProblem("");
    useAccount.setState({ authError: "" });
    try {
      if (!(await signIn())) return;
      const { user } = useAccount.getState();
      const { name, setName } = useLibrary.getState();
      if (!name && user?.name) setName(user.name.split(" ")[0].slice(0, 40)); // a name you typed yourself stays
      toast("Signed in. Full songs are on");
      onDone?.();
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  const msg = problem || authError;
  return (
    <>
    <button
      onClick={go}
      disabled={busy}
      className={`tap flex h-[52px] items-center justify-center gap-3 whitespace-nowrap rounded-full border border-black/10 bg-white px-4 text-[16px] font-semibold text-[#1f1f1f] disabled:opacity-60 ${className}`}
    >
      <G />
      {busy ? "Signing in…" : "Continue with Google"}
    </button>
    <p role="status" className="text-center text-[13px] font-medium text-danger not-empty:mt-2">{msg}</p>
    </>
  );
}

const useAsk = create<{ open: boolean }>(() => ({ open: false }));
/** Ask to sign in, in a small popup: when you try something that needs it, never just for opening Mimo. */
export const askSignIn = () => useAsk.setState({ open: true });

/** The popup: a frosted card in the middle, its actions stacked under hairlines. <dialog>: Android's back button closes it. */
export function SignInPopup() {
  const ref = useRef<HTMLDialogElement>(null);
  const signedIn = useAccount((s) => !!s.user);
  const show = useAsk((s) => s.open) && !signedIn;
  useEffect(() => {
    if (show && !ref.current?.open) ref.current?.showModal();
  }, [show]);
  if (!show) return null;
  const close = () => useAsk.setState({ open: false });
  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      aria-labelledby="signin-title"
      className="ask glass-thick m-auto w-[min(82vw,320px)] overflow-hidden rounded-[28px] p-0 text-ink backdrop:bg-black/50"
    >
      <div className="px-5 pb-5 pt-6 text-center">
        <LogoMark className="mx-auto size-14" />
        <h2 id="signin-title" className="mt-4 text-[19px] font-semibold tracking-tight">
          Sign in to play full songs
        </h2>
        <p className="mb-5 mt-1.5 text-[14px] leading-snug text-ink/65">Use your Google account once. There&apos;s nothing else to set up.</p>
        <GoogleButton onDone={close} className="w-full" />
      </div>
      <button onClick={close} className="h-[52px] w-full border-t border-[var(--line)] text-[16px] active:bg-ink/10">
        Not now
      </button>
    </dialog>
  );
}

const nothing = () => () => {};

/** Home, while you can't play full songs: one card at the top, gone once you've signed in (or added your own key). */
export function SignInCard() {
  const ready = useSyncExternalStore(nothing, () => true, () => false); // not in the page's first HTML: it doesn't know you yet
  const signedIn = useAccount((s) => !!s.user);
  const ownKey = useLibrary((s) => !!s.settings.ytKey);
  if (!ready || !canSignIn || signedIn || ownKey || process.env.NEXT_PUBLIC_YT_KEY) return null;
  return (
    <section className="mb-8 rounded-[28px] bg-[#b9f2d8] bg-[radial-gradient(120%_160%_at_100%_0%,#86e6dc,transparent_60%),radial-gradient(110%_150%_at_0%_100%,#a9f4bf,transparent_60%)] p-5 text-[#06352f] md:max-w-2xl">
      <h2 className="text-[22px] font-bold tracking-tight">Sign in to Mimo</h2>
      <p className="mb-4 mt-0.5 text-[15px] text-[#0b4d45]">Every song plays in full.</p>
      <div className="w-fit">
        <GoogleButton className="h-12!" />
      </div>
    </section>
  );
}
