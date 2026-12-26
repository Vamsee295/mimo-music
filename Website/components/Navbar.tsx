"use client";

import { useState } from "react";
import Link from "next/link";
import { LogoMark } from "./LogoMark";

const LINKS = [
  { href: "/#playground", label: "Playground" },
  { href: "/#features", label: "Capabilities" },
  { href: "/#download", label: "Download" },
  { href: "/#about", label: "About" },
];

export function Navbar({ apkUrl }: { apkUrl: string }) {
  const [open, setOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6">
      <nav
        aria-label="Primary"
        className="glass mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full px-4 sm:px-6"
      >
        <Link href="/" className="flex items-center gap-2.5 text-ink">
          <LogoMark live className="size-7 text-ink" />
          <span className="text-[17px] font-bold tracking-tight">Mimo</span>
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[14px] font-medium text-ink/70 transition-colors hover:text-ink"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <a
            href={apkUrl}
            className="hidden h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper transition-opacity hover:opacity-90 sm:inline-flex"
          >
            <span>Download APK</span>
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label="Toggle navigation menu"
            className="grid size-9 place-items-center rounded-full bg-white/10 text-ink md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2}>
              {open ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </nav>

      {open && (
        <div className="glass-thick mx-auto mt-2 max-w-6xl rounded-[24px] p-4 md:hidden">
          <div className="flex flex-col gap-1">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-ink/85 hover:bg-white/10"
              >
                {l.label}
              </Link>
            ))}
            <a
              href={apkUrl}
              onClick={() => setOpen(false)}
              className="mt-2 flex h-11 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-paper"
            >
              Download for Android
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
