"use client";
// Library → Import: paste a public Spotify or Apple Music playlist link, get it as a Mimo playlist (lib/importPlaylist.ts).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLibrary } from "@/lib/library";
import { importPlaylist, readLink } from "@/lib/importPlaylist";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

export function PlaylistImport({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const from = readLink(link)?.from;

  const run = async () => {
    setError(null);
    setBusy("Reading the playlist…");
    try {
      const { from, name, tracks, missed } = await importPlaylist(link, setBusy);
      if (!tracks.length) throw new Error("That playlist has no songs Mimo can play.");
      const id = useLibrary.getState().createPlaylist(name);
      useLibrary.setState((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? { ...p, tracks, desc: `Imported from ${from}` } : p)) }));
      const note = missed ? ` · ${missed} not available here` : from === "Spotify" && tracks.length >= 100 ? " · Spotify shares only the first 100" : "";
      toast(`Imported “${name}” · ${tracks.length} songs${note}`);
      onClose();
      router.push(`/playlist?id=${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't import that playlist.");
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/50 px-4" onClick={() => !busy && onClose()}>
      <div className="w-full max-w-md rounded-[26px] bg-card p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Import a playlist">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold tracking-tight">Import a playlist</h2>
            <p className="text-[14px] text-ink/62">From Spotify or Apple Music</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-ink/10">
            <Icon name="close" className="size-5" />
          </button>
        </div>
        <p className="mb-3 text-sm text-ink/70">Open the playlist there, tap ⋯ → Share → Copy link, and paste it here. It has to be public.</p>
        <input
          value={link}
          onChange={(e) => (setLink(e.target.value), setError(null))}
          onKeyDown={(e) => e.key === "Enter" && from && !busy && run()}
          placeholder="Paste the link"
          aria-label="Playlist link"
          inputMode="url"
          autoCapitalize="none"
          autoFocus
          className="mb-3 w-full rounded-xl border border-[var(--line)] bg-paper px-3 py-2.5 text-[16px] outline-none placeholder:text-ink/62 focus:border-accent"
        />
        <button onClick={run} disabled={!link.trim() || !!busy} className="w-full rounded-full bg-accent py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
          {busy ?? (from ? `Import from ${from}` : "Import")}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}
