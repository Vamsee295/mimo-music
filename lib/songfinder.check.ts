// Run: npx tsx lib/songfinder.check.ts — the real server function (supabase/functions/youtube) against a fake database and a fake Google.
import assert from "node:assert";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { userFrom } from "./account";

const DAY = 864e5;
const cache = new Map<string, { key: string; results: unknown[]; at: string }>();
const used = new Map<string, number>();
let searches = 0;
let lookups = 0;
let googleSays = "";
const db = {
  auth: { getUser: async (t: string) => ({ data: { user: t.startsWith("user-") ? { id: t, app_metadata: { providers: [t === "user-mail" ? "email" : "google"] } } : null } }) },
  rpc: async (_: string, a: { uid: string; what: string; most: number }) => {
    const k = a.uid + a.what;
    if ((used.get(k) ?? 0) >= a.most) return { data: false };
    used.set(k, (used.get(k) ?? 0) + 1);
    return { data: true };
  },
  from: () => ({
    select: () => ({ eq: (_: string, key: string) => ({ maybeSingle: async () => ({ data: cache.get(key) ?? null }) }) }),
    upsert: async (r: { key: string; results: unknown[]; at: string }) => void cache.set(r.key, r),
    delete: () => ({ lt: async (_: string, at: string) => cache.forEach((r, k) => r.at < at && cache.delete(k)) }),
  }),
};
let handler!: (r: Request) => Promise<Response>;
Object.assign(globalThis, {
  __db: db,
  Deno: { env: { get: (k: string) => k }, serve: (h: typeof handler) => (handler = h) },
  fetch: async (url: string, o?: { headers?: Record<string, string> }) => {
    assert.equal(o?.headers?.Referer, "https://mimo-music.vercel.app/", "names the site the key is limited to");
    if (googleSays) return new Response(JSON.stringify({ error: { errors: [{ reason: googleSays }] } }), { status: 403 });
    if (url.includes("/search?")) {
      searches++;
      return Response.json({ items: url.includes("nothing") ? [] : [{ id: { videoId: "abcdefghijk" } }] });
    }
    lookups++;
    return Response.json({ items: [{ id: "abcdefghijk", snippet: { title: "Hukum" }, contentDetails: { duration: "PT3M27S" } }] });
  },
});

(async () => {
  const dir = mkdtempSync(join(tmpdir(), "mimo-"));
  const src = (f: string) => readFileSync(join("supabase/functions/youtube", f), "utf8");
  writeFileSync(join(dir, "google.ts"), src("google.ts"));
  writeFileSync(join(dir, "index.ts"), src("index.ts").replace(/import \{ createClient \}.*\n/, "const createClient = (..._: unknown[]) => (globalThis as any).__db;\n"));
  await import("file://" + join(dir, "index.ts").replace(/\\/g, "/"));
  rmSync(dir, { recursive: true });
  const ask = async (who: string, body: unknown) => (await handler(new Request("http://x", { method: "POST", headers: { Authorization: `Bearer ${who}` }, body: JSON.stringify(body) }))).json();
  const song = { op: "search", q: "Hukum Anirudh", any: false, max: 8 };

  assert.deepEqual(await ask("the-public-key", song), { error: "signin" }, "the app's public key alone gets nothing");
  assert.deepEqual(await ask("user-mail", song), { error: "signin" }, "nor does an account made without Google");
  assert.equal((await ask("user-a", song)).results[0].seconds, 207);
  assert.equal((await ask("user-b", { ...song, q: " hukum  ANIRUDH " })).results[0].id, "abcdefghijk");
  assert.equal(searches, 1, "the second person's search is free");
  assert.equal(used.get("user-bsearch"), undefined, "and isn't counted against them");

  // 25 days on: looked at again without a search. 31 days on: gone, so searched again
  const row = [...cache.values()][0];
  row.at = new Date(Date.now() - 25 * DAY).toISOString();
  await ask("user-b", song);
  assert.deepEqual([searches, lookups], [1, 2]);
  assert.ok(Date.now() - Date.parse([...cache.values()][0].at) < 5000);
  [...cache.values()][0].at = new Date(Date.now() - 31 * DAY).toISOString();
  await ask("user-b", song);
  assert.equal(searches, 2);

  // one person can't use everything up
  for (let i = 0; i < 25; i++) await ask("user-c", { ...song, q: `song ${i}` });
  assert.deepEqual(await ask("user-c", { ...song, q: "one more" }), { error: "limit" });
  assert.ok((await ask("user-c", song)).results, "songs others found still work");
  assert.ok((await ask("user-d", { ...song, q: "one more" })).results);

  // only what Mimo asks for gets through to Google
  for (const bad of [{ op: "search", q: "", max: 8 }, { ...song, max: 50 }, { op: "details", ids: ["x&key=1"] }, { op: "popular", region: "IN&x" }, { op: "videos" }, null])
    assert.deepEqual(await ask("user-d", bad), { error: "bad" });

  googleSays = "quotaExceeded";
  assert.deepEqual(await ask("user-d", { ...song, q: "new" }), { error: "quota" });
  assert.equal(cache.has("s|8|0|new"), false, "a refusal is never kept as an answer");

  const u = (avatar_url: string) => userFrom({ user: { id: "1", email: "a@b.c", user_metadata: { full_name: "A B", avatar_url } } } as never)!;
  assert.equal(u("https://x/y.jpg").photo, "https://x/y.jpg");
  assert.equal(u("javascript:alert(1)").photo, "");
  console.log("songfinder ok");
})();
