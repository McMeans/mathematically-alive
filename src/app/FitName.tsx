import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/**
 * A name with its rank, record and tag that never takes two lines: when the full name would push the row past its
 * width, it shows the abbreviation instead (measured, and measured again when the pane or the fonts change).
 */
export function FitName({ name, abbr, rank, record, bid, center, logo }: { name: string; abbr?: string; rank?: string; record?: string; bid?: string | null; center?: boolean; logo?: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [short, setShort] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const full = el?.querySelector<HTMLElement>("[data-full]");
    if (!el || !full) return;
    const fit = () => {
      // The full line's own width against the room it has: the abbreviation only when the name truly doesn't fit.
      setShort(full.getBoundingClientRect().width > el.getBoundingClientRect().width);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(full);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [name, abbr, rank, record, bid]);
  const line = (n: string, measure: boolean) => (
    <span {...(measure ? { "data-full": "" } : {})} className={`flex items-baseline gap-1.5 whitespace-nowrap ${measure ? "invisible absolute left-0 top-0 w-max" : center ? "justify-center" : ""}`}>
      <span className={logo ? "inline-flex items-center gap-1" : undefined}>{logo}{rank && <span className="mr-1 text-[0.8em] font-semibold text-board-muted">{rank}</span>}{n}</span>
      {record && <span className="font-sans text-xs font-medium text-board-muted">{record}</span>}
      {bid && <span title="Automatic bid" className="rounded-[4px] border border-board-line px-1 font-sans text-[11px] font-semibold leading-4 text-board-muted">{bid}</span>}
    </span>
  );
  return (
    <span ref={ref} title={short ? name : undefined} className="relative min-w-0 flex-1 overflow-hidden">
      {abbr && abbr !== name && line(name, true)}
      {line(short && abbr ? abbr : name, false)}
    </span>
  );
}
