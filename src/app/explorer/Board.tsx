"use client";
// The team page's board, design B: what it takes, the team's own games week by week (and its title game once it's in
// the likeliest matchup), help from elsewhere, and the rail's races. Every number and line comes from `@/core`.
import { teamLogoSrc } from "@/app/teamLogoSrc";
import { FitName } from "@/app/FitName";
import { FOOT_BAR, FoldBar } from "@/app/FoldBar";
import Link from "next/link";
import { Lit } from "@/app/Lit";
import { createContext, useContext, useState, type ReactNode } from "react";
import {
  formatSideOdds, formatTitleOdds, raceMoves, teamRace, winsLabel,
  type BestShot, type HelpGroup, type IndependentGame, type PlayoffRace, type RaceItem, type SeasonWeek, type TeamBoard, type TeamOutlook,
} from "@/core";
import type { Locks, RailPick } from "./Explorer";

export type PickFn = (gameId: number, winner: number | undefined) => void;

export function TeamLogo({ id, dark = false, selected = false, size = "1.2em" }: { id: number; dark?: boolean; selected?: boolean; size?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- small logos with fixed display sizes
    <img src={teamLogoSrc(id, dark || selected)} alt="" width={64} height={64}
      className="inline-block shrink-0 object-contain align-[-0.24em]" style={{ width: size, height: size }} loading="lazy" />
  );
}

/** This week's committee ranking by team ("#16"), for every name on the page. */
export const RanksContext = createContext<Record<number, string>>({});

/** Every team's abbreviation ("FIU"), for names that give way to it when their column is narrow. */
export const AbbreviationsContext = createContext<Record<number, string>>({});

/** Race rows reserve the rank and logo before measuring the remaining name space. */
export function TeamName({ id, name, dark = false, abbreviate = false, record }: { id: number; name: string; dark?: boolean; abbreviate?: boolean; record?: string }) {
  const rank = useContext(RanksContext)[id];
  const abbr = useContext(AbbreviationsContext)[id];
  return (
    <span className={`inline-flex min-w-0 items-center align-bottom ${abbreviate ? "flex-1 gap-1.5" : "gap-1"}`}>
      <TeamLogo id={id} dark={dark} size={abbreviate ? "18px" : undefined} />
      {abbreviate ? <FitName name={name} abbr={abbr} rank={rank} record={record} /> : (
        <span className="min-w-0 truncate">{rank && <span className="mr-1 text-[0.74em] font-bold opacity-80">{rank}</span>}{name}</span>
      )}
    </span>
  );
}

/** A section heading on the ground: condensed capitals, with an optional line under it. */
export function Heading({ id, children, sub }: { id: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-3">
      <h2 id={id} className="cond text-2xl font-extrabold">{children}</h2>
      {sub && <p className="mt-0.5 text-ink-soft">{sub}</p>}
    </div>
  );
}

/** One number on a result button, labelled under it; `change`: how much it moves the team's odds today ("+5", "−2"). */
type Num = { value: string; label: string; change?: string | null };

/**
 * One result you can lock: what happens, its chance, and the team's odds if it does. A lock fills it amber.
 * `small`: a game elsewhere, one size down.
 */
