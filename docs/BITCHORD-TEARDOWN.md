# BitChord teardown → Mimo rebuild notes

Observed live on the phone (vivo I2405, 1260×2800, Android 17) over USB on 2026-12-22: BitChord 1.11.1, signed out, next to the installed Mimo 1.0.
Sizes in dp are measured from screenshots and the UI tree (÷3). Font sizes are worked out from line heights, so treat them as ±1sp.
Screenshots: `docs/bitchord/` (local only, gitignored).

**Not seen:** anything behind sign-in (Radio stations, listening history, liked songs, a live party), the output picker (it asks for a Bluetooth permission, which I dismissed), Downloads, Sources, Connect to PC, light theme, Liquid Glass.

---

## 1. Why BitChord looks premium and Mimo doesn't

| | BitChord | Mimo today |
|---|---|---|
| What stands out | The **artwork**. Everything else is black, grey or white | The **interface**: outlines, hard shadows, dotted paper, tilted boxes |
| Colour | Comes from the cover: artist page, player, menus and "Show all" links all tint to it | The same cream on every page; only the player tints |
| Fonts on one screen | 1 family (SF Pro), 3–4 sizes | 5 families (Anton, Barlow, Inter, Caveat, JetBrains Mono) |
| Text case | Sentence case | CAPITALS for titles, buttons, tabs, artists |
| Section heading | One line: "Top songs" | Two lines: "01 / FRESH FROM YOUR ARTISTS" + "NEW FOR YOU" |
| Borders | 1px hairline, about 10% white | 2.4px black + 4×5 offset shadow |
| Bottom bars | Two floating pills, content scrolls behind them | Boxed card on a solid ruled bar |
| Mini → full player | The cover itself **grows** from the pill to full screen | A separate sheet slides up |
| Detail pages | Page background is the album or artist colour | Same dotted paper |

**It is not blur and not speed.** On this phone "Reduce dynamic blur" is ON and "High performance mode" is OFF, and it still looks premium.
In the same six-swipe Home scroll:

| | BitChord | Mimo |
|---|---|---|
| Janky frames | 11.6% (27 of 233) | 1.7% (5 of 291) |
| 95th percentile frame | 42 ms | 17 ms |
| Memory | ~428 MB | ~394 MB + a ~252 MB WebView process that is probably Mimo's |

One run each, and Android's counter only sees the WebView's host frames, so this is a hint rather than a benchmark. BitChord was also playing or loading more artwork. It does say the gap is design, not smoothness.

---

## 2. Design tokens

### Colour (sampled)
| Token | Value | Used for |
|---|---|---|
| bg | `#000000` | Home, Explore, Library, Search, Settings |
| bar | `#0D0D0F` | mini player, tab bar, floating header buttons |
| surface | `#1C1C1E` | menus, settings groups, search field, empty tiles |
| chip | `#1A1A1A` | Home filter chips |
| tab active | `#2F2F31` | pill behind the active tab |
| segment track / active | `#313136` / `#636366` | segmented controls |
| switch on | `#30D158` | the only fixed accent colour in the UI |
| neutral detail page | `#212121` | album page |
| text | white / about 55% white | title / subtitle. No third grey |
| art page (example) | page `#61401A`, card `#6C4D2A` | artist page; card = page colour + ~8% white |

### Type
| Role | Size / weight |
|---|---|
| Page title ("Explore") | 34sp bold, tight tracking |
| Artist name | ~32sp bold, centred |
| Section title | 20sp semibold |
| Row title / subtitle | 16sp medium / 14sp regular grey |
| Tab label | 10sp medium |
| Settings group label | 12sp caps grey (the only caps) |
| Lyrics line | ~30sp bold |

SF Pro is Apple-only licensed. Use **Inter** (already bundled) at -0.02em tracking for titles.

### Size and shape
| Thing | Value |
|---|---|
| Side margin | 16dp |
| Gap between cards / sections | 14dp / ~48dp |
| Album card | 150×150dp, radius ~12dp, 1px hairline |
| Top Picks card | 252×336dp (3:4), radius ~14dp |
| Video card | 248×140dp |
| Song row cover | 52dp in search, 48dp in shelves, radius ~8dp; video thumbs 16:9 |
| Explore tile | 188×109dp, radius ~17dp, 2 columns |
| Mini player | 56dp tall, full pill, 16dp side margin |
| Tab bar | 62dp tall, full pill, 19dp side margin, ~9dp under the mini player |
| Header buttons | 48dp circles; several actions share one pill |
| Play circle / side buttons (artist) | 70dp / 52dp |
| Play pill (album) | 244×50dp, white, black text |
| Context menu | 255dp wide, radius ~22dp |

