// Run: npx tsx lib/connections.check.ts — ListenBrainz listens, and playlists imported from Spotify and Apple Music
import assert from "node:assert";
import { listenAfter, listenBody } from "./scrobble";
import { fromApplePage, fromSpotifyPage, readLink } from "./importPlaylist";
import { makeBackup } from "./backup";

// ListenBrainz: half the song or 4 minutes, never under 30 s
assert.equal(listenAfter(200), 100);
assert.equal(listenAfter(600), 240);
assert.equal(listenAfter(40), 30);
const t = { id: "1", title: "Hukum", artist: "Anirudh Ravichander", artistId: "", album: "Jailer", albumId: "", art: "", src: "", duration: 204.5, explicit: false };
const body = listenBody(t, Date.parse("2026-11-15T10:00:00Z"));
assert.equal(body.listen_type, "single");
assert.equal(body.payload[0].listened_at, 1794736800);
assert.equal(body.payload[0].track_metadata.track_name, "Hukum");
assert.equal(body.payload[0].track_metadata.additional_info.duration_ms, 204500);

// links in every shape people paste them
const ID = "37i9dQZF1DXcBWIGoYBM5M";
const embed = `https://open.spotify.com/embed/playlist/${ID}`;
for (const s of [`https://open.spotify.com/playlist/${ID}?si=abc123`, `https://open.spotify.com/intl-in/playlist/${ID}`, `spotify:playlist:${ID}`, ` Listen: https://open.spotify.com/playlist/${ID} `]) assert.equal(readLink(s)?.url, embed, s);
const AP = "https://music.apple.com/in/playlist/x/pl.u-38oWZVpFVJr";
for (const s of ["https://music.apple.com/in/playlist/my-mix/pl.u-38oWZVpFVJr?ls", "https://music.apple.com/in/playlist/pl.u-38oWZVpFVJr"]) assert.equal(readLink(s)?.url, AP, s);
for (const s of ["", "hello", "https://open.spotify.com/album/1ATL5GLyefJaxhQzSPVrLX", "https://music.apple.com/in/album/x/123", "https://evil.example/playlist/" + ID]) assert.equal(readLink(s), null, s);

const spPage = (entity: object | null) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: entity ? { state: { data: { entity } } } : { status: 500 } } })}</script>`;
const sp = fromSpotifyPage(spPage({ name: "Mix", coverArt: { sources: [{ url: "C" }] }, trackList: [{ uri: "spotify:track:abc", title: "Song", subtitle: "A,\u00a0B", duration: 180000 }, { uri: "spotify:episode:x", title: "Ep 1" }] }));
assert.deepEqual([sp?.name, sp?.tracks.length, sp?.tracks[0].id, sp?.tracks[0].artist, sp?.tracks[0].duration, sp?.tracks[0].art], ["Mix", 1, "sp:abc", "A, B", 180, "C"], "podcast episodes are skipped");
assert.equal(fromSpotifyPage(spPage(null)), null, "private or deleted");
assert.equal(fromSpotifyPage("<html>"), null);

const row = (id: string, duration?: number) => ({ title: "s", duration, contentDescriptor: { kind: "song", identifiers: { storeAdamID: id } } });
const ap = fromApplePage(`<title>\u200eRock &amp; Roll - Playlist by Sam - Apple Music</title><script type="application/json" id="serialized-server-data">${JSON.stringify([{ a: [row("2", 1000), row("1", 1000), row("2", 1000)], b: row("9") }])}</script>`);
assert.deepEqual(ap, { name: "Rock & Roll", ids: ["2", "1"] }, "in order, no repeats, only rows of the list");
assert.equal(fromApplePage("<html>"), null);

// secrets never leave the phone in a backup
const settings = { ytKey: "AIzaSECRET", listenBrainzToken: "LBSECRET", theme: "dark" };
const file = JSON.stringify(makeBackup({ name: "", liked: [], songs: [], albums: [], playlists: [], history: [], listening: {}, settings } as never));
for (const secret of ["AIzaSECRET", "LBSECRET"]) assert.ok(!file.includes(secret), `${secret} must not be exported`);
console.log("connections ok");
