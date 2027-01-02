// The season data every page and worker reads. Two dev-only settings in `.env.development.local` change it, each alone
// or together: `NEXT_PUBLIC_PREVIEW_YEAR` (e.g. 2027) relabels this season's games as another year's, to see that
// year's playoff format and rules before its schedule exists; `NEXT_PUBLIC_PREVIEW_WEEK` (e.g. 12) goes back to before
// that week, its games and every later one open again (`seasonFromWeek`), to see pages with the season still undecided.
import { seasonFromWeek, type Season } from "@/core";
import data from "./data/season.json";

const year = Number(process.env.NEXT_PUBLIC_PREVIEW_YEAR) || null;
// Ignored outside `next dev`, so a stray setting can never rewind the live site.
const week = process.env.NODE_ENV === "development" ? Number(process.env.NEXT_PUBLIC_PREVIEW_WEEK) || null : null;

const real = data as Season;
const relabeled: Season = year ? { ...real, year } : real;

/** As the data stood before `w`: `seasonFromWeek`, less what wasn't set yet, the real title-game pairings and the bracket. */
function before(w: number): Season {
  const s = seasonFromWeek(relabeled, w);
  return { ...s, games: s.games.filter((g) => !g.titleGame || g.completed), playoffGames: [] };
}

export const seasonData: Season = week ? before(week) : relabeled;