export function Outcome({ label, shortLabel, chance, nums, picked, small, onClick }: {
  label: string;
  /** The label with the team's abbreviation, used once the button is narrower than 280px. */
  shortLabel?: string;
  chance?: string; nums: Num[]; picked: boolean; small?: boolean; onClick: () => void;
}) {
  return (
    <div className="@container min-w-0">
    <button type="button" aria-pressed={picked} onClick={onClick} title={picked ? "Locked. Tap again to clear." : `Lock: ${label}`}
      className={`press flex min-h-11 w-full min-w-0 items-center justify-between gap-3 rounded-[7px] border px-3 text-left ${small ? "py-1.5" : "py-2"} ${
        picked ? "border-lamp bg-lamp text-plate-ink" : "border-board-line bg-btn text-board-bright hover:border-board-muted hover:bg-btn-hover"}`}>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className={`cond flex items-center gap-1.5 font-bold ${small ? "text-sm" : "text-base"} ${picked ? "" : small ? "text-board-muted" : "text-board-text"}`}>
          <span className={`min-w-0 break-words ${shortLabel ? "@max-[280px]:hidden" : ""}`}>{label}</span>
          {shortLabel && <span className="hidden min-w-0 @max-[280px]:inline">{shortLabel}</span>}
        </span>
        {chance && <span className={`text-xs ${picked ? "text-plate-ink" : "text-board-muted"}`}>{chance}</span>}
      </span>
      <span className="flex shrink-0 items-baseline gap-3.5">
        {nums.map((n, k) => (
          <span key={n.label} className="flex flex-col items-end gap-0.5">
            <span className="flex items-baseline gap-1">
              <Lit value={n.value} className={`${k === 0 ? (small ? "text-xl" : "text-[26px]") : small ? "text-[15px]" : "text-lg"} ${picked ? "" : k === 0 ? "text-board-bright" : "text-board-text"}`} />
              {n.change && <span className={`plate text-[13px] ${picked ? "" : n.change.startsWith("+") ? "text-root" : "text-drop"}`}>{n.change}</span>}
            </span>
            <small className={`cond whitespace-nowrap text-[11px] font-bold ${picked ? "text-plate-ink" : "text-board-muted"}`}>{n.label}</small>
          </span>
        ))}
      </span>
    </button>
    </div>
  );
}

/** Playoff odds by final record, and the ways in: bullets when there's more than one. */
export function WhatItTakes({ board, raceLabel = "Title game" }: { board: TeamBoard; /** The race's short label: "Title game", "Win SEC" (`raceWords`). */ raceLabel?: string }) {
  const best = board.records[0];
  return (
    <section aria-labelledby="takes" className="mb-8">
      <Heading id="takes" sub={board.recordsNote}>What it takes</Heading>
      {board.flat ? (
        <div className="rounded-[10px] bg-board-deep px-4 pb-3.5 pt-3 shadow-[inset_0_3px_0_var(--color-lamp)]">
          <span className="cond text-[15px] font-bold text-lamp">{board.flat.label}</span>
          <p className="mt-1 flex items-baseline gap-1.5 text-board-bright"><span className="plate text-[34px]">{board.flat.value}</span><span className="cond text-[15px] font-bold">{board.flat.unit}</span></p>
          <p className="mt-1.5 text-xs text-board-muted">{board.flat.records}</p>
        </div>
      ) : <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] bg-board-line sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {board.records.map((r, k, all) => (
          // On a phone's two columns, an odd last tile takes the whole row instead of leaving an empty cell.
          <div key={r.record} className={`flex flex-col gap-1 bg-board-deep px-4 pb-3.5 pt-3 text-board-muted ${r === best ? "shadow-[inset_0_3px_0_var(--color-lamp)]" : ""} ${all.length % 2 === 1 && k === all.length - 1 ? "col-span-2 sm:col-span-1" : ""}`}>
            <span className={`cond text-[15px] font-bold ${r === best ? "text-lamp" : ""}`}>{r.label}</span>
            <Lit value={r.playoffText} className="text-[34px] text-board-bright" />
            {r.titleGameText && <span className="text-xs text-board-text">{raceLabel} <b className="font-bold text-board-bright">{r.titleGameText}</b></span>}
            <span className="text-xs">{r.likely}</span>
          </div>
        ))}
      </div>}
      {board.ways.length > 1 ? (
        <ul className="mt-3 flex flex-col gap-1 text-ink-soft">
          {board.ways.map((w) => (
            <li key={w.label} className="flex items-baseline gap-2">
              <span aria-hidden className="h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-board" />
              <span><b className="font-semibold text-ink">{w.label}</b> <span className="plate text-lg text-ink">{w.oddsText}</span> {w.text}</span>
            </li>
          ))}
        </ul>
      ) : board.ways.length === 1 ? (
        <p className="mt-3 text-ink-soft"><b className="font-semibold text-ink">{board.ways[0].label}</b> <span className="plate text-lg text-ink">{board.ways[0].oddsText}</span> {board.ways[0].text}</p>
      ) : null}
    </section>
  );
}

