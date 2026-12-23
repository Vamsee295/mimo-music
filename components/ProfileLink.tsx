"use client";
// The profile button, top right of a page on phones (the bottom bar keeps Home · New · Library · Search).
// Hidden on the account and settings pages themselves, and on desktop, where the sidebar has Account.
import Link from "next/link";
import { usePath } from "@/lib/usePath";
import { useLibrary } from "@/lib/library";
import { Icon } from "./Icon";

export function ProfileLink({ className = "" }: { className?: string }) {
  const name = useLibrary((s) => s.name);
  const path = usePath();
  if (path.startsWith("/account") || path.startsWith("/settings") || path.startsWith("/replay") || path.startsWith("/history")) return null;
  return (
    <Link prefetch={false}
      href="/account"
      aria-label="Your account"
      className={`tap grid size-10 shrink-0 place-items-center rounded-full bg-card font-bold text-[17px] text-ink md:hidden ${className}`}
    >
      {name ? name[0].toUpperCase() : <Icon name="user" className="size-5" />}
    </Link>
  );
}
