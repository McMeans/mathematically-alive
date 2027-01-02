"use client";
// The Season Lab, design B: the stadium board. Header with what the last pick changed; the playoff field, the games
// left and the conference races side by side (tabs on phones); a pinned team followed as you pick.
import { FitName } from "@/app/FitName";
import Link from "next/link";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { conferenceShort, encodeLabBracket, labOddsChange, labRace, labShareCode, steadyLab, teamMatch, type BracketGame, type BracketSide, type LabBigGame, type LabBracketPicks, type LabConference, type LabFill, type LabLocks, type LabTeamOdds } from "@/core";
import type { LabRequest, LabResponse, LabView } from "@/app/lab.worker";
import { ShareButton } from "@/app/explorer/Share";
import { TeamLogo } from "@/app/explorer/Board";
import { SiteBar, type FindTeam } from "@/app/SiteBar";
import { BOARD_ACTION, BoardButton } from "@/app/BoardButton";
import { Lit } from "@/app/Lit";
import { Colophon } from "@/app/Colophon";

/** The address to share: a link with its own preview image (`/lab/s/<code>`) once there are picks or a filled-in bracket. */
function labLink(): string {
  const q = new URLSearchParams(window.location.search);
  const picks = q.get("picks"), bracket = q.get("bracket");
  return picks || bracket ? `${window.location.origin}/lab/s/${encodeURIComponent(labShareCode(picks, bracket))}` : window.location.href;
}

/** Which bracket a set of bracket picks belongs to: its matchups. */
const bracketKeyOf = (v: LabView) => JSON.stringify(v.playoff?.bracket.map((g) => [g.a, g.b]) ?? []);
/** The bracket's teams, seed 1 first. */
const seedsOf = (v: LabView) => [...(v.playoff?.field ?? [])].sort((a, b) => a.seed - b.seed).map((s) => s.teamId);

/** A game still to play, with the model's odds for each side. */
export type LabGame = {
  id: number; week: number;
  /** The week's first game day: "Nov 14". */
  date: string;
  homeId: number; awayId: number; neutral: boolean;
  /** "SEC" for a conference game, "Nonconference" otherwise. */
  group: string;
  /** Short names of both teams' conferences, for the conference filter. */
  conferences: string[];
  homeOdds: string; awayOdds: string;
};

type Props = {
  initial: LabView;
  /** The games that swing the field most before any pick: one fixed list, whatever the picks. */
  bigGames: LabBigGame[];
  games: LabGame[];
  names: Record<number, string>;
  /** Short names, for phones. */
  abbrs: Record<number, string>;
  /** Teams with a page, by name. */
  teams: FindTeam[];
  paged: number[];
  /** The current ranking's top 25 by team ("#16"): the committee's latest, moved only by real results. Picks never change it. */
  ranks: Record<number, string>;
  /** Each team with a page: its odds with no picks. */
  baseOdds: Record<number, LabTeamOdds>;
  through: string;
  asOf: string;
};

const none = (): LabLocks => ({ games: {}, titles: {}, bracket: {} });
const count = (l: LabLocks) => Object.keys(l.games).length + Object.keys(l.titles).length + Object.keys(l.bracket).length;
/** How long after a pick the run waits for another. Estimates are quick, and the worker skips runs a newer pick replaced. */
const DEBOUNCE_MS = 0;

