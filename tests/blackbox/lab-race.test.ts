import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillLabLocks, labRace, labTeamOdds, seasonFromCfbd, seasonLab, type CfbdSnapshot, type LabConference, type Season } from "@/core";

// Every FBS game of 2026 through week 9, from fixtures/cfp-2026.json.
const season = seasonFromCfbd((JSON.parse(readFileSync("fixtures/cfp-2026.json", "utf8")) as { snapshot: CfbdSnapshot }).snapshot);
const base = { iterations: 300, seed: 11, conferences: ["SEC", "Big 12"] };
const free = seasonLab(season, base);
const full = seasonLab(season, { ...base, locks: fillLabLocks(season, {}, "favorites") });
const conf = (lab: ReturnType<typeof seasonLab>, name: string) => lab.conferences.find((c) => c.conference === name)!;
const ids = (c: LabConference) => c.standings.map((s) => s.teamId).sort((a, b) => a - b);

// A race's teams, best odds to win it first.
const best = (c: LabConference) => [...c.teams].sort((a, b) => b.champion - a.champion || b.titleGame - a.titleGame || a.teamId - b.teamId);

describe("season lab: a conference race table", () => {
  it("lists every member once, either still in the race or folded away as out", () => {
    for (const c of [...free.conferences, ...full.conferences]) {
      const race = labRace(c);
      expect([...race.rows, ...race.out].map((r) => r.teamId).sort((a, b) => a - b)).toEqual(ids(c));
    }
  });

  it("puts the best odds to win it first, with each team's conference record and odds", () => {
    for (const c of free.conferences) {
      const race = labRace(c);
      const [first] = best(c);
      expect(race.columns).toEqual(["Title game", "Wins it"]);
      expect(race.rows.slice(0, c.teams.length).map((r) => r.teamId)).toEqual(best(c).map((t) => t.teamId));
      expect(race.rows[0].record).toMatch(/^\d+-\d+$/);
      expect(race.rows[0].odds).toEqual([first.titleGameText, first.championText]);
      for (const r of race.rows) expect(r.odds).not.toContain("0%");
    }
  });

  it("once every game is picked, only the title-game teams are left and the rest read Out", () => {
    const c = conf(full, "SEC");
    expect(c.matchup!.exact).toBe(true);
    const race = labRace(c);
    expect(race.rows.map((r) => r.teamId).sort()).toEqual([...c.matchup!.teams].sort());
    expect(race.out.every((r) => r.odds.join() === "Out")).toBe(true);
    expect(race.moreText).toBe(`${race.out.length} out`);
    expect(race.openText).toBe(`${race.out.length} out`);
  });

  it("only calls a team out when its own exact odds are a flat 0%", () => {
    for (const lab of [free, full]) {
      for (const id of lab.conferences.flatMap((c) => labRace(c).out.map((r) => r.teamId))) expect(labTeamOdds(season, lab, id)!.titleGameText).toBe("0%");
    }
  });

  it("keeps a pinned team in view when it is out, and counts the rest as more", () => {
    const c = conf(full, "SEC");
    const pinned = labRace(c).out[0].teamId;
    const race = labRace(c, pinned);
    expect(race.rows.at(-1)).toMatchObject({ teamId: pinned, odds: ["Out"], lead: true });
    expect(race.out.map((r) => r.teamId)).not.toContain(pinned);
    expect(race.moreText).toBe(`${race.out.length} more out`);
  });

  // The SEC with exactly `alive` teams left: the likeliest keep their odds, everyone else is out.
  const left = (alive: number): LabConference => {
    const c = conf(free, "SEC");
    const teams = c.teams.slice(0, alive);
    return { ...c, teams, out: c.standings.map((s) => s.teamId).filter((id) => !teams.some((t) => t.teamId === id)) };
  };
  const lead = (race: ReturnType<typeof labRace>) => race.rows.filter((r) => r.lead).map((r) => r.teamId);

  it("leads with the four best odds and says what one tap adds", () => {
    const c = left(6);
    const race = labRace(c);
    expect(lead(race)).toEqual(best(c).slice(0, 4).map((t) => t.teamId));
    expect(race.rows).toHaveLength(6);
    expect(race.moreText).toBe(`2 more alive, ${c.out.length} out`);
    expect(race.openText).toBe(`${c.out.length} out`);
  });

  it("leads with every contender when four or fewer are left", () => {
    const race = labRace(left(4));
    expect(lead(race)).toHaveLength(4);
    expect(race.moreText).toBe(`${race.out.length} out`);
  });

  it("leads with a pinned team and a picked winner past the four best, in their own place", () => {
    const c = left(6);
    const [fifth, sixth] = best(c).slice(4).map((t) => t.teamId);
    expect(lead(labRace(c, sixth))).toEqual([...best(c).slice(0, 4).map((t) => t.teamId), sixth]);
    const both = labRace({ ...c, picked: fifth }, sixth);
    expect(lead(both)).toEqual(best(c).map((t) => t.teamId));
    expect(both.moreText).toBe(`${c.out.length} out`);
  });

  it("with nobody out, offers the other contenders, or nothing when all are shown", () => {
    const only = (n: number) => { const c = left(n); return { ...c, out: [], standings: c.standings.filter((s) => c.teams.some((t) => t.teamId === s.teamId)) }; };
    const race = labRace(only(6));
    expect(race.moreText).toBe("2 more alive");
    expect(race.openText).toBe("Show fewer");
    expect(labRace(only(3)).moreText).toBeNull();
  });

  it("has one odds column where first place wins the league", () => {
    const later: Season = { ...season, year: 2027 };
    const c = conf(seasonLab(later, base), "SEC");
    expect(c.titleGame).toBe(false);
    const race = labRace(c);
    expect(race.columns).toEqual(["Wins it"]);
    expect(race.rows[0].odds).toEqual([c.teams[0].titleGameText]);
  });
});