const SITE = { home: "vs", away: "at", neutral: "vs" } as const;

/** A week's row: the game on the left, its results on the right (above them on narrow screens). */
function WeekRow({ date, game, tag, children }: { date: string; game: ReactNode; tag?: ReactNode; children?: ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-2 border-board-line px-3 py-3 not-first:border-t sm:px-4 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-center">
      <div className={`flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 lg:flex-col lg:items-start ${children ? "" : "lg:col-span-2"}`}>
        <span className="cond basis-full text-xs font-bold text-board-muted">{date}</span>
        <span className="cond text-lg font-bold leading-tight text-board-bright">{game}</span>
        {tag}
      </div>
      {children}
    </div>
  );
}

function Pair({ children }: { children: ReactNode }) {
  return <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2">{children}</div>;
}

const Tag = ({ children }: { children: ReactNode }) => (
  <span className="cond w-fit border border-board-muted px-1.5 text-[11px] font-bold text-board-muted">{children}</span>
);

/**
 * The team's own games, week by week: each result with the team's playoff and title-game odds if it happens. After
 * them, its conference title game, pickable once it's in the likeliest matchup.
 */
export function WeekByWeek({ weeks, outlook, board, teamId, team, names, locks, onPick, title, onTitle, labels, settled = false, titleGame = true }: {
  weeks: SeasonWeek[]; outlook: TeamOutlook; board: TeamBoard | null; teamId: number; team: string; names: Record<number, string>;
  locks: Locks; onPick: PickFn;
  /** The team's title game is proven out: its results show the playoff odds only. */
  settled?: boolean;
  /** False where first place wins the league: a clinched result reads "Won", not "In". */
  titleGame?: boolean;
  /** The picked title-game winner, if any. */
  title: number | null; onTitle: (winner: number | undefined) => void;
  labels: { titleGame: string; playoff: string; projected: string; projectedNote: string };
}) {
  const abbrs = useContext(AbbreviationsContext);
  const wins = (id: number, name: string) => winsLabel(name, abbrs[id] ?? null);
  const odds = new Map(outlook.games.map((g) => [g.gameId, g]));
  const chances = new Map((board?.own ?? []).map((c) => [c.gameId, c]));
  const status = outlook.postseasonBan ? "eliminated" : "alive";
  const show = (p: number | undefined) => (p === undefined ? "—" : formatSideOdds(p, status));
  const pick = (gameId: number, winner: number) => onPick(gameId, locks[gameId] === winner ? undefined : winner);
  const result = (gameId: number, opponentId: number, opponent: string, titleWin?: string, titleLose?: string) => {
    const o = odds.get(gameId), c = chances.get(gameId);
    // The header's proven status covers a result the picks allow; the other side of a picked game swaps the pick.
    const nums = (playoff: number | undefined, titleText: string | undefined, titleP: number | undefined, winner: number) =>
      settled ? [{ value: show(playoff), label: labels.playoff }] : [{ value: show(playoff), label: labels.playoff }, {
        value: titleText ?? (titleP === undefined ? "—" : formatTitleOdds(titleP, locks[gameId] === undefined || locks[gameId] === winner ? outlook.status : status, titleGame)),
        label: labels.titleGame,
      }];
    const mine = wins(teamId, team), theirs = wins(opponentId, opponent);
    return (
      <Pair>
        <Outcome label={mine.full} shortLabel={mine.short} chance={c?.win} nums={nums(o?.playoffIfWin, titleWin, o?.titleIfWin, teamId)} picked={locks[gameId] === teamId} onClick={() => pick(gameId, teamId)} />
        <Outcome label={theirs.full} shortLabel={theirs.short} chance={c?.lose} nums={nums(o?.playoffIfLose, titleLose, o?.titleIfLose, opponentId)} picked={locks[gameId] === opponentId} onClick={() => pick(gameId, opponentId)} />
      </Pair>
    );
  };
  const rows: ReactNode[] = [];
  for (const w of weeks) {
    if (w.played) {
      rows.push(
        <WeekRow key={`p${w.played.gameId}`} date={w.label} game={<>{SITE[w.played.site]} {w.played.opponent}</>}>
          <p className={`cond text-lg font-bold ${w.played.won ? "text-board-bright" : "text-board-muted"}`}>{w.played.won ? "Won" : "Lost"} {w.played.score}</p>
        </WeekRow>,
      );
    }
    if (w.own) {
      const g = w.own;
      rows.push(
        <WeekRow key={g.gameId} date={w.label} game={<>{SITE[g.site]} <TeamName id={g.opponentId} name={g.opponent} /></>}>
          {result(g.gameId, g.opponentId, g.opponent, g.ifWin, g.ifLose)}
        </WeekRow>,
      );
    }
    const nc = w.nonConference;
    if (nc) {
      rows.push(
        <WeekRow key={`n${nc.gameId}`} date={nc.date} game={<>{SITE[nc.site]} <TeamName id={nc.opponentId} name={nc.opponent} /></>} tag={nc.projected
          ? <span title={labels.projectedNote} className="cond w-fit border border-dashed border-board-muted px-1.5 text-[11px] font-bold text-board-muted">{labels.projected}<span className="sr-only">: {labels.projectedNote}</span></span>
          : <Tag>Non-con</Tag>}>
          {nc.won !== null
            ? <p className={`cond text-lg font-bold ${nc.won ? "text-board-bright" : "text-board-muted"}`}>{nc.won ? "Won" : "Lost"} {nc.score}</p>
            : result(nc.gameId, nc.opponentId, nc.opponent, nc.titleIfWin ?? undefined, nc.titleIfLose ?? undefined)}
        </WeekRow>,
      );
    }
  }
  const tw = board?.titleWeek;
  if (tw) {
    const [a, b] = tw.teams;
    rows.push(tw.mine ? (
      <WeekRow key="title" date={`Championship week · ${tw.label}`} game={<>vs <TeamName id={tw.mine.opponentId} name={names[tw.mine.opponentId]} /></>}
        tag={<span className="text-xs text-board-muted">Likeliest matchup with your picks</span>}>
        <Pair>
          <Outcome label={wins(teamId, team).full} shortLabel={wins(teamId, team).short} chance={tw.mine.winText} nums={[{ value: tw.mine.ifWin, label: labels.playoff }]} picked={title === teamId}
            onClick={() => onTitle(title === teamId ? undefined : teamId)} />
          <Outcome label={wins(tw.mine.opponentId, names[tw.mine.opponentId]).full} shortLabel={wins(tw.mine.opponentId, names[tw.mine.opponentId]).short} chance={tw.mine.loseText} nums={[{ value: tw.mine.ifLose, label: labels.playoff }]}
            picked={title === tw.mine.opponentId} onClick={() => onTitle(title === tw.mine!.opponentId ? undefined : tw.mine!.opponentId)} />
        </Pair>
      </WeekRow>
    ) : (
      <WeekRow key="title" date={`Championship week · ${tw.label}`}
        game={<span className="flex flex-wrap items-center gap-x-2"><TeamName id={a} name={names[a]} /><span className="text-board-muted">vs</span><TeamName id={b} name={names[b]} /></span>} />
    ));
  }
  return <div className="overflow-hidden rounded-[10px] bg-board-deep text-board-text">{rows}</div>;
}

