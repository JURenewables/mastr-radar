"use client";

// Market price path (costs/profitability.json → market_path): baseload with the
// scenario band, and what the technology earns at today's capture rate.
import * as Plot from "@observablehq/plot";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import type { MarketPath } from "@/lib/irrModel";
import { cssVar } from "@/lib/theme";

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });

export function PricePath({ m, kind, awardEur, height = 240 }: { m: MarketPath & { start_year?: number; actual_until?: number | null }; kind: "wind" | "solar" | "both"; awardEur?: number | null; height?: number }) {
  const d = m.years.map((y, i) => ({ d: new Date(Date.UTC(y, 6, 1)), y, base: m.baseload[i], wind: m.wind_onshore[i], solar: m.solar[i], lo: m.low?.[i] ?? null, hi: m.high?.[i] ?? null }));
  const band = d.filter((x) => x.lo != null && x.hi != null);
  const now = d.find((x) => x.y === (m.start_year ?? m.years[0])) ?? d[0];
  const tech = [
    ...(kind !== "solar" ? [{ k: "wind" as const, label: "onshore wind", color: cssVar("--tech-wind-onshore") }] : []),
    ...(kind !== "wind" ? [{ k: "solar" as const, label: "solar", color: cssVar("--tech-solar") }] : []),
  ];
  const last = d.at(-1)!;
  return (
    <PlotFigure
      height={0}
      deps={[m, kind, awardEur]}
      render={(width) =>
        Plot.plot({
          width,
          height,
          marginLeft: 44,
          marginRight: width < 500 ? 70 : 92,
          ...axis(),
          x: { type: "utc", label: null, ticks: Math.max(3, Math.floor(width / 110)) },
          y: { label: "€/MWh (nominal)", grid: true, zero: true },
          marks: [
            ...(band.length ? [Plot.areaY(band, { x: "d", y1: "lo", y2: "hi", fill: "#94a3b8", fillOpacity: 0.2 })] : []),
            ...(now !== d[0] ? [Plot.ruleX([now.d], { stroke: cssVar("--ink-muted"), strokeDasharray: "2 3" }), Plot.text([now], { x: "d", y: () => 0, text: () => "actual ← | → Ariadne path", dy: -8, textAnchor: "middle", fill: cssVar("--ink-muted"), fontSize: 10 })] : []),
            Plot.line(d, { x: "d", y: "base", stroke: "#64748b", strokeWidth: 2 }),
            Plot.text([last], { x: "d", y: "base", text: () => "baseload", dx: 4, textAnchor: "start", fill: "#64748b" }),
            ...tech.map((t) => ({ ...t, label: width < 500 ? t.label.replace("onshore ", "") : t.label })).flatMap((t) => [
              Plot.line(d, { x: "d", y: t.k, stroke: t.color, strokeWidth: 2.5 }),
              Plot.text([last], { x: "d", y: t.k, text: () => t.label, dx: 4, textAnchor: "start", fill: t.color, fontWeight: 700 }),
            ]),
            ...(awardEur ? [Plot.ruleY([awardEur], { stroke: cssVar("--accent"), strokeDasharray: "4 3" }), Plot.text([now], { x: "d", y: () => awardEur, text: () => `award ${Math.round(awardEur)} €/MWh (floor)`, dy: -7, textAnchor: "start", fill: cssVar("--accent") })] : []),
            Plot.dot([now], { x: "d", y: "base", fill: "#64748b", r: 3 }),
            ...(now === d[0] ? [Plot.text([now], { x: "d", y: "base", text: () => "today (SMARD)", dy: -9, textAnchor: "start", fill: "#64748b" })] : []),
            Plot.ruleY([0]),
          ],
        })
      }
    />
  );
}
