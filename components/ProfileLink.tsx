"use client";
// The profile button, top right of a page on phones (the bottom bar keeps Home · New · Library · Search).
// Hidden on the account and settings pages themselves, and on desktop, where the sidebar has Account.
// Long-pressing opens a quick menu to Add new photo or Remove the custom profile picture.
import Link from "next/link";
import { useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { UpdateButton } from "./UpdatePopup";
import { usePath } from "@/lib/usePath";
import { useLibrary } from "@/lib/library";
import { Avatar } from "./Nav";
import { cropPhoto } from "./CropPhoto";
import { Icon } from "./Icon";
import { toast } from "./Swipe";

export function ProfileLink({ className = "" }: { className?: string }) {
  const name = useLibrary((s) => s.name);
  const photo = useLibrary((s) => s.photo);
  const setPhoto = useLibrary((s) => s.setPhoto);
  const path = usePath();
  const [menu, setMenu] = useState<{ right: number; top: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const longPressed = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (["/account", "/settings", "/replay", "/history", "/privacy", "/terms"].some((p) => path.startsWith(p))) return null;

  const openMenu = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    e.stopPropagation();
    longPressed.current = true;
    setTimeout(() => (longPressed.current = false), 500);
    navigator.vibrate?.(10);
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({
      right: Math.max(12, window.innerWidth - r.right),
      top: r.bottom + 8,
    });
  };

  const pickFile = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await cropPhoto(file, 320, true);
      if (url) {
        setPhoto(url);
        toast("Profile picture changed");
      }
    } catch (err) {
      toast((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <>
      <UpdateButton />
      <Link
        prefetch={false}
        href="/account"
        aria-label="Your account"
        onContextMenu={openMenu}
        onClick={(e) => {
          if (longPressed.current || menu) e.preventDefault();
        }}
        className={`tap shrink-0 select-none rounded-full [-webkit-touch-callout:none] md:hidden ${busy ? "animate-pulse" : ""} ${className}`}
      >
        <Avatar name={name} className="size-10" />
      </Link>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          void pickFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {menu &&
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
              style={{ right: menu.right, top: menu.top, transformOrigin: "top right" }}
              className="pop-in glass-thick fixed z-[81] w-[220px] overflow-hidden rounded-[24px] py-2 text-[15px]"
            >
              <button
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  fileRef.current?.click();
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ink/10 active:bg-ink/10"
              >
                <Icon name="camera" className="size-5 shrink-0" />
                Add new photo
              </button>
              <button
                role="menuitem"
                disabled={!photo}
                onClick={() => {
                  setMenu(null);
                  setPhoto("");
                  toast("Profile picture removed");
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
    </>
  );
}