/** An independent's games: each result with its playoff odds. */
export function IndependentWeeks({ games, board, teamId, team, locks, onPick, labels }: {
  games: IndependentGame[]; board: TeamBoard | null; teamId: number; team: string; locks: Locks; onPick: PickFn; labels: { playoff: string };
}) {
  const abbrs = useContext(AbbreviationsContext);
  const chances = new Map((board?.own ?? []).map((c) => [c.gameId, c]));
  const pick = (gameId: number, winner: number) => onPick(gameId, locks[gameId] === winner ? undefined : winner);
  if (games.length === 0) return <p className="text-sm text-ink-muted">No games left.</p>;
  return (
    <div className="overflow-hidden rounded-[10px] bg-board-deep text-board-text">
      {games.map((g) => (
        <WeekRow key={g.gameId} date={g.date} game={<>{g.site === "away" ? "at" : "vs"} <TeamName id={g.opponentId} name={g.opponent} /></>}>
          <Pair>
            <Outcome label={winsLabel(team, abbrs[teamId] ?? null).full} shortLabel={winsLabel(team, abbrs[teamId] ?? null).short} chance={chances.get(g.gameId)?.win} nums={[{ value: g.ifWin, label: labels.playoff }]} picked={locks[g.gameId] === teamId} onClick={() => pick(g.gameId, teamId)} />
            <Outcome label={winsLabel(g.opponent, abbrs[g.opponentId] ?? null).full} shortLabel={winsLabel(g.opponent, abbrs[g.opponentId] ?? null).short} chance={chances.get(g.gameId)?.lose} nums={[{ value: g.ifLose, label: labels.playoff }]} picked={locks[g.gameId] === g.opponentId} onClick={() => pick(g.gameId, g.opponentId)} />
          </Pair>
        </WeekRow>
      ))}
    </div>
  );
}

