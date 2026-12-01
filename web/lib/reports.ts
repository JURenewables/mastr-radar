// Report editions (server only: checks which frozen data copies exist).
// An edition is either frozen (its own copy of the data under
// /reports/<id>/data, made by scripts/freeze_report_edition.sh) or live (the
// daily data, the edition in progress).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import type { Edition } from "@/lib/reportThemes";

export * from "@/lib/reportThemes";

const EDITIONS_DEF: Edition[] = [
  { id: "2026-q4", label: "Q4 2026", frozen: true, base: "/reports/2026-q4/data", note: "Frozen edition: data as of its freeze date, covering the auction rounds up to November 2026." },
  { id: "live", label: "Q1 2027 (in progress)", frozen: false, base: "/data", note: "Work in progress on the daily data; frozen as the Q1 2027 edition when the quarter's rounds are in." },
];

/** Editions available in this build: frozen ones only once their data copy exists. */
export function editions(): Edition[] {
  return EDITIONS_DEF.filter((e) => !e.frozen || existsSync(path.join(process.cwd(), "public", e.base, "auctions", "onshore.json"))).map((e) => {
    if (!e.frozen) return e;
    try {
      const meta = JSON.parse(readFileSync(path.join(process.cwd(), "public", e.base, "..", "edition.json"), "utf8"));
      return { ...e, asOf: meta.as_of };
    } catch {
      return e;
    }
  });
}

export const ALL_EDITION_IDS = EDITIONS_DEF.map((e) => e.id);

