"use client";
import { usePathname } from "next/navigation";

/** The page's path without a trailing slash. The Android build's addresses end in one ("/new/"), the website's don't, so
 *  comparing usePathname() directly works on one and quietly fails on the other. */
export const usePath = () => usePathname().replace(/(.)\/$/, "$1");