/** Games elsewhere that move the team's playoff odds, one card per team to root against. */
export function HelpElsewhere({ board, locks, onPick, labels }: { board: TeamBoard; locks: Locks; onPick: PickFn; labels: { titleGame: string; playoff: string } }) {
  const pick = (gameId: number, winner: number) => onPick(gameId, locks[gameId] === winner ? undefined : winner);
  return (
    <section aria-labelledby="help" className="mt-8">
      <Heading id="help" sub={board.helpNote}>Help from elsewhere</Heading>
      <div className="flex flex-col gap-4">
        {board.help.map((g: HelpGroup) => (
          <div key={g.teamId} className="overflow-hidden rounded-[10px] bg-board-deep text-board-text">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 pb-2.5 pt-3.5 sm:px-4">
              <h3 className="cond text-[22px] font-extrabold text-board-bright">Root against <TeamName id={g.teamId} name={g.team} /></h3>
              <span className="text-[13px] text-board-muted">{g.record}</span>
            </div>
            <div className="border-t border-board-line">
              {g.games.map((x) => (
                <WeekRow key={x.gameId} date={x.date} game={<>{x.site} <TeamName id={x.opponentId} name={x.opponent} /></>}>
                  <Pair>
                    {x.sides.map((s) => (
                      <Outcome key={s.teamId} small label={s.label} shortLabel={s.shortLabel} chance={s.chance} picked={locks[x.gameId] === s.teamId} onClick={() => pick(x.gameId, s.teamId)}
                        nums={[{ value: s.playoffText, label: labels.playoff, change: s.playoffChange }, ...(s.titleGameText ? [{ value: s.titleGameText, label: labels.titleGame }] : [])]} />
                    ))}
                  </Pair>
                </WeekRow>
              ))}
            </div>
          </div>
        ))}
      </div>
      {board.quiet && <p className="mt-2.5 text-[13px] text-ink-muted">{board.quiet}</p>}
    </section>
  );
}

/** A small heading in the rail, with an optional line under it. */
function RailHeading({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <h3 className="cond mb-2.5 text-lg font-extrabold">
      {children}
      {sub && <small className="block font-sans text-xs font-medium text-ink-muted">{sub}</small>}
    </h3>
  );
}

/**
 * The playoff race: the projected field around the page's team. Seed on the left (with its automatic bid under it),
 * the current rank before the name, the playoff odds on the right, the teams out dimmed under "Next in line". `before`:
 * the race with no picks, once there are picks, so each seed they moved shows how far. A Group of Six page leads with
 * its race for the Group of Six bid, then the at-large line.
 */
