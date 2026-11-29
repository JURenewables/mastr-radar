import { readFileSync } from "node:fs";
import path from "node:path";

import type { Metadata } from "next";
import Link from "next/link";

import { Header } from "@/components/layout/Header";
import { loadExplorerData } from "@/lib/data";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "How Wattlas was built · Wattlas",
  description: "How one person built Wattlas in a month with Claude Code, mostly from a phone: small work packages, data contracts, a check at every step, human corrections, and evals of the AI features.",
};

/* eslint-disable @typescript-eslint/no-explicit-any -- eval result files */
function readEval(name: string): any | null {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "public", "evals", name), "utf8"));
  } catch {
    return null;
  }
}

// Facts as of 29 Nov 2026 (from git history, docs/PLAN.md and the test suites).
const STATS = [
  ["31 days", "from first commit (30 Oct 2026) to today"],
  ["106", "work packages done, each about 30 minutes"],
  ["209", "commits, small and focused"],
  ["16", "versions of the data contract, each approved by me"],
  ["≈ 25,000", "lines of code (Python pipeline, TypeScript site)"],
  ["200+", "automated tests and evals"],
  ["34", "daily data runs that published on their own"],
  ["€0", "hosting: public data, free tiers"],
];

const LOOP = [
  ["Plan", "One work package at a time from a written plan, with what 'done' means."],
  ["Contract", "Before code: the exact files, fields and meaning, written down. I approve it; then it is locked."],
  ["Build", "Claude Code writes pipeline and site code against the contract, with tests on tiny fixtures."],
  ["Check", "Every station validates its output against the contract and fails loudly; a broken run never reaches the site."],
  ["Review", "Pull request, CI on every change, screenshots on desktop, phone and dark mode."],
  ["Ship", "Only when I say 'put live': merge, verify the live site, reset the branch."],
];

const CORRECTIONS = [
  ["“I meant Alterric, not Anthropic.”", "Voice dictation turned a wind developer into an AI company. A reminder that the human stays in the loop for meaning, not just for code."],
  ["“Project finance makes EBITDA meaningless for developers.”", "Claude's first 'champions' score leaned on corporate finance. I removed it; the score now uses scale, speed to operation, momentum, breadth and MW per employee."],
  ["“Utilities have trading and retail staff.”", "Comparing RWE's whole headcount with a lean developer was unfair, so utilities are now sized by their renewables segment."],
  ["“Auction MW per employee distorts.”", "Switched to renewable MW on the ground worldwide, and dropped the fallback to German auction data."],
  ["“Don't rely on the grid-plan scenarios alone.”", "The outlook now benchmarks the targets in law against the grid plan, IEA, Agora and 1.5 °C pathways side by side."],
  ["“The top of the page shows no content.”", "The landing page now leads with findings that link straight to each analysis, plus an Ask box."],
];

const CAUGHT = [
  ["A library failed silently", "The popular open-mastr reader (v1.0.0) failed on every solar file. Station 2's check caught it in week one; we wrote our own streaming reader instead."],
  ["Bad source metadata", "SciGRID_gas labelled German pipelines as Spanish and Portuguese. We filter by geometry inside Germany instead of trusting the field."],
  ["Implausible geocodes", "Hydrogen-network segments that geocoded to the wrong town are dropped when the straight line is longer than twice the pipe."],
  ["Double counting", "Gas storage sites also listed as gas producers were de-duplicated; pumped hydro was removed from 'battery builders'."],
  ["A production-only bug", "The query engine worked locally but returned errors on Vercel because a native library was not bundled; fixed and covered by a health check."],
  ["Overclaiming", "Claims are re-checked against the data before shipping, e.g. 'three to five times' became 'two to four', and a headline that said companies 'build fast' was toned down."],
];

