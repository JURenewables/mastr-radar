// Eval of the Ask box with Claude (WP115): the same questions sent to /api/ask,
// graded against the answers computed from the files. Runs only when
// ASK_EVAL_URL is set (e.g. https://mastr-radar.vercel.app/api/ask); paced to
// respect the rate limit. EVAL_WRITE=1 publishes public/evals/ask.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { answerMatches, CASES } from "./cases";

const URL = process.env.ASK_EVAL_URL;
const PAUSE_MS = Number(process.env.ASK_EVAL_PAUSE_MS ?? 13_000);

interface Row { id: string; question: string; truth: number | string; unit: string; correct: boolean; right_section: boolean; as_of: boolean; tools: string[]; seconds: number; error: string | null; answer: string }

describe.skipIf(!URL)("eval: Claude answers via /api/ask", () => {
  it("answers the eval questions", async () => {
    const rows: Row[] = [];
    for (const c of CASES) {
      const t0 = Date.now();
      let answer = "";
      let links: string[] = [];
      let tools: { name: string }[] = [];
      let error: string | null = null;
      try {
        const r = await fetch(URL!, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: c.question }) });
        const d = await r.json();
        if (!r.ok) error = d.error ?? String(r.status);
        answer = d.answer ?? "";
        links = d.links ?? [];
        tools = d.trace ?? [];
      } catch (e) {
        error = String(e);
      }
      const truth = c.truth();
      rows.push({
        id: c.id,
        question: c.question,
        truth,
        unit: c.unit,
        correct: !error && answerMatches(answer, truth, c.tol),
        right_section: links.some((l) => l.startsWith(c.link.split("#")[0])),
        as_of: /as of/i.test(answer),
        tools: tools.map((t) => t.name),
        seconds: Math.round((Date.now() - t0) / 100) / 10,
        error,
        answer,
      });
      await new Promise((r) => setTimeout(r, PAUSE_MS));
    }
    const score = (k: "correct" | "right_section" | "as_of") => rows.filter((r) => r[k]).length;
    const out = {
      run_at: new Date().toISOString(),
      data_as_of: JSON.parse(readFileSync(path.join(process.cwd(), "public", "data", "manifest.json"), "utf8")).as_of,
      endpoint: URL,
      cases: rows.length,
      correct: score("correct"),
      right_section: score("right_section"),
      cites_as_of: score("as_of"),
      errors: rows.filter((r) => r.error).length,
      rows,
    };
    if (process.env.EVAL_WRITE) {
      const dir = path.join(process.cwd(), "public", "evals");
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, "ask.json"), JSON.stringify(out, null, 1));
    }
    expect(out.errors).toBeLessThan(rows.length);
  }, 60 * 60 * 1000);
});