export function PlayoffRaceCard({ race, before, lab }: { race: PlayoffRace; before: PlayoffRace | null; lab: string }) {
  const moved = before && raceMoves(race, before);
  const blocks = [...(race.g6 ? [race.g6] : []), { title: race.title, items: race.items }];
  return (
    <section className="mb-7">
      <RailHeading sub={moved?.note ?? race.note}>Playoff race</RailHeading>
      <div className="flex flex-col gap-2">
        {blocks.map((b, k) => <RaceBlock key={k} title={b.title} items={b.items} columns={race.columns} moves={moved?.moves ?? null} lab={k === blocks.length - 1 ? lab : undefined} />)}
      </div>
    </section>
  );
}

/** One board of the race card: an optional title, the column headings, its rows and lines, then a link to the Lab on the last. */
function RaceBlock({ title, items, columns, moves: all, lab }: { title: string | null; items: RaceItem[]; columns: [string, string]; /** Each moved seed's change, with picks made. */ moves: Record<number, string> | null; lab?: string }) {
  // The column takes room from the names, so a block none of whose seeds moved goes without it.
  const moves = all && items.some((x) => x.kind === "team" && all[x.teamId]) ? all : null;
  const cols = `grid ${moves ? "grid-cols-[1.6rem_minmax(0,1fr)_1.6rem_2.875rem]" : "grid-cols-[1.6rem_minmax(0,1fr)_2.875rem]"} items-center gap-2 pl-2.5 pr-3.5`;
  const line = (label: string, cut: boolean) => (
    <div className={`relative mx-3.5 my-2.5 border-t border-dashed ${cut ? "border-board-muted" : "border-board-line"}`}>
      <span className={`cond absolute -top-[9px] right-0 bg-board-deep pl-1.5 text-xs font-semibold ${cut ? "text-board-text" : "text-board-muted"}`}>{label}</span>
    </div>
  );
  return (
    <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5">
      {title && <h3 className="cond px-3.5 pb-0.5 pt-1 text-[13px] font-extrabold text-board-bright">{title}</h3>}
      <div aria-hidden className={`${cols} cond py-1 text-[13px] font-semibold text-board-muted`}>
        <span>{columns[0]}</span>
        <span className={`flex justify-end whitespace-nowrap ${moves ? "col-span-3" : "col-span-2"}`}>{columns[1]}</span>
      </div>
      {items.map((x, k) => {
        if (x.kind === "bye" || x.kind === "bid") return <div key={k}>{line(x.label, false)}</div>;
        if (x.kind === "cut") return <div key={k}>{line(x.label, true)}</div>;
        if (x.kind === "gap") return <div key={k} aria-hidden className="px-3 leading-none text-board-muted">⋯</div>;
        if (x.kind === "next") return <div key={k} className="cond px-3 pt-1 text-[11px] font-bold text-board-muted">{x.label}</div>;
        const out = x.seed === null;
        const edge = x.me ? "bg-me shadow-[inset_3px_0_0_var(--color-lamp)]" : x.under ? "bg-btn shadow-[inset_3px_0_0_var(--color-board-line)]" : "";
        const tone = x.me ? "text-lamp" : out ? "text-board-muted" : "text-board-bright";
        return (
          <div key={`team-${x.teamId}`} className={`${cols} cond min-h-[34px] font-bold ${edge}`}>
            <span className="flex flex-col items-end gap-px leading-none">
              <span className={`plate ${x.tag ? "text-[15px]" : "text-[17px]"} ${x.me ? "text-lamp" : "text-board-text"}`}>{x.seed}</span>
              {x.tag && <span title="Automatic bid" className="text-[9.5px] text-board-muted">{x.tag}</span>}
            </span>
            <span className={`@container flex min-w-0 text-[17px] ${tone}`}><TeamName id={x.teamId} name={x.team} abbreviate /></span>
            {moves && <span className={`plate text-right text-xs ${moves[x.teamId]?.startsWith("▼") ? "text-drop" : "text-root"}`}>{moves[x.teamId]}</span>}
            <span className={`plate text-right text-[15px] ${tone}`}>{x.text}</span>
          </div>
        );
      })}
      {lab && <Link href={lab} className={FOOT_BAR}>Whole field in the Lab<span aria-hidden>→</span></Link>}
    </div>
  );
}