---

## 3. Page by page

### Home (`home.jpg`)
Logo + red REPLAY'26 pill · sign-in card with a slowly drifting gradient · filter chips · **Top Picks** (tall 3:4 cards; the cover's bottom edge melts into its own colour, text sits on that) · Albums & singles · Find Your Mood (flat colour + one line drawing) · videos · playlists · Trending (4-row side-scrolling list) · New releases.
- **Three card shapes alternate** (tall, square, wide, list), so the scroll never feels repetitive.
- No play buttons on covers, no numbers, no dividers.
- Content fades to black under the status bar and under the bottom pills.

### Explore (`genre-party.jpg` for a genre)
Two-column tiles: flat colour on the left, artwork **tinted to the same colour** on the right. Colour shows first, art fades in. A genre opens to a big title + shelves.

### Radio
Only a sign-in card and a blank page when signed out. Weak; don't copy.

### Library
Swipeable "Your listening experience" cards styled like a membership card (minutes, top song, member since) · Downloads · Local music · Playlists with **New playlist** and **Import Spotify** as normal tiles.

### Search (`search.jpg`)
Field and tabs stay fixed. Typing gives 3 text suggestions with ↖ (fill in), then 4–5 **direct results** with covers. Artists are round, everything else square. Results: All / Songs / Videos / Albums / Artists / Playlists, inset hairline dividers.

### Artist (`artist.jpg`), the best browsing page
- Full-width photo behind the status bar, fading into a **page colour taken from the photo**.
- Centred name; shuffle · big white play · star; then a "Recent Album" card.
- Subtitles and "Show all" links use a lighter shade of the same colour, not grey.
- Order: Top songs, Albums, Singles & EPs, Videos, Live, Featured on, Fans might also like, About + stat pills.
- Loading: name and photo show at once; the rest is skeletons **in the exact final layout**.
- Flaw: the page jumped from purple to brown when the second photo loaded. Pick the colour once.

### Album (`menu-album.jpg`)
319dp cover, title, artists, `Album · 2026 · 11 Tracks · 32 min`, then shuffle circle · wide white **Play** · plus circle. Rows: number, title/artist, duration, ⋮. The playing row's number becomes a small animated equaliser. Header pill: search in album, sort, more.

### Song menu (`menu-album.jpg`)
A floating menu near the button you tapped, not a full-width sheet. The page dims and **stays in place**. Grouped by thin lines: Share │ radio, play next, queue, download │ album, artist (with their names underneath), info.

### Player (`player.jpg`, `lyrics-queue.jpg`), the signature screen
- Cover runs edge to edge under the status bar and **dissolves into its own blurred colours**. No box, no shadow.
- Long titles scroll sideways with faded edges. The **current lyric line sits above the scrubber** and opens lyrics.
- Thick knobless bars for time and volume; plain rewind / pause / forward; lyrics · output · queue at the bottom.
- **Lyrics and queue don't open a new screen.** The cover shrinks to the top-left corner, the title slides beside it, and the controls never move.
- Lyrics fill in word by word, the second singer is right-aligned, other lines dim, and after ~3s the controls fade away so lyrics fill the screen. Translate and language buttons.
- Queue: four pills (shuffle, repeat, autoplay ∞, crossfade), "Continue Playing · From {album}", drag handles, Select.
- Flaw: "Playing from…" is unreadable over a busy cover. Add a dark fade at the top.

### Settings (`settings.jpg`)
Search box, iOS-style grouped cards, one icon per row, a plain-English line under each option, current value on the right ("Lossless ›"), then 11 small sub-pages.

### Replay (`replay.jpg`)
11 full-screen story slides with sound: year with a cover wall, minutes, biggest day (calendar dots), hour of day (clock), countdown to top artist, top 5, song of the year. Each slide has its own colour and a share button.

