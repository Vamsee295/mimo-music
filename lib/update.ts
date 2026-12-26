// Updates from inside the Android app. Every release on GitHub carries Mimo.apk and latest.json (scripts/release.mjs);
// Mimo reads that file when it's opened, offers a newer version, and UpdatePlugin.java downloads and installs it.
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { create } from "zustand";
import { onAppState, isBackground } from "./appState";
import { isNative } from "./native";

export const VERSION = process.env.NEXT_PUBLIC_VERSION ?? "0.0.0";

export type Release = { version: string; notes: string[]; sha256: string; size: number };

const Update = registerPlugin<{
  latest(): Promise<{ json: string }>;
  install(o: { version: string; sha256: string; size?: number }): Promise<void>;
  addListener(event: "progress", fn: (o: { done: number }) => void): Promise<PluginListenerHandle>;
  addListener(event: "open", fn: () => void): Promise<PluginListenerHandle>; // came from the notification
  addListener(event: "failed", fn: (o: { cancelled: boolean; status?: number; message?: string }) => void): Promise<PluginListenerHandle>;
}>("Update");

/** Pure (tested in update.check.ts): is version `a` newer than `b`? */
export function isNewer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** Pure (tested): latest.json → the release, or null when it isn't one Mimo can use. */
export function readRelease(json: string): Release | null {
  try {
    const r = JSON.parse(json);
    if (!/^\d{1,3}\.\d{1,2}\.\d{1,2}$/.test(r.version) || !/^[0-9a-f]{64}$/.test(r.sha256)) return null;
    const notes = (Array.isArray(r.notes) ? r.notes : []).filter((n: unknown): n is string => typeof n === "string" && !!n).slice(0, 8);
    return { version: r.version, sha256: r.sha256, size: Number(r.size) || 0, notes: notes.map((n: string) => n.slice(0, 160)) };
  } catch {
    return null;
  }
}

type State = { release: Release | null; open: boolean; step: "ready" | "downloading" | "installing"; done: number; problem: string };
export const useUpdate = create<State>(() => ({ release: null, open: false, step: "ready", done: 0, problem: "" }));

/** Ask GitHub for a newer version. false = couldn't ask. */
export async function checkForUpdate(): Promise<boolean> {
  if (!isNative()) return true;
  try {
    const r = readRelease((await Update.latest()).json);
    if (useUpdate.getState().step === "ready") useUpdate.setState({ release: r && isNewer(r.version, VERSION) ? r : null });
    return true;
  } catch {
    return false;
  }
}

// "Later" is remembered for this version: the popup comes back by itself after three days, and until then the button
// beside the profile picture (UpdateButton) opens it
const LATER = "mimo-update-later";
export function later() {
  localStorage.setItem(LATER, JSON.stringify({ v: useUpdate.getState().release?.version, at: Date.now() }));
  useUpdate.setState({ open: false });
}
const waiting = (v: string) => {
  try {
    const l = JSON.parse(localStorage.getItem(LATER) ?? "{}");
    return l.v === v && Date.now() - l.at < 3 * 86400_000;
  } catch {
    return false;
  }
};

/** Once, when Mimo starts: look for updates now and whenever it's opened again after six hours. */
export function watchUpdates() {
  if (!isNative()) return;
  void Update.addListener("progress", ({ done }) => useUpdate.setState({ done }));
  void Update.addListener("failed", ({ cancelled, status, message }) => {
    const conflict = status === 5 || /INCOMPATIBLE|signatures/i.test(message ?? "");
    const problem = cancelled
      ? ""
      : conflict
        ? "This update was signed with a different key. Uninstall Mimo and install the latest APK from GitHub."
        : "Android couldn't install it. Check free space and allow Mimo to install apps, then try again.";
    useUpdate.setState({ step: "ready", problem });
  });
  void Update.addListener("open", async () => {
    await checkForUpdate();
    if (useUpdate.getState().release) useUpdate.setState({ open: true });
  });
  let last = 0;
  const look = async () => {
    if (isBackground() || Date.now() - last < 6 * 3600_000) return;
    last = Date.now();
    if (!(await checkForUpdate())) return void (last = 0); // offline: try again the next time Mimo is opened
    const { release } = useUpdate.getState();
    // never on top of something you're in the middle of: Settings → About has it too
    if (release && !waiting(release.version) && !document.querySelector("dialog[open]")) useUpdate.setState({ open: true });
  };
  setTimeout(look, 6000); // after the launch screen, when Home has loaded
  onAppState(() => void look());
}

export async function installUpdate() {
  const { release, step } = useUpdate.getState();
  if (!release || step === "downloading") return;
  useUpdate.setState({ step: "downloading", done: 0, problem: "" });
  try {
    await Update.install({ version: release.version, sha256: release.sha256, size: release.size });
    // Android has it now: it asks, installs and closes Mimo. The button works again in case that was closed
    if (useUpdate.getState().step === "downloading") useUpdate.setState({ step: "installing" });
  } catch (e) {
    const msg = (e as Error).message || "";
    const problem =
      msg === "permission"
        ? "Allow 'Install unknown apps' for Mimo in Settings, then come back and tap Update."
        : msg === "damaged"
          ? "The download wasn't right, so it wasn't installed. Try again."
          : "The download stopped. Check your connection and try again.";
    useUpdate.setState({ step: "ready", problem });
  }
}
