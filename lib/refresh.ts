// Fresh lists: what pages have loaded is kept while Mimo runs, which can be days. On a new day, or when you pull Home
// down, it's dropped and every page on screen loads again (lib/useData follows `stamp`), showing the old list until then.
import { create } from "zustand";
import { forgetCatalogue } from "./api";
import { loadForYou } from "./forYou";
import { useLibrary } from "./library";
import { dayOf } from "./replay";
import { chartVideos } from "./videos";

export const useStamp = create<{ day: number; n: number }>(() => ({ day: dayOf(), n: 0 }));

/** Called when Mimo comes back on screen and when Home opens. */
export function newDay(today = dayOf()) {
  if (useStamp.getState().day === today) return false;
  forgetCatalogue();
  useStamp.setState((s) => ({ day: today, n: s.n + 1 }));
  return true;
}

let last = 0;
/** Home pulled down. Rejects when the new lists couldn't be fetched (the old ones stay). */
export async function refreshHome() {
  if (Date.now() - last < 30_000) return; // just done: Apple only allows so many requests a minute
  forgetCatalogue();
  await Promise.all([loadForYou(useLibrary.getState(), true), chartVideos(true).catch(() => [])]);
  last = Date.now();
  useStamp.setState((s) => ({ day: dayOf(), n: s.n + 1 }));
}
