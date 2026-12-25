"use client";
// The profile button, top right of a page on phones (the bottom bar keeps Home · New · Library · Search).
// Hidden on the account and settings pages themselves, and on desktop, where the sidebar has Account.
import Link from "next/link";
import { UpdateButton } from "./UpdatePopup";
import { usePath } from "@/lib/usePath";
import { useLibrary } from "@/lib/library";
import { Avatar } from "./Nav";

export function ProfileLink({ className = "" }: { className?: string }) {
  const name = useLibrary((s) => s.name);
  const path = usePath();
  if (["/account", "/settings", "/replay", "/history", "/privacy", "/terms"].some((p) => path.startsWith(p))) return null;
  return (
    <>
    <UpdateButton />
    <Link prefetch={false}
      href="/account"
      aria-label="Your account"
      className={`tap shrink-0 rounded-full md:hidden ${className}`}
    >
      <Avatar name={name} className="size-10" />
    </Link>
    </>
  );
}
