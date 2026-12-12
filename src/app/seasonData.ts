// The season data every page and worker reads. `NEXT_PUBLIC_PREVIEW_YEAR` (dev only, e.g. 2027) relabels this
// season's games as another year's, to see that year's playoff format and rules before its schedule exists.
import type { Season } from "@/core";
import data from "./data/season.json";

const preview = Number(process.env.NEXT_PUBLIC_PREVIEW_YEAR) || null;

export const seasonData: Season = preview ? { ...(data as Season), year: preview } : (data as Season);
