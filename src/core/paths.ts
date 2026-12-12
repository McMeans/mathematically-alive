// What has to happen for one team to reach its conference championship game.
// Odds are Monte Carlo counts over simulated seasons. "clinched" and "eliminated"
// are mathematically proven (provenStatus checks every remaining combination);
// odds of exactly 1 or 0 without a proof stay "open".
import type { NationalPlayoff, NationalResult } from "./national";
import type { TeamOutlook } from "./outlook";
import { simulateSeason, tiebreakDraw, type SimResult } from "./sim";
import { provenStatus } from "./proof";
import { INDEPENDENTS, type Game, type Season, type TeamRecord } from "./season";
import { OVERALL, isClear } from "./signal";
import { championshipFromData, conferenceData, reachesGoal } from "./tiebreak";
import { playsTitleGame } from "./committee";
import { playoffFormat } from "./playoff";

export type PathOptions = {
  conference: string;
  teamId: number;
  iterations: number;
  seed: number;
  /** Forced results: game id -> id of the team that wins it. */
  locks?: Record<number, number>;
  /** An earlier national run to copy untouched title races from (`NationalOptions.reuse`). */
  reuse?: NationalResult;
  /** Forced title-game winners: conference -> the team that wins it, in the seasons it plays in it (`NationalOptions.titleLocks`). */
  titleLocks?: Record<string, number>;
};

export type PathStatus = "clinched" | "alive" | "eliminated";

export type KeyGame = {
  gameId: number;
  homeId: number;
  awayId: number;
  /** The team's title-game odds if the home team wins this game. */
  oddsIfHomeWins: number;
  oddsIfAwayWins: number;
  /** Absolute difference between the two conditional odds. */
  swing: number;
  /** Team id to root for: the winner that gives the better odds. */
  rooting: number;
};

export type TeamPath = {
  /** "clinched" / "eliminated" are proven over every combination of remaining results (rating and coin-flip tiebreak steps count either way). */
  status: PathStatus;
  /** Fraction of iterations the team plays in the title game. */
  titleGame: number;
  /** Title-game odds given the team wins all its remaining games; null if that never happened or none remain. */
  ifWinOut: number | null;
  /** Up to 5 remaining conference games that move the odds most (at least 1 point and clear of sampling noise), biggest first. */
  keyGames: KeyGame[];
  summary: string;
  steps: string[];
};

const MAX_KEY_GAMES = 5;
const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/** Odds as shown: "In" / "Out" only when proven, otherwise the page's one-decimal format ("0.4%", "<0.1%"), never a flat 0% or 100% for a sample. */
export function formatChance(p: number, status: PathStatus): string {
  if (status === "clinched") return "In";
  if (status === "eliminated") return "Out";
  return formatSideOdds(p, "alive");
}

/** Title-game odds for display: In or Out when proven; otherwise never a flat 0% or 100% (under 0.1%, over 99%). */
export function formatTitleOdds(p: number, status: PathStatus, titleGame = true): string {
  if (status === "clinched") return titleGame ? "In" : "Won";
  if (status === "eliminated") return "Out";
  return formatSideOdds(p, status);
}

/**
 * Any other odds of a team (winning the conference, the playoff), given its title-game status: a live team's
 * 0% in the sample shows as under 0.1%, and 100% only once it's in. A team that's out can show 0%.
 */
export function formatSideOdds(p: number, status: PathStatus): string {
  return shown(sideOdds(p, status));
}

/** Odds with one decimal under 1%, so long shots can be told apart: "0.4%", "<0.1%"; whole percents otherwise. */
export function formatFine(p: number): string {
  return shown(fineOdds(p));
}