/** The conference title race, folded like the Lab's: who is alive and the page's team, and one tap for the rest. */
export function ConferenceRace({ outlook, names, teamId, label, sub, titleGame = true }: { outlook: TeamOutlook[]; names: Record<number, string>; teamId: number; label: string; sub: string; /** False where first place wins the league: a clinched team reads "Won". */ titleGame?: boolean }) {
  const [open, setOpen] = useState(false);
  const race = teamRace(outlook, teamId, titleGame);
  const row = (r: (typeof race.rows)[number]) => {
    const me = r.teamId === teamId, out = r.odds[0] === "Out";
    return (
      <div key={r.teamId} className={`cond grid min-h-[34px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 text-[17px] font-bold ${me ? "bg-me text-lamp shadow-[inset_3px_0_0_var(--color-lamp)]" : out ? "text-board-muted [&_img]:opacity-60" : "text-board-bright"}`}>
        <span className="flex min-w-0"><TeamName id={r.teamId} name={names[r.teamId]} record={r.record} abbreviate /></span>
        <span className={`plate text-right text-[15px] ${out ? "text-board-muted" : ""}`}>{r.odds[0]}</span>
      </div>
    );
  };
  return (
    <section className="mb-7">
      <RailHeading sub={sub}>{label}</RailHeading>
      <div className="rounded-[10px] border border-board-line bg-board-deep py-1.5">
        {race.rows.filter((r) => open || r.lead).map(row)}
        {/* Nothing to open: the page's team stays here, as no list below has it. */}
        {race.held && (!open || !race.moreText) && row(race.held)}
        {race.moreText && <FoldBar open={open} label={open ? race.openText : race.moreText} name={`${label}: ${open ? race.openText : race.moreText}`} onClick={() => setOpen(!open)} />}
        {open && race.out.map(row)}
      </div>
    </section>
  );
}

/** A pick's team in the rail: light-ground logo, its committee rank if any, then its abbreviation (its name when it has none, as FCS teams). */
function PickTeam({ id, name }: { id: number; name: string }) {
  const abbr = useContext(AbbreviationsContext)[id];
  const rank = useContext(RanksContext)[id];
  return (
    <span className="inline-flex min-w-0 items-center gap-1 font-semibold">
      <TeamLogo id={id} dark={false} size="16px" />
      <span className="truncate">{rank && <span className="mr-0.5 text-[0.8em] text-ink-muted">{rank}</span>}{abbr || name}</span>
    </span>
  );
}

/**
 * The picks so far under their date, one full-width row each ("[logo] ALA over [logo] CHAT"), each removable. Share,
 * Reset and the Lab live in the header. Dates keep the order their first pick has.
 */
