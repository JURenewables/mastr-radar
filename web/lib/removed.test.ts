// Guard against removed content coming back anywhere: website pages, reports
// (all countries), AI/MCP tools, downloads and methodology. Each entry was
// removed at the user's request; add new ones to docs/removed.md and here.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");
const DIRS = ["app", "components", "lib"];
const BANNED: { what: string; re: RegExp; since: string }[] = [
  { what: "EEG award-only case (20 years, award alone)", re: /award[- ]only|EEG award, 20 years|EEG award only|award alone|EEG alone/i, since: "2026-12-02" },
  { what: "Affordable investment / affordable capex (based on the award-only case)", re: /affordable (investment|capex|at the cost of capital)|capex vs affordable/i, since: "2026-12-02" },
  { what: "'Free' wording about Wattlas", re: /free for everyone|Free · |· Free|Free, open and updated|Free, updated daily|free, read-only|Free MCP|the free atlas|free, AI-ready/i, since: "2026-12-02" },
];
const SKIP = /removed\.test\.ts$|\.test\.ts$/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|txt|md|json)$/.test(f) && !SKIP.test(p) ? [p] : [];
  });
}

describe("removed content stays removed", () => {
  const all = DIRS.flatMap((d) => files(path.join(ROOT, d)));
  for (const b of BANNED) {
    it(`no ${b.what}`, () => {
      const hits = all.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => (b.re.test(l) ? `${path.relative(ROOT, f)}:${i + 1}` : null)).filter(Boolean));
      expect(hits).toEqual([]);
    });
  }
});

// Project economics (IRR, capex, opex, LCOE) moved out of the auction reports
// into their own "Project economics" report (user, 5 Dec 2026).
import { SERIES } from "./reportThemes";

describe("auction reports carry no project economics", () => {
  for (const id of ["wind", "solar"]) {
    it(`${id} series has no economics theme or chapter`, () => {
      const s = SERIES.find((x) => x.id === id)!;
      expect(s.themes.map((t) => t.id)).not.toContain("economics");
      expect(s.themes.flatMap((t) => t.chapters)).not.toContain(3);
    });
  }
  it("economics has its own series", () => {
    expect(SERIES.find((x) => x.id === "economics")?.themes[0].chapters).toEqual([3]);
  });
});
