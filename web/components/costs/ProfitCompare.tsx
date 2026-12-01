"use client";

// Wind and solar side by side (costs/profitability.json): the headline returns
// of awarded projects per case, their hurdles, and the market price winners need.
import * as Plot from "@observablehq/plot";
import { useEffect, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading } from "@/components/monitor/ui";
import { cssVar } from "@/lib/theme";

type Q = { median: number } | null;
interface Round { round: string; bid_date: string; projects: number; [k: string]: unknown }
interface Block { overall: Record<string, Q>; by_round: Round[]; implied_price?: { bid_date: string; eur_mwh_2030?: number }[] }
interface File { as_of: string; wind: Block; solar: Block; merchant?: { years: number[]; wind_onshore: number[]; solar: number[] } | null }

const pct = (v: number | null | undefined) => (v == null ? "–" : `${(v * 100).toFixed(1)} %`);
const med = (q: unknown) => (q as Q)?.median ?? null;
const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
const mon = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

export function ProfitCompare({ version, base = "/data" }: { version: string; base?: string }) {
  const [d, setD] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(`${base}/costs/profitability.json?v=${version}`).then((r) => r.json()).then(setD).catch(() => setFailed(true));
  }, [version, base]);
  if (failed) return <p className="py-6 text-ink-muted">Profitability data is not available.</p>;
  if (!d) return <Loading height={320} />;
  if (med(d.wind.by_round.at(-1)?.project_irr_merchant) == null) {
    return (
      <p className="rounded-[16px] border border-rule bg-paper p-4 text-sm text-ink-muted">
        The comparison of returns against hurdles is calculated with the next data update and appears here once it has run.
        Until then, the award-only returns are on the wind and solar tabs below.
      </p>
    );
  }
  const tech = [
    { k: "wind" as const, label: "Onshore wind", color: cssVar("--tech-wind-onshore"), path: "wind_onshore" as const, unit: "€/kW" },
    { k: "solar" as const, label: "Solar PV", color: cssVar("--tech-solar"), path: "solar" as const, unit: "€/kWp" },
  ];
  const i30 = d.merchant ? d.merchant.years.indexOf(2030) : -1;
  const row = (t: (typeof tech)[number]) => {
    const b = d[t.k];
    const last = b.by_round.at(-1)!;
    const ip = (b.implied_price ?? []).filter((x) => x.eur_mwh_2030 != null).at(-1);
    return {
      last: mon(last.bid_date),
      award: med(last.project_irr),
      main: med(last.project_irr_merchant),
      hurdle: med(last.hurdle_merchant),
      tax: med(last.project_irr_post_tax),
      value: med(last.npv_merchant),
      need: ip?.eur_mwh_2030 ?? null,
      path: i30 >= 0 ? d.merchant![t.path][i30] : null,
    };
  };
  const rows = tech.map((t) => ({ t, r: row(t) }));
  const series = tech.flatMap((t) =>
    d[t.k].by_round
      .filter((r) => med(r.project_irr_merchant) != null && r.bid_date >= "2019")
      .flatMap((r) => [
        { d: new Date(`${r.bid_date}T00:00:00`), v: med(r.project_irr_merchant)!, s: `${t.label}: IRR`, c: t.color, dash: false },
        { d: new Date(`${r.bid_date}T00:00:00`), v: med(r.hurdle_merchant)!, s: `${t.label}: hurdle`, c: t.color, dash: true },
      ]),
  );
  const lines = [
    ["Award only (20 years)", (r: ReturnType<typeof row>) => pct(r.award)],
    ["EEG, then merchant (main case)", (r: ReturnType<typeof row>) => pct(r.main)],
    ["Hurdle IRR", (r: ReturnType<typeof row>) => pct(r.hurdle)],
    ["After tax (main case)", (r: ReturnType<typeof row>) => pct(r.tax)],
    ["Risk-adjusted value", (r: ReturnType<typeof row>, u: string) => (r.value == null ? "–" : `${Math.round(r.value).toLocaleString("en-GB")} ${u}`)],
    ["Market price needed in 2030", (r: ReturnType<typeof row>) => (r.need == null ? "–" : `${Math.round(r.need)} €/MWh (our path ${r.path == null ? "–" : Math.round(r.path)})`)],
  ] as const;
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead>
            <tr className="border-b border-rule text-ink-muted">
              <th className="py-2 pr-3 font-semibold">Latest round, median project</th>
              {rows.map(({ t, r }) => (
                <th key={t.k} className="py-2 pr-3 font-semibold"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />{t.label} <span className="font-normal">({r.last})</span></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map(([k, f]) => (
              <tr key={k} className="border-b border-rule/60">
                <td className="py-1.5 pr-3 text-ink-muted">{k}</td>
                {rows.map(({ t, r }) => <td key={t.k} className="figures py-1.5 pr-3 font-semibold">{f(r, t.unit)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 mb-1 text-sm font-semibold">Median project IRR per round (EEG, then merchant) against its hurdle (dashed)</p>
      <PlotFigure
        deps={[d]}
        render={(width) =>
          Plot.plot({
            width,
            height: 280,
            marginLeft: 44,
            ...axis(),
            x: { type: "utc", label: null },
            y: { label: "project IRR", grid: true, tickFormat: (v: number) => `${Math.round(v * 100)} %` },
            color: { domain: tech.map((t) => t.label), range: tech.map((t) => t.color), legend: true },
            marks: [
              Plot.line(series.filter((x) => !x.dash), { x: "d", y: "v", z: "s", stroke: (x: { s: string }) => x.s.split(":")[0], strokeWidth: 2.2 }),
              Plot.line(series.filter((x) => x.dash), { x: "d", y: "v", z: "s", stroke: (x: { s: string }) => x.s.split(":")[0], strokeWidth: 1.5, strokeDasharray: "4 3" }),
              Plot.ruleY([0]),
            ],
          })
        }
      />
    </div>
  );
}
