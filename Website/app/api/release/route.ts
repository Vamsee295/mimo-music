import { NextResponse } from "next/server";
import { fetchLatestRelease } from "@/lib/release";

export const revalidate = 300;

export async function GET() {
  const release = await fetchLatestRelease();
  return NextResponse.json(release);
}