export function YourPicks({ picks, names, onRemove }: { picks: RailPick[]; names: Record<number, string>; onRemove: (id: string) => void }) {
  const byDate = new Map<string, RailPick[]>();
  for (const p of picks) byDate.set(p.when, [...(byDate.get(p.when) ?? []), p]);
  return (
    <section className="mb-7 text-sm">
      <RailHeading>Your picks</RailHeading>
      {picks.length === 0 ? <p className="text-ink-muted">Nothing locked yet.</p> : (
        <div className="flex flex-col gap-2">
          {[...byDate].map(([when, ps]) => (
            <div key={when}>
              {when && <h4 className="cond mb-1 text-xs font-bold text-ink-muted">{when}</h4>}
              <ul className="flex flex-col gap-1">
                {ps.map((p) => (
                  <li key={p.id} className="flex items-center gap-1.5 rounded-[7px] border border-rule bg-white pl-2 text-[13px]">
                    <PickTeam id={p.winner} name={names[p.winner]} />
                    {p.wins ? <span className="text-ink-muted">wins {p.wins}</span> : p.loser !== null && (
                      <>
                        <span className="text-ink-muted">over</span>
                        <PickTeam id={p.loser} name={names[p.loser]} />
                      </>
                    )}
                    <button type="button" aria-label={`Remove ${p.what}`} onClick={() => onRemove(p.id)}
                      className="ml-auto flex h-11 w-9 shrink-0 items-center justify-center text-ink-muted hover:text-ink lg:h-7 lg:w-7">×</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * The best shot: the likeliest way in, step by step, with the playoff odds when it all happens. Each step lights green
 * as your picks complete it and rings red when one goes against it.
 */
export function BestShotCard({ shot, locks, filled, onFill, lab }: { shot: BestShot; locks: Locks; filled: boolean; onFill: () => void; lab: string }) {
  const state = (s: BestShot["steps"][number]) =>
    s.results.length === 0 ? "open"
      : s.results.some((x) => locks[x.gameId] !== undefined && locks[x.gameId] !== x.winner) ? "off" : s.results.every((x) => locks[x.gameId] === x.winner) ? "done" : "open";
  const off = shot.steps.some((s) => state(s) === "off");
  let k = 0;
  const value = (v: string, add: string | null, lit: boolean, dim: boolean) => (
    <span className={`plate text-right text-xl ${dim ? "text-board-muted" : lit ? "text-lamp" : "text-board-bright"}`}>
      {v}
      {add && <small className={`mt-0.5 block font-sans text-[11px] font-semibold ${add.startsWith("+") ? "text-root" : "text-board-muted"}`}>{add}</small>}
    </span>
  );
  return (
    <section aria-labelledby="shot" className="mt-8">
      <Heading id="shot" sub={shot.sub}>{shot.title}</Heading>
      <div className="rounded-[10px] bg-board-deep px-4 pb-3.5 pt-3.5 text-board-text">
        <p className="cond text-xl font-extrabold leading-tight text-board-bright md:text-[26px]">{shot.headline}</p>
        <div role="table" className="mt-2.5 grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem] gap-x-2.5">
          <div role="row" className="contents">
            {shot.columns.map((c, i) => (
              <span role="columnheader" key={c} className={`cond pb-1.5 text-[11px] font-bold text-board-muted ${i > 0 ? "text-right" : ""}`}>{c}</span>
            ))}
          </div>
          {shot.steps.map((s) => {
            const st = state(s), today = s.kind === "today", end = s.kind === "title";
            const n = today ? "" : String(++k);
            return (
              <div role="row" key={s.text} className="contents">
                <div role="cell" className="flex items-start gap-2.5 border-t border-board-line py-2.5">
                  <span aria-label={st === "done" ? "Picked" : st === "off" ? "Off this path" : undefined}
                    className={`plate mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-[7px] text-[15px] ${
                      today ? "border border-board-line text-board-muted" : st === "off" ? "border-2 border-hurt text-board-bright" : st === "done" || end ? "bg-lamp text-plate-ink" : "bg-board-muted text-plate-ink"}`}>{n}</span>
                  <span className="min-w-0">
                    <b className={`cond block text-[17px] font-bold leading-tight ${today ? "text-board-muted" : "text-board-bright"}`}>{s.text}</b>
                    {s.detail && <i className="mt-0.5 block text-xs not-italic text-board-muted">{s.detail}</i>}
                  </span>
                </div>
                <div role="cell" className="border-t border-board-line py-2.5 text-right">{value(s.titleGame, s.titleAdd, end, today)}</div>
                <div role="cell" className="border-t border-board-line py-2.5 text-right">{value(s.playoff, s.playoffAdd, end, today)}</div>
              </div>
            );
          })}
        </div>
        <p className="border-t border-board-line pt-2.5 text-xs text-board-muted">{off ? shot.left : shot.note}</p>
        <span className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={onFill} className={`cond h-11 rounded-[7px] px-4 text-[17px] lg:h-10 font-bold ${filled ? "border border-lamp text-lamp hover:bg-lamp hover:text-plate-ink" : "bg-lamp text-plate-ink hover:brightness-105"}`}>{filled ? "Undo this path" : shot.fill}</button>
          <Link href={lab} className="cond flex h-11 items-center gap-1.5 rounded-[7px] border border-board-line px-3.5 lg:h-10 text-[17px] font-bold text-board-text hover:border-board-muted">Try it in the Lab <span aria-hidden className="text-lamp">→</span></Link>
        </span>
      </div>
    </section>
  );
}