/** Odds as shown, as a number: the percent and the mark before it ("<0.1%" is 0.1 with "<"). */
type Shown = { pct: number; mark: "<" | ">" | "" };
const shown = ({ pct, mark }: Shown) => `${mark}${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;

function fineOdds(p: number): Shown {
  if (p > 0 && p < 0.001) return { pct: 0.1, mark: "<" };
  if (p >= 0.001 && p < 0.0095) return { pct: Math.round(p * 1000) / 10, mark: "" };
  const r = Math.round(p * 100);
  if (p > 0 && r === 0) return { pct: 1, mark: "<" };
  if (p < 1 && r === 100) return { pct: 99, mark: ">" };
  return { pct: r, mark: "" };
}

function sideOdds(p: number, status: PathStatus): Shown {
  if (p === 0 && status !== "eliminated") return { pct: 0.1, mark: "<" };
  if (p === 1 && status !== "clinched") return { pct: 99, mark: ">" };
  return fineOdds(p);
}

/**
 * How far odds moved in points of the percent `formatSideOdds` shows (">99%" counts as 99, "<0.1%" as 0.1), so the
 * move matches the two numbers on screen: "+4", "−0.3", or null when they read the same. `statusOf` gives each side's
 * status (default: alive).
 */
export function shownChange(before: number, after: number, statusOf: (p: number) => PathStatus = () => "alive"): string | null {
  const d = Math.round((sideOdds(after, statusOf(after)).pct - sideOdds(before, statusOf(before)).pct) * 10) / 10;
  return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : null;
}

/** A team's record for display: "4-5 (2-4 ACC)", or just "4-5" for an independent or without a conference. */
export function formatRecord(record: TeamRecord, conference: string | null): string {
  const overall = `${record.wins}-${record.losses}`;
  return conference && conference !== INDEPENDENTS ? `${overall} (${record.conferenceWins}-${record.conferenceLosses} ${conferenceShort(conference)})` : overall;
}

/** How the site names each conference (CFBD's name -> display name, and the short form where space is tight). */
const CONFERENCE_NAMES: Record<string, { name: string; short: string }> = {
  "Mid-American": { name: "MAC", short: "MAC" },
  "Pac-12": { name: "Pac 12", short: "Pac 12" },
  "Sun Belt": { name: "Sun Belt", short: "SBC" },
  "American Athletic": { name: "American", short: "American" },
  "Conference USA": { name: "CUSA", short: "CUSA" },
  "Mountain West": { name: "Mountain West", short: "MW" },
  "FBS Independents": { name: "Independents", short: "Independents" },
};

/** The conference's name as the site shows it ("MAC" for CFBD's "Mid-American"); unlisted names show as they are. */
export const conferenceName = (conference: string): string => CONFERENCE_NAMES[conference]?.name ?? conference;

/** The short form, where space is tight ("MW", "SBC"); otherwise the display name. */
export const conferenceShort = (conference: string): string => CONFERENCE_NAMES[conference]?.short ?? conference;

/**
 * How a conference's race is named in a season. With a title game, the race is for a place in it. Without one (the
 * ACC, Big 12, Big Ten and SEC from 2027) it is for first place, which is the title itself, so it is worded as
 * winning the conference.
 */
export type RaceWords = {
  /** The conference plays a title game that season. */
  titleGame: boolean;
  /** The race's odds as a tile or column: "SEC title game", "Win SEC". */
  label: string;
  /** The same where space is tight: "Title game", "Win SEC". */
  short: string;
  /** The odds in a sentence, after the team: "SEC title-game odds", "SEC title odds". */
  odds: string;
  /** The odds as a heading: "Title-game odds", "Title odds". */
  oddsHeading: string;
  /** Making it, after the team: "makes the SEC title game", "wins the SEC". */
  makes: string;
  /** Making it, after "can't" or "to": "make the SEC title game", "win the SEC". */
  make: string;
  /** "making the SEC title game", "winning the SEC". */
  making: string;
  /** In it for sure, after the team: "is in the SEC title game", "wins the SEC". */
  isIn: string;
};

/** The words for a conference's race in a season (`RaceWords`). */
export function raceWords(conference: string, year: number): RaceWords {
  const name = conferenceName(conference);
  const short = conferenceShort(conference);
  if (playsTitleGame(conference, year)) {
    return {
      titleGame: true, label: `${short} title game`, short: "Title game", odds: `${name} title-game odds`, oddsHeading: "Title-game odds",
      makes: `makes the ${name} title game`, make: `make the ${name} title game`, making: `making the ${name} title game`, isIn: `is in the ${name} title game`,
    };
  }
  return {
    titleGame: false, label: `Win ${short}`, short: `Win ${short}`, odds: `${name} title odds`, oddsHeading: "Title odds",
    makes: `wins the ${name}`, make: `win the ${name}`, making: `winning the ${name}`, isIn: `wins the ${name}`,
  };
}

/** The site's season-wide wording: what a team races for, how the races and the field work, for the home and About pages. */
export type SeasonWords = {
  /** What every team page answers, after "see what has to happen for it to": "reach its conference title game and the College Football Playoff". */
  goal: string;
  /** Why the home page's team is first, after "is up first, with": "the best title-game odds". */
  best: string;
  /** How the simulation settles each conference. */
  races: string;
  /** What In, Won and Out mean. */
  settled: string;
  /** The playoff field's rules. */
  field: string;
};

/** The site's season-wide wording for `year`: power conferences play no title games from 2027 (`playsTitleGame`). */
export function seasonWords(year: number): SeasonWords {
  const format = playoffFormat(year);
  const notreDame = format.notreDameTop === null ? "Notre Dame only at large" : `Notre Dame when it ranks in the top ${format.notreDameTop}`;
  const atLarge = format.autoBids === "power4G6" ? `${format.teams - 5} at-large teams` : "at-large teams";
  const byes = format.teams === 24 ? " The top eight seeds get byes." : "";
  const field = format.autoBids === "power4G6"
    ? `The field follows the ${year} format, ${format.teams} teams: the ACC, Big Ten, Big 12 and SEC champions, the best-ranked Group of Six team, ${notreDame}, then ${atLarge} by ranking.${byes}`
    : `The field follows the ${year} format, ${format.teams} teams.`;
  const proven = "They are proven: we check every way the remaining games can go, with the conference\u2019s tiebreakers";
  const never = "Until then you\u2019ll see \u201c>99%\u201d or \u201c<0.1%\u201d, never a flat 100% or 0%.";
  if (playsTitleGame("SEC", year)) {
    return {
      goal: "reach its conference title game and the College Football Playoff", best: "the best title-game odds",
      races: "Every conference\u2019s real tiebreakers then decide its title game, and the title game is played too. A team\u2019s odds are the share of those seasons where it gets there.",
      settled: `\u201cIn\u201d and \u201cOut\u201d are never guessed from odds. ${proven}, and only say In when the team gets in whatever happens, or Out when it can\u2019t. ${never}`,
      field,
    };
  }
  return {
    goal: "win its conference, or reach its title game where there is one, and make the College Football Playoff", best: "the best odds in its conference race",
    races: "The ACC, Big Ten, Big 12 and SEC play no title games: each one\u2019s real tiebreakers order its final standings, and first place is champion. The other conferences\u2019 tiebreakers decide their title games, and those are played too. A team\u2019s odds are the share of those seasons where it gets there.",
    settled: `\u201cWon\u201d, \u201cIn\u201d and \u201cOut\u201d are never guessed from odds. ${proven}, and only say Won when the team finishes first whatever happens, In when it reaches its title game whatever happens, or Out when it can\u2019t. ${never}`,
    field,
  };
}

/** What each odds tile is called. */
export type OddsLabels = {
  titleGame: string; champion: string; playoff: string; winOut: string; beta: string; conferenceRecord: string; mustWin: string; nonConference: string;
  conference: string; cfp: string;
  /** The tag on a projected matchup, and what it means. */
  projected: string; projectedNote: string;
};

/** What a projected matchup (`Game.projected`) is, in a sentence without its period. */
export const PROJECTED_NOTE = "A matchup the league announced that the schedule data doesn't list yet";

/** Labels for the odds tiles, so every view names each number the same way. */
export function oddsLabels(key: string): OddsLabels {
  const conference = conferenceName(key);
  return {
    titleGame: "Title game",
    champion: `Win ${conferenceShort(key)}`,
    playoff: "Playoff",
    winOut: "Win out",
    beta: "Beta",
    conferenceRecord: `${conference} record, counting your picks`,
    mustWin: `Must win ${conference}`,
    nonConference: "Non-con",
    projected: "Unlisted",
    projectedNote: `${PROJECTED_NOTE}.`,
    conference: conferenceShort(key),
    cfp: "CFP",
  };
}

/**
 * The team makes the playoff only as conference champion (never at large), so its playoff odds are its title odds.
 * Never for a Group of Six team: its conference title is no automatic bid (see `playoffRoute`).
 */
export function mustWinConference(o: TeamOutlook): boolean {
  return !o.groupOfSix && o.playoff > 0 && o.atLarge === 0 && !o.cfp?.run;
}

/** Why a team barred from the postseason (`Team.postseasonBan`) shows Out everywhere. Not part of the public API. */
export const BARRED = "Barred from the postseason this season: no title game, no playoff";

/**
 * How the team's playoff odds come about, when that needs saying: a team barred from the postseason can't get in;
 * once the committee has announced the field, its seed and its playoff so far (`PlayoffRun.text`); before that, a
 * Group of Six team's way in is ranking above every other Group of Six team, whether or not it wins its conference.
 * Null otherwise.
 */
export function playoffRoute(o: TeamOutlook): string | null {
  if (o.postseasonBan) return BARRED;
  if (o.cfp?.run) return o.cfp.run.text;
  return o.groupOfSix ? "Gets in as the highest-ranked Group of Six team, conference champion or not" : null;
}

/**
 * The playoff odds past getting in, from the national simulation (EXPERIMENTAL): a first-round bye and the national
 * title, as label and display value. Once the field is announced: its seed, and the national title as "Won", "Out"
 * (not selected, or beaten) or its odds. Empty when the odds are the estimate (no national run) or the team never
 * makes the field.
 */
export function playoffDetail(o: { cfp: NationalPlayoff | null }): { label: string; value: string }[] {
  const run = o.cfp?.run;
  if (run) {
    if (run.seed === null) return [];
    const title = run.state === "champion" ? "Won" : run.state === "out" ? "Out" : formatSideOdds(o.cfp!.champion, "alive");
    return [{ label: "Seed", value: String(run.seed) }, { label: "National title", value: title }];
  }
  if (!o.cfp || o.cfp.field === 0) return [];
  const rows = [{ label: "National title", value: formatSideOdds(o.cfp.champion, "alive") }];
  // A four-team field has no byes.
  if (o.cfp.quarterfinal !== null) rows.unshift({ label: "First-round bye", value: formatSideOdds(o.cfp.bye, "alive") });
  return rows;
}

/**
 * Playoff odds as shown: "In" or "Out" once the committee has announced the field; "In" for a team with a sure
 * automatic bid (`TeamOutlook.autoBid`); before, the odds, given the team's title-game status (`formatSideOdds`). A
 * team out of its title game is not out of the playoff: its 0% in the sample shows "<0.1%", and a flat "0%" only for
 * a team barred from the postseason (`TeamOutlook.postseasonBan`, `barred`).
 */
export function formatPlayoff(p: number, cfp: NationalPlayoff | null, status: PathStatus, autoBid = false, barred = false): string {
  if (cfp?.run) return cfp.run.seed === null ? "Out" : "In";
  if (autoBid) return "In";
  return formatSideOdds(p, status === "eliminated" && !barred ? "alive" : status);
}

/** "27-20": a final score, the winner's points first. Not part of the public API. */
export const finalScore = (g: Game): string => `${Math.max(g.homePoints!, g.awayPoints!)}-${Math.min(g.homePoints!, g.awayPoints!)}`;

/** The winner of a final game. Not part of the public API. */
export const winnerOfFinal = (g: Game): number => (g.homePoints! > g.awayPoints! ? g.homeId : g.awayId);

/**
 * A team's result in its conference's title game once it is final: "Beat Virginia 27-20 in the ACC title game" or
 * "Lost to Duke 27-20 in the ACC title game". Null until then, and for a team that didn't play in it. Not part of the
 * public API: `TeamOutlook.titleResult` carries it.
 */
export function titleResult(season: Season, conference: string, game: Game | null, teamId: number): { won: boolean; text: string } | null {
  if (!game || !game.completed || (game.homeId !== teamId && game.awayId !== teamId)) return null;
  const other = game.homeId === teamId ? game.awayId : game.homeId;
  const name = season.teams.find((t) => t.id === other)?.name ?? `Team ${other}`;
  const won = winnerOfFinal(game) === teamId;
  return { won, text: `${won ? "Beat" : "Lost to"} ${name} ${finalScore(game)} in the ${conferenceName(conference)} title game` };
}

/**
 * Its chance to win the conference, as shown: "Won" or "Lost" once it has played the title game, otherwise the odds
 * (`formatSideOdds`). A team proven out of the title game can't win the conference: "Out", as its title game reads.
 */
export function formatChampion(o: Pick<TeamOutlook, "champion" | "status" | "titleResult">): string {
  if (o.titleResult) return o.titleResult.won ? "Won" : "Lost";
  if (o.status === "eliminated") return "Out";
  return formatSideOdds(o.champion, o.status);
}

/**
 * One line for a team that is proven out of its conference title game, to stand over its games in place of an "Out"
 * on every result: "Out of the Big Ten title game. Playoff odds only." Null while the team can still play in it, and
 * once it has played it. With no title game that season (`playsTitleGame`): "Can't win the SEC. Playoff odds only."
 */
export function titleGameOutLine(conference: string, o: Pick<TeamOutlook, "status" | "titleResult">, year: number): string | null {
  if (o.status !== "eliminated" || o.titleResult) return null;
  if (!playsTitleGame(conference, year)) return `Can't win the ${conferenceName(conference)}. Playoff odds only.`;
  return `Out of the ${conferenceName(conference)} title game. Playoff odds only.`;
}

