"use client";

import { useRef } from "react";

// Luke McMeans's lm signature (flat-cap geometry from lukemcmeans.com). Hover or focus redraws it; click opens the portfolio.
const PATHS = [
  "M 1 11 A 30.5 30.5 0 0 1 31.5 41.5 L 31.5 102.5 A 30.5 30.5 0 0 0 62 133 L 75 133",
  "M 93 133 A 30 30 0 0 0 123 103 L 123 40.5 A 29.5 29.5 0 0 1 182 40.5 L 182 144",
  "M 182 40.5 A 29.75 29.75 0 0 1 241.5 40.5 L 241.5 103 A 30 30 0 0 0 271.5 133 L 273 133",
];
// [start ms, duration ms] for each stroke.
const SEG = [[0, 293], [260, 400], [396, 333]];
const TOTAL = Math.max(...SEG.map(([s, d]) => s + d));

export function LmMark({ className = "" }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const busy = useRef(false);

  const draw = () => {
    if (busy.current || !svg.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    busy.current = true;
    const ps = [...svg.current.querySelectorAll("path")].map((p, i) => ({ p, len: p.getTotalLength(), s: SEG[i][0], d: SEG[i][1] }));
    ps.forEach((o) => { o.p.style.strokeDasharray = `${o.len}`; o.p.style.strokeDashoffset = `${o.len}`; });
    const t0 = performance.now();
    const step = (now: number) => {
      const t = now - t0;
      ps.forEach((o) => {
        const k = Math.max(0, Math.min(1, (t - o.s) / o.d));
        o.p.style.strokeDashoffset = `${o.len * Math.pow(1 - k, 2.35)}`;
      });
      if (t < TOTAL) requestAnimationFrame(step);
      else { ps.forEach((o) => { o.p.style.strokeDasharray = ""; o.p.style.strokeDashoffset = ""; }); busy.current = false; }
    };
    requestAnimationFrame(step);
  };

  return (
    <a href="https://lukemcmeans.com" target="_blank" rel="noopener noreferrer" aria-label="Made by Luke McMeans" title="Made by Luke McMeans"
      onMouseEnter={draw} onFocus={draw} className={className}>
      <svg ref={svg} viewBox="-12 -6 298 160" aria-hidden className="block h-auto w-full overflow-visible">
        {PATHS.map((d) => <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={21.5} strokeLinecap="butt" strokeLinejoin="round" />)}
      </svg>
    </a>
  );
}
