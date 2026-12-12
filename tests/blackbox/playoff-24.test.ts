import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { committeeRanking, decodeLabLocks, formatTitleOdds, labHeld, seasonWords, steadyLab, labChanges, labTeamOdds, raceWords, seasonOutlook, teamPath, titleGameOutLine, decodeTitlePick, encodeLabLocks, explore, fillLabLocks, independentOutlook, labCard, seasonLab, nationalView, playoffField, playoffFormat, seasonFromCfbd, simulateNational, type CfbdSnapshot, type RaceRow, type Season } from "@/core";

// The 24-team playoff from 2027: five automatic bids (the power champions and the top Group of Six team), eight
// byes, no power-conference title games. No 2027 schedule exists yet, so these run on 2026's games through week 9
// (fixtures/cfp-2026.json) as if they were 2027's.
const base = seasonFromCfbd((JSON.parse(readFileSync("fixtures/cfp-2026.json", "utf8")) as { snapshot: CfbdSnapshot }).snapshot);
const season: Season = { ...base, year: 2027 };
const POWER = ["ACC", "Big 12", "SEC", "Big Ten"];
const N = 300;
const SEED = 7;
const conf = new Map(season.teams.map((t) => [t.id, t.conference]));
const id = (name: string) => season.teams.find((t) => t.name === name)!.id;
const isG6 = (teamId: number) => !POWER.includes(conf.get(teamId)!) && conf.get(teamId) !== "FBS Independents";
const run = simulateNational(season, { iterations: N, seed: SEED, conferences: POWER });

describe("the 2027 format", () => {
  it("is 24 teams with no Notre Dame bid, from 2027 through 2031", () => {
    for (let y = 2027; y <= 2031; y++) {
      const f = playoffFormat(y);
      expect(f.teams).toBe(24);
      expect(f.autoBids).toBe("power4G6");
      expect(f.notreDameTop).toBeNull();
      expect(f.source).toContain("Nov. 9, 2026");
    }
    expect(playoffFormat(2026).notreDameTop).toBe(12);
    expect(() => playoffFormat(2032)).toThrow("No playoff format for 2032");
  });
});

describe("a 24-team field from a ranking", () => {
  const ranking = committeeRanking(season).map((r) => r.teamId);
  const nd = id("Notre Dame");
  // Champions from deep in the ranking, one per power conference, and the top Group of Six team behind them.
  const champions = POWER.map((c) => ranking.filter((t) => conf.get(t) === c)[10]);
  const g6 = ranking.filter(isG6);
  const others = ranking.filter((t) => t !== nd && !champions.includes(t) && !g6.includes(t));
  // Notre Dame at `ndAt` (1-based) among the other teams, then the champions and the top Group of Six team at 30-34.
  const ranked = (ndAt: number) => {
    const r = others.slice(0, 29);
    r.splice(ndAt - 1, 0, nd);
    return [...r.slice(0, 29), ...champions, g6[0], ...r.slice(29), ...others.slice(29), ...g6.slice(1)];
  };

  it("takes the five automatic bids wherever they rank and 19 at large, seeded by ranking", () => {
    const r = ranked(1);
    const field = playoffField(season, r, champions);
    expect(field).toHaveLength(24);
    expect(new Set(field).size).toBe(24);
    expect(field.slice(0, 19)).toEqual(r.slice(0, 19));
    expect(field.slice(19)).toEqual([...champions, g6[0]]);
  });

  it("gives Notre Dame no automatic bid: 20th behind 19 at-large teams, it's out, though 12th is in", () => {
    expect(playoffField(season, ranked(20), champions)).not.toContain(nd);
    expect(playoffField(season, ranked(12), champions)).toContain(nd);
    // The same Notre Dame, 12th under the 2026 format, takes its automatic bid even with every at-large spot full.
    const in2026 = playoffField({ ...season, year: 2026 }, ranked(12), champions);
    expect(in2026).toContain(nd);
  });

  it("gives the Group of Six bid to the highest-ranked Group of Six team, ahead of a lower-ranked Group of Six champion", () => {
    const g6Champion = g6[3];
    const field = playoffField(season, ranked(1), [...champions, g6Champion]);
    expect(field).toContain(g6[0]);
    expect(field).not.toContain(g6Champion);
  });

  it("never gives Notre Dame an automatic bid: ranked ahead of every Group of Six team, 25th is still out", () => {
    const field = playoffField(season, ranked(25), champions);
    expect(field).not.toContain(nd);
    expect(field).toContain(g6[0]);
  });
});

