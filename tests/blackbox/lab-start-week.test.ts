import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { seasonFromCfbd, seasonFromWeek, seasonLab, teamRecord, type CfbdSnapshot } from "@/core";

// Every FBS game of 2026 through week 9, from fixtures/cfp-2026.json.
const season = seasonFromCfbd((JSON.parse(readFileSync("fixtures/cfp-2026.json", "utf8")) as { snapshot: CfbdSnapshot }).snapshot);
const from = seasonFromWeek(season, 8);
const base = { iterations: 200, seed: 5, conferences: ["ACC", "Big 12", "SEC", "Big Ten"] };

describe("a season restarted from a week", () => {
  it("opens every game from that week on, with no result, and leaves earlier games alone", () => {
    expect(from.games).toHaveLength(season.games.length);
    for (const [i, g] of from.games.entries()) {
      const was = season.games[i];
      if (was.week >= 8) expect(g).toMatchObject({ completed: false, homePoints: null, awayPoints: null });
      else expect(g).toEqual(was);
    }
    expect(season.games.some((g) => g.week >= 8 && g.completed)).toBe(true);
  });

  it("keeps the committee rankings released by the start week and drops later ones, which saw reopened results", () => {
    const ids = season.teams.slice(0, 25).map((t) => t.id);
    const rel = (week: number, postseason = false) => ({ week, postseason, teamIds: ids });
    const s = { ...season, committeeRankings: [rel(10), rel(11), rel(12), rel(13), rel(14), rel(1, true)] };
    expect(seasonFromWeek(s, 12).committeeRankings!.map((r) => r.week)).toEqual([10, 11, 12]);
    expect(seasonFromWeek(s, 20).committeeRankings!.map((r) => r.week)).toEqual([10, 11, 12, 13, 14]);
  });

  it("leaves a season without committee rankings without them", () => {
    const bare = { ...season };
    delete bare.committeeRankings;
    expect("committeeRankings" in seasonFromWeek(bare, 8)).toBe(false);
  });

  it("keeps the playoff games and teams as they were", () => {
    expect(from.playoffGames).toEqual(season.playoffGames);
    expect(from.teams).toEqual(season.teams);
  });

  it("keeps a title game final when it comes before the start week, and reopens one from the start week on", () => {
    const title = { ...season.games.find((g) => g.completed && g.week === 7)!, titleGame: true };
    const s = { ...season, games: season.games.map((g) => (g.id === title.id ? title : g)) };
    expect(seasonFromWeek(s, 8).games.find((g) => g.id === title.id)).toEqual(title);
    expect(seasonFromWeek(s, 7).games.find((g) => g.id === title.id)).toMatchObject({ titleGame: true, completed: false, homePoints: null });
  });

  it("rolls records back to the games before that week, and leaves the season it was given alone", () => {
    const team = season.teams.find((t) => t.conference === "SEC")!.id;
    const before = (s: typeof season) => { const r = teamRecord(s, team); return r.wins + r.losses; };
    const played = season.games.filter((g) => g.completed && g.week < 8 && (g.homeId === team || g.awayId === team)).length;
    expect(before(from)).toBe(played);
    expect(before(season)).toBeGreaterThan(played);
  });

  it("lets the Season Lab pick a game that was final, which the real season ignores", () => {
    const g = season.games.find((x) => x.completed && x.week >= 8)!;
    const locks = { games: { [g.id]: g.awayId } };
    expect(seasonLab(season, { ...base, locks }).picks).toBe(0);
    const lab = seasonLab(from, { ...base, locks });
    expect(lab.picks).toBe(1);
    expect(seasonLab(from, base).picks).toBe(0);
  });

  it("counts the reopened games among the games left", () => {
    const left = (s: typeof season) => seasonLab(s, base).open;
    const reopened = season.games.filter((g) => g.completed && g.week >= 8 && !g.titleGame).length;
    expect(left(from)).toBe(left(season) + reopened);
  });
});
