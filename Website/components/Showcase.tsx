import { DeviceFrame } from "./DeviceFrame";

const SHOWCASES = [
  {
    eyebrow: "Discovery & Home",
    title: "Curated around what you actually play.",
    description:
      "Jump straight into Top Picks for You, New for You from artists you follow, Daily Mixes, and regional charts — with zero banner clutter.",
    src: "/screenshots/home.png",
    alt: "Mimo Home discovery screen",
    glow: "from-amber-500/25 via-orange-600/10 to-transparent",
  },
  {
    eyebrow: "Now Playing",
    title: "The artwork brings the color.",
    description:
      "Full-bleed album art tints the entire player canvas. Switch to line-by-line synced lyrics, translate lines offline on Android, or set a gentle fade-out sleep timer.",
    src: "/screenshots/player.png",
    alt: "Mimo Now Playing screen",
    glow: "from-red-600/30 via-orange-500/15 to-transparent",
  },
  {
    eyebrow: "Listen Together",
    title: "Same song. Same second.",
    description:
      "Open a room with a six-letter code for up to 10 friends. Share control or approve song requests from guests while each phone plays natively in sync.",
    src: "/screenshots/party.png",
    alt: "Mimo Listen Together party setup screen",
    glow: "from-violet-600/30 via-indigo-500/15 to-transparent",
  },
  {
    eyebrow: "Personal Library & Replay",
    title: "Every hour remembered.",
    description:
      "Track your listening time, top songs and artists across weeks, months, or all time. Pin playlists, import public Spotify or Apple Music playlists, and keep offline downloads.",
    src: "/screenshots/library.png",
    alt: "Mimo Library screen showing Time listened and Replay cards",
    glow: "from-blue-600/25 via-cyan-500/10 to-transparent",
  },
  {
    eyebrow: "Search",
    title: "Instant across songs, artists, and albums.",
    description:
      "Filter by Songs, Artists, or Albums, browse curated genre charts, and queue tracks straight into Up Next.",
    src: "/screenshots/search.png",
    alt: "Mimo Search and Browse Categories screen",
    glow: "from-pink-600/25 via-purple-500/10 to-transparent",
  },
];

export function Showcase() {
  return (
    <section id="showcase" className="px-4 py-24 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-ink/50">Product Showcase</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-5xl">
            Designed to stay out of the music’s way.
          </h2>
        </div>

        <div className="mt-16 space-y-24 sm:space-y-32">
          {SHOWCASES.map((item, idx) => {
            const reversed = idx % 2 === 1;
            return (
              <div
                key={item.eyebrow}
                className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20"
              >
                <div className={reversed ? "lg:order-2" : ""}>
                  <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ink/50">
                    {item.eyebrow}
                  </p>
                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-4xl">
                    {item.title}
                  </h3>
                  <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-ink/70 sm:text-[18px]">
                    {item.description}
                  </p>
                </div>

                <div className={reversed ? "lg:order-1" : ""}>
                  <DeviceFrame
                    src={item.src}
                    alt={item.alt}
                    glow={item.glow}
                    className="mx-auto w-[250px] sm:w-[275px]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
