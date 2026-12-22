import type { CSSProperties } from "react";
import { COLORS, FRAME, WAVES } from "@/lib/logo";

const at = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Launch screen. Android first shows the logo's empty frame (styles.xml → launch_mark.png); this starts with the same
 * frame in the same place, so the hand-over can't be seen. Always dark, in both themes, for the same reason.
 *
 *   0.15 the five waves flow in from the left, one after another, and keep rippling · 0.45 the frame sends out two
 *   echoes · 0.75 the name rises letter by letter · then it waits for <Boot> (html[data-ready]) and you go through the
 *   window into the app.
 *
 * In the server HTML, so it shows the instant the page arrives. Every moving part is its own small layer and only
 * transform / opacity change (GPU, no blur, no masks), so it stays smooth while the app starts up behind it.
 */
export function Splash() {
  return (
    <div className="splash" aria-hidden>
      <span className="splash-glow" />
      <div className="splash-mark">
        <span className="splash-echo" />
        <span className="splash-echo" style={{ animationDelay: "0.75s" }} />
        <svg viewBox="0 0 512 512">
          <defs>
            <linearGradient id="splash-frame" x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0.3" stopColor={COLORS.light} />
              <stop offset="1" stopColor={COLORS.shade} />
            </linearGradient>
          </defs>
          <rect x="70" y="70" width="372" height="372" rx="90" fill={COLORS.window} />
          <path d={FRAME} fill="url(#splash-frame)" fillRule="evenodd" />
        </svg>
        {WAVES.map((d, i) => (
          <span key={i} className="splash-wave" style={at(i)}>
            <svg viewBox="0 0 512 512" fill="#fff">
              <path d={d} />
            </svg>
          </span>
        ))}
      </div>
      <div className="splash-text">
        <p className="splash-word">
          {[..."Mimo"].map((c, i) => (
            <span key={i}>
              <span style={at(i)}>{c}</span>
            </span>
          ))}
        </p>
        <p className="splash-tag">Music, everywhere.</p>
      </div>
    </div>
  );
}
