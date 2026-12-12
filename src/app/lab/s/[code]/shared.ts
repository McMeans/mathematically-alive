// A shared Lab link's picks, run once per link on the server: a small run (the card needs only the field's order and
// the favourite), and only so many a minute. Loads the season itself rather than `@/app/season`, which runs the full
// no-picks simulations on import.
import { decodeLabBracket, decodeLabLocks, encodeLabBracket, encodeLabLocks, labCard, readLabShareCode, seasonFromWeek, seasonLab, type LabCard, type Season } from "@/core";
import { LAB_FROM_WEEK, SEED, SUPPORTED_CONFERENCES } from "@/app/config";
import data from "@/app/data/season.json";

// The Lab's season, from its start week, so a link decodes and runs exactly as the Lab page does.
const season = seasonFromWeek(data as Season, LAB_FROM_WEEK);
// Every open game, title and bracket pick fits well under this; anything longer isn't a Lab link.
const MAX_CODE = 2048;
const KEEP = 200;
const ITERATIONS = 500;
// Uncached runs allowed per minute in one server instance; past that a link gets the plain preview, with no run.
const PER_MINUTE = 30;
let windowStart = 0;
let runs = 0;
const cards = new Map<string, LabCard | null>();

/**
 * The share card for a link's code: its picks (`?picks=` code), then `~` and a filled-in bracket (`?bracket=`) when it has one.
 *
 * - Undefined: the code is too long to be a Lab link (404).
 * - Null: the plain preview, with no run. For a malformed code or picks that no longer fit the season (the Lab explains
 *   those), and when this instance has used its runs for the minute (not cached, so the card fills in later).
 * - Otherwise the card, cached by the picks' own encoding: every code for one set of picks (a version 1 link, a padded
 *   one) shares one run. Picks that have since gone final are dropped, and the link still works.
 */
export function sharedCard(code: string): LabCard | null | undefined {
  if (code.length > MAX_CODE) return undefined;
  const parts = readLabShareCode(code);
  const { locks, dropped } = decodeLabLocks(season, parts.picks);
  if (dropped > 0) return null;
  // A filled-in bracket (`<picks>~<bracket>`) is shown, never run: it only changes what the card draws.
  const bracket = decodeLabBracket(season, parts.bracket);
  if (parts.bracket !== null && bracket === null) return null;
  const key = `${encodeLabLocks(season, locks)}~${bracket ? encodeLabBracket(bracket) : ""}`;
  if (cards.has(key)) {
    const card = cards.get(key)!;
    cards.delete(key); // most recent last
    cards.set(key, card);
    return card;
  }
  const now = Date.now();
  if (now - windowStart >= 60_000) { windowStart = now; runs = 0; }
  if (++runs > PER_MINUTE) return null;
  const card = labCard(season, seasonLab(season, { iterations: ITERATIONS, seed: SEED, conferences: SUPPORTED_CONFERENCES, locks }), bracket);
  if (cards.size >= KEEP) cards.delete(cards.keys().next().value!);
  cards.set(key, card);
  return card;
}
