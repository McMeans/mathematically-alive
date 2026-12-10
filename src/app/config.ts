// Simulation settings shared by the build-time computation and the what-if worker.

/** Conferences the app has tiebreakers and paths for. A team's page uses its own conference. */
export const SUPPORTED_CONFERENCES: readonly string[] = ["ACC", "Big 12", "SEC", "Big Ten", "Mid-American", "Conference USA", "Mountain West", "American Athletic", "Pac-12", "Sun Belt"];
export const SEED = 2026;
export const ITERATIONS = 20000;
/** The Season Lab's first pass after a pick: numbers fast, refined by a full run. */
export const QUICK_ITERATIONS = 2000;
/**
 * The Season Lab starts here: every game from this week on is open to pick, whether or not it has been played, and
 * earlier results stand (`seasonFromWeek`). Move it up as the season goes. Keep it after the latest committee ranking's
 * week: a ranking released after a reopened game already counts that game's real result, even when the Lab picks it the other way.
 */
export const LAB_FROM_WEEK = 13;
