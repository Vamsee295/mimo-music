export type ReleaseInfo = {
  version: string;
  tag: string;
  name: string;
  publishedAt: string;
  apkUrl: string;
  apkName: string;
  sizeBytes: number;
  notes: string[];
  releaseUrl: string;
  source: "github" | "fallback";
};

export const REPO_OWNER = process.env.NEXT_PUBLIC_GITHUB_OWNER || "Vamsee295";
export const REPO_NAME = process.env.NEXT_PUBLIC_GITHUB_REPO || "mimo-music";
export const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const FALLBACK_VERSION = "1.1.7";
export const FALLBACK_APK_URL = `${REPO_URL}/releases/download/v${FALLBACK_VERSION}/Mimo.apk`;
export const RELEASES_PAGE_URL = `${REPO_URL}/releases`;

const FALLBACK_NOTES = [
  "Fixed Library saved songs playback order and queue continuation",
  "Fixed Loop All so Autoplay no longer overrides Library/playlist looping",
  "Added Play and Shuffle controls to Library Songs view",
  "Added long-press menu on profile icon to add or remove profile photo",
];

function parseNotes(body: string): string[] {
  return body
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))
    .slice(0, 8);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "20.8 MB";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function formatDate(iso: string): string {
  if (!iso) return "Dec 26, 2026";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Dec 26, 2026";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

type GitHubAsset = {
  name?: string;
  size?: number;
  browser_download_url?: string;
};

type GitHubRelease = {
  tag_name?: string;
  name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  html_url?: string;
  assets?: GitHubAsset[];
};

export async function fetchLatestRelease(): Promise<ReleaseInfo> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=10`, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const list = (await res.json()) as GitHubRelease[];
    const stable = list.find((r) => !r.draft && !r.prerelease);
    if (!stable) throw new Error("No stable release found");
    const apk = (stable.assets ?? []).find((a) => (a.name ?? "").toLowerCase().endsWith(".apk"));
    const rawTag = stable.tag_name || "";
    const version = rawTag.replace(/^v/i, "") || FALLBACK_VERSION;
    const parsedNotes = parseNotes(stable.body || "");
    return {
      version,
      tag: rawTag || `v${version}`,
      name: stable.name || `Mimo ${version}`,
      publishedAt: stable.published_at || "2026-12-26T09:34:58Z",
      apkUrl: apk?.browser_download_url || FALLBACK_APK_URL,
      apkName: apk?.name || "Mimo.apk",
      sizeBytes: apk?.size || 21824002,
      notes: parsedNotes.length ? parsedNotes : FALLBACK_NOTES,
      releaseUrl: stable.html_url || `${REPO_URL}/releases/tag/v${FALLBACK_VERSION}`,
      source: "github",
    };
  } catch {
    return {
      version: FALLBACK_VERSION,
      tag: `v${FALLBACK_VERSION}`,
      name: `Mimo ${FALLBACK_VERSION}`,
      publishedAt: "2026-12-26T09:34:58Z",
      apkUrl: FALLBACK_APK_URL,
      apkName: "Mimo.apk",
      sizeBytes: 21824002,
      notes: FALLBACK_NOTES,
      releaseUrl: `${REPO_URL}/releases/tag/v${FALLBACK_VERSION}`,
      source: "fallback",
    };
  }
}
