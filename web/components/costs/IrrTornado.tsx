"use client";

// Tornado of IRR sensitivities for the representative project (lib/irrModel).
// One panel for the project IRR and, where it exists, one for the equity IRR.
import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { tornado, type Case, type Merchant, type TornadoRow } from "@/lib/irrModel";
import { cssVar } from "@/lib/theme";

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
const p1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const LOW = "#94a3b8";
const HURDLE = "#dc2626";
const HIGH = () => cssVar("--accent");

interface Bar { driver: string; side: "low" | "high"; input: string; v: number; base: number }

function bars(rows: TornadoRow[], key: "project" | "equity", base: number): { list: Bar[]; order: string[] } {
  const ok = rows.filter((r) => r[key][0] != null && r[key][1] != null && Math.abs(r[key][1]! - r[key][0]!) > 1e-4);
  ok.sort((a, b) => Math.abs(b[key][1]! - b[key][0]!) - Math.abs(a[key][1]! - a[key][0]!));
  const list = ok.flatMap((r) => [
    { driver: r.driver, side: "low" as const, input: r.low, v: r[key][0]!, base },
    { driver: r.driver, side: "high" as const, input: r.high, v: r[key][1]!, base },
  ]);
  return { list, order: ok.map((r) => r.driver) };
}

function Panel({ title, list, order, base, hurdle }: { title: string; list: Bar[]; order: string[]; base: number; hurdle?: number | null }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-semibold">{title} <span className="font-normal text-ink-muted">· base {p1(base)}{hurdle != null && <> · <span style={{ color: HURDLE }}>hurdle {p1(hurdle)}</span></>}</span></p>
      <PlotFigure
        height={0}
        deps={[list]}
        render={(width) => {
          const lo = Math.min(base, hurdle ?? base, ...list.map((b) => b.v));
          const hi = Math.max(base, hurdle ?? base, ...list.map((b) => b.v));
          const pad = (hi - lo) * 0.22 + 0.004;
          return Plot.plot({
            width,
            height: 34 + order.length * 30,
            marginLeft: Math.min(150, width * 0.36),
            marginRight: 8,
            ...axis(),
            x: { label: null, tickFormat: (v: number) => `${Math.round(v * 100)}%`, grid: true, domain: [lo - pad, hi + pad], ticks: Math.max(3, Math.floor(width / 90)) },
            y: { label: null, domain: order, tickSize: 0 },
            color: { domain: ["low", "high"], range: [LOW, HIGH()] },
            marks: [
              Plot.barX(list, { y: "driver", x1: "base", x2: "v", fill: "side", insetTop: 4, insetBottom: 4 }),
              Plot.ruleX([base], { stroke: "currentColor", strokeWidth: 1.5 }),
              ...(hurdle != null ? [Plot.ruleX([hurdle], { stroke: HURDLE, strokeWidth: 1.5, strokeDasharray: "4 3" })] : []),
              Plot.text(list.filter((b) => b.v > b.base + 1e-5), { y: "driver", x: "v", text: (b: Bar) => p1(b.v), dx: 4, textAnchor: "start", fontSize: 10.5, fill: "currentColor" }),
              Plot.text(list.filter((b) => b.v < b.base - 1e-5), { y: "driver", x: "v", text: (b: Bar) => p1(b.v), dx: -4, textAnchor: "end", fontSize: 10.5, fill: "currentColor" }),
            ],
          });
        }}
      />
    </div>
  );
}

const CASES: { id: Case; label: string }[] = [
  { id: "merchant", label: "EEG, then merchant" },
  { id: "ppa", label: "EEG, then PPA" },
  { id: "award", label: "Award only" },
];

export function IrrTornado({ kind, rep, assumptions, merchant, mode: fixed }: { kind: "wind" | "solar"; rep: Record<string, number>; assumptions: Record<string, unknown>; merchant: Merchant | null; mode?: Case }) {
  const [picked, setPicked] = useState<Case>(merchant ? "merchant" : "award");
  const mode = fixed ?? picked;
  const t = useMemo(() => tornado(kind, rep, assumptions, merchant, mode), [kind, rep, assumptions, merchant, mode]);
  const proj = t.base.project != null ? bars(t.rows, "project", t.base.project) : null;
  const eq = t.base.equity != null ? bars(t.rows, "equity", t.base.equity) : null;
  return (
    <div>
      {!fixed && merchant && (
        <div role="group" aria-label="Revenue case" className="mb-4 inline-flex rounded-full border border-rule p-0.5 text-sm">
          {CASES.map((c) => (
            <button key={c.id} type="button" aria-pressed={mode === c.id} onClick={() => setPicked(c.id)} className={`rounded-full px-2.5 py-1 font-semibold sm:px-3 ${mode === c.id ? "bg-ink text-paper" : "text-ink-muted"}`}>{c.label}</button>
          ))}
        </div>
      )}
      <div className={`grid gap-6 ${eq ? "lg:grid-cols-2" : ""} [&>*]:min-w-0`}>
        {proj && <Panel title="Project IRR" list={proj.list} order={proj.order} base={t.base.project!} hurdle={t.base.hurdle} />}
        {eq && <Panel title="Equity IRR" list={eq.list} order={eq.order} base={t.base.equity!} />}
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: LOW }} /> input at its low value</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-accent" /> input at its high value</span>
        <span>{mode === "award" ? "Award only: EEG award for 20 years, nothing after." : `EEG, then ${mode === "ppa" ? "PPA" : "merchant"}: 20 EEG years at the higher of award and market value, then ${mode === "ppa" ? `a PPA ${Math.round(Number(assumptions.ppa_discount ?? 0.1) * 100)} % below the market price` : "merchant sales"} to year ${assumptions.life_years as number}. Red line: hurdle IRR for this case (each hurdle weighted by its share of revenue; see the rates panel).`} One input changes at a time.</span>
      </p>
    </div>
  );
}

export { tornado };