describe("national simulation with 24 teams and no power title games", { timeout: 120_000 }, () => {
  it("every season's field is 24 teams, the power champions and the top Group of Six team among them, in ranking order", () => {
    let seasons = 0;
    run.forEachIteration((_, s) => {
      seasons++;
      const field = s.field!;
      expect(new Set(field).size).toBe(24);
      for (const c of POWER) expect(field).toContain(s.champion(c));
      expect(field).toContain(s.ranking.find(isG6));
      const at = field.map((t) => s.ranking.indexOf(t));
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      expect(field).toContain(s.playoffChampion);
    });
    expect(seasons).toBe(N);
  });

  it("a power conference's champion is the first place its tiebreak rules give, with no title game played", () => {
    expect(run.playoff).toBe(true);
    run.forEachIteration((_, s) => {
      for (const c of POWER) expect(s.champion(c)).toBe(s.titleGame(c)[0]);
    });
    for (const c of POWER) {
      const members = run.teams.filter((t) => t.conference === c);
      // The race is for first place, so reaching it and winning the conference are the same share.
      for (const t of members) expect(t.titleGame).toBe(t.champion);
      expect(members.reduce((sum, t) => sum + t.champion!, 0)).toBeCloseTo(1, 9);
    }
  });

  it("with no title games, the power conferences add no games: four fewer wins and losses a season than 2026", () => {
    const with2026 = simulateNational(base, { iterations: N, seed: SEED, conferences: POWER });
    const total = (r: typeof run, f: "wins" | "losses") => r.teams.reduce((sum, t) => sum + t.profile[f], 0);
    expect(total(with2026, "wins") - total(run, "wins")).toBeCloseTo(4, 6);
    expect(total(with2026, "losses") - total(run, "losses")).toBeCloseTo(4, 6);
  });

  it("round shares add up: 24 in, 8 byes, 16 in the second round, 8 quarterfinalists, 4 semifinalists, 2 finalists, 1 champion", () => {
    const sum = (f: "field" | "bye" | "secondRound" | "quarterfinal" | "semifinal" | "final" | "champion") =>
      run.teams.reduce((s, t) => s + (t.playoff![f] ?? 0), 0);
    expect(sum("field")).toBeCloseTo(24, 9);
    expect(sum("bye")).toBeCloseTo(8, 9);
    expect(sum("secondRound")).toBeCloseTo(16, 9);
    expect(sum("quarterfinal")).toBeCloseTo(8, 9);
    expect(sum("semifinal")).toBeCloseTo(4, 9);
    expect(sum("final")).toBeCloseTo(2, 9);
    expect(sum("champion")).toBeCloseTo(1, 9);
    for (const t of run.teams) {
      const p = t.playoff!;
      expect(p.seeds).toHaveLength(24);
      expect(p.seeds.slice(0, 8).reduce((a, b) => a + b, 0)).toBeCloseTo(p.bye, 12);
      expect(p.bye).toBeLessThanOrEqual(p.secondRound! + 1e-12);
      expect(p.secondRound!).toBeLessThanOrEqual(p.field + 1e-12);
      expect(p.quarterfinal!).toBeLessThanOrEqual(p.secondRound! + 1e-12);
      expect(p.semifinal).toBeLessThanOrEqual(p.quarterfinal! + 1e-12);
      expect(p.champion).toBeLessThanOrEqual(p.final + 1e-12);
    }
  });

  it("a 12-team season has no second round", () => {
    const r = simulateNational(base, { iterations: 50, seed: SEED, conferences: POWER });
    expect(r.teams.every((t) => t.playoff!.secondRound === null)).toBe(true);
  });

  it("a power conference with no title game can't have one locked", () => {
    const team = run.teams.find((t) => t.conference === "SEC")!.teamId;
    expect(() => simulateNational(season, { iterations: 20, seed: SEED, conferences: POWER, titleLocks: { SEC: team } }))
      .toThrow("SEC plays no title game in 2027, so it can't be locked");
  });

  it("a power team's own games carry its odds of first place either way, and its playoff odds", () => {
    const team = id("Georgia");
    const r = simulateNational(season, { iterations: 300, seed: SEED, conferences: POWER, teamId: team });
    expect(r.games.length).toBeGreaterThan(0);
    for (const g of r.games) {
      expect(g.titleIfWin!).toBeGreaterThanOrEqual(g.titleIfLose!);
      expect(g.fieldIfWin).toBeGreaterThanOrEqual(g.fieldIfLose);
    }
    // Picking one of its games shows the same first-place odds as the run with that game locked.
    const g = r.games[0];
    const game = season.games.find((x) => x.id === g.gameId)!;
    const locked = simulateNational(season, { iterations: 300, seed: SEED, conferences: POWER, locks: { [g.gameId]: team } });
    expect(locked.teams.find((t) => t.teamId === team)!.titleGame).toBeCloseTo(g.titleIfWin!, 9);
    expect([game.homeId, game.awayId]).toContain(team);
  });

  it("the conference outlook, its paths and its proofs race for first place alone", () => {
    const outlook = seasonOutlook(season, { conference: "SEC", iterations: 300, seed: SEED, reuse: undefined }).teams;
    // One spot: the shares add up to one team a season, as champion shares do.
    expect(outlook.reduce((sum, t) => sum + t.titleGame, 0)).toBeCloseTo(1, 9);
    for (const t of outlook) {
      expect(t.titleGame).toBeCloseTo(t.champion, 9);
      if (t.status === "eliminated") expect(t.titleGame).toBe(0);
      if (t.status === "clinched") expect(t.titleGame).toBe(1);
    }
  });

  it("the projected bracket: 8 first-round and 8 second-round games on campus, then 4 quarterfinals, 2 semifinals, the final", () => {
    const view = nationalView(run)!;
    expect(view.teams).toBe(24);
    expect(view.field).toHaveLength(24);
    const rounds = view.bracket.map((g) => g.round);
    expect(rounds).toEqual([
      ...Array(8).fill("First round"), ...Array(8).fill("Second round"),
      ...Array(4).fill("Quarterfinal"), ...Array(2).fill("Semifinal"), "Final",
    ]);
    expect(view.bracket.slice(0, 16).every((g) => g.site === "At the higher seed")).toBe(true);
    expect(view.bracket.slice(16).every((g) => g.site === "Neutral site")).toBe(true);
    // Seeds 9-24 pair 9-24, 10-23, ... 16-17; seed 1 meets the 16-17 winner, seed 8 the 9-24 winner.
    expect(view.bracket.slice(0, 8).map((g) => [g.a, g.b].map((x) => ("seed" in x ? x.seed : null)))).toEqual(
      Array.from({ length: 8 }, (_, k) => [9 + k, 24 - k]));
    const second = view.bracket.slice(8, 16);
    expect(second.map((g) => ("seed" in g.a ? g.a.seed : null))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(second.map((g) => ("winnerOf" in g.b ? g.b.winnerOf : null))).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
    // Quarterfinals keep the bracket: 1/8 against 4/5 in one semifinal, 2/7 against 3/6 in the other.
    const winnersOf = (g: number) => view.bracket[g];
    const seedsUnder = (g: number): number[] => {
      const game = winnersOf(g);
      return [game.a, game.b].flatMap((x) => ("seed" in x ? [x.seed] : seedsUnder(x.winnerOf)));
    };
    expect(seedsUnder(20).filter((s) => s <= 8).sort((a, b) => a - b)).toEqual([1, 4, 5, 8]);
    expect(seedsUnder(21).filter((s) => s <= 8).sort((a, b) => a - b)).toEqual([2, 3, 6, 7]);
  });

  it("the race card marks the first-round byes under seed 8", () => {
    const view = nationalView(run)!;
    // Teams near seeds 8-9 in the projected field: one of their race cards shows seeds 8 and 9 next to each other.
    const near = view.field.slice(6, 11).map((s) => s.teamId);
    const races = near.map((teamId) => explore(season, { conference: conf.get(teamId)!, teamId, iterations: 100, seed: SEED }).board?.race);
    const race = races.find((r) => r && r.items.some((x) => x.kind === "team" && x.seed === 8) && r.items.some((x) => x.kind === "team" && x.seed === 9))!;
    expect(race).toBeDefined();
    const bye = race.items.findIndex((x) => x.kind === "bye");
    expect(race.items[bye]).toEqual({ kind: "bye", label: "First-round byes" });
    expect((race.items[bye - 1] as RaceRow).seed).toBe(8);
    expect(race.items.filter((x) => x.kind === "bye")).toHaveLength(1);
  });

  it("the share card names a picked 24-team bracket's rounds as the bracket does, second round included", () => {
    const lab = seasonLab(season, { iterations: N, seed: SEED, conferences: POWER, reuse: run });
    const games = lab.playoff!.bracket;
    expect(games).toHaveLength(23);
    const seeds = [...lab.playoff!.field].sort((a, b) => a.seed - b.seed).map((x) => x.teamId);
    const picks: Record<number, number> = {};
    for (const g of games) picks[g.index] = "teamId" in g.a ? g.a.teamId : picks[g.a.winnerOf];
    const card = labCard(season, lab, { seeds, picks })!;
    expect(card.bracket!.picked).toBe("Every playoff game picked");
    expect(card.bracket!.games.map((g) => g.round)).toEqual(games.map((g) => g.round));
    expect(card.bracket!.games.filter((g) => g.round === "Second round")).toHaveLength(8);
  });

  it("the Group of Six conferences still play title games in 2027, so their champions come from them", () => {
    const g6Conferences = ["Mid-American", "Conference USA", "Mountain West", "American Athletic", "Pac-12", "Sun Belt"];
    const all = simulateNational(season, { iterations: 100, seed: SEED, conferences: [...POWER, ...g6Conferences] });
    for (const c of g6Conferences) {
      const teams = all.teams.filter((t) => conf.get(t.teamId) === c);
      expect(teams.reduce((s, t) => s + (t.titleGame ?? 0), 0)).toBeCloseTo(2, 6);
      expect(teams.reduce((s, t) => s + (t.champion ?? 0), 0)).toBeCloseTo(1, 6);
    }
  });

  it("a Lab link's title pick for a power conference with no title game is dropped, not run", () => {
    const sec = season.teams.find((t) => t.conference === "SEC")!.id;
    expect(decodeTitlePick(season, `SEC~${sec}`)).toEqual({});
    const decoded = decodeLabLocks(season, encodeLabLocks(season, { titles: { SEC: sec } }));
    expect(decoded.locks.titles).toEqual({});
    expect(decoded.dropped).toBe(1);
    // Handed to the Lab directly, the pick is ignored rather than locking a game that isn't played.
    const lab = seasonLab(season, { iterations: 50, seed: SEED, conferences: POWER, locks: { games: {}, titles: { SEC: sec }, bracket: {} } });
    expect(lab.picks).toBe(0);
  });

  it("filling the rest picks no title game for a power conference that plays none", () => {
    const filled = fillLabLocks(season, {}, "favorites", POWER);
    expect(filled.titles).toEqual({});
    expect(Object.keys(filled.games).length).toBeGreaterThan(0);
  });

  it("with every SEC game picked, the 2026 title-game pair both clinch; in 2027 only the first does, and the second is out", () => {
    const sec = new Set(season.teams.filter((t) => t.conference === "SEC").map((t) => t.id));
    const locks = Object.fromEntries(Object.entries(fillLabLocks(season, {}, "favorites", POWER).games)
      .filter(([gid]) => { const g = season.games.find((x) => x.id === Number(gid))!; return sec.has(g.homeId) && sec.has(g.awayId); }));
    const status = (year: number) => new Map(seasonOutlook({ ...season, year }, { conference: "SEC", iterations: 300, seed: SEED, locks }).teams.map((t) => [t.teamId, t]));
    const was = status(2026), now = status(2027);
    const pair = [...was.values()].filter((t) => t.status === "clinched").map((t) => t.teamId);
    expect(pair).toHaveLength(2);
    const first = pair.find((id) => now.get(id)!.status === "clinched")!;
    const second = pair.find((id) => id !== first)!;
    expect(now.get(first)!.titleGame).toBe(1);
    expect(now.get(second)!.status).toBe("eliminated");
    expect(now.get(second)!.titleGame).toBe(0);
    expect([...now.values()].filter((t) => t.status === "clinched")).toHaveLength(1);
  });

  it("a title game left in 2027 data crowns no one: first place in the final standings wins the SEC", () => {
    const sec = new Set(season.teams.filter((t) => t.conference === "SEC").map((t) => t.id));
    const picks = fillLabLocks(season, {}, "favorites", POWER).games;
    // Every SEC game final, then a title game in the data between the two teams 2026 rules would have sent to it.
    const games = season.games.map((g) => sec.has(g.homeId) && sec.has(g.awayId) && !g.completed
      ? { ...g, completed: true, homePoints: picks[g.id] === g.homeId ? 30 : 20, awayPoints: picks[g.id] === g.homeId ? 20 : 30 } : g);
    const final = (y: number) => new Map(seasonOutlook({ ...season, year: y, games }, { conference: "SEC", iterations: 100, seed: SEED }).teams.map((t) => [t.teamId, t]));
    const pair = [...final(2026).values()].filter((t) => t.status === "clinched").map((t) => t.teamId);
    const [first] = [...final(2027).values()].filter((t) => t.status === "clinched").map((t) => t.teamId);
    const second = pair.find((t) => t !== first)!;
    const last = Math.max(...games.map((g) => g.week));
    const title = { ...games[0], id: 999_001, week: last + 1, start: "2027-12-05T20:00:00Z", neutralSite: true, conferenceGame: false, homeId: second, awayId: first,
      homePoints: 31, awayPoints: 10, completed: true, spread: null, titleGame: true };
    const outlook = new Map(seasonOutlook({ ...season, year: 2027, games: [...games, title] }, { conference: "SEC", iterations: 100, seed: SEED }).teams.map((t) => [t.teamId, t]));
    expect(outlook.get(first)!.status).toBe("clinched");
    expect(outlook.get(second)!.status).toBe("eliminated");
    expect([...outlook.values()].filter((t) => t.status === "clinched")).toHaveLength(1);
  });

  it("Notre Dame's page names no automatic bid in 2027", () => {
    const nd = id("Notre Dame");
    const route = (s: Season) => independentOutlook(s, { iterations: 50, seed: SEED }).teams.find((t) => t.teamId === nd)!.route;
    expect(route(season)).toBe("No conference to win: gets in at large");
    expect(route(base)).toContain("top-12 finish");
  });
});

describe("wording a 2027 power race as winning the conference", () => {
  const georgia = id("Georgia");

  it("names the race: a title game where one is played, the title itself where none is", () => {
    expect(raceWords("SEC", 2026)).toMatchObject({ titleGame: true, label: "SEC title game", short: "Title game", makes: "makes the SEC title game" });
    expect(raceWords("SEC", 2027)).toEqual({
      titleGame: false, label: "Win SEC", short: "Win SEC", odds: "SEC title odds", oddsHeading: "Title odds",
      makes: "wins the SEC", make: "win the SEC", making: "winning the SEC", isIn: "wins the SEC",
    });
    // The Group of Six conferences keep their title games.
    expect(raceWords("Mountain West", 2027).titleGame).toBe(true);
  });

  it("a team that has clinched first place has won the conference: \"Won\", where a title-game team reads \"In\"", () => {
    expect(formatTitleOdds(1, "clinched")).toBe("In");
    expect(formatTitleOdds(1, "clinched", false)).toBe("Won");
    expect(formatTitleOdds(0, "eliminated", false)).toBe("Out");
    const sec = new Set(season.teams.filter((t) => t.conference === "SEC").map((t) => t.id));
    const locks = Object.fromEntries(Object.entries(fillLabLocks(season, {}, "favorites", POWER).games)
      .filter(([gid]) => { const g = season.games.find((x) => x.id === Number(gid))!; return sec.has(g.homeId) && sec.has(g.awayId); }));
    const first = seasonOutlook(season, { conference: "SEC", iterations: 100, seed: SEED, locks }).teams.find((t) => t.status === "clinched")!.teamId;
    const r = explore(season, { conference: "SEC", teamId: first, iterations: 100, seed: SEED, locks } as Parameters<typeof explore>[1]);
    const shown = r.board!.records.map((x) => x.titleGameText);
    expect(shown).toContain("Won");
    expect(shown).not.toContain("In");
    expect(r.board!.ways.find((w) => w.label === "Win the SEC")!.oddsText).toBe("Won");
    const picked = r.tree.weeks.flatMap((w) => w.games).filter((g) => locks[g.gameId] !== undefined);
    expect(picked.length).toBeGreaterThan(0);
    for (const g of picked) expect([g.ifHome, g.ifAway]).toContain("Won");
  });

  it("the site's own wording follows the season: title games and a 12-team field in 2026, first place and 24 teams in 2027", () => {
    const was = seasonWords(2026), now = seasonWords(2027);
    expect(was.goal).toBe("reach its conference title game and the College Football Playoff");
    expect(was.best).toBe("the best title-game odds");
    expect(was.field).toBe("The field follows the 2026 format, 12 teams: the ACC, Big Ten, Big 12 and SEC champions, the best-ranked Group of Six team, Notre Dame when it ranks in the top 12, then 7 at-large teams by ranking.");
    expect(was.settled).not.toContain("Won");
    expect(now.goal).toContain("win its conference");
    expect(now.best).toBe("the best odds in its conference race");
    expect(now.races).toContain("first place is champion");
    expect(now.settled).toContain("only say Won when the team finishes first whatever happens");
    expect(now.field).toBe("The field follows the 2027 format, 24 teams: the ACC, Big Ten, Big 12 and SEC champions, the best-ranked Group of Six team, Notre Dame only at large, then 19 at-large teams by ranking. The top eight seeds get byes.");
    expect(seasonWords(2025).field).toBe("The field follows the 2025 format, 12 teams.");
  });

  it("a power team's path is about winning the conference, never a title game", () => {
    const path = teamPath(season, { conference: "SEC", teamId: georgia, iterations: N, seed: SEED });
    expect(path.summary).not.toContain("title game");
    for (const step of path.steps) expect(step).not.toContain("title game");
    expect(path.steps[0]).toMatch(/^Right now Georgia wins the SEC \d+% of the time\.$/);
  });

  it("the team page has no title-game card and a way to win the conference that ends in first place", () => {
    const r = explore(season, { conference: "SEC", teamId: georgia, iterations: N, seed: SEED, reuse: run } as Parameters<typeof explore>[1]);
    const board = r.board!;
    expect(board.titleWeek).toBeNull();
    const shot = board.bestShot!;
    expect(shot.title).toBe("Way to win the SEC");
    expect(shot.sub).toBe("The likeliest results that put Georgia first in the SEC. Each row adds to the rows above.");
    expect(shot.columns).toEqual(["After", "Win SEC", "Playoff"]);
    expect(shot.steps.some((x) => x.kind === "title")).toBe(false);
    // Its tree's proven stops say the same.
    const notes = JSON.stringify(r.tree).match(/"note":"[^"]*"/g) ?? [];
    for (const n of notes) expect(n).not.toContain("title game");
  });

  it("a team that can't finish first is out of the race, in words that name the conference", () => {
    expect(titleGameOutLine("SEC", { status: "eliminated", titleResult: null }, 2027)).toBe("Can't win the SEC. Playoff odds only.");
    expect(titleGameOutLine("SEC", { status: "eliminated", titleResult: null }, 2026)).toBe("Out of the SEC title game. Playoff odds only.");
    expect(titleGameOutLine("SEC", { status: "eliminated", titleResult: null })).toBe("Out of the SEC title game. Playoff odds only.");
  });

  it("the Lab races a power conference for first place: one number each, no title game to pick", () => {
    const lab = seasonLab(season, { iterations: N, seed: SEED, conferences: [...POWER, "Mountain West"], reuse: undefined });
    const sec = lab.conferences.find((c) => c.conference === "SEC")!;
    expect(sec.titleGame).toBe(false);
    expect(sec.final).toBeNull();
    expect(sec.teams.reduce((sum, t) => sum + t.titleGame, 0)).toBeCloseTo(1, 9);
    for (const t of sec.teams) expect(t.text).toBe(`Title ${t.titleGameText}`);
    const mw = lab.conferences.find((c) => c.conference === "Mountain West")!;
    expect(mw.titleGame).toBe(true);
    expect(mw.final).not.toBeNull();
  });

  it("an estimate held steady keeps a 2027 power race worded as the title alone", () => {
    const shown = seasonLab(season, { iterations: N, seed: SEED, conferences: [...POWER, "Mountain West"] });
    const quick = seasonLab(season, { iterations: N, seed: SEED + 1, conferences: [...POWER, "Mountain West"] });
    const steady = steadyLab(shown, quick, labHeld(shown, quick));
    const sec = steady.conferences.find((c) => c.conference === "SEC")!;
    for (const t of sec.teams) expect(t.text).toBe(`Title ${t.titleGameText}`);
    const mw = steady.conferences.find((c) => c.conference === "Mountain West")!;
    for (const t of mw.teams) expect(t.text).toBe(`Title game ${t.titleGameText} · champion ${t.championText}`);
  });

  it("a team clear in first wins the SEC by record, whatever tiebreak sorted out second place", () => {
    const sec = new Set(season.teams.filter((t) => t.conference === "SEC").map((t) => t.id));
    const favorites = Object.fromEntries(Object.entries(fillLabLocks(season, {}, "favorites", POWER).games)
      .filter(([gid]) => { const g = season.games.find((x) => x.id === Number(gid))!; return sec.has(g.homeId) && sec.has(g.awayId); }));
    let secondTied = 0;
    // Each SEC game picked for the favorite but one, flipped: some leave first clear and a tie for second.
    for (const [gid, winner] of Object.entries(favorites)) {
      const g = season.games.find((x) => x.id === Number(gid))!;
      const games = { ...favorites, [gid]: winner === g.homeId ? g.awayId : g.homeId };
      const c = seasonLab(season, { iterations: 20, seed: SEED, conferences: ["SEC"], locks: { games, titles: {}, bracket: {} } })
        .conferences.find((x) => x.conference === "SEC")!;
      const [a, b, third] = c.standings;
      if (a.wins * (b.wins + b.losses) <= b.wins * (a.wins + a.losses)) continue;
      if (b.wins === third.wins && b.losses === third.losses) secondTied++;
      expect(c.matchup!.steps).toEqual([]);
      expect(c.matchup!.text).toBe(`${season.teams.find((t) => t.id === a.teamId)!.name} wins the SEC, decided by record.`);
    }
    expect(secondTied).toBeGreaterThan(0);
  });

  it("a pinned power team's race odds are labeled as winning its conference", () => {
    const lab = seasonLab(season, { iterations: N, seed: SEED, conferences: [...POWER, "Mountain West"] });
    expect(labTeamOdds(season, lab, georgia)!.raceLabel).toBe("Win SEC");
    const mwTeam = lab.conferences.find((c) => c.conference === "Mountain West")!.teams[0].teamId;
    expect(labTeamOdds(season, lab, mwTeam)!.raceLabel).toBe("Title game");
    expect(labTeamOdds(season, lab, id("Notre Dame"))!.raceLabel).toBe("Title game");
  });

  it("with every SEC game picked, the Lab names the champion and settles it", () => {
    const sec = new Set(season.teams.filter((t) => t.conference === "SEC").map((t) => t.id));
    const games = Object.fromEntries(Object.entries(fillLabLocks(season, {}, "favorites", POWER).games)
      .filter(([gid]) => { const g = season.games.find((x) => x.id === Number(gid))!; return sec.has(g.homeId) && sec.has(g.awayId); }));
    const before = seasonLab(season, { iterations: N, seed: SEED, conferences: POWER });
    const after = seasonLab(season, { iterations: N, seed: SEED, conferences: POWER, locks: { games, titles: {}, bracket: {} } });
    const c = after.conferences.find((x) => x.conference === "SEC")!;
    const champ = season.teams.find((t) => t.id === c.matchup!.teams[0])!.name;
    expect(c.matchup!.exact).toBe(true);
    expect(c.matchup!.text).toMatch(new RegExp(`^${champ} wins the SEC, decided by (record|tiebreak: .+)\\.$`));
    const top = c.teams.find((t) => t.teamId === c.matchup!.teams[0])!;
    expect(top.titleGameText).toBe("100%");
    // The runner-up, once a title-game team, isn't settled in.
    expect(c.teams.find((t) => t.teamId === c.matchup!.teams[1])?.titleGameText ?? "0%").not.toBe("100%");
    // The change log names the race the same way.
    const movers = labChanges(season, before, after).movers.filter((m) => m.what === "title game");
    for (const m of movers) expect(m.text).toMatch(/: title \d/);
    expect(movers.length).toBeGreaterThan(0);
  });
});

