type LogoProps = {
  size?: number;
  /** Ball color. Defaults to the header's mint lamp. */
  color?: string;
  /** Pulse color. Defaults to the header's near-black. */
  pulse?: string;
  /** Hide from screen readers when the name is already in adjacent text. */
  decorative?: boolean;
};

/** The mark: a football whose laces are a pulse line. At 24px and under the pulse thickens so it holds. */
export function Logo({ size = 48, color = "#2EDBA0", pulse = "#091410", decorative = false }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": "Mathematically Alive" })}
    >
      <g transform="rotate(-30 70 70)">
        <path d={BALL} fill={color} stroke={color} strokeWidth={14} strokeLinejoin="round" />
        <path d={PULSE} fill="none" stroke={pulse} strokeWidth={size <= 24 ? 12 : 9} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** The ball: two arcs meeting in points, rounded by its own stroke. */
export const BALL = "M14 70 A69 69 0 0 1 126 70 A69 69 0 0 1 14 70 Z";
/** The laces: a heartbeat across the ball. */
export const PULSE = "M28 70 H44 L54 58 L67 92 L80 46 L90 70 H112";

/** The mark as a standalone SVG document (favicons, share images). */
export const logoSvg = (ball: string, pulse: string, width = 9) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140" role="img" aria-label="Mathematically Alive"><g transform="rotate(-30 70 70)"><path d="${BALL}" fill="${ball}" stroke="${ball}" stroke-width="14" stroke-linejoin="round"/><path d="${PULSE}" fill="none" stroke="${pulse}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
