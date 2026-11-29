// Evals that need no model (WP115): (1) does each MCP tool return the answer
// computed straight from the files? (2) does the Ask box send the question to
// the right section? Run with EVAL_WRITE=1 to publish public/evals/tools.json.
/* eslint-disable @typescript-eslint/no-explicit-any -- JSON-RPC results */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { matchAsk } from "../askIndex";
import { handleBody } from "../mcp/server";
import { CASES } from "./cases";

let n = 0;
async function call(name: string, args: Record<string, unknown>) {
  const r = (await handleBody({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: args } })) as { result: any };
  return r.result;
}

const rows: { id: string; question: string; tool: string; truth: number | string; got: number | string | null; tool_ok: boolean; router_top3: string[]; router_ok: boolean }[] = [];

describe("eval: MCP tools give the right answer", () => {
  for (const c of CASES) {
    it(c.id, async () => {
      const res = await call(c.tool, c.args);
      const truth = c.truth();
      let got: number | string | null = null;
      try {
        got = c.got(res.structuredContent.data);
      } catch {
        got = null;
      }
      const tol = c.tol ?? 0.02;
      const ok = typeof truth === "string" ? got === truth : typeof got === "number" && Math.abs(got - truth) <= Math.max(Math.abs(truth) * tol, 0.051);
      const top3 = matchAsk(c.question).map((e) => e.href);
      const routerOk = top3.some((h) => h.startsWith(c.link));
      rows.push({ id: c.id, question: c.question, tool: c.tool, truth, got, tool_ok: ok, router_top3: top3, router_ok: routerOk });
      expect(res.isError ?? false).toBe(false);
      expect(ok).toBe(true);
    });
  }
});

describe("eval: Ask router points to the right section", () => {
  it("routes at least 80 % of the questions correctly", () => {
    const hits = CASES.filter((c) => matchAsk(c.question).some((e) => e.href.startsWith(c.link))).length;
    expect(hits / CASES.length).toBeGreaterThanOrEqual(0.8);
  });
});

afterAll(() => {
  if (!process.env.EVAL_WRITE) return;
  const dir = path.join(process.cwd(), "public", "evals");
  mkdirSync(dir, { recursive: true });
  const asOf = JSON.parse(readFileSync(path.join(process.cwd(), "public", "data", "manifest.json"), "utf8")).as_of;
  writeFileSync(
    path.join(dir, "tools.json"),
    JSON.stringify({
      run_at: new Date().toISOString(),
      data_as_of: asOf,
      cases: rows.length,
      tool_correct: rows.filter((r) => r.tool_ok).length,
      router_correct: rows.filter((r) => r.router_ok).length,
      rows,
    }, null, 1),
  );
});
