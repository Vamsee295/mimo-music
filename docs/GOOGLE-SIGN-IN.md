# Turning on "Continue with Google"

One-time setup, about 10 minutes. Friends never see any of this. Until step 4 is done, Mimo works as before (own key).

## 1. Google Cloud: what people see when they sign in
Use the Google Cloud project that already has your YouTube key.

1. Open <https://console.cloud.google.com/auth/overview> → **Get started**.
2. App name `Mimo`, your email as support email, Audience **External**, your email as contact → **Create**.
3. **Audience** → **Publish app**. (Left in "Testing", only people you list can sign in.) Mimo asks for name, email and
   photo only, so Google needs no review.

## 2. Google Cloud: two clients
At <https://console.cloud.google.com/auth/clients> → **Create client**, twice:

**Web application** (name: `Mimo server`)
- Authorised redirect URI: your Supabase project URL + `/auth/v1/callback`
  (Supabase shows the full address in step 3 as "Callback URL").
- Copy the **Client ID** and **Client secret**.

**Android** (name: `Mimo Android`)
- Package name: `com.mimo.music`
- SHA-1: `0B:78:FC:67:8B:0A:D5:4F:AC:AC:74:14:16:FF:56:BD:69:D7:81:A6`
  (the key of the PC that builds Mimo, `~/.android/debug.keystore`: keep a copy of that file; a build made on another PC, or a Play Store release, needs its own Android client)
- Nothing to copy from this one.

## 3. Supabase
1. Dashboard → your project → **Authentication → Sign In / Providers → Google**: switch on, paste the **Web** client's ID and secret → **Save**.
2. **Edge Functions → Secrets**: add `YOUTUBE_API_KEY` = your YouTube key.
   Application restrictions: **None**, or **Websites** with `https://mimo-music.vercel.app/*` on the list (the server names
   that site, see `from.site` in `supabase/functions/youtube/index.ts`). API restrictions: **YouTube Data API v3** only.
3. Only for the website version: **Authentication → URL Configuration** → add the site's address with `/**` to Redirect URLs.

## 4. Mimo
In `.env.local` add the **Web** client's ID (it's public, not a secret), then build with `npm run apk`:

```
NEXT_PUBLIC_GOOGLE_CLIENT_ID=….apps.googleusercontent.com
```

## How it works
- `components/GoogleSignIn.tsx`, `lib/account.ts`, `GoogleSignInPlugin.java`: Android's account picker → Supabase login.
- `supabase/functions/youtube`: finds songs with Mimo's key. Google allows 100 searches a day for everyone together, so
  answers are shared (`yt_cache`, at most 30 days) and each person can make 20 new searches a day (`SEARCHES`).
- Your own key in Settings, if set, is used first and stays on your phone.
