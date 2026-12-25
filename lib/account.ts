// "Continue with Google": who you are, so Mimo's server can find full songs for you (no YouTube key of your own).
// Asks Google for your name, email and photo only. Android shows its own account picker (GoogleSignInPlugin.java: Google
// refuses its login page inside an app's web view); the website goes to Google and comes back.
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { googleSignIn, googleSignOut, isNative } from "./native";

export type User = { id: string; name: string; email: string; photo: string };

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const CLIENT_ID = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim(); // public: the "Web application" OAuth client
/** False until the Google sign-in is set up (docs/GOOGLE-SIGN-IN.md): then Mimo works with your own key, as before. */
export const canSignIn = !!(URL_ && KEY && CLIENT_ID);

// `user` is remembered here too, so a song started right after opening Mimo doesn't wait for the session to load
export const useAccount = create<{ user: User | null; busy: boolean }>()(
  persist((): { user: User | null; busy: boolean } => ({ user: null, busy: false }), { name: "mimo-account", skipHydration: true, partialize: (s) => ({ user: s.user }) }),
);

// Its own client: the party's (lib/party.ts) stays signed out, so a login that expires can't drop you from a party.
let client: SupabaseClient | null = null;
const auth = () => (client ??= createClient(URL_, KEY, { auth: { storageKey: "mimo-auth", flowType: "pkce", detectSessionInUrl: !isNative() } }));

/** The signed-in person's own rows in the database (lib/cloud.ts). */
export const accountDb = auth;

/** https only: the photo ends up in an <img>. */
export const userFrom = (s: Pick<Session, "user"> | null): User | null => {
  if (!s) return null;
  const m = s.user.user_metadata ?? {};
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const photo = text(m.avatar_url) || text(m.picture);
  return { id: s.user.id, name: text(m.full_name) || text(m.name), email: s.user.email ?? "", photo: photo.startsWith("https://") ? photo : "" };
};

/** Once, when Mimo opens: keeps `user` in step with the session (restored, renewed, ended). */
export function watchAccount() {
  if (!canSignIn) return useAccount.setState({ user: null });
  auth().auth.onAuthStateChange((event, session) => {
    if (session) useAccount.setState({ user: userFrom(session) });
    // no session at the start can also mean it needed renewing while offline: the login is still saved, so you're still in
    else if (event === "SIGNED_OUT" || !localStorage.getItem("mimo-auth")) useAccount.setState({ user: null });
  });
}

const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** true = signed in · false = you closed the picker (or the website is leaving for Google). Throws a readable error. */
export async function signIn(): Promise<boolean> {
  useAccount.setState({ busy: true });
  try {
    if (!isNative()) {
      const { error } = await auth().auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: "select_account" } } });
      if (error) throw error;
      return false;
    }
    // Google signs the hashed nonce into its token; Supabase checks it against the plain one, so a token can't be replayed
    const nonce = crypto.randomUUID() + crypto.randomUUID();
    const token = await googleSignIn(CLIENT_ID, await sha256(nonce));
    if (!token) return false;
    const { error } = await auth().auth.signInWithIdToken({ provider: "google", token, nonce });
    if (error) throw error;
    return true;
  } catch (e) {
    console.error("sign in", e);
    throw new Error(navigator.onLine ? "Couldn't sign in with Google. Please try again." : "No connection. Try again when you're online.");
  } finally {
    useAccount.setState({ busy: false });
  }
}

export async function signOut() {
  await auth().auth.signOut({ scope: "local" }).catch(() => {}); // offline: signed out here all the same
  useAccount.setState({ user: null });
  void googleSignOut(); // the next sign-in asks which account again
}

/** Ask Mimo's server (supabase/functions/youtube). */
export async function askServer<T>(body: object): Promise<{ results?: T; error?: string }> {
  const { data, error } = await auth().functions.invoke("youtube", { body });
  if (!error) return data;
  if ((error as { context?: Response }).context?.status === 401) return { error: "signin" };
  throw new Error("Couldn't reach Mimo's server");
}
