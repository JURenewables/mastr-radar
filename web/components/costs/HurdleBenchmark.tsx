"use client";

// Our three hurdles against published cost-of-capital figures
// (costs/profitability.json → assumptions.hurdle_benchmarks).
import * as Plot from "@observablehq/plot";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { cssVar } from "@/lib/theme";

export interface Benchmarks {
  bund_10y?: { value: number; period: string; source: string; url: string };
  levels: { id: string; source: string; year: number; what: string; applies: string; wind: [number, number] | null; solar: [number, number] | null; url: string }[];
  premiums: { id: string; source: string; year: number; what: string; compare: "merchant_over_contracted" | "merchant_over_regulated"; range: [number, number]; url: string }[];
}
type Hurdles = { regulated: number; contracted: number; merchant: number };

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
const p1 = (v: number) => `${v.toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`;
const COL: Record<string, string> = { regulated: "#2563eb", contracted: "#db2777", merchant: "#dc2626", range: "#64748b", historic: "#94a3b8" };
const SHORT: Record<string, string> = {
  ise: "Fraunhofer ISE 2024",
  irena_today: "IRENA: Bund + 2–3 pts",
  agora: "Agora 2025 range",
  hirth: "Hirth 2026, merchant",
  irena_hist: "IRENA 2019–21",
  aures: "AURES II 2019",
};

export function HurdleBenchmark({ b, h, kind }: { b: Benchmarks; h: Hurdles; kind: "wind" | "solar" }) {
  const rows = b.levels
    .filter((x) => x[kind])
    .map((x) => ({ k: SHORT[x.id] ?? x.source, lo: x[kind]![0] / 100, hi: x[kind]![1] / 100, applies: x.applies }));
  const ours = [
    { k: "regulated", v: h.regulated },
    { k: "contracted", v: h.contracted },
    { k: "merchant", v: h.merchant },
  ];
  const ourPrem = { merchant_over_contracted: (h.merchant - h.contracted) * 100, merchant_over_regulated: (h.merchant - h.regulated) * 100 };
  return (
    <div className="mt-4">
      <p className="text-sm font-semibold">Benchmark: our hurdles against published figures</p>
      <PlotFigure
        height={0}
        deps={[b, h, kind]}
        render={(width) =>
          Plot.plot({
            width,
            height: 40 + rows.length * 30,
            marginLeft: width < 500 ? 118 : 150,
            marginRight: 54,
            ...axis(),
            x: { label: null, domain: [0, 0.11], tickFormat: (v: number) => `${Math.round(v * 100)}%`, grid: true, ticks: Math.max(3, Math.floor(width / 90)) },
            y: { label: null, domain: rows.map((r) => r.k), tickSize: 0 },
            marks: [
              Plot.ruleX(ours, { x: "v", stroke: (d: { k: string }) => COL[d.k], strokeDasharray: "4 3", strokeWidth: 1.5 }),
              Plot.barX(rows, { y: "k", x1: (d: { lo: number }) => d.lo - 0.0008, x2: (d: { hi: number }) => d.hi + 0.0008, fill: (d: { applies: string }) => COL[d.applies] ?? "#64748b", fillOpacity: 0.85, insetTop: 7, insetBottom: 7, rx: 3 }),
              Plot.text(rows, { y: "k", x: "hi", text: (d: { lo: number; hi: number }) => (d.lo === d.hi ? p1(d.hi * 100) : `${p1(d.lo * 100)}–${p1(d.hi * 100)}`), dx: 6, textAnchor: "start", fontSize: 10.5, fill: "currentColor" }),
            ],
          })
        }
      />
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        {ours.map((o) => (
          <span key={o.k} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed" style={{ borderColor: COL[o.k] }} /> our {o.k} {p1(o.v * 100)}
          </span>
        ))}
        <span>Bars: published figures (blue regulated, grey range or historic, red merchant).</span>
      </p>
      <ul className="mt-3 space-y-1.5 text-[12px] text-ink-muted">
        <li>Historic figures are from the zero-interest years (2019–21); today&apos;s comparable level is the Bund yield plus the IRENA premium.</li>
        {b.premiums.map((x) => (
          <li key={x.id}>
            <b className="text-ink">{x.compare === "merchant_over_contracted" ? "Merchant over contracted" : "Merchant over regulated"}:</b>{" "}
            {x.range[0] === x.range[1] ? `${p1(x.range[0])} pts` : `${p1(x.range[0])}–${p1(x.range[1])} pts`} in{" "}
            <a className="underline" href={x.url}>{x.source}</a>; ours {p1(ourPrem[x.compare])} pts.
          </li>
        ))}
      </ul>
      <details className="mt-2 text-[12px] text-ink-muted">
        <summary className="cursor-pointer font-semibold text-ink">Benchmark sources</summary>
        <ul className="mt-2 space-y-1.5">
        {b.levels.map((x) => (
          <li key={x.id}>
            <b className="text-ink">{SHORT[x.id] ?? x.source}:</b> {x.what}. <a className="underline" href={x.url}>{x.source}</a>.
          </li>
        ))}
        {b.bund_10y && (
          <li>
            German 10-year Bund {p1(b.bund_10y.value)} ({b.bund_10y.period}): <a className="underline" href={b.bund_10y.url}>{b.bund_10y.source}</a>.
          </li>
        )}
        </ul>
      </details>
    </div>
  );
}