/** Picks, the worker, the address bar and the pinned team. */
function useLab(initial: LabView) {
  const [locks, setLocks] = useState<LabLocks>(none);
  const [history, setHistory] = useState<LabLocks[]>([]);
  const [view, setView] = useState<LabView>(initial);
  const [refining, setRefining] = useState(false);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  /** The Lab opened from a link with picks, and nothing has changed since. */
  const [fromLink, setFromLink] = useState(false);
  const [focus, setFocusState] = useState<number | null>(null);
  const worker = useRef<Worker | null>(null);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The picks as of the last change, for the worker's replies (its handler sees only the first render).
  const current = useRef<LabLocks>(none());
  const focusRef = useRef<number | null>(null);
  const opening = useRef(0);
  // Each title pick's matchup when it was made: it stands while the conference's two teams stay the same two.
  const titleKeys = useRef<Record<string, string>>({});
  /** Title picks from a link: their matchup is the one under the link's picks, known once those picks' run finishes. */
  const linkTitles = useRef<Set<string>>(new Set());
  const finals = useRef<LabConference[]>(initial.conferences);
  // What the page shows now, for holding the odds a quick run barely moved (its handler sees only the first render).
  const shownView = useRef<LabView>(initial);
  /**
   * A link's filled-in bracket: its code until the worker has read it, then the picks, waiting for the run that shows
   * the bracket they were made on. They apply only if that bracket has the same seeds.
   */
  const linkBracket = useRef<string | LabBracketPicks | null>(null);
  function applyLinkBracket(v: LabView) {
    const b = linkBracket.current;
    if (b === null || typeof b === "string") return;
    linkBracket.current = null;
    if (seedsOf(v).join() === b.seeds.join()) setBracketState({ key: bracketKeyOf(v), picks: b.picks });
    else {
      setNote("Bracket picks cleared: the field changed.");
      dropBracketParam();
    }
  }
  /** Take a link's bracket out of the address once it won't apply, so Share doesn't pass it on. */
  function dropBracketParam() {
    const url = new URL(window.location.href);
    url.searchParams.delete("bracket");
    window.history.replaceState(window.history.state, "", url);
  }

  function setAddress(code: string | null) {
    const url = new URL(window.location.href);
    url.searchParams.delete("games");
    url.searchParams.delete("title");
    if (code) url.searchParams.set("picks", code);
    else url.searchParams.delete("picks");
    window.history.replaceState(window.history.state, "", url);
  }

  function run(next: LabLocks) {
    clearTimeout(timer.current);
    const id = ++latest.current;
    if (count(next) === 0) {
      worker.current?.postMessage({ kind: "reset", id } satisfies LabRequest);
      setView(initial);
      shownView.current = initial;
      finals.current = initial.conferences;
      setRefining(false);
      setFailed(false);
      setAddress(null);
      return;
    }
    setRefining(true);
    setFailed(false);
    timer.current = setTimeout(() => worker.current?.postMessage({ kind: "run", id, locks: next, focus: focusRef.current } satisfies LabRequest), DEBOUNCE_MS);
  }

  useEffect(() => {
    const w = new Worker(new URL("../lab.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<LabResponse>) => {
      const r = e.data;
      if (r.kind === "opened") {
        // A pick made before the link was read wins over the link's pick for the same game.
        const mine = latest.current !== opening.current;
        const l = current.current;
        const next = mine
          ? { games: { ...r.locks.games, ...l.games }, titles: { ...r.locks.titles, ...l.titles }, bracket: { ...r.locks.bracket, ...l.bracket } }
          : r.locks;
        setNote(r.note);
        setFromLink(count(next) > 0);
        for (const c of Object.keys(next.titles)) if (titleKeys.current[c] === undefined) linkTitles.current.add(c);
        current.current = next;
        setLocks(next);
        linkBracket.current = r.bracket && Object.keys(r.bracket.picks).length > 0 ? r.bracket : null;
        if (linkBracket.current === null) dropBracketParam();
        run(next);
        // No picks to run: the bracket is the no-picks one.
        if (count(next) === 0) applyLinkBracket(initial);
        return;
      }
      if (r.kind === "bracketed") {
        setBracketState({ key: r.key, picks: r.picks });
        return;
      }
      if (r.kind === "filled") {
        // Only the latest request's fill: a pick made while it was on its way wins.
        if (r.id !== latest.current) return;
        // The filled games settle the matchups: learn each title pick's matchup afresh from the next full run.
        for (const c of Object.keys(r.locks.titles)) { delete titleKeys.current[c]; linkTitles.current.add(c); }
        update(r.locks);
        return;
      }
      if (r.id !== latest.current) return; // a newer pick is on its way
      if (r.kind === "result") {
        // An estimate keeps the shown odds the pick barely moved: its smaller sample's noise would only bounce them.
        const shown = r.held ? steadyLab(shownView.current, r.view, r.held) : r.view;
        setView(shown);
        shownView.current = shown;
        finals.current = r.view.conferences;
        setAddress(r.code);
        if (r.final) {
          setRefining(false);
          applyLinkBracket(r.view);
          for (const c of linkTitles.current) {
            const f = r.view.conferences.find((x) => x.conference === c)?.final;
            if (f) titleKeys.current[c] = f.key;
          }
          linkTitles.current.clear();
        }
        // A title pick whose matchup changed no longer stands: clear it, and say so.
        const cleared = Object.keys(current.current.titles).filter((c) => {
          const key = titleKeys.current[c];
          const f = r.view.conferences.find((x) => x.conference === c)?.final;
          return key !== undefined && f !== undefined && f !== null && f.key !== key;
        });
        if (r.final && cleared.length > 0) {
          const titles = { ...current.current.titles };
          for (const c of cleared) { delete titles[c]; delete titleKeys.current[c]; }
          update({ ...current.current, titles });
          setNote(`${cleared.map((c) => r.view.conferences.find((x) => x.conference === c)!.name).join(" and ")} title pick cleared: the matchup changed.`);
        }
      } else {
        setRefining(false);
        setFailed(true);
      }
    };
    w.onerror = w.onmessageerror = () => {
      setRefining(false);
      setFailed(true);
    };
    worker.current = w;
    // A shared link: the Lab's own picks (`?picks=`), or a team page's (`?games=`, `?title=ACC~97`, and `?team=` to pin).
    const params = new URLSearchParams(window.location.search);
    const picks = params.get("picks");
    const games = params.get("games");
    const title = params.get("title"); // checked in the worker: a stale or hand-edited pick is dropped
    const bracket = params.get("bracket");
    linkBracket.current = bracket;
    const team = Number(params.get("team"));
    if (Number.isInteger(team) && team > 0) {
      focusRef.current = team;
      queueMicrotask(() => setFocusState(team));
    }
    if (picks !== null || games !== null || title !== null || bracket !== null) {
      opening.current = ++latest.current;
      w.postMessage({ kind: "open", id: opening.current, picks, games, title, bracket } satisfies LabRequest);
    }
    return () => { clearTimeout(timer.current); w.terminate(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on load: the worker and a shared link's picks
  }, []);

  function update(next: LabLocks) {
    // The picks before this change, from the ref: a fill arrives in the worker handler, which sees only the first render.
    const prev = current.current;
    setHistory((h) => [...h.slice(-49), prev]);
    current.current = next;
    setLocks(next);
    setNote("");
    setFromLink(false);
    run(next);
  }
  function fill(how: LabFill) {
    clearTimeout(timer.current);
    setRefining(true);
    worker.current?.postMessage({ kind: "fill", id: ++latest.current, locks: current.current, how } satisfies LabRequest);
  }
  /** Pick a conference's title-game winner; picking the current one clears it. Remembers the matchup it was made in. */
  function pickTitle(conference: string, winner: number) {
    const titles = { ...locks.titles };
    if (titles[conference] === winner) {
      delete titles[conference];
      delete titleKeys.current[conference];
    } else {
      titles[conference] = winner;
      const f = view.conferences.find((c) => c.conference === conference)?.final;
      if (f) titleKeys.current[conference] = f.key;
    }
    update({ ...locks, titles });
  }
  function undo() {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setNote("");
    setFromLink(false);
    current.current = prev;
    setLocks(prev);
    run(prev);
  }
  function pickGame(gameId: number, winner: number) {
    const games = { ...locks.games };
    if (games[gameId] === winner) delete games[gameId];
    else games[gameId] = winner;
    update({ ...locks, games });
  }
  /**
   * Pick a bracket game's winner; picking the current one clears it. Changing or clearing a pick also clears the
   * later picks that team was carried into, which no longer have it in their game.
   */
  // Bracket picks are the visitor's own fill-in of the projected bracket: shown only, never run, so the field and
  // seeds stay put. They belong to the bracket they were made on, and drop when other picks reseed it.
  const bracketKey = bracketKeyOf(view);
  const [bracketState, setBracketState] = useState<{ key: string; picks: Record<number, number> }>({ key: "", picks: {} });
  const bracketPicks = bracketState.key === bracketKey ? bracketState.picks : {};
  // The address carries the filled-in bracket (`?bracket=`), so Share and a reload keep it. A link's bracket stays in
  // the address while it waits for its run.
  const bracketCode = view.playoff && Object.keys(bracketPicks).length > 0 ? encodeLabBracket({ seeds: seedsOf(view), picks: bracketPicks }) : null;
  useEffect(() => {
    if (bracketCode === null && linkBracket.current !== null) return;
    const url = new URL(window.location.href);
    if (bracketCode) url.searchParams.set("bracket", bracketCode);
    else url.searchParams.delete("bracket");
    window.history.replaceState(window.history.state, "", url);
  }, [bracketCode]);
  function pickBracket(bracket: BracketGame[], index: number, winner: number) {
    const picks = { ...bracketPicks };
    const old = picks[index];
    if (old === winner) delete picks[index];
    else picks[index] = winner;
    if (old !== undefined) {
      const queue = [index];
      while (queue.length > 0) {
        const from = queue.shift()!;
        for (const g of bracket) {
          const fed = [g.a, g.b].some((s) => "winnerOf" in s && s.winnerOf === from);
          if (fed && picks[g.index] === old) {
            delete picks[g.index];
            queue.push(g.index);
          }
        }
      }
    }
    setBracketState({ key: bracketKey, picks });
  }
  /** Pin a team (null unpins); with picks on the board, its odds come from a fresh run. */
  function pin(team: number | null) {
    focusRef.current = team;
    setFocusState(team);
    // The address follows the pin, so a reload keeps an unpinned team unpinned.
    const url = new URL(window.location.href);
    if (team === null) url.searchParams.delete("team");
    else url.searchParams.set("team", String(team));
    window.history.replaceState(window.history.state, "", url);
    if (team !== null && count(current.current) > 0) run(current.current);
  }
  const status = failed ? "Couldn’t update. Showing the last result." : refining ? "Refining…" : "";
  return { locks, view, status, refining, note, fromLink, focus, canUndo: history.length > 0, pickGame, pickTitle, pickBracket, bracketPicks, fill, undo, pin,
    resetBracket: () => setBracketState({ key: "", picks: {} }),
    /** Play out the bracket's open games once, its picks kept. */
    simulateBracket: () => view.playoff && worker.current?.postMessage({ kind: "bracket", id: 0, games: view.playoff.bracket, picked: bracketPicks, seed: Math.floor(Math.random() * 2 ** 31) } satisfies LabRequest),
    reset: () => { setBracketState({ key: "", picks: {} }); update(none()); } };
}

/** The left pane: the projected field, the ranking or the conference races. */
type LeftView = "seeds" | "top25" | "races";
/** The right pane: the games left, or the playoff bracket. */
type RightView = "season" | "playoff";
/** Phones show one pane at a time, through five tabs. */
const PHONE_TABS: { id: LeftView | RightView; label: string; pane: "left" | "right" }[] = [
  { id: "seeds", label: "Seeds", pane: "left" }, { id: "top25", label: "Top 25", pane: "left" }, { id: "races", label: "Races", pane: "left" },
  { id: "season", label: "Season", pane: "right" }, { id: "playoff", label: "Playoff", pane: "right" },
];

const PIN_ICON = <svg viewBox="0 0 16 16" aria-hidden className="h-3.5 w-3.5"><path d="M6 1.5h4l-.6 4.2 2.6 2.6v1.2H8.6V15H7.4V9.5H4V8.3l2.6-2.6z" fill="currentColor" /></svg>;

export function Lab({ initial, bigGames, games, names, abbrs, teams, paged, ranks, baseOdds, through, asOf }: Props) {
  const { locks, view, status, refining, note, fromLink, focus, canUndo, pickGame, pickTitle, pickBracket, bracketPicks, fill, undo, pin, reset, resetBracket, simulateBracket } = useLab(initial);
  const [left, setLeft] = useState<LeftView>("seeds");
  const [right, setRight] = useState<RightView>("season");
  const [pane, setPane] = useState<"left" | "right">("left");
  const pagedSet = useMemo(() => new Set(paged), [paged]);
  const name = (id: number) => names[id] ?? `Team ${id}`;
  const picks = count(locks);
  const before = focus !== null ? baseOdds[focus] ?? null : null;
  const now = focus === null ? null : picks === 0 ? before : view.focus?.teamId === focus ? view.focus : before;
  const headline = note || view.changes?.headline || "";
  const lines = view.changes?.lines ?? [];
  const idle = fromLink && picks > 0 && view.picks > 0 ? view.loaded : "Pick a game, or fill the rest.";
  // Picks carry one way, from a team page into the Lab (`?games=`, `?title=`), never back: the team page opens clean.
  const teamPage = focus === null ? "/" : `/team/${focus}`;
  const unpin = () => pin(null);
  const focusConference = focus === null ? null : view.conferences.find((c) => c.standings.some((s) => s.teamId === focus))?.conference ?? null;

  return (
    <div className="flex min-h-dvh flex-col lg:tall:h-dvh lg:tall:overflow-hidden">
      <header className="board-dots sticky top-0 z-30 text-board-text lg:tall:static">
        <SiteBar current="lab" teams={focus !== null ? teamPage : "/"} lab="/lab" through={through} asOf={asOf} find={teams} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 px-3.5 py-2.5 md:px-6 md:py-3.5">
          <div className="hidden lg:block">
            <h1 className="cond flex items-center gap-2.5 text-[32px] font-extrabold uppercase leading-none text-board-bright">Season Lab</h1>
            <p className="mt-1 text-sm text-board-muted">Play out the rest of the season.</p>
          </div>
          <div aria-live="polite" className="order-5 flex min-w-0 flex-[1_0_100%] items-center border-t border-board-line pt-2.5 md:hidden">
            {!note && lines.length > 0 ? (
              <p key={headline} title={headline} className="cond min-w-0 truncate motion-safe:animate-rise text-sm font-bold leading-none text-board-bright">
                {/* One rhythm: 6px after the label (its trailing letter-spacing taken back), 3px between a seed and its team. */}
                {lines.map((l, i) => (
                  <span key={l.label}>
                    {i > 0 && <span aria-hidden className="mx-2 text-board-muted">·</span>}
                    <span className={`mr-[calc(0.375rem-0.1em)] text-xs ${l.label === "In" || l.label === "Up" ? "text-root" : "text-drop"}`}>{l.label}</span>
                    {l.teams.map((t, k) => (
                      <span key={k}>{k > 0 && <span className="mr-1 text-board-muted">,</span>}{t.seed !== null && <span className="mr-[3px] text-[0.74em] text-board-muted">{t.seed}</span>}{t.name}</span>
                    ))}
                    {l.more > 0 && <span className="ml-1 text-board-muted">+{l.more}</span>}
                  </span>
                ))}
              </p>
            ) : (
              <span key={headline || idle} className={`min-w-0 truncate motion-safe:animate-rise text-sm ${note ? "cond font-bold text-lamp" : headline ? "text-board-bright" : "text-board-muted"}`}>{headline || idle}</span>
            )}
          </div>
          <div aria-live="polite" className="hidden min-w-0 md:block md:flex-1">
            {headline ? (
              <div key={headline} className="motion-safe:animate-rise">
                <small className="cond block text-xs font-bold text-board-muted">{note ? "Note" : "Field change"}</small>
                {!note && lines.length > 0 ? lines.map((l) => (
                  <p key={l.label} title={headline} className="cond flex min-w-0 items-baseline gap-2 text-lg font-bold leading-[1.2] text-board-bright">
                    <span className={`w-9 shrink-0 text-xs ${l.label === "In" || l.label === "Up" ? "text-root" : "text-drop"}`}>{l.label}</span>
                    <span className="truncate">{l.teams.map((t, k) => (
                      <span key={k}>{k > 0 && " · "}{t.seed !== null && <span className="mr-1 text-[0.74em] text-board-muted">{t.seed}</span>}{t.name}</span>
                    ))}{l.more > 0 && <span className="text-board-muted"> +{l.more}</span>}</span>
                  </p>
                )) : <b title={headline} className="cond line-clamp-2 text-xl font-bold leading-[1.15] text-board-bright">{headline}</b>}
              </div>
            ) : <span className="text-[15px] text-board-muted">{idle}</span>}
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2.5 md:flex-none">
            <Lit value={String(picks)} className="text-[30px] text-board-bright md:text-[40px]" />
            <span className="cond text-sm font-bold leading-tight text-board-muted">
              Season picks
              <span className={`block font-sans text-xs font-medium ${refining ? "text-lamp" : "hidden md:block"}`}>{status || view.summary.split(" · ").at(-1)}</span>
            </span>
          </div>
          <div className="flex gap-1.5">
            <BoardButton kind="undo" onClick={undo} disabled={!canUndo} />
            <BoardButton kind="reset" onClick={reset} disabled={picks === 0 && Object.keys(bracketPicks).length === 0} />
            <ShareButton board label="Share" link={labLink} className={picks === 0 && Object.keys(bracketPicks).length === 0 ? "opacity-55" : ""} />
          </div>
        </div>
        {/* The pinned team, followed as you pick; or a way to pin one. */}
        <div className="hidden min-h-14 items-center gap-5 border-t border-board-line bg-board-deep px-6 py-2 md:flex">
          {focus !== null && now && before ? (
            <>
              <span className="cond flex items-center gap-2 text-[19px] font-bold text-board-bright"><TeamLogo id={focus} dark size="22px" />{name(focus)}</span>
              <PinOdds label="Playoff" before={before.playoffText} after={now.playoffText} change={labOddsChange(before.playoff, now.playoff)} />
              {now.titleGame !== null && <PinOdds label={now.raceLabel} before={before.titleGameText} after={now.titleGameText} change={labOddsChange(before.titleGame, now.titleGame)} />}
              <span className="flex-1" />
              <Link href={teamPage} className={`${BOARD_ACTION} border-board-line bg-btn text-board-bright hover:bg-btn-hover`}>{abbrs[focus] ?? name(focus)} path</Link>
              <PinPicker teams={teams} label="Pin another" onPin={pin} />
              <button type="button" onClick={unpin} aria-label={`Unpin ${name(focus)}`} title="Unpin" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-[7px] text-board-muted hover:bg-btn-hover hover:text-board-bright">
                <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            </>
          ) : (
            <>
              <span className="text-sm text-board-muted">No team pinned. Pin one to follow its odds as you pick.</span>
              <span className="flex-1" />
              <PinPicker teams={teams} label="Pin a team" onPin={pin} />
            </>
          )}
        </div>
        <div role="tablist" aria-label="Season Lab" className="flex border-t border-board-line px-1.5 md:px-4 lg:tall:hidden">
          {PHONE_TABS.map((t) => {
            const on = t.pane === pane && (t.pane === "left" ? left === t.id : right === t.id);
            return (
              <button key={t.id} role="tab" type="button" aria-selected={on}
                onClick={() => { setPane(t.pane); if (t.pane === "left") setLeft(t.id as LeftView); else setRight(t.id as RightView); window.scrollTo(0, 0); }}
                className={`cond h-11 flex-1 border-b-[3px] text-[15px] font-bold transition-colors duration-200 ${on ? "border-lamp text-board-bright" : "border-transparent text-board-muted hover:text-board-bright"}`}>
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Two panes: the field, ranking or races on the left; the games left or the bracket on the right, the same
          widths for both. Phones show one at a time. */}
      <div className={`grid flex-1 grid-cols-[minmax(0,1fr)] lg:tall:min-h-0 lg:tall:grid-cols-[380px_minmax(0,1fr)] ${focus !== null ? "pb-24 md:pb-0" : ""}`}>
        <section aria-label="Field, ranking and races" className={`scroll-thin motion-safe:animate-rise bg-paper p-3.5 pb-10 md:p-5 lg:tall:block lg:tall:overflow-y-auto lg:tall:border-r lg:tall:border-rule ${pane === "left" ? "" : "hidden"}`}>
          <div className="mb-4 hidden lg:tall:block">
            <Seg label="Left pane" value={left} onChange={setLeft} options={[{ id: "seeds", label: "CFP Seeds" }, { id: "top25", label: "Top 25" }, { id: "races", label: "Races" }]} />
          </div>
          {left === "races" ? (
            <MarksContext.Provider value={ranks}>
              <Races conferences={view.conferences} name={name} abbr={(id) => abbrs[id] ?? name(id)} paged={pagedSet} focus={focus} />
            </MarksContext.Provider>
          ) : (
            <Field view={view} ranks={ranks} fieldView={left} name={name} abbr={(id) => abbrs[id] ?? name(id)} focus={focus} focusOdds={now} />
          )}
        </section>
        <section aria-label="Games and bracket" className={`scroll-thin motion-safe:animate-rise p-3.5 pb-10 md:p-5 lg:tall:block lg:tall:overflow-y-auto ${pane === "right" ? "" : "hidden"}`}>
          <div className="mb-4 hidden max-w-sm lg:tall:block">
            <Seg label="Right pane" value={right} onChange={setRight} options={[{ id: "season", label: "Regular season" }, { id: "playoff", label: "Playoff" }]} />
          </div>
          {right === "season" ? (
            <MarksContext.Provider value={ranks}>
              <Games games={games} picked={locks.games} titles={locks.titles} conferences={view.conferences} name={name} abbr={(id) => abbrs[id] ?? name(id)}
                onPick={pickGame} onTitle={pickTitle} open={view.open} onFill={fill} big={bigGames} focus={focus} focusConference={focusConference} />
            </MarksContext.Provider>
          ) : view.playoff ? (
            <>
              <PaneHeading id="bracket-h" right={
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={simulateBracket} disabled={Object.keys(bracketPicks).length >= view.playoff.bracket.length} className={PANE_ACTION}>Simulate</button>
                  <button type="button" onClick={resetBracket} disabled={Object.keys(bracketPicks).length === 0}
                    className={`${PANE_ACTION} ${Object.keys(bracketPicks).length > 0 ? "!border-lamp !bg-lamp !text-plate-ink hover:!bg-lamp-hover" : ""}`}>Reset</button>
                  <ShareButton label="Share bracket" link={labLink} />
                </div>
              }>Bracket</PaneHeading>
              <p className="mb-3 text-[13px] text-ink-muted">The projected field, seeded. Tap a team to move it on, or simulate the rest.</p>
              <div className="motion-safe:animate-rise">
                <Bracket games={view.playoff.bracket} picked={bracketPicks} abbr={(id) => abbrs[id] ?? name(id)} name={name}
                  onPick={(g, w) => view.playoff && pickBracket(view.playoff.bracket, g, w)} />
              </div>
            </>
          ) : <p className="text-sm text-ink-muted">This season&rsquo;s playoff isn&rsquo;t simulated.</p>}
        </section>
      </div>

      {focus !== null && now && before && (
        <Dock team={focus} name={name(focus)} abbr={abbrs[focus] ?? name(focus)} before={before} now={now} teamPage={teamPage} onUnpin={unpin} />
      )}
    </div>
  );
}

/** One of the pinned team's odds in the strip: the number, and what the picks moved it by (green up, red down). */
function PinOdds({ label, before, after, change }: { label: string; before: string; after: string; change: string | null }) {
  return (
    <span className="flex items-baseline gap-1.5 whitespace-nowrap">
      <small className="cond text-[13px] font-semibold text-board-muted">{label}</small>
      {before !== after && <s className="plate text-sm text-board-muted">{before}</s>}
      <b className="plate text-[19px] text-board-bright">{after}</b>
      {before !== after && change && <em className={`plate text-sm not-italic ${change.startsWith("+") ? "text-root" : "text-drop"}`}>{change}</em>}
    </span>
  );
}

/** A team to pin, from every team with a page: a native list laid invisibly over the button, so phones get the OS picker. */
function PinPicker({ teams, label, onPin }: { teams: FindTeam[]; label: string; onPin: (team: number) => void }) {
  const sorted = useMemo(() => [...teams].sort((a, b) => a.name.localeCompare(b.name)), [teams]);
  return (
    <span className={`${BOARD_ACTION} relative border-board-line bg-btn text-board-bright focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lamp hover:bg-btn-hover`}>
      {label}
      <select aria-label={label} value="" onChange={(e) => e.target.value && onPin(Number(e.target.value))} className="absolute inset-0 cursor-pointer opacity-0">
        <option value="" disabled>Pick a team</option>
        {sorted.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </span>
  );
}

/** Phones: the pinned team as a ticket docked at the bottom, in thumb reach; it opens upward. */
function Dock({ team, name, abbr, before, now, teamPage, onUnpin }: { team: number; name: string; abbr: string; before: LabTeamOdds; now: LabTeamOdds; teamPage: string; onUnpin: () => void }) {
  const [open, setOpen] = useState(false);
  const shown = `${now.playoffText}|${now.titleGameText}`;
  const [flash, setFlash] = useState(shown);
  const bump = flash !== shown;
  useEffect(() => {
    if (!bump) return;
    const t = setTimeout(() => setFlash(shown), 900);
    return () => clearTimeout(t);
  }, [bump, shown]);
  const delta = (a: number | null, b: number | null) => labOddsChange(a, b);
  const dp = delta(before.playoff, now.playoff), dt = delta(before.titleGame, now.titleGame);
  return (
    <div className="board-dots fixed inset-x-2.5 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-[10px] text-board-bright shadow-[0_8px_24px_rgba(10,36,26,0.35),0_1px_3px_rgba(10,36,26,0.3)] md:hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex min-h-14 w-full items-center gap-2.5 px-3 py-2 text-left ${bump ? "bump" : ""}`}>
        <span className="text-lamp">{PIN_ICON}</span>
        <TeamLogo id={team} dark size="24px" />
        <span className="cond text-lg font-extrabold">{abbr}</span>
        <DockNum label="Playoff" value={now.playoffText} delta={dp} />
        {now.titleGame !== null && <DockNum label={now.raceLabel} value={now.titleGameText} delta={dt} />}
        <svg viewBox="0 0 16 16" aria-hidden className={`ml-auto h-[18px] w-[18px] text-board-muted transition-transform ${open ? "" : "rotate-180"}`}><path d="M4 10l4-4 4 4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <div className="border-t border-board-line px-3 pb-3 motion-safe:animate-rise">
          <p className="my-2.5 text-[13px] text-board-text">{name} before your picks: playoff {before.playoffText}{before.titleGame !== null && `, ${before.raceLabel === "Title game" ? "title game" : before.raceLabel} ${before.titleGameText}`}.</p>
          <div className="flex gap-2">
            <Link href={teamPage} className="cond flex h-11 flex-1 items-center justify-center rounded-[7px] border border-board-line text-base font-bold">{name}’s page <span className="ml-1.5 text-lamp">→</span></Link>
            <button type="button" onClick={onUnpin} className="cond h-11 flex-1 rounded-[7px] border border-board-line text-base font-bold">Unpin</button>
          </div>
        </div>
      )}
    </div>
  );
}

function DockNum({ label, value, delta }: { label: string; value: string; delta: string | null }) {
  return (
    <span className="ml-1.5 grid grid-cols-[auto_auto] items-baseline gap-x-1">
      <small className="cond col-span-2 text-[11px] font-bold text-board-muted">{label}</small>
      <b className="plate text-[22px]">{value}</b>
      {delta && <em className={`cond text-sm font-bold not-italic ${delta.startsWith("+") ? "text-root" : "text-drop"}`}>{delta}</em>}
    </span>
  );
}

/**
 * Rows that glide to their new place when the order changes, and rise in when they're new. Mark each row with
 * `data-flip="<key>"` under the returned ref; a key may move between lists under the same ref (field to bubble).
 * Positions are measured against the container, so scrolling never reads as a move. Skipped while the container is
 * hidden (a phone tab) and under reduced motion.
 */
function useFlip<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const top = box.getBoundingClientRect();
    if (top.height === 0) { last.current = new Map(); return; }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const before = last.current;
    const next = new Map<string, number>();
    for (const el of box.querySelectorAll<HTMLElement>("[data-flip]")) {
      const key = el.dataset.flip!;
      // Where the row sits in layout, without a glide still running on it (that glide's offset is `moving`).
      const moving = new DOMMatrixReadOnly(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform).m42;
      const y = el.getBoundingClientRect().top - top.top - moving;
      next.set(key, y);
      if (reduce || before.size === 0) continue;
      const was = before.get(key);
      if (was === undefined) el.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      else if (Math.abs(was - y) > 1) {
        // A row moved again mid-glide starts from where it is on screen, not from its last resting place.
        for (const a of el.getAnimations()) a.cancel();
        el.animate([{ transform: `translateY(${was - y + moving}px)` }, { transform: "none" }], { duration: 360, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      }
    }
    last.current = next;
  });
  return ref;
}

/** A plain action on the page ground, beside a pane's heading: the bracket's Simulate and Reset, sized like Share. */
const PANE_ACTION = "cond press flex min-h-11 shrink-0 items-center rounded-[7px] border border-rule bg-board-deep px-3 text-[15px] font-bold text-ink hover:bg-btn-hover disabled:opacity-45 lg:min-h-10";

/** A heading for one of the three panes. */
function PaneHeading({ id, children, right }: { id: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2.5">
      <h2 id={id} className="cond text-[26px] font-extrabold leading-tight text-ink">{children}</h2>
      {right}
    </div>
  );
}

function Seg<T extends string>({ options, value, onChange, label }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="seg">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className="cond press h-11 flex-1 whitespace-nowrap px-3 text-base font-bold lg:h-9">
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The projected field (seeds), its bracket, or the projected top 25. */
function Field({ view, ranks, fieldView, name, abbr, focus, focusOdds }: {
  view: LabView; ranks: Record<number, string>; fieldView: "seeds" | "top25"; name: (id: number) => string; abbr: (id: number) => string;
  focus: number | null; focusOdds: LabTeamOdds | null;
}) {
  const p = view.playoff;
  // Seeds that skip the first round: the top 8 of 24, the top 4 of 12.
  const byes = (p?.field.length ?? 0) > 12 ? 8 : 4;
  const pct = (id: number) => view.fieldTexts[id] ?? "—";
  const inField = new Set(p?.field.map((s) => s.teamId) ?? []);
  const onBubble = new Set(p?.bubble.map((b) => b.teamId) ?? []);
  const [all, setAll] = useState(false);
  const flip = useFlip<HTMLDivElement>();
  const flipRanks = useFlip<HTMLDivElement>();
  /** Fold the whole ranking from its foot, then return focus and view to the toggle under #25. */
  const foldBack = () => {
    setAll(false);
    requestAnimationFrame(() => {
      const t = document.getElementById("rank-toggle");
      t?.focus({ preventScroll: true });
      t?.scrollIntoView({ block: "center" });
    });
  };
  const row = (r: LabView["live"][number], tag?: string) => (
    <FieldRow key={r.teamId} flip={`t${r.teamId}`} seed={r.rank} id={r.teamId} name={name(r.teamId)} abbr={abbr(r.teamId)} record={view.records[r.teamId]} me={r.teamId === focus}
      odds={r.change > 0 ? `▲${r.change}` : r.change < 0 ? `▼${-r.change}` : ""} tone={r.change > 0 ? "text-root" : "text-drop"}
      tag={tag ?? (r.committeeRank === null && r.rank <= view.live.length ? "Unranked" : undefined)} />
  );
  /** The pinned team when it ranks below the folded list: shown under it, as the seeds view shows it under the bubble. */
  const pinnedBelow = focus === null || view.live.some((r) => r.teamId === focus) ? null : view.liveAll.find((r) => r.teamId === focus) ?? null;
  return (
    <>
      <PaneHeading id="field-h">{fieldView === "top25" ? "Top 25" : p?.heading ?? "Playoff field"}</PaneHeading>
      <p className="mb-3 text-[13px] text-ink-muted">Our model, not the committee.</p>
      {fieldView === "seeds" && p && (
        <div ref={flip} className="motion-safe:animate-rise">
          <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5 text-board-text">
            <p className="cond flex justify-between px-3.5 pb-1 pt-1.5 text-[13px] font-semibold text-board-muted">Byes<span>Chance in</span></p>
            {p.field.map((s, k) => (
              <div key={s.teamId}>
                {k === byes && <><div className="mx-3.5 mb-1.5 mt-2 h-px bg-board-line" /><p className="cond px-3.5 pb-1 text-[13px] font-semibold text-board-muted">First round</p></>}
                <FieldRow flip={`t${s.teamId}`} seed={s.seed} id={s.teamId} rank={ranks[s.teamId]} name={name(s.teamId)} abbr={abbr(s.teamId)} record={view.records[s.teamId]} odds={pct(s.teamId)} me={s.teamId === focus} bid={s.tag} />
              </div>
            ))}
          </div>
          {p.bubble.length > 0 && (
            <>
              <h3 className="cond mb-0.5 mt-4 text-[17px] font-extrabold">{p.bubbleTitle}</h3>
              <p className="mb-2 text-[13px] text-ink-muted">{p.bubbleNote}</p>
              <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5">
                {p.bubble.map((b) => <FieldRow key={b.teamId} flip={`t${b.teamId}`} id={b.teamId} rank={ranks[b.teamId]} name={name(b.teamId)} abbr={abbr(b.teamId)} record={view.records[b.teamId]} odds={pct(b.teamId)} me={b.teamId === focus} />)}
                {focus !== null && focusOdds && !inField.has(focus) && !onBubble.has(focus) && !p.g6?.teams.some((t) => t.teamId === focus) && (
                  <div className="mt-1 border-t border-dashed border-board-line pt-1">
                    <FieldRow flip={`t${focus}`} id={focus} rank={ranks[focus]} name={name(focus)} abbr={abbr(focus)} record={view.records[focus]} odds={focusOdds.playoffText} me tag="Pinned" />
                  </div>
                )}
              </div>
            </>
          )}
          {p.g6 && p.g6.teams.length > 0 && (
            <>
              <h3 className="cond mb-0.5 mt-4 text-[17px] font-extrabold">{p.g6.title}</h3>
              <p className="mb-2 text-[13px] text-ink-muted">{p.g6.note}</p>
              <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5">
                {p.g6.teams.map((t) => (
                  <FieldRow key={t.teamId} flip={`g${t.teamId}`} id={t.teamId} rank={ranks[t.teamId]} name={name(t.teamId)} abbr={abbr(t.teamId)}
                    record={view.records[t.teamId]} odds={pct(t.teamId)} me={t.teamId === focus} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {fieldView === "top25" && (
        <div ref={flipRanks} className="motion-safe:animate-rise">
          <p className="mb-2 text-[13px] text-ink-muted">The committee&rsquo;s latest ranking, moved by results since and your picks. Arrows show the move from the current ranking.</p>
          <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5">
            {view.live.map((r) => row(r))}
            {!all && pinnedBelow && (
              <div className="mt-1 border-t border-dashed border-board-line pt-1">
                {row(pinnedBelow, "Pinned")}
              </div>
            )}
            {view.liveAll.length > view.live.length && (
              <RankToggle id="rank-toggle" open={all} label={all ? `${view.topLabel} ▴` : `${view.allLabel} ▾`} onClick={() => setAll(!all)} />
            )}
            {all && view.liveAll.slice(view.live.length).map((r) => row(r))}
            {all && <RankToggle open label={`${view.topLabel} ▴`} name={view.backLabel} onClick={foldBack} />}
          </div>
        </div>
      )}
      {!p && <p className="text-sm text-ink-muted">This season&rsquo;s playoff isn&rsquo;t simulated.</p>}
    </>
  );
}

/** A dashed line with a centred control that opens or folds the whole ranking. */
function RankToggle({ id, open, label, name, onClick }: { id?: string; open: boolean; label: string; name?: string; onClick: () => void }) {
  return (
    <button id={id} type="button" aria-expanded={open} aria-label={name} onClick={onClick}
      className="cond group mx-3.5 mb-1 mt-1.5 flex min-h-11 w-[calc(100%-1.75rem)] items-center gap-2 lg:min-h-0 text-[13px] font-semibold text-board-bright">
      <span className="flex-1 border-t border-dashed border-board-line" />
      <span className="underline decoration-board-muted underline-offset-2 group-hover:decoration-board-bright">{label}</span>
      <span className="flex-1 border-t border-dashed border-board-line" />
    </button>
  );
}

/**
 * A team in a pane's list: seed (or rank), logo, name with its rank and record, then its odds. `bid`: the automatic bid
 * it holds ("SEC", "G6"), as a tag right after the record. Rows stay one line: a name that would wrap gives way to the
 * team's abbreviation.
 */
function FieldRow({ flip, seed, id, rank, name, abbr, record, odds, me, tag, tone, bid }: { flip?: string; seed?: number; id: number; rank?: string; name: string; abbr?: string; record?: string; odds: string; me?: boolean; tag?: string; tone?: string; bid?: string | null }) {
  return (
    <div data-flip={flip} className={`grid min-h-[34px] grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 py-1 transition-colors duration-300 ${me ? "bg-me shadow-[inset_3px_0_0_var(--color-lamp)]" : ""}`}>
      <Lit value={seed === undefined ? "" : String(seed)} className={`text-right text-[17px] ${me ? "text-lamp" : "text-board-text"}`} />
      <span className={`@container cond flex min-w-0 items-center gap-1.5 text-[17px] font-bold ${me ? "text-lamp" : "text-board-bright"}`}>
        <TeamLogo id={id} dark={false} size="18px" />
        <FitName name={name} abbr={abbr} rank={rank} record={record} bid={bid ?? tag ?? null} />
      </span>
      <Lit value={odds} className={`text-[15px] ${tone ?? (me ? "text-lamp" : "text-board-bright")}`} />
    </div>
  );
}

/** Round headings where five rounds share the pane (24 teams). */
const SHORT_ROUND: Record<BracketGame["round"], string> = { "First round": "Round 1", "Second round": "Round 2", Quarterfinal: "Quarters", Semifinal: "Semis", Final: "Final" };

/**
 * The bracket, a column per round, each game level with the games that feed it: a first-round game beside the
 * quarterfinal its winner plays in, a semifinal centred on its two quarterfinals. Lines join each game to the one its
 * winner plays in, emerald once that game is picked; the champion sits under the final. Any known team can be picked
 * to win, even before its opponent is.
 */
function Bracket({ games, picked, abbr, name, onPick }: {
  games: BracketGame[]; picked: Record<number, number>; abbr: (id: number) => string; name: (id: number) => string;
  onPick: (gameIndex: number, winner: number) => void;
}) {
  // A picked winner carries its seed into the next round.
  const seedOf = new Map(games.flatMap((g) => [g.a, g.b]).flatMap((s) => ("teamId" in s ? [[s.teamId, s.seed] as const] : [])));
  const known = (s: BracketSide): { teamId: number; seed: number | null } | null =>
    "teamId" in s ? s : picked[s.winnerOf] !== undefined ? { teamId: picked[s.winnerOf], seed: seedOf.get(picked[s.winnerOf]) ?? null } : null;
  const byIndex = new Map(games.map((g) => [g.index, g]));
  // An open slot names the two teams that could fill it: "ALA / BOIS".
  const feed = (s: BracketSide) => {
    if ("teamId" in s) return "";
    const g = byIndex.get(s.winnerOf);
    const a = g && known(g.a), b = g && known(g.b);
    if (!a || !b) return "TBD";
    return <span title={`${name(a.teamId)} or ${name(b.teamId)}`}>{abbr(a.teamId)} / {abbr(b.teamId)}</span>;
  };
  const rounds = [...new Set(games.map((g) => g.round))];
  // Rows, walked down from the final: a game fed by two games spans their rows; one with a team already in it (a
  // first-round bye) takes one row, and the game feeding its other side sits in that same row.
  const place = new Map<number, { row: number; span: number }>();
  let rows = 0;
  const walk = (g: BracketGame): { row: number; span: number } => {
    const feeders = [g.a, g.b].flatMap((s) => ("winnerOf" in s ? [byIndex.get(s.winnerOf)!] : []));
    let at: { row: number; span: number };
    if (feeders.length === 2) {
      const [x, y] = feeders.map(walk);
      at = { row: x.row, span: y.row + y.span - x.row };
    } else {
      at = { row: rows++, span: 1 };
      for (const f of feeders) place.set(f.index, at);
    }
    place.set(g.index, at);
    return at;
  };
  const final = games[games.length - 1];
  walk(final);
  const champion = picked[final.index] as number | undefined;

  // The lines, measured from the laid-out games: out of a game's right edge at its middle, across half the gap, then
  // up or down to the middle of the game it feeds. A card is an odd number of pixels tall with its divider in the middle,
  // and the 21px gap keeps every round's middle on a whole pixel, so a line always meets a divider. Remeasured
  // whenever the box resizes (fonts, the pane, a phone turn).
  const box = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<number, HTMLDivElement>());
  const [wires, setWires] = useState<{ key: number; d: string }[]>([]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const origin = el.getBoundingClientRect();
      const mid = (r: DOMRect) => r.top - origin.top + r.height / 2;
      const next: { key: number; d: string }[] = [];
      for (const g of games) {
        const to = cells.current.get(g.index)?.getBoundingClientRect();
        if (!to) continue;
        for (const s of [g.a, g.b]) {
          if (!("winnerOf" in s)) continue;
          const from = cells.current.get(s.winnerOf)?.getBoundingClientRect();
          if (!from) continue;
          const x1 = from.right - origin.left, x2 = to.left - origin.left, xm = Math.floor((x1 + x2) / 2) + 0.5;
          next.push({ key: s.winnerOf, d: `M${x1} ${mid(from)}H${xm}V${mid(to)}H${x2}` });
        }
      }
      setWires(next);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [games]);

  const slot = (g: BracketGame, k: ReturnType<typeof known>, s: BracketSide, other: ReturnType<typeof known>, top: boolean) => {
    if (!k) return <div className="flex h-11 min-w-0 items-center justify-center truncate px-1.5 text-[11px] text-board-muted lg:h-[30px]">{feed(s)}</div>;
    const on = picked[g.index] === k.teamId;
    const label = <><span className={`w-3.5 shrink-0 text-center text-[11px] ${on ? "text-plate-ink" : "text-board-muted"}`}>{k.seed ?? ""}</span><TeamLogo id={k.teamId} selected={on} size="16px" /><FitName name={name(k.teamId)} abbr={abbr(k.teamId)} /></>;
    const base = `cond flex h-11 w-full min-w-0 items-center gap-1 px-1 text-[13px] font-bold transition-colors focus-visible:z-10 md:gap-1.5 md:pl-1.5 md:pr-2 lg:h-[30px] ${top ? "rounded-t-[7px]" : "rounded-b-[7px]"}`;
    if (g.result) return <div className={`${base} text-board-bright`}>{label}</div>;
    const off = other !== null && picked[g.index] === other.teamId;
    return (
      <button type="button" aria-pressed={on} onClick={() => onPick(g.index, k.teamId)} aria-label={`${k.seed ?? ""} ${name(k.teamId)}`.trim()} title={on ? `Clear ${name(k.teamId)} pick` : `Pick ${name(k.teamId)} to win`}
        className={`${base} relative text-left ${on ? "z-[1] bg-lamp text-plate-ink ring-1 ring-lamp hover:bg-lamp-hover hover:ring-lamp-hover" : off ? "text-board-muted hover:bg-btn" : "bg-btn text-board-bright hover:bg-btn-hover"}`}>
        {label}
      </button>
    );
  };
  return (
    <div className="scroll-thin -mx-1 overflow-x-auto rounded-[10px] border border-board-line bg-board-deep p-2.5">
      <div ref={box} className={`relative grid gap-[21px] ${rows <= 4 ? "pb-12" : ""}`} style={{ gridTemplateColumns: `repeat(${rounds.length}, minmax(5.25rem, 1fr))`, gridTemplateRows: `auto repeat(${rows}, auto)` }}>
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" fill="none" strokeWidth="1" shapeRendering="crispEdges">
          {[...wires].sort((x, y) => Number(picked[x.key] !== undefined) - Number(picked[y.key] !== undefined)).map((w) => <path key={w.key} d={w.d} className={picked[w.key] !== undefined ? "stroke-lamp" : "stroke-board-line"} />)}
        </svg>
        {rounds.map((r, c) => <p key={r} title={r} className="cond self-end text-xs font-semibold leading-tight text-board-muted" style={{ gridColumn: c + 1, gridRow: 1 }}>{rounds.length > 4 ? SHORT_ROUND[r] : r === "Final" ? <>National<br />Championship</> : r}</p>)}
        {games.map((g) => {
          const at = place.get(g.index)!;
          const a = known(g.a), b = known(g.b);
          return (
            <div key={g.index} className="flex flex-col justify-center" style={{ gridColumn: rounds.indexOf(g.round) + 1, gridRow: `${at.row + 2} / span ${at.span}` }}>
              <div ref={(el) => { if (el) cells.current.set(g.index, el); else cells.current.delete(g.index); }} className="relative">
                <div className="rounded-[8px] border border-board-line">
                  {slot(g, a, g.a, b, true)}
                  <div className="h-px bg-board-line" />
                  {slot(g, b, g.b, a, false)}
                </div>
                {g === final && champion !== undefined && (
                  <div key={champion} className={`board-dots absolute inset-x-0 top-full flex flex-col items-center gap-1 rounded-[10px] px-1 py-3 text-center motion-safe:animate-rise md:px-2 ${g.result ? "mt-8" : "mt-[21px]"}`}>
                    <TeamLogo id={champion} dark size="44px" />
                    <p className="cond flex w-full text-[22px] font-extrabold uppercase leading-none text-board-bright md:text-[26px]">
                      <FitName center name={name(champion)} abbr={abbr(champion)} />
                    </p>
                    <p className="cond whitespace-nowrap text-xs font-semibold md:text-[13px] leading-tight text-lamp">Your champion</p>
                    {seedOf.has(champion) && <p className="text-xs leading-tight text-board-muted">Seed {seedOf.get(champion)}</p>}
                  </div>
                )}
              </div>
              {g.result && <p className="mt-1 text-[11px] text-board-muted">{g.result}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The mark on a pick: a heavy check with square ends, no ring, in the color of the text around it. */
function PickMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label="Picked" className={`h-[1em] w-[1em] shrink-0 ${className}`}>
      <path d="M3 8.6 6.4 12 13 4.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" />
    </svg>
  );
}

const CONFERENCE_ORDER = ["ACC", "Big Ten", "SEC", "Big 12", "American", "Pac 12", "MW", "SBC", "MAC", "CUSA", "Independents"];

/** Which games the slate shows: the big ones, every week, one week, the title games, or the pinned team's. */
type Slate = "big" | "all" | "title" | "mine" | number;

/** The games left, by week, filtered; then each conference's title game between its likeliest two teams. */
function Games({ games, picked, titles, conferences, name, abbr, onPick, onTitle, open, onFill, big, focus, focusConference }: {
  games: LabGame[]; picked: Record<number, number>; titles: Record<string, number>; conferences: LabConference[];
  name: (id: number) => string; abbr: (id: number) => string;
  onPick: (gameId: number, winner: number) => void; onTitle: (conference: string, winner: number) => void;
  open: number; onFill: (how: LabFill) => void; big: LabBigGame[];
  focus: number | null; focusConference: string | null;
}) {
  const [slate, setSlate] = useState<Slate>(big.length > 0 ? "big" : "all");
  const [conf, setConf] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const [menu, setMenu] = useState(false);
  // The big games are the ones that swing the field most as things stand, before any pick: one fixed list, so a pick
  // (or the simulation's noise between runs) never adds a game to it or takes one off.
  const kept = useMemo(() => new Set(big.map((g) => g.gameId)), [big]);
  const isBig = (id: number) => kept.has(id);
  const bigCount = useMemo(() => games.filter((g) => kept.has(g.id)).length, [games, kept]);
  const conferenceList = useMemo(() => {
    const present = new Set(games.flatMap((g) => g.conferences));
    return [...CONFERENCE_ORDER.filter((c) => present.has(c)), ...[...present].filter((c) => !CONFERENCE_ORDER.includes(c)).sort()];
  }, [games]);
  const weekList = useMemo(() => [...new Map(games.map((g) => [g.week, g.date])).entries()].sort((a, b) => a[0] - b[0]), [games]);
  // The pinned team's tab goes when the team is unpinned.
  const current: Slate = slate === "mine" && focus === null ? "all" : slate;
  const mine = current === "mine";
  const q = find.trim();
  // By name or abbreviation ("UVA"), whatever the screen shows.
  const matches = (id: number) => teamMatch(q, name(id), abbr(id)) !== null;
  const inSlate = (g: LabGame) => mine ? g.homeId === focus || g.awayId === focus
    : current === "title" ? false : current === "big" ? isBig(g.id) : current === "all" ? true : g.week === current;
  const shown = games.filter((g) => inSlate(g) && (mine || conf === null || g.conferences.includes(conf)) && (!q || matches(g.homeId) || matches(g.awayId)));
  const weeks = shown.reduce<Map<number, { date: string; groups: Map<string, LabGame[]> }>>((acc, g) => {
    const w = acc.get(g.week) ?? acc.set(g.week, { date: g.date, groups: new Map() }).get(g.week)!;
    (w.groups.get(g.group) ?? w.groups.set(g.group, []).get(g.group)!).push(g);
    return acc;
  }, new Map());
  const withFinals = typeof current !== "number";
  const finals = !withFinals ? [] : conferences.filter((c) => c.final && (mine ? c.conference === focusConference : conf === null || conferenceShortOf(c) === conf)
    && (!q || c.final.teams.some((id) => matches(id))));
  const team = (g: LabGame, id: number, odds: string, other: number, home: boolean) => (
    <TeamButton key={id} id={id} name={name(id)} abbr={abbr(id)} odds={odds} home={home} on={picked[g.id] === id} lost={picked[g.id] === other}
      big={current === "all" && isBig(g.id)} onClick={() => onPick(g.id, id)} />
  );
  const tabs: { id: Slate; label: ReactNode }[] = [
    ...(bigCount > 0 ? [{ id: "big" as const, label: <>Big games <span className="font-sans text-xs font-medium opacity-75">{bigCount}</span></> }] : []),
    { id: "all", label: <>All weeks <span className="font-sans text-xs font-medium opacity-75">{games.length}</span></> },
    ...weekList.map(([w, date]) => ({ id: w, label: <>Week {w} <span className="font-sans text-xs font-medium opacity-75">{date}</span></> })),
    ...(conferences.some((c) => c.final) ? [{ id: "title" as const, label: "Title games" }] : []),
    ...(focus !== null ? [{ id: "mine" as const, label: <span className="flex items-center gap-1.5"><TeamLogo id={focus} size="16px" />{abbr(focus)} games</span> }] : []),
  ];
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="games-h" className="cond mr-auto text-[26px] font-extrabold leading-tight text-ink">Games left</h2>
        <div className="relative">
          <button type="button" aria-expanded={menu} disabled={open === 0} onClick={() => setMenu(!menu)}
            className="select cond flex h-11 items-center rounded-[7px] border border-rule pl-3.5 text-base font-bold text-ink hover:bg-btn-hover disabled:opacity-45 lg:h-9">
            Simulate
          </button>
          {menu && (
            <>
              <button type="button" aria-label="Close" tabIndex={-1} onClick={() => setMenu(false)} className="fixed inset-0 z-10 cursor-default" />
              <div className="absolute right-0 top-full z-20 mt-1 w-60 animate-pop rounded-[10px] border border-rule bg-board-deep p-1 shadow-[0_8px_20px_rgba(14,26,21,0.16)]">
                <button type="button" onClick={() => { setMenu(false); onFill("favorites"); }} className="block min-h-11 w-full rounded-[7px] px-2.5 py-2 text-left hover:bg-btn-hover">
                  <b className="block font-semibold">Favorites win</b><span className="text-[13px] text-ink-muted">The likelier side wins every game left.</span>
                </button>
                <button type="button" onClick={() => { setMenu(false); onFill({ seed: Math.floor(Math.random() * 2 ** 31) }); }} className="block min-h-11 w-full rounded-[7px] px-2.5 py-2 text-left hover:bg-btn-hover">
                  <b className="block font-semibold">One possible season</b><span className="text-[13px] text-ink-muted">Each game drawn from its odds.</span>
                </button>
              </div>
            </>
          )}
        </div>
        <select aria-label="Conference" value={conf ?? ""} onChange={(e) => setConf(e.target.value || null)} disabled={mine}
          className="select cond h-11 rounded-[7px] border border-rule pl-3.5 text-base font-bold text-ink hover:bg-btn-hover disabled:opacity-45 lg:h-9">
          <option value="">All conferences</option>
          {conferenceList.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <label className="mb-2.5 flex h-11 min-w-0 items-center gap-2 rounded-[7px] border border-rule bg-board-deep px-3 text-ink-muted focus-within:border-ink-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lamp lg:h-10">
        <svg viewBox="0 0 20 20" aria-hidden className="h-4 w-4 shrink-0"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M13 13l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <span className="sr-only">Find a team</span>
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a team" className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-muted" />
      </label>
      <div role="tablist" aria-label="Which games" className="seg scroll-thin mb-1 overflow-x-auto">
        {tabs.map((t) => (
          <button key={String(t.id)} role="tab" type="button" aria-selected={current === t.id} onClick={() => setSlate(t.id)}
            className="cond press flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-[15px] font-bold lg:h-9">
            {t.label}
          </button>
        ))}
      </div>
      {current === "all" && <p className="mt-2 flex items-center gap-2 text-[13px] text-ink-muted"><span className="h-3.5 w-[18px] shrink-0 rounded-[4px] border-2 border-board-muted" />Thick outline: a big game, one that moves the field most before your picks</p>}
      {mine && <p className="mt-2 text-[13px] text-ink-muted">{name(focus!)}&rsquo;s games left{finals.length > 0 ? ", and its conference title game" : ""}.</p>}
      {shown.length === 0 && finals.length === 0 && <p className="mt-3 text-sm text-ink-muted">{current === "big" && bigCount === 0 ? "No open game moves the field much." : "No games left for this filter."}</p>}
      <div key={`${current}|${conf}`} className="motion-safe:animate-rise">
      {[...weeks].map(([week, w], k) => (
        <div key={week}>
          <p className={`cond mb-2 flex items-baseline gap-2.5 ${k === 0 ? "mt-5" : "mt-12 border-t border-rule pt-5"}`}><b className="text-[22px] font-extrabold text-ink">Week {week}</b><span className="text-[15px] font-semibold text-ink-muted">{w.date}</span></p>
          {[...w.groups].map(([group, list]) => (
            <div key={group}>
              {(conf === null || mine) && <p className="cond mb-1.5 mt-3 text-[15px] font-bold text-ink-soft">{group}</p>}
              <div className="flex flex-col gap-1.5 rounded-[10px] border border-board-line bg-board px-2 py-2">
                {list.map((g) => (
                  <div key={g.id} className={`grid grid-cols-[minmax(0,1fr)_18px_minmax(0,1fr)] items-center rounded-[7px] md:grid-cols-[minmax(0,1fr)_26px_minmax(0,1fr)] ${focus !== null && !mine && (g.homeId === focus || g.awayId === focus) ? "outline-2 outline-offset-2 outline-ink" : ""}`}>
                    {team(g, g.awayId, g.awayOdds, g.homeId, false)}
                    <span className="text-center text-xs text-board-muted">{g.neutral ? "vs" : "at"}</span>
                    {team(g, g.homeId, g.homeOdds, g.awayId, true)}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
      {finals.length > 0 && (
        <div>
          <p className={`cond mb-1 flex items-baseline gap-2.5 ${weeks.size === 0 ? "mt-5" : "mt-12 border-t border-rule pt-5"}`}><b className="text-[22px] font-extrabold text-ink">Championship week</b></p>
          <p className="mb-2 text-[13px] text-ink-muted">The two likeliest teams in each title game, with each one&rsquo;s chance to win if they meet. A pick clears if the matchup changes.</p>
          <div className="flex flex-col gap-1.5 rounded-[10px] border border-board-line bg-board px-2 py-2">
            {finals.map((c) => {
              const f = c.final!;
              return (
                <div key={c.conference} className="grid grid-cols-[minmax(0,1fr)_18px_minmax(0,1fr)] items-center md:grid-cols-[minmax(0,1fr)_26px_minmax(0,1fr)]">
                  <span className="cond col-span-3 px-1 pb-1 pt-0.5 text-[13px] font-semibold text-board-muted">{c.name}</span>
                  {f.teams.map((id, k) => (
                    <div key={id} className={k === 1 ? "col-start-3" : ""}>
                      <TeamButton id={id} name={name(id)} abbr={abbr(id)} odds={f.texts[k]} home={k === 1} on={titles[c.conference] === id}
                        lost={titles[c.conference] === f.teams[1 - k]} onClick={() => onTitle(c.conference, id)} />
                    </div>
                  ))}
                  <span className="col-start-2 row-start-2 text-center text-xs text-board-muted">vs</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </>
  );
}

/** The conference's short name, as the filter (and `LabGame.conferences`) uses it: "MW", "SBC". */
const conferenceShortOf = (c: LabConference) => conferenceShort(c.conference);

/** The current rank by team ("#16"), for the games and races. Picks never change it. */
const MarksContext = createContext<Record<number, string>>({});

/** The team's current rank before its name ("#16"), when it has one. Picks never change it. */
function Rank({ id }: { id: number }) {
  const rank = useContext(MarksContext)[id];
  return rank ? <span className="mr-1 text-[0.8em] font-semibold opacity-70 @max-[149px]:hidden">{rank}</span> : null;
}

/** One side of a game: the team and its odds; picked fills emerald and shows the pick mark; the beaten side fades. `big`: outlined as a big game. */
function TeamButton({ id, name, abbr, odds, home, on, lost, big, onClick }: { id: number; name: string; abbr: string; odds: string; home: boolean; on: boolean; lost: boolean; big?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} title={on ? "Picked. Tap again to clear." : `Pick ${name} to win`}
      className={`@container press flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left md:px-3 ${home ? "flex-row-reverse text-right" : ""} ${
        on ? "border border-lamp bg-lamp text-plate-ink" : `bg-btn text-board-bright hover:bg-btn-hover ${big ? "border-2 border-board-muted" : "border border-board-line hover:border-board-muted"} ${lost ? "opacity-40" : ""}`}`}>
      <b className={`cond flex min-w-0 items-center gap-1.5 text-[15px] font-bold @max-[149px]:gap-1 md:text-base @max-[149px]:md:text-[15px] [&_img]:@max-[149px]:!h-4 [&_img]:@max-[149px]:!w-4 ${home ? "flex-row-reverse" : ""}`}>
        <TeamLogo id={id} selected={on} />
        <span className="@[220px]:hidden"><Rank id={id} />{abbr}</span>
        <span className="hidden leading-tight @[220px]:inline"><Rank id={id} />{name}</span>
      </b>
      {on ? <span className="shrink-0 text-[17px] text-plate-ink motion-safe:animate-pop md:text-[19px]"><PickMark /></span>
        : <span className="plate shrink-0 text-sm text-board-muted @max-[149px]:text-[13px] md:text-[15px]">{odds}</span>}
    </button>
  );
}

/** Each conference's title race: the best odds first, and one tap for everyone else. The rows never change, only add. */
function Races({ conferences, name, abbr, paged, focus }: { conferences: LabConference[]; name: (id: number) => string; abbr: (id: number) => string; paged: Set<number>; focus: number | null }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const ranks = useContext(MarksContext);
  return (
    <>
      <PaneHeading id="races-h">Conference races</PaneHeading>
      <div className="flex flex-col gap-2.5">
        {conferences.map((c) => {
          const isOpen = open.has(c.conference);
          const race = labRace(c, focus);
          const grid = `grid items-center gap-x-2 px-3 ${race.columns.length === 2 ? "grid-cols-[minmax(0,1fr)_1.75rem_3.5rem_2.75rem]" : "grid-cols-[minmax(0,1fr)_1.75rem_2.75rem]"}`;
          const row = (r: (typeof race.rows)[number]) => {
            const me = r.teamId === focus;
            const out = r.odds.length === 1 && r.odds[0] === "Out";
            const link = `flex min-w-0 flex-1 items-center gap-1.5 ${me ? "text-lamp" : out ? "text-board-muted" : "text-board-bright"}`;
            const team = (
              <>
                <span className={`inline-flex shrink-0 ${out && !me ? "opacity-60" : ""}`}><TeamLogo id={r.teamId} /></span>
                <FitName name={name(r.teamId)} abbr={abbr(r.teamId)} rank={ranks[r.teamId]} />
              </>
            );
            return (
              <div key={r.teamId} className={`${grid} min-h-9 border-t border-board-line ${me ? "bg-me shadow-[inset_3px_0_0_var(--color-lamp)]" : ""}`}>
                <span className="cond flex min-w-0 items-center gap-1 text-base font-bold">
                  {paged.has(r.teamId) ? <Link href={`/team/${r.teamId}`} className={`${link} self-stretch py-1.5 hover:underline`}>{team}</Link> : <span className={link}>{team}</span>}
                  {r.teamId === c.picked && <span className="shrink-0 text-[15px] text-lamp"><PickMark /></span>}
                </span>
                <span className="plate text-right text-xs text-board-muted">{r.record}</span>
                {/* "Out" alone sits in the last column. */}
                {r.odds.map((text, k) => (
                  <Lit key={k} value={text} className={`text-right text-sm ${r.odds.length < race.columns.length ? "col-start-[-2]" : ""} ${out ? "text-board-muted" : me ? "text-lamp" : k === race.columns.length - 1 ? "text-board-bright" : "text-board-muted"}`} />
                ))}
              </div>
            );
          };
          return (
            <section key={c.conference} aria-label={`${c.name} race`} className="overflow-hidden rounded-[10px] border border-board-line bg-board-deep text-board-text">
              <div className={`cond ${grid} min-h-9 text-xs font-semibold text-board-muted`}>
                <h3 className="truncate text-[17px] font-bold text-board-bright">{c.name}</h3>
                <span className="text-right">Conf.</span>
                {race.columns.map((label) => <span key={label} className="whitespace-nowrap text-right">{label}</span>)}
              </div>
              {race.rows.filter((r) => isOpen || r.lead).map(row)}
              {race.moreText && (
                <button key="more" type="button" aria-expanded={isOpen} aria-label={`${c.name}: ${isOpen ? race.openText : race.moreText}`}
                  onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(c.conference)) n.delete(c.conference); else n.add(c.conference); return n; })}
                  className="cond flex min-h-11 w-full items-center gap-1.5 border-t border-board-line bg-btn px-3 text-left text-sm font-semibold text-board-muted hover:bg-btn-hover lg:min-h-9">
                  {isOpen ? race.openText : race.moreText}
                  <svg aria-hidden viewBox="0 0 12 12" className={`h-3 w-3 transition-transform ${isOpen ? "rotate-180" : ""}`}><path d="M2.5 4.5 6 8 9.5 4.5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="square" /></svg>
                </button>
              )}
              {isOpen && race.out.map(row)}
            </section>
          );
        })}
      </div>
      <Colophon />
    </>
  );
}
