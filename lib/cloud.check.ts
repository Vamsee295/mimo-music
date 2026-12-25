// Run: npx tsx lib/cloud.check.ts — the real lib/cloud.ts against a fake phone (localStorage) and a fake database.
import assert from "node:assert";
import type { Track } from "./store";

const mem = new Map<string, string>();
const localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
const listen = { addEventListener: () => {}, removeEventListener: () => {} };
type Row = { user_id: string; data: Record<string, unknown>; rev: number };
const rows = new Map<string, Row>();
let online = true;
let beforeSave: (() => void) | null = null;
Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "k", NEXT_PUBLIC_GOOGLE_CLIENT_ID: "id" });
Object.assign(globalThis, {
  localStorage,
  window: Object.assign(globalThis, listen),
  document: { ...listen, visibilityState: "visible", documentElement: { toggleAttribute() {}, dataset: {} } },
  fetch: async (u: string | URL, o: RequestInit = {}) => {
    if (!online) throw new TypeError("offline");
    const q = new URL(String(u)).searchParams;
    const eq = (k: string) => q.get(k)?.replace("eq.", "");
    const method = o.method ?? "GET";
    if (method === "GET") {
      const r = rows.get(eq("user_id")!);
      const one = new Headers(o.headers).get("accept")?.includes("pgrst.object");
      return Response.json(one ? structuredClone(r) : r ? [structuredClone(r)] : []);
    }
    beforeSave?.();
    beforeSave = null;
    const b = JSON.parse(String(o.body));
    if (method === "POST") {
      if (rows.has(b.user_id)) return Response.json([]);
      rows.set(b.user_id, b);
      return Response.json([{ rev: b.rev }]);
    }
    const r = rows.get(eq("user_id")!)!;
    if (String(r.rev) !== eq("rev")) return Response.json([]);
    Object.assign(r, b);
    return Response.json([{ rev: r.rev }]);
  },
});
const t = (id: string) => ({ id, title: id, artist: "A", artistId: "", album: "", albumId: "", art: "", src: "", duration: 200, explicit: false }) as Track;

(async () => {
  const { useAccount } = await import("./account");
  const { useLibrary } = await import("./library");
  const { usePlayer } = await import("./store");
  const { startCloud, sync, leave, useCloud } = await import("./cloud");
  const lib = () => useLibrary.getState();
  const liked = () => lib().liked.map((x) => x.id).join();
  const online_ = (u: string) => (rows.get(u)!.data.liked as Track[]).map((x) => x.id).join();
  const who = (id: string) => useAccount.setState({ user: { id, name: id, email: "", photo: "" } });
  await usePlayer.persist.rehydrate();
  await useLibrary.persist.rehydrate();
  startCloud();

  // used without an account first, then signed in: it all joins the account; the key stays on the phone
  lib().toggleLike(t("one"));
  lib().setSettings({ ytKey: "AIzaSECRET" });
  who("ana");
  await sync();
  assert.equal(online_("ana"), "one");
  assert.ok(!JSON.stringify([...rows.values()]).includes("AIzaSECRET"));
  assert.equal(useCloud.getState().status, "saved");

  // another phone of Ana's loved a song; this one did too, at the same moment
  const other = () => { const r = rows.get("ana")!; r.data = { ...r.data, liked: [t("tablet"), ...(r.data.liked as Track[])] }; r.rev++; };
  lib().toggleLike(t("two"));
  beforeSave = other; // it saves between our look and our save
  await sync();
  assert.equal(liked(), "tablet,two,one");
  assert.equal(online_("ana"), "tablet,two,one");
  const rev = rows.get("ana")!.rev;
  await sync();
  assert.equal(rows.get("ana")!.rev, rev, "nothing new: nothing saved");

  // no connection: keeps working, saved later
  online = false;
  lib().toggleLike(t("offline"));
  await sync();
  assert.equal(useCloud.getState().status, "waiting");
  assert.ok(liked().startsWith("offline"));

  // still offline, Ana signs out: the phone is empty, and nothing is lost
  usePlayer.setState({ queue: [t("q")], index: 0, playing: false });
  await leave();
  useAccount.setState({ user: null });
  assert.deepEqual([liked(), usePlayer.getState().queue.length, lib().settings.ytKey], ["", 0, ""]);
  online = true;

  // Ben uses the same phone: sees nothing of Ana's
  who("ben");
  await sync();
  assert.equal(liked(), "");
  lib().toggleLike(t("bens"));
  await sync();
  assert.deepEqual([online_("ben"), online_("ana")], ["bens", "tablet,two,one"]);

  // straight to Ana without signing out: hers are back, with what she did offline, her queue and her key
  who("ana");
  await sync();
  assert.equal(liked(), "offline,tablet,two,one");
  assert.equal(online_("ana"), "offline,tablet,two,one");
  assert.deepEqual([usePlayer.getState().queue.length, lib().settings.ytKey], [1, "AIzaSECRET"]);
  assert.equal(online_("ben"), "bens");

  // a new phone: signing in brings everything
  for (const k of [...mem.keys()]) if (/^mimo-(sync|account)/.test(k)) mem.delete(k);
  useAccount.setState({ user: null });
  useLibrary.setState(useLibrary.getInitialState());
  usePlayer.setState({ queue: [], index: -1 });
  who("ana");
  await sync();
  assert.deepEqual([liked(), usePlayer.getState().queue.length], ["offline,tablet,two,one", 1]);
  console.log("cloud ok");
  process.exit(0);
})();
