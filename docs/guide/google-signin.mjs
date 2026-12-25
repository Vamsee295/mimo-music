// Renders docs/Mimo-Google-Sign-In.pdf with headless Chrome. Run: npx tsx docs/guide/google-signin.mjs
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FRAME, WAVES } from "../../lib/logo.ts";

const logo = `<svg width="34" height="34" viewBox="0 0 512 512"><path d="${FRAME}" fill-rule="evenodd"/>${WAVES.map((d) => `<path d="${d}"/>`).join("")}</svg>`;
const go = (url, label = url.replace("https://", "")) => `<p class="go"><a href="${url}">${label}</a></p>`;
const copy = (label, v) => `<div class="copy"><span>${label}</span><code>${v}</code></div>`;
const step = (n, title, body) => `<section class="step"><div class="n">${n}</div><div><h3>${title}</h3>${body}</div></section>`;
const page = (n, body) => `<div class="page"><header>${logo}<b>Mimo</b></header>${body}<footer><span>Turning on Continue with Google</span><span>${n} of 3</span></footer></div>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mimo: turning on Continue with Google</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:11pt/1.5 "Segoe UI",system-ui,sans-serif;color:#15161a}
.page{width:210mm;height:297mm;padding:15mm 18mm;position:relative;overflow:hidden;break-after:page}.page:last-child{break-after:auto}
header{display:flex;align-items:center;gap:3mm;font-size:14pt;margin-bottom:5mm}
footer{position:absolute;left:18mm;right:18mm;bottom:10mm;display:flex;justify-content:space-between;font-size:9pt;color:#5d6069}
h1{font-size:31pt;line-height:1.1;letter-spacing:-.02em;margin-bottom:4mm}h2{font-size:20pt;letter-spacing:-.01em;margin-bottom:1.5mm}h3{font-size:13pt;margin-bottom:1mm}
.lede{color:#4a4d55;margin-bottom:6mm;max-width:155mm}
.step{display:grid;grid-template-columns:11mm 1fr;padding:4.2mm 0;border-top:1px solid #dfe1e6}.n{font-size:15pt;font-weight:700;color:#b3143a}
ol,ul{padding-left:5mm}li{margin:.8mm 0}
.go{margin:1mm 0 1.5mm}.go a{color:#0b57d0;font-weight:600}
.copy{display:grid;grid-template-columns:32mm 1fr;gap:3mm;background:#f1f2f5;border-radius:2.5mm;padding:2.2mm 3.5mm;margin:1.8mm 0;font-size:10pt}
.copy span{color:#4a4d55}code{font:9.2pt/1.6 Consolas,monospace;word-break:break-all}
.warn{background:#fdecef;border-radius:3mm;padding:3.5mm 4.5mm;margin:5mm 0}
table{width:100%;border-collapse:collapse;font-size:10.4pt}td{padding:2.6mm 2mm;border-top:1px solid #dfe1e6;vertical-align:top}td:first-child{width:40%;font-weight:600}
</style></head><body>
${page(1, `<h1>Turning on Continue with Google</h1>
<p class="lede">You do this once, in about 10 minutes. After that, friends tap one button in Mimo and never see any of these steps.</p>
<h2>Part 1: Google Cloud</h2><p class="lede">Use the Google Cloud project that already has your YouTube key. Check its name at the top of the page.</p>
${step(1, "Set up the sign-in page", `${go("https://console.cloud.google.com/auth/overview")}<ol><li>Press <b>Get started</b>.</li><li>App name: <b>Mimo</b>. Support email: your own.</li><li>Audience: <b>External</b>.</li><li>Contact: your own email. Read and accept Google's policy, then press <b>Create</b>.</li></ol>`)}
${step(2, "Publish it", `${go("https://console.cloud.google.com/auth/audience")}<p>Press <b>Publish app</b>, then <b>Confirm</b>. While it says "Testing", only people you list by hand can sign in. Mimo asks only for name, email and photo.</p>`)}
${step(3, "Create the Web client", `${go("https://console.cloud.google.com/auth/clients")}<ol><li>Press <b>Create client</b> and choose <b>Web application</b>. Name: <b>Mimo server</b>.</li><li>Under <b>Authorised redirect URIs</b>, press <b>Add URI</b> and paste:</li></ol>${copy("Redirect URI", "https://loybhvnzyssfbtnjzblj.supabase.co/auth/v1/callback")}<ol start="3"><li>Press <b>Create</b>. Copy the <b>Client ID</b> and <b>Client secret</b> now: Google may not show the secret again.</li></ol>`)}`)}
${page(2, `${step(4, "Create the Android client", `<p>On the same Clients page, press <b>Create client</b> again and choose <b>Android</b>. Name: <b>Mimo Android</b>.</p>${copy("Package name", "com.mimo.music")}${copy("SHA-1 fingerprint", "0B:78:FC:67:8B:0A:D5:4F:AC:AC:74:14:16:FF:56:BD:69:D7:81:A6")}<p>Press <b>Create</b>. There is nothing to copy from this one.</p>`)}
${step(5, "Let the server use your YouTube key", `${go("https://console.cloud.google.com/apis/credentials")}<p>Open your YouTube API key. Set <b>Application restrictions</b> to <b>None</b>, or to <b>Websites</b> with <b>https://mimo-music.vercel.app/*</b> on the list. Under <b>API restrictions</b>, choose only <b>YouTube Data API v3</b>. Press <b>Save</b>.</p>`)}
<h2 style="margin-top:2mm">Part 2: Supabase</h2><p class="lede" style="margin-bottom:3mm">Both pages open in your Mimo-Music project.</p>
${step(6, "Turn on Google", `${go("https://supabase.com/dashboard/project/loybhvnzyssfbtnjzblj/auth/providers", "Supabase: Sign In / Providers")}<ol><li>Open <b>Google</b> and switch it on.</li><li>Paste the <b>Web</b> client's ID and secret, not the Android one.</li><li>Press <b>Save</b>.</li></ol>`)}
${step(7, "Add your YouTube key", `${go("https://supabase.com/dashboard/project/loybhvnzyssfbtnjzblj/functions/secrets", "Supabase: Edge Function secrets")}${copy("Name", "YOUTUBE_API_KEY")}${copy("Value", "your YouTube key (starts with AIza)")}<p>Press <b>Save</b>.</p>`)}
<h2 style="margin-top:2mm">Daily limits</h2><p>Google allows 100 new searches a day for everyone together. Mimo shares every match and gives each person up to 20 a day. The count resets around 1:30 PM IST (12:30 PM in summer).</p>`)}
${page(3, `<h2>Part 3: Mimo</h2>
${step(8, "Add the Web client ID and build", `<p>Open the file <code>.env.local</code> in the project folder and add this line with your own ID:</p>${copy("Line", "NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-id.apps.googleusercontent.com")}<p>Then run <code>npm run apk</code> and install the new app on your phone.</p>`)}
${step(9, "Try it", `<p>Open Mimo, then <b>Account</b>, and tap <b>Continue with Google</b>. Pick your account. You should see <b>Full songs are on</b>.</p><p>If you have your own key in Settings, Mimo uses that first. Remove it for a moment to test the new way.</p>`)}
<div class="warn"><b>Keep two things private:</b> the client secret and your YouTube key. They belong only in Supabase. The client ID is public and safe to share.</div>
<h2>If something goes wrong</h2><table>
<tr><td>There is no Google button in Mimo</td><td>The app was built before step 8. Add the line and build again.</td></tr>
<tr><td>"Couldn't sign in with Google"</td><td>Check the package name and SHA-1 in step 4, and that step 6 has the Web client's ID and secret. New clients can take a few minutes to start working.</td></tr>
<tr><td>"Song finder isn't set up yet"</td><td>Step 7 is missing, or the key is limited to other websites (step 5).</td></tr>
<tr><td>Google says access is blocked</td><td>The app is still in Testing. Publish it (step 2).</td></tr>
<tr><td>It works for you but not from a build made on another PC</td><td>That PC signs the app with a different SHA-1. Create one more Android client with its fingerprint.</td></tr>
<tr><td>Nobody can sign in after a quiet week</td><td>Supabase pauses unused free projects. Restore Mimo-Music in its dashboard.</td></tr>
</table>
`)}
</body></html>`;

const tmp = new URL("./google-signin.html", import.meta.url);
fs.writeFileSync(tmp, html);
const pdf = fileURLToPath(new URL("../Mimo-Google-Sign-In.pdf", import.meta.url));
const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(fs.existsSync);
execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${pdf}`, pathToFileURL(fileURLToPath(tmp)).href], { stdio: "ignore", timeout: 60000 });
fs.rmSync(tmp);
console.log("wrote", pdf, fs.statSync(pdf).size, "bytes");
