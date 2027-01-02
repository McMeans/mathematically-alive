/** The bar at the foot of a list's card: it closes the card when it comes last, and heads the rows below it otherwise. */
export const FOOT_BAR = "cond my-1.5 flex min-h-11 w-full items-center justify-between gap-2 border-y border-board-line bg-btn px-3.5 text-left text-[15px] font-semibold text-board-muted hover:bg-btn-hover hover:text-board-bright focus-visible:-outline-offset-2 last:-mb-1.5 last:rounded-b-[9px] last:border-b-0 lg:min-h-9";

/** A full-width bar that opens or folds the rest of a list: the whole ranking, a race's other teams. */
export function FoldBar({ id, open, label, name, onClick }: { id?: string; open: boolean; label: string; name?: string; onClick: () => void }) {
  return (
    <button id={id} type="button" aria-expanded={open} aria-label={name} onClick={onClick} className={FOOT_BAR}>
      {label}
      <svg aria-hidden viewBox="0 0 12 12" className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}><path d="M2.5 4.5 6 8 9.5 4.5" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}
