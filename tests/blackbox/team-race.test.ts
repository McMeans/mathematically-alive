import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fillLabLocks, seasonFromCfbd, seasonOutlook, teamRace, type CfbdSnapshot, type TeamOutlook } from "@/core";

// Every FBS game of 2026 through week 9, from fixtures/cfp-2026.json.
const season = seasonFromCfbd((JSON.parse(readFileSync("fixtures/cfp-2026.json", "utf8")) as { snapshot: CfbdSnapshot }).snapshot);
const base = { conference: "SEC", iterations: 300, seed: 11 };
const open = seasonOutlook(season, base).teams;
const settled = seasonOutlook(season, { ...base, locks: fillLabLocks(season, {}, "favorites").games }).teams;
const all = (o: TeamOutlook[]) => o.map((t) => t.teamId).sort((a, b) => a - b);

describe("a team page's conference race", () => {
  it("lists every member once, for any page's team", () => {
    for (const o of [open, settled]) for (const t of o) {
      const race = teamRace(o, t.teamId);
      const shown = [...race.rows.filter((r) => r.lead), ...(race.held ? [race.held] : [])];
      expect([...race.rows, ...race.out].map((r) => r.teamId).sort((a, b) => a - b)).toEqual(all(o));
      expect(shown.filter((r) => r.teamId === t.teamId)).toHaveLength(1);
    }
  });

  it("shows the four best odds and the page's team, and counts the rest", () => {
    const last = [...open].filter((t) => t.status === "alive").sort((a, b) => a.titleGame - b.titleGame)[0];
    const race = teamRace(open, last.teamId);
    const lead = race.rows.filter((r) => r.lead);
    expect(lead).toHaveLength(5);
    expect(race.moreText).toContain(`${race.rows.length - 5} more alive`);
    const odds = race.rows.map((r) => open.find((t) => t.teamId === r.teamId)!.titleGame);
    expect(odds).toEqual([...odds].sort((a, b) => b - a));
  });

  it("once the race is settled, shows who is in and the page's team, never other teams that are out", () => {
    const out = settled.find((t) => t.status === "eliminated")!;
    const race = teamRace(settled, out.teamId);
    expect(race.rows.map((r) => r.odds[0])).toEqual(["In", "In"]);
    expect(race.held).toMatchObject({ teamId: out.teamId, odds: ["Out"] });
    expect(race.moreText).toBe(`${settled.length - 3} more out`);
  });

  it("opened, lists the page's team at its own place among the teams out and counts it", () => {
    const gone = settled.filter((t) => t.status === "eliminated");
    const orders = gone.map((t) => teamRace(settled, t.teamId).out.map((r) => r.teamId));
    // The same order whichever team's page it is: being the page's team moves no one up.
    for (const order of orders) expect(order).toEqual(orders[0]);
    const race = teamRace(settled, gone[0].teamId);
    expect(race.out).toHaveLength(gone.length);
    expect(race.openText).toBe(`${gone.length} out`);
    const pct = race.out.map((r) => { const [w, l] = r.record.split("-").map(Number); return w / (w + l); });
    expect(pct).toEqual([...pct].sort((a, b) => b - a));
  });

  it("says Won where first place wins the league", () => {
    const sure = settled.find((t) => t.status === "clinched")!;
    expect(teamRace(settled, sure.teamId, false).rows[0].odds).toEqual(["Won"]);
  });
});
