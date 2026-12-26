"use client";
// A picture you can change: tap the camera on its corner (or anywhere on it: `whole`), choose a photo from the
// gallery, then the part of it to show (CropPhoto).
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cropPhoto } from "./CropPhoto";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

export function PhotoPick({
  label,
  size,
  onPick,
  onRemove,
  hasPhoto = false,
  whole = false,
  className = "",
  children,
}: {
  label: string;
  size: number;
  onPick: (url: string) => void;
  onRemove?: () => void;
  hasPhoto?: boolean;
  whole?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await cropPhoto(file, size, whole); // `whole` pictures are round
      if (url) onPick(url);
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  };

  const openMenu = (e: MouseEvent) => {
    if (!onRemove) return;
    e.preventDefault();
    e.stopPropagation();
    navigator.vibrate?.(10);
    setMenu({
      x: Math.max(12, Math.min(e.clientX - 110, window.innerWidth - 232)),
      y: Math.max(12, Math.min(e.clientY + 8, window.innerHeight - 130)),
    });
  };

  const badge = "absolute bottom-0 right-0 grid size-11 place-items-center rounded-full bg-white text-black shadow-[0_4px_16px_rgb(0_0_0/0.35)]";
  const focus = "cursor-pointer transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink";
  const camera = <Icon name="camera" className="size-[22px]" />;
  return (
    <div
      onContextMenu={openMenu}
      className={`relative select-none [-webkit-touch-callout:none] ${whole ? "transition-transform duration-150 has-[label:active]:scale-95" : ""} ${className}`}
    >
      {children}
      <label className={`${whole ? "absolute inset-0 rounded-full" : `${badge} active:scale-90`} ${focus} ${busy ? "animate-pulse" : ""}`}>
        {whole ? <span className={badge}>{camera}</span> : camera}
        <span className="sr-only">{label}</span>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = ""; // choosing the same photo again still counts
          }}
        />
      </label>
      {menu &&
        onRemove &&
        createPortal(
          <>
            <button
              aria-label="Close menu"
              className="fade-in fixed inset-0 z-[80] cursor-default bg-black/30 md:bg-transparent"
              onClick={() => setMenu(null)}
              onContextMenu={(e) => (e.preventDefault(), setMenu(null))}
            />
            <div
              role="menu"
              style={{ left: menu.x, top: menu.y, transformOrigin: "top center" }}
              className="pop-in glass-thick fixed z-[81] w-[220px] overflow-hidden rounded-[24px] py-2 text-[15px]"
            >
              <button
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  inputRef.current?.click();
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ink/10 active:bg-ink/10"
              >
                <Icon name="camera" className="size-5 shrink-0" />
                Add new photo
              </button>
              <button
                role="menuitem"
                disabled={!hasPhoto}
                onClick={() => {
                  setMenu(null);
                  onRemove();
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-danger hover:bg-ink/10 active:bg-ink/10 disabled:pointer-events-none disabled:opacity-40"
              >
                <Icon name="trash" className="size-5 shrink-0" />
                Remove photo
              </button>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