const GUARDRAILS = [
  "Privacy: no names or locations of private persons; small units only as regional totals; operator names only for companies and units of 1 MW or more.",
  "Licences: attribution on every chart and file; data processing stated as the licence requires.",
  "Secrets: API keys only in GitHub Secrets and Vercel settings, never in chat or code.",
  "Tool output is data, not instructions, for the coding agent and for the Ask box alike.",
  "Every figure carries a source and an as-of date; recent months are marked incomplete.",
];

export default async function BuiltPage() {
  const data = await loadExplorerData();
  const asOf = data.ok ? formatDate(data.manifest.as_of) : undefined;
  const tools = readEval("tools.json");
  const ask = readEval("ask.json");
  return (
    <>
      <Header asOf={asOf} wide />
      <main className="mx-auto w-full max-w-5xl px-5">
        <section className="py-10 sm:py-14">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Data &amp; AI · How it&rsquo;s built</p>
          <h1 className="mt-4 max-w-4xl text-[2.4rem] leading-[1.04] sm:text-6xl">Built in a month with Claude Code, mostly from a phone</h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-muted">
            I set direction, checked meaning and approved every data contract; Claude Code wrote the
            pipeline, the site and the tests. What made it trustworthy was not the model alone but
            the process around it: small steps, written contracts, a check at every station, and
            evals of the AI features.
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3 border-t border-rule py-10 sm:grid-cols-4">
          {STATS.map(([v, l]) => (
            <div key={l} className="rounded-[20px] bg-surface p-4">
              <p className="figures text-3xl font-extrabold tracking-[-0.03em]">{v}</p>
              <p className="text-xs text-ink-muted">{l}</p>
            </div>
          ))}
        </section>

        <section id="loop" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">The loop</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">Six steps, repeated 106 times</h2>
          <ol className="mt-7 grid gap-3 sm:grid-cols-3">
            {LOOP.map(([t, d], i) => (
              <li key={t} className="rounded-[20px] border border-rule p-5">
                <span className="figures flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-bold text-lime">{i + 1}</span>
                <p className="mt-3 font-bold">{t}</p>
                <p className="text-sm text-ink-muted">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-ink-muted">
            The plan, contracts and decisions are public: <a href="https://github.com/JURenewables/mastr-radar/blob/main/docs/PLAN.md" className="underline">PLAN.md</a>,{" "}
            <a href="https://github.com/JURenewables/mastr-radar/blob/main/docs/contracts.md" className="underline">contracts.md</a>,{" "}
            <a href="https://github.com/JURenewables/mastr-radar/blob/main/CLAUDE.md" className="underline">CLAUDE.md</a> (the standing instructions for the agent).
          </p>
        </section>

        <section id="corrections" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Human in the loop</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">Where I corrected the AI</h2>
          <p className="mt-3 max-w-2xl text-ink-muted">Domain judgement the model did not have, or a wrong turn I caught on review. Real examples from the project log.</p>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {CORRECTIONS.map(([q, d]) => (
              <li key={q} className="rounded-[20px] bg-surface p-5">
                <p className="font-bold">{q}</p>
                <p className="mt-1 text-sm text-ink-muted">{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="caught" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Checks that earned their keep</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">Where the checks caught problems</h2>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {CAUGHT.map(([t, d]) => (
              <li key={t} className="rounded-[20px] border border-rule p-5">
                <p className="font-bold">{t}</p>
                <p className="mt-1 text-sm text-ink-muted">{d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="evals" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Evals</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">How the AI features are tested</h2>
          <p className="mt-3 max-w-2xl text-ink-muted">
            {tools?.cases ?? 24} questions people actually ask, each with the answer computed directly from the published files.
            Three layers: do the MCP tools return that answer, does the Ask box send the question to the right analysis, and does
            Claude, answering through the tools, state the right figure with its date.
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            <div className="rounded-[20px] bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">MCP tools correct</p>
              <p className="figures mt-1 text-4xl font-extrabold">{tools ? `${tools.tool_correct}/${tools.cases}` : "–"}</p>
              <p className="text-xs text-ink-muted">exact match to the files · runs in CI on every change</p>
            </div>
            <div className="rounded-[20px] bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">Ask box routes right</p>
              <p className="figures mt-1 text-4xl font-extrabold">{tools ? `${tools.router_correct}/${tools.cases}` : "–"}</p>
              <p className="text-xs text-ink-muted">expected section in the top 3 · no model needed</p>
            </div>
            <div className="rounded-[20px] bg-surface p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">Claude answers correctly</p>
              <p className="figures mt-1 text-4xl font-extrabold">{ask ? `${ask.correct}/${ask.cases}` : "not run yet"}</p>
              <p className="text-xs text-ink-muted">
                {ask ? `right section ${ask.right_section}/${ask.cases} · cites the date ${ask.cites_as_of}/${ask.cases} · run ${formatDate(ask.run_at.slice(0, 10))}` : "runs weekly once the Ask box has an API key"}
              </p>
            </div>
          </div>
          {tools && (
            <div className="mt-6 overflow-x-auto">
              <table className="figures w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-ink-muted"><tr><th className="py-1.5 pr-3 font-medium">Question</th><th className="py-1.5 pr-3 font-medium">Answer from the files</th><th className="py-1.5 pr-3 font-medium">Tool</th><th className="py-1.5 pr-3 font-medium">Routing</th>{ask && <th className="py-1.5 font-medium">Claude</th>}</tr></thead>
                <tbody>
                  {tools.rows.map((r: any) => {
                    const a = ask?.rows.find((x: any) => x.id === r.id);
                    return (
                      <tr key={r.id} className="border-t border-rule align-top">
                        <td className="py-1.5 pr-3">{r.question}</td>
                        <td className="py-1.5 pr-3">{typeof r.truth === "number" ? Math.round(r.truth * 100) / 100 : r.truth}</td>
                        <td className="py-1.5 pr-3">{r.tool_ok ? "✓" : "✗"}</td>
                        <td className="py-1.5 pr-3">{r.router_ok ? "✓" : "✗"}</td>
                        {ask && <td className="py-1.5">{a ? (a.correct ? "✓" : "✗") : "–"}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 text-xs text-ink-muted">
            Grading: numbers within 2 % (allowing MW/GW), text by exact match. Results as of the data date {tools?.data_as_of ?? "–"}. Code:{" "}
            <a href="https://github.com/JURenewables/mastr-radar/tree/main/web/lib/evals" className="underline">web/lib/evals</a>.
          </p>
        </section>

        <section id="ai" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">AI features</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">Built for people and for agents</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            <li className="rounded-[20px] border border-rule p-5"><p className="font-bold">MCP server</p><p className="mt-1 text-sm text-ink-muted">14 read-only tools with typed inputs, sources and as-of dates in every result. <Link href="/connect" className="underline">Connect</Link></p></li>
            <li className="rounded-[20px] border border-rule p-5"><p className="font-bold">Ask box</p><p className="mt-1 text-sm text-ink-muted">Claude answers through those tools, shows which tools it called and which files it read, and links to the analysis. Rate-limited, daily budget, nothing stored.</p></li>
            <li className="rounded-[20px] border border-rule p-5"><p className="font-bold">Machine-readable</p><p className="mt-1 text-sm text-ink-muted"><a href="/llms.txt" className="underline">llms.txt</a>, <a href="/catalog.json" className="underline">catalog.json</a>, a data dictionary and open files under <Link href="/open-data" className="underline">open data</Link>.</p></li>
          </ul>
        </section>

        <section id="guardrails" className="scroll-mt-28 border-t border-rule py-12">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Guardrails</p>
          <h2 className="mt-3 text-3xl sm:text-[2.4rem]">Rules the agent works under</h2>
          <ul className="mt-6 space-y-2 text-ink-muted">
            {GUARDRAILS.map((g) => (
              <li key={g} className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />{g}</li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}
