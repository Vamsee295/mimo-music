// Prepares an update for everyone who has Mimo.
//   1. raise "version" in package.json (1.1.0 → 1.1.1)
//   2. npm run release -- "What's new" "Something else"
//   3. it prints one command: running that publishes the update, and phones offer it the next time Mimo is opened
// Writes release/Mimo.apk + release/latest.json (read by lib/update.ts), and Mimo.apk for sharing by hand.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const notes = process.argv.slice(2);
if (!notes.length) throw new Error('Say what\'s new: npm run release -- "First change" "Second change"');
if (!/^\d{1,3}\.\d{1,2}\.\d{1,2}$/.test(version)) throw new Error(`"${version}" in package.json has to look like 1.2.3`);
if (process.env.MIMO_UPDATES) throw new Error("MIMO_UPDATES is set: that's for test builds, not for sharing");

execSync("node scripts/build-app.mjs --apk", { stdio: "inherit" });

// the APK is about to be public: stop if a private key got into it
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
for (const f of files("android/app/src/main/assets/public")) if (/\.(js|html|txt|json)$/.test(f) && /AIza[\w-]{35}|GOCSPX-[\w-]{20}|sb_secret_[\w-]{8}/.test(readFileSync(f, "utf8"))) throw new Error(`Stopped: there's a private key in ${f}`);

mkdirSync("release", { recursive: true });
copyFileSync("android/app/build/outputs/apk/release/app-release.apk", "release/Mimo.apk");
copyFileSync("release/Mimo.apk", "Mimo.apk");
const apk = readFileSync("release/Mimo.apk");
writeFileSync("release/latest.json", JSON.stringify({ version, notes, sha256: createHash("sha256").update(apk).digest("hex"), size: apk.length }, null, 2));
writeFileSync("release/notes.md", notes.map((n) => `- ${n}`).join("\n") + "\n");
console.log(`\nMimo ${version} is ready in release/. Nothing is published yet. To send it to everyone:\n\n  gh release create v${version} release/Mimo.apk release/latest.json --title "Mimo ${version}" --notes-file release/notes.md --latest\n`);