### Listen Together
Glowing avatar, one sentence, **Create a party** / Join existing, live ping in ms. Needs an account. **Mimo's doesn't, keep that advantage.**

---

## 4. Motion (from a screen recording, `motion.jpg`)

| Move | Time | What happens |
|---|---|---|
| Mini → player | ~370 ms | Cover travels and grows from the pill; background rises behind it; list fades underneath |
| Player → mini (drag or back) | ~230–250 ms | Same path reversed, faster out than in |
| Cover ↔ lyrics / queue | ~270–420 ms | Cover shrinks to the corner, title follows, controls stay still |
| Tab switch | ~80 ms | Practically instant, no slide |

One rule covers all of it: **the cover is one object that moves; it is never swapped for a copy.** Ease-out, no bounce.

---

## 5. Mimo page by page

Bugs and rough edges seen on the phone (`mimo-tabs.jpg`, `mimo-player-album.jpg`):
1. After scrolling Home and switching tab, New / Library / Search opened with the title **under the status bar**. It didn't happen from an unscrolled page, so the scroll position is probably carried over. There is also no fade behind the clock.
2. Empty section kickers print a stray `01 /` (Search, New, Album).
3. Album page says "1 songs".
4. Album rows show heart + time + ⋯, so titles cut off at ~18 characters.
5. New: the hero cover is a small square in a dark box and the caption runs over the artwork.
6. Library: two rows of chips + a sort row + two big buttons push your music half a screen down.
7. Home: the first screen is a slogan and one album. BitChord shows music straight away.

Already good, **keep**: word-synced lyrics with fallbacks (`lib/extras.ts`), cheap cover mesh and tint (`lib/artColor.ts`), drag-to-close player, page transitions, swipe to queue with Undo, no-account parties, daily mixes, Spotify import, light memory of what you play. Most of the hard logic exists; the skin is what's wrong.

---

## 6. Rebuild plan

Each phase is shippable alone.

**Phase 1: new skin (done 2026-12-22, not yet seen on the phone)** (`app/globals.css`, `ui.tsx`, `Nav.tsx`, `BackButton.tsx`, `TrackRow.tsx`). Biggest visible change.
- Section 2 tokens as the default dark theme. Remove `.brut` borders and shadows, dotted paper, tilts, `.hl` blocks, notes, number kickers.
- Inter only, sentence case.
- Floating pill tab bar + pill mini player; fades at top and bottom.
- Fix the bugs in section 5.

**Phase 2: player (done 2026-12-22, not yet seen on the phone)** (`PlayerBar.tsx`)
- Edge-to-edge cover dissolving into the mesh; lyric line above the scrubber; marquee title.
- One cover element for mini, full, lyrics and queue, moved with transforms so a finger can drag it.
- Auto-hiding controls in lyrics; queue pills.
- Constraint: the YouTube player is positioned over the cover (`setSlot`), so it has to follow the cover at every size. Test this first.

**Phase 3: artist and album (done 2026-12-22, not yet seen on the phone)**
- `useArtColor` drives the page colour, card colour and link colour, with a contrast check for white text.
- Skeletons that match the final layout. Floating context menu.

**Phase 4: Home, Explore, Search, Library**
- Tall Top Picks first, alternating card shapes. "New" becomes Explore with tinted genre tiles.
- Mixed search suggestions + results. Library cleaned up, listening card on top.

**Phase 5: Settings (done 2026-12-22, not yet seen on the phone) and Replay (still to do)**
- Grouped settings with search. Replay as story slides.

### Copy the principles, not the brand
Don't take BitChord's logo, name, mood drawings or icons. Mimo keeps its own logo and gets one signature of its own.

### Can't be matched with Mimo's current data
Monthly listeners, mood playlists, music videos and "Fans might also like" come from YouTube Music. Mimo uses Apple's public catalogue + the YouTube player. Lossless, downloads of streamed songs, automix and karaoke stems need raw audio streams, which the YouTube player doesn't give.

### Web or native?
**Stay on the web app.** It scrolled smoothly here, it has every feature (parties, imports, Replay), and the difference is styling. `mimo-native/` has the same cream look, so it would need the same redesign plus the missing features. Revisit only if the draggable cover in phase 2 can't hold frame rate on the phone.
