<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/banner-dark.svg" />
  <img src="docs/readme/banner-light.svg" width="100%" alt="Mimo — music, everywhere" />
</picture>

<br/>

**Every chart, every album, every artist. Free, no ads, no accounts.**
<br/>A music player with the polish of Spotify and Apple Music — in the browser and as an Android app.

<br/>

![Next.js](https://img.shields.io/badge/Next.js-16-191614?style=for-the-badge&logo=nextdotjs&logoColor=f5efe6)
![React](https://img.shields.io/badge/React-19-191614?style=for-the-badge&logo=react&logoColor=f5efe6)
![TypeScript](https://img.shields.io/badge/TypeScript-5-191614?style=for-the-badge&logo=typescript&logoColor=f5efe6)
![Tailwind](https://img.shields.io/badge/Tailwind-4-191614?style=for-the-badge&logo=tailwindcss&logoColor=f5efe6)
![Android](https://img.shields.io/badge/Android-Capacitor_8-c8603a?style=for-the-badge&logo=android&logoColor=f5efe6)
![Supabase](https://img.shields.io/badge/Realtime-Supabase-2f6f73?style=for-the-badge&logo=supabase&logoColor=f5efe6)

<sub>

[**Features**](#-features) &nbsp;·&nbsp; [**Listen Together**](#-listen-together) &nbsp;·&nbsp; [**Quick start**](#-quick-start) &nbsp;·&nbsp; [**Android**](#-android-app) &nbsp;·&nbsp; [**How it works**](#-how-it-works) &nbsp;·&nbsp; [**Project map**](#%EF%B8%8F-project-map)

</sub>

</div>

<br/>

> [!TIP]
> **Your Mimo follows you.** Sign in with Google and your library, history and Replay come along to any phone. Or stay signed out and keep it all on the device.

<br/>

## ✨ Features

<table>
<tr>
<td width="33%" valign="top">

### 🎧 Listen
Full songs with your own free YouTube key, 30-second previews without one. Synced lyrics that blur the lines you're not on, a sleep timer that fades out, and your own music files with crossfade, loudness levelling and an equalizer.

</td>
<td width="33%" valign="top">

### 🔎 Discover
Search with a **Top result** card and **Songs · Artists · Albums** filters. Artist pages with full-bleed photos, an About card and every song they've released. Charts for India and beyond.

</td>
<td width="33%" valign="top">

### 💛 For you
**New for You** from the artists you play, **Daily Mixes**, Trending, and an Autoplay that keeps going with the same music director when your queue runs out.

</td>
</tr>
<tr>
<td width="33%" valign="top">

### 📚 Library
Playlists with your own covers, Liked Songs, albums and artists in a Spotify-style grid. Long-press for every action. **Import any public Spotify or Apple Music playlist** by pasting its link (Android app).

</td>
<td width="33%" valign="top">

### 🔁 Replay
Your top songs and artists for **this week, month, year or all time**, listening time in hours, and a shareable Replay card. Scrobble to **ListenBrainz** if you like.

</td>
<td width="33%" valign="top">

### 🎨 Feel
**Light** and **Dark** themes, or follow your phone. Page slides, a swipe-down player, haptics, and a back bar that turns solid as you scroll.

</td>
</tr>
</table>

<br/>

## 🎉 Listen Together

Start a party, share a six-letter code, and up to **10 friends** hear the same song at the same second — each phone plays it itself, so nothing heavy goes over the network.

<table>
<tr>
<td width="50%" valign="top">

**🎛️ The host** picks the music, sees requests come in, and approves them into Up Next with one tap.

**🙋 Guests** send songs from anywhere in the app — search, an album, a swipe — and they land in the host's request list. A guest can pause for a phone call without losing sync.

</td>
<td width="50%" valign="top">

```mermaid
sequenceDiagram
    participant G as 🙋 Guest
    participant R as ⚡ Realtime
    participant H as 🎛️ Host
    H->>R: now playing · position · Up Next
    R->>G: same song, same second
    G->>R: request "Kaavaalaa"
    R->>H: request
    H->>R: approved → Up Next
    R->>G: Up Next updated
```

</td>
</tr>
</table>

<br/>

## 🚀 Quick start

```bash
git clone https://github.com/Vamsee295/mimo-music.git
cd mimo-music
npm install
npm run dev          # → http://localhost:3000
```

<details>
<summary><b>🔑 Unlock full songs — free YouTube key, 5 minutes</b></summary>
<br/>

1. Create a project at **[Google Cloud Console](https://console.cloud.google.com/projectcreate)** (free, no card)
2. Enable **[YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com)**
3. **[Credentials](https://console.cloud.google.com/apis/credentials)** → *Create credentials* → *API key*
4. *(Recommended)* Restrict the key to **YouTube Data API v3**
5. In Mimo: **Settings → Full songs (YouTube)** → paste → **Test** → **Save**

A key starts with `AIza` and covers about **99 new songs a day**. Songs you've played before are remembered and cost nothing. Illustrated guide: [`docs/Mimo-YouTube-Setup.pdf`](docs/Mimo-YouTube-Setup.pdf)

</details>

<details>
<summary><b>🎉 Turn on Listen Together</b></summary>
<br/>

Create a free [Supabase](https://supabase.com) project, then copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=            # Project Settings → API
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Only Realtime broadcast and presence are used — no tables, no database setup.

</details>

<details>
<summary><b>🔗 Connections (optional)</b></summary>
<br/>

| Connection | What it does | Where |
|---|---|---|
| **ListenBrainz** | Scrobbles what you play | Settings → Connections → your user token |

Tokens stay on your device and are left out of backups.

</details>

<br/>

## 📱 Android app

```bash
npm run apk          # → android/app/build/outputs/apk/release/app-release.apk
```

Copy the APK to your phone and open it (allow *install unknown apps* if asked).

<table>
<tr>
<td width="50%" valign="top">

**🌙 Built for the pocket**
- Keeps playing with the screen off
- Lock-screen and notification controls with a seek bar, art and ⏮ ⏯ ⏭
- Recovers by itself after a dropped signal or Android killing the page
- **Save mobile data** mode streams the smallest video

</td>
<td width="50%" valign="top">

<details>
<summary><b>🛠️ Build requirements</b></summary>
<br/>

JDK 21 and the Android SDK. Point Gradle at the SDK in `android/local.properties` (not committed):

```properties
sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk
```

| Command | Result |
|---|---|
| `npm run apk` | Full build → installable APK |
| `npm run release -- "What's new"` | Builds an update and prints the command that publishes it |
| `npm run apk:test` | The same, but inspectable over USB |
| `npm run build:app` | Static export + sync, no Gradle |
| `npx cap open android` | Open in Android Studio |

</details>

</td>
</tr>
</table>

<br/>

### Sending an update

Mimo looks at this repo's GitHub releases when it's opened, and offers a newer version with what's new and one button.

1. Raise `version` in `package.json` (`1.1.0` → `1.1.1`)
2. `npm run release -- "First change" "Second change"`
3. Run the `gh release create …` command it prints

Updates only install if they're signed with the same key as the app already on the phone (`~/.android/debug.keystore`), so keep a private copy of it.

## 🧠 How it works

```mermaid
flowchart LR
    A["🔎 Search · Charts<br/><sub>Apple iTunes API</sub>"] --> B(("🎵"))
    B --> C{"YouTube key?"}
    C -- yes --> D["Match the video<br/><sub>title + length checks · cached</sub>"]
    D --> E["▶️ Full song<br/><sub>hidden YouTube player</sub>"]
    C -- no --> F["▶️ 30s preview<br/><sub>Apple audio</sub>"]
    B -. queue ends .-> G["📻 Autoplay<br/><sub>same music director</sub>"]
    G --> B
    B --> H["🎤 Lyrics<br/><sub>LRCLIB</sub>"]
```

| Piece | Comes from |
|---|---|
| Catalogue, charts, artwork | Apple's public iTunes Search & RSS feeds |
| Full-length audio | YouTube IFrame player, with your own key |
| Artist photos · bios | Deezer, then Wikipedia |
| Lyrics | LRCLIB (synced where available) |
| Listen Together | Supabase Realtime (broadcast + presence) |
| Library, settings, stats | On-device storage (zustand, persisted) |

<br/>

## 🗺️ Project map

<details>
<summary><b>Where things live</b></summary>
<br/>

| Path | What |
|---|---|
| `app/` | Pages: Home, New, Search, Library, Album, Artist, Playlist, Party, Replay, Account, Settings |
| `components/PlayerBar.tsx` | Player engine, mini player, Now Playing, queue, lyrics |
| `components/BackButton.tsx` | The floating back bar on detail pages |
| `lib/store.ts` · `lib/library.ts` | Player queue · saved library and settings |
| `lib/youtube.ts` · `lib/api.ts` | Video matching · iTunes catalogue |
| `lib/party.ts` | Listen Together: sync, requests, rejoin |
| `lib/replay.ts` · `lib/forYou.ts` | Replay stats · daily picks |
| `lib/artistPhoto.ts` · `lib/topResult.ts` | Artist photos · search's Top result |
| `lib/native.ts` · `android/` | Android bridge and native media service |

</details>

<details>
<summary><b>✅ Checks</b></summary>
<br/>

```bash
npx tsc --noEmit && npx eslint .
for f in lib/*.check.ts; do npx tsx "$f"; done
```

Small self-checks cover the player queue and repeat, video matching, party sync and guest requests, Replay periods, the Top result, artist-photo matching, backups, lyrics and more.

</details>

<br/>

## 🔒 Privacy

- **No analytics, no ads.** Without signing in, your library, history and stats stay on your device. Signed in, a private copy follows your account.
- **Signing in with Google is optional.** Mimo gets your name, email and photo, nothing else. Details: [mimo-music.vercel.app/privacy](https://mimo-music.vercel.app/privacy)
- **Your keys stay yours.** API keys and tokens are kept locally and never written into backups.
- **Listen Together** sends only what's playing and song requests, to people with your code.

> [!NOTE]
> Mimo is a **personal project**. It plays YouTube in a hidden player and keeps it going in the background, which suits your own phone but not YouTube's API terms — so it isn't meant for the Play Store. Music belongs to its artists and labels; Mimo hosts no audio.

<div align="center">
<br/>
<img src="app/icon.svg" width="30" alt="" />
<br/>
<sub><b>Mimo</b> · music, everywhere · made with ♥ in India</sub>
</div>
