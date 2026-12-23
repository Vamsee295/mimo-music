"use client";
import { useEffect, useState } from "react";
import { useLibrary } from "./library";
import { useStamp } from "./refresh";

/** Fetch on key change. Country/explicit are part of the key so changing Settings refetches. A refresh (lib/refresh.ts)
 *  fetches again too, but what's on screen stays until the new data is there. */
export function useData<T>(key: string | null, fn: () => Promise<T>) {
  const { country, explicit } = useLibrary((s) => s.settings);
  const n = useStamp((s) => s.n);
  const base = key && `${key}|${country}|${explicit}`;
  const full = base && `${base}|${n}`;
  const [state, setState] = useState<{ key?: string; base?: string | null; data?: T; error?: boolean }>({});

  useEffect(() => {
    if (!full) return;
    let live = true;
    fn().then(
      (data) => live && setState({ key: full, base, data }),
      () => live && setState((s) => (s.base === base && s.data !== undefined ? { ...s, key: full } : { key: full, base, error: true })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  if (full && state.key !== full && state.base === base && state.data !== undefined) return { data: state.data, loading: false };
  return state.key === full ? { data: state.data, error: state.error, loading: false } : { loading: !!full };
}
