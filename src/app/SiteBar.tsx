"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Logo } from "@/app/Logo";
import { LmMark } from "@/app/LmMark";
import { teamMatch } from "@/core";
import { TeamLogo } from "@/app/explorer/Board";

/** A team a search can open. */
export type FindTeam = { id: number; name: string; /** "UVA": found by it too. */ abbr?: string };

/**
 * The top bar, the same on every page: the mark, Teams and Season Lab (a segmented track, the current one a cream plate), a team
 * search when `find` lists the teams, how current the data is, and the maker's lm mark. Conferences live in the team picker, not here.
 */
export function SiteBar({ current, teams, lab, through, asOf, find }: {
  /** The page this is, lit as a cream plate; null on a page that is neither (the not-found page). */
  current: "teams" | "lab" | null;
  /** Where Teams goes (the team last looked at, without the Lab's picks), and Season Lab. */
  teams: string;
  lab: string;
  through: string;
  asOf: string;
  /** Every team with a page, for the search. */
  find?: FindTeam[];
}) {
  // The look stays 28px tall; below lg the hit area grows to 44px.
  const item = "cond relative flex h-7 items-center whitespace-nowrap rounded-[6px] px-3 text-[15px] font-bold";
  const link = (href: string, label: string, on: boolean) =>
    on ? <span aria-current="page" className={`${item} bg-plate text-plate-ink`}>{label}</span>
      : <Link href={href} className={`${item} text-board-muted hover:text-board-bright after:absolute after:-inset-y-2 after:inset-x-0 lg:after:hidden`}>{label}</Link>;
  return (
    <div className="relative flex h-11 items-center gap-3 border-b border-board-line px-3.5 md:h-12 md:px-6">
      <Link href="/" className="flex h-11 shrink-0 items-center gap-2 text-board-bright lg:h-auto" aria-label="Mathematically Alive">
        <Logo size={24} decorative />
        <span className="cond hidden whitespace-nowrap text-[19px] font-bold lg:inline">Mathematically Alive</span>
      </Link>
      <nav aria-label="Site" className="flex shrink-0 gap-0.5 rounded-[9px] border border-board-line bg-btn p-[3px] sm:ml-3">
        {link(teams, "Teams", current === "teams")}
        {link(lab, "Season Lab", current === "lab")}
      </nav>
      <div className="ml-auto flex items-center gap-4">
        {find && find.length > 0 && <TeamSearch teams={find} />}
        <span title={asOf} className="hidden whitespace-nowrap text-[13px] text-board-muted md:inline">{through}</span>
        <LmMark className="relative flex h-11 w-[46px] shrink-0 items-center border-l border-board-line pl-4 text-board-muted transition-colors hover:text-lamp focus-visible:text-lamp" />
      </div>
    </div>
  );
}

const MAX_RESULTS = 8;

/** "Find a team": type to list matching teams (names starting with the words first), Enter opens the first. */
function TeamSearch({ teams }: { teams: FindTeam[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const query = q.trim().toLowerCase();
  const matches = query === "" ? [] : teams
    .flatMap((t) => { const m = teamMatch(query, t.name, t.abbr); return m === null ? [] : [{ ...t, m }]; })
    .sort((a, b) => a.m - b.m || a.name.localeCompare(b.name))
    .slice(0, MAX_RESULTS);
  const go = (id: number) => { setQ(""); setOpen(false); inputRef.current?.blur(); router.push(`/team/${id}`); };
  const shown = open && matches.length > 0;
  return (
    <div className="relative">
      {/* Phones: a search button that opens the field across the bar. */}
      <button type="button" aria-label="Find a team" onClick={() => { setOpen(true); requestAnimationFrame(() => inputRef.current?.focus()); }}
        className={`relative flex h-8 w-8 items-center justify-center rounded-[7px] border border-board-line text-board-muted after:absolute after:-inset-1.5 sm:hidden ${open ? "invisible" : ""}`}>
        <SearchIcon />
      </button>
      <label className={`${open ? "fixed inset-x-3 top-0 z-40 flex" : "hidden"} h-11 items-center gap-2 rounded-[7px] border border-board-line bg-board-deep px-2.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lamp focus-within:border-board-muted sm:static sm:flex sm:h-8 sm:w-52 sm:bg-btn`}>
        <span className="sr-only">Find a team</span>
        <SearchIcon />
        <input ref={inputRef} type="search" value={q} placeholder="Find a team" autoComplete="off"
          role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={shown ? `${listId}-${active}` : undefined}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") { setQ(""); setOpen(false); inputRef.current?.blur(); }
            else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === "Enter" && matches[active]) go(matches[active].id);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-board-bright outline-none placeholder:text-board-muted" />
      </label>
      {shown && (
        <ul id={listId} role="listbox" className="fixed inset-x-3 top-11 z-40 overflow-hidden rounded-md border border-board-line bg-board-deep py-1 shadow-[0_12px_32px_rgba(10,36,26,0.4)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-64">
          {matches.map((t, k) => (
            <li key={t.id} id={`${listId}-${k}`} role="option" aria-selected={k === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(t.id)} onMouseEnter={() => setActive(k)}
                className={`cond flex min-h-11 w-full items-center gap-2.5 px-3 text-left text-base font-bold text-board-bright ${k === active ? "bg-btn-hover" : ""}`}>
                <TeamLogo id={t.id} dark size="20px" />
                <span className="truncate">{t.name}</span>
                {t.abbr && t.abbr.toLowerCase() !== t.name.toLowerCase() && <span className="ml-auto shrink-0 text-xs text-board-muted">{t.abbr}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SearchIcon() {
  return <svg viewBox="0 0 20 20" aria-hidden className="h-4 w-4 shrink-0 text-board-muted"><path d="M8.5 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM13 13l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" /></svg>;
}
