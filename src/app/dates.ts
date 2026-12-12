// When the season data runs through, for page headers and share images. Light: no simulation on import.
import type { Season } from "@/core";
import { LAB_FROM_WEEK } from "./config";
import data from "./data/season.json";

const season = data as Season;

const asOfFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
/** "As of Oct 30, 2026, 3:04 PM EDT": when the data was fetched, else now. Shown on hover. */
export const asOf = `As of ${asOfFormat.format(Number.isNaN(Date.parse(season.fetchedAt)) ? new Date() : new Date(season.fetchedAt))}`;

const dayFormat = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
/** "Through Oct 31": the day of the latest final game before `beforeWeek`, Eastern time; the fetch time when none is final. */
const throughBefore = (beforeWeek: number): string => {
  const last = Math.max(...season.games.filter((g) => g.completed && g.week < beforeWeek).map((g) => Date.parse(g.start)).filter((t) => !Number.isNaN(t)));
  return Number.isFinite(last) ? `Through ${dayFormat.format(new Date(last))}` : asOf;
};
/** "Through Oct 31": the day of the latest final game. */
export const through = throughBefore(Infinity);
/** The Season Lab's header: it starts from the games before `LAB_FROM_WEEK`, so it runs through the latest of those. */
export const labThrough = throughBefore(LAB_FROM_WEEK);
