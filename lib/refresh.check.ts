// Run: npx tsx lib/refresh.check.ts
import assert from "node:assert";
import { newDay, useStamp } from "./refresh";
import { searchSongs } from "./api";

let asked = 0;
globalThis.fetch = (async () => (asked++, new Response(JSON.stringify({ results: [] })))) as typeof fetch;
void (async () => {
  const { day, n } = useStamp.getState();
  await searchSongs("x");
  await searchSongs("x");
  assert.equal(asked, 1, "kept while the app runs");
  assert.equal(newDay(day), false, "same day: nothing happens");
  await searchSongs("x");
  assert.equal(asked, 1);
  assert.equal(newDay(day + 1), true);
  assert.equal(useStamp.getState().n, n + 1, "pages load again");
  await searchSongs("x");
  assert.equal(asked, 2, "and really ask Apple, not yesterday's memory");
  console.log("refresh ok");
})();
