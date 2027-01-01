// Pieces every share image uses: the board's colours, the brand's fonts, the mark, team logos and the top line.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { teamLogoSrc } from "./teamLogoSrc";
import { logoSvg } from "./Logo";

// The site's fonts, as static .woff files (ImageResponse can't read the site's woff2 web fonts): Sofia Sans Semi
// Condensed for lettering, DM Sans for reading, JetBrains Mono for the big numbers. From Fontsource, under the SIL Open Font License
// (OFL-*.txt beside them). Read from the project folder, as Next's docs do; next.config.ts traces the folder into the
// server functions that draw shared Lab links.
export const DISPLAY = "Sofia Sans Semi Condensed", READING = "DM Sans", NUMBERS = "JetBrains Mono";
const font = (file: string, name: string, weight: 400 | 600 | 700 | 800) =>
  readFile(join(process.cwd(), "src/app/fonts", file)).then((data) => ({ name, data, weight, style: "normal" as const }));
const readFonts = () => Promise.all([
  font("sofia-sans-semi-condensed-600.woff", DISPLAY, 600),
  font("sofia-sans-semi-condensed-700.woff", DISPLAY, 700),
  font("sofia-sans-semi-condensed-800.woff", DISPLAY, 800),
  font("dm-sans-400.woff", READING, 400),
  font("dm-sans-600.woff", READING, 600),
  font("jetbrains-mono-700.woff", NUMBERS, 700),
]);
// Read once and kept, but a failed read is dropped, so the next image tries again instead of every image failing
// until the server restarts.
let loaded: ReturnType<typeof readFonts> | null = null;
function fonts() {
  loaded ??= readFonts().catch((e: unknown) => {
    loaded = null;
    throw e;
  });
  return loaded;
}

/** ImageResponse options for a share image: its size and the brand's fonts. */
export async function imageOptions(dims: { width: number; height: number } = { width: 1200, height: 630 }) {
  return { ...dims, fonts: await fonts() };
}

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The mark (public/logo.svg's shape), coloured for the header: a mint ball with a near-black pulse, like the site bar's.
export const logo = `data:image/svg+xml;base64,${Buffer.from(logoSvg("#2EDBA0", "#091410")).toString("base64")}`;

// The board's colours (ImageResponse can't use the site's Tailwind tokens).
export const BOARD = "#131C19", DEEP = "#0B1210", LINE = "#314A41", MUTED = "#9DB5AA", LAMP = "#2EDBA0", INK = "#091410", CREAM = "#F2F6F3";

// How long to wait for one logo. At build time it's generous: each worker is also busy simulating other teams, so a
// fast download can still finish late. A shared Lab link is drawn when a chat app asks for its preview, and the app
// won't wait long, so there a slow logo gives up sooner.
const LOGO_TIMEOUT = process.env.NEXT_PHASE === "phase-production-build" ? 15_000 : 4_000;

// Each team logo as a data URI. A slow or missing logo leaves its row without a logo instead of failing the whole
// image, and a failure gets one retry. Callers fetch a card's logos all at once, so a card waits about as long as its
// slowest logo.
export async function logoData(teamId: number, dark = true, px = 64): Promise<string | null> {
  const url = teamLogoSrc(teamId, dark, px);
  if (url.startsWith("/")) {
    try {
      const data = await readFile(join(process.cwd(), "public", url));
      return `data:image/png;base64,${data.toString("base64")}`;
    } catch {
      return null;
    }
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(LOGO_TIMEOUT) });
      if (res.status === 404) return null;
      if (!res.ok) continue;
      return `data:image/png;base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    } catch {
      // timed out or failed: try once more
    }
  }
  return null;
}

/** The card's top line: the mark, the site's name, and what the card is with the data's date ("Season Lab · Through Nov 14"). */
export const masthead = (right: string) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img only */}
    <img src={logo} width={52} height={52} alt="" />
    <div style={{ display: "flex", fontSize: 34, fontWeight: 800, color: CREAM }}>Mathematically Alive</div>
    <div style={{ display: "flex", marginLeft: "auto", fontFamily: READING, fontSize: 24, color: MUTED }}>{right}</div>
  </div>
);

// The header's faint mint grid (`.board-dots` in globals.css), as a repeating SVG tile: ImageResponse drops CSS
// gradients' hairlines. A touch stronger than the site's, since a card is mostly seen scaled down in a chat.
const dot = `url("data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='18' height='18'><path d='M0 0.5H18M0.5 0V18' stroke='#2EDBA0' stroke-opacity='0.08'/></svg>").toString("base64")}")`;

export const frame = {
  display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "32px 56px", fontFamily: DISPLAY,
  backgroundColor: BOARD, backgroundImage: dot, backgroundSize: "18px 18px", backgroundRepeat: "repeat",
} as const;