/**
 * Abbreviations that read as English words before "wins" ("MOST wins" reads as "most wins"), with the short name to
 * use instead.
 */
const WORD_ABBREVIATIONS: Record<string, string> = { MOST: "Missouri St", MISS: "Ole Miss", MASS: "UMass", USA: "S. Alabama", ILL: "Illinois", WASH: "Washington" };

/**
 * "Florida International wins" and, for a narrow button, "FIU wins". A team without an abbreviation keeps its name,
 * and one whose abbreviation reads as a word gets a short name ("Missouri St wins", not "MOST wins").
 */
export function winsLabel(name: string, abbreviation: string | null): { full: string; short: string } {
  const short = abbreviation ? WORD_ABBREVIATIONS[abbreviation] ?? abbreviation : name;
  return { full: `${name} wins`, short: `${short} wins` };
}

/** Whole-percent odds. "<1%" and ">99%" stand in for 0 or 100 when the true value isn't exact. */
export function formatOdds(p: number): string {
  const r = Math.round(p * 100);
  if (p > 0 && r === 0) return "<1%";
  if (p < 1 && r === 100) return ">99%";
  return `${r}%`;
}

/** `shared`: a simulation of the same season, iterations, seed and locks to reuse. */
export function teamPath(season: Season, opts: PathOptions, shared?: SimResult): TeamPath {
  const { conference, teamId, iterations, seed } = opts;
  const data = conferenceData(season, conference);
  if (data.ids.size < 2) throw new Error(`${conference} has fewer than two teams`);
  if (!data.ids.has(teamId)) throw new Error(`team ${teamId} is not in ${conference}`);

  const sim = shared ?? simulateSeason(season, { iterations, seed, locks: opts.locks });
  const gameIndex = new Map<number, number>(season.games.map((g, i) => [g.id, i]));
  const name = (id: number): string => season.teams.find((t) => t.id === id)?.name ?? `Team ${id}`;

  // Remaining games that can matter: the conference's own games. The title game is
  // decided by conference results alone, so a non-conference game can't move it.
  const confGames = new Set(data.games);
  const candidates = season.games
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => !g.completed && !(opts.locks && g.id in opts.locks) && confGames.has(g));
  const own = season.games
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => !g.completed && (g.homeId === teamId || g.awayId === teamId));

  const homeN = new Float64Array(candidates.length);
  const homeIn = new Float64Array(candidates.length);
  const awayIn = new Float64Array(candidates.length);
  let inTitle = 0;
  let outN = 0;
  let outIn = 0;

  sim.forEachIteration((iteration, winnerAt, teams) => {
    const rand = tiebreakDraw(seed, iteration, conference);
    const reached = reachesGoal(data, championshipFromData(data, (g: Game) => winnerAt(gameIndex.get(g.id)!), { draw: rand, rank: teams.rank }), teamId);
    if (reached) inTitle++;
    if (own.length > 0 && own.every(({ i }) => winnerAt(i) === teamId)) {
      outN++;
      if (reached) outIn++;
    }
    for (let k = 0; k < candidates.length; k++) {
      const { g, i } = candidates[k];
      if (winnerAt(i) === g.homeId) {
        homeN[k]++;
        if (reached) homeIn[k]++;
      } else if (reached) awayIn[k]++;
    }
  });

  const n = sim.iterations;
  const titleGame = inTitle / n;
  // Clinched / eliminated only when proven over every combination of remaining results, not just the sample.
  const proven = titleGame === 1 || titleGame === 0 ? provenStatus(season, conference, teamId, opts.locks) : "open";
  const status: PathStatus = proven === "clinched" ? "clinched" : proven === "eliminated" ? "eliminated" : "alive";

  // Each outcome needs enough iterations for its conditional odds to mean anything.
  const minSample = Math.max(30, Math.ceil(n * 0.01));
  const ifWinOut = own.length > 0 && outN >= minSample ? outIn / outN : null;
  const keyGames: KeyGame[] = [];
  candidates.forEach(({ g }, k) => {
    const awayN = n - homeN[k];
    if (homeN[k] < minSample || awayN < minSample) return;
    const oddsIfHomeWins = homeIn[k] / homeN[k];
    const oddsIfAwayWins = awayIn[k] / awayN;
    const swing = Math.abs(oddsIfHomeWins - oddsIfAwayWins);
    if (!isClear(homeN[k], homeIn[k], awayN, awayIn[k], OVERALL)) return;
    keyGames.push({
      gameId: g.id, homeId: g.homeId, awayId: g.awayId, oddsIfHomeWins, oddsIfAwayWins, swing,
      rooting: oddsIfHomeWins >= oddsIfAwayWins ? g.homeId : g.awayId,
    });
  });
  keyGames.sort((x, y) => y.swing - x.swing || x.gameId - y.gameId);
  keyGames.length = Math.min(keyGames.length, MAX_KEY_GAMES);

  const team = name(teamId);
  const when = (g: Game): string => {
    const d = new Date(g.start);
    return Number.isNaN(d.getTime()) ? `week ${g.week}` : DATE_FORMAT.format(d);
  };
  const rootLine = (k: KeyGame): string => {
    const g = season.games[gameIndex.get(k.gameId)!];
    const other = k.rooting === k.homeId ? k.awayId : k.homeId;
    const [from, to] = k.rooting === k.homeId ? [k.oddsIfAwayWins, k.oddsIfHomeWins] : [k.oddsIfHomeWins, k.oddsIfAwayWins];
    return k.rooting === teamId
      ? `Win ${when(g)} vs ${name(other)}: it moves ${team}'s odds from ${formatOdds(from)} to ${formatOdds(to)}.`
      : `Root for ${name(k.rooting)} over ${name(other)} (${when(g)}): it moves ${team}'s odds from ${formatOdds(from)} to ${formatOdds(to)}.`;
  };

  let summary: string;
  const steps: string[] = [];
  const barred = season.teams.find((t) => t.id === teamId)?.postseasonBan === true;
  const decided = data.decided;
  const title = `${conferenceName(conference)} title game`;
  const words = raceWords(conference, season.year);
  if (decided) {
    const [home, away] = [name(decided.homeId), name(decided.awayId)];
    const plays = decided.homeId === teamId || decided.awayId === teamId;
    const other = name(decided.homeId === teamId ? decided.awayId : decided.homeId);
    if (decided.completed) {
      const [w, l] = winnerOfFinal(decided) === decided.homeId ? [home, away] : [away, home];
      summary = !plays ? `${team} didn't make the ${title}: ${w} beat ${l} ${finalScore(decided)}.`
        : w === team ? `${team} won the ${title}, ${finalScore(decided)} over ${other}.`
        : `${team} lost the ${title} to ${other}, ${finalScore(decided)}.`;
    } else summary = plays ? `${team} plays ${other} in the ${title}, ${when(decided)}.` : `${team} didn't make the ${title}: ${home} and ${away} play for it.`;
  } else if (barred) summary = words.titleGame ? `${team} is barred from the postseason this season, so it can't play in the ${conferenceName(conference)} title game.` : `${team} is barred from the postseason this season, so it can't win the ${conferenceName(conference)}.`;
  else if (status === "clinched") summary = `${team} ${words.isIn} whatever happens.`;
  else if (status === "eliminated") summary = `${team} can't ${words.make}: no combination of remaining results ${words.titleGame ? "gets it there" : "puts it first"}.`;
  else if (ifWinOut !== null) summary = `Win out and ${team} ${words.makes} ${formatOdds(ifWinOut)} of the time.`;
  else if (keyGames.length > 0) summary = rootLine(keyGames[0]);
  else summary = `${team} has a ${formatOdds(titleGame)} chance of ${words.making}.`;

  if (status === "alive") {
    steps.push(`Right now ${team} ${words.makes} ${formatOdds(titleGame)} of the time.`);
    if (ifWinOut !== null) steps.push(`If ${team} wins out: ${formatOdds(ifWinOut)}.`);
    for (const k of keyGames) steps.push(rootLine(k));
  }
  return { status, titleGame, ifWinOut, keyGames, summary, steps };
}
