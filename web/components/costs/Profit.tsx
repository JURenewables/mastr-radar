"use client";

// Profitability of awarded projects (contract v1.12, costs/profitability.json):
// estimated investment, revenue, IRR and value per award, by round and region.
import * as Plot from "@observablehq/plot";
import { useEffect, useMemo, useState } from "react";

import { DotMap, diverging } from "@/components/costs/DotMap";
import { HurdleBenchmark, suggestHurdles, type Benchmarks } from "@/components/costs/HurdleBenchmark";
import { IrrTornado } from "@/components/costs/IrrTornado";
import { MerchantPath } from "@/components/costs/MerchantPath";
import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading, Section, Stat } from "@/components/monitor/ui";
import type { Merchant } from "@/lib/irrModel";
import { cssVar } from "@/lib/theme";

type Q = { p25: number; median: number; p75: number; n: number } | null;
interface Summary { [k: string]: unknown; projects: number; bid_date?: string; round?: string; state?: string }
interface Implied { round: string; bid_date: string; projects: number; scale: number | null; status: string; eur_mwh_2030?: number; eur_mwh_2030_45?: number }
interface Block {
  implied_price?: Implied[];
  projects: { fields: string[]; rows: (string | number | null)[][] };
  skipped: number;
  overall: Record<string, Q>;
  by_round: Summary[];
  by_state: Summary[];
  sensitivity: {
    representative: Record<string, number>;
    base: { project_irr: number | null; equity_irr: number | null; npv: number };
    cases: Record<string, { project_irr: number | null; equity_irr: number | null; npv: number }>;
    steps: { capex_pct: number; price_ct: number; rate_points: number };
  };
}
interface ProfitFile {
  merchant?: Merchant | null;
  as_of: string;
  assumptions: { wind: Record<string, unknown>; solar: Record<string, unknown>; notes: string[]; hurdle_benchmarks?: Benchmarks };
  market: { period: [string, string]; last_12m: { baseload: number; solar: number; wind_onshore: number }; source: string } | null;
  wind: Block;
  solar: Block;
}
type Row = Record<string, number | string | null>;

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "12px", color: cssVar("--ink-muted") } });
const pct = (v: number | null | undefined, d = 1) => (v == null ? "–" : `${(v * 100).toFixed(d)} %`);
const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");
const mon = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const med = (q: unknown) => (q as Q)?.median ?? null;

function rows(b: Block): Row[] {
  return b.projects.rows.map((r) => Object.fromEntries(b.projects.fields.map((f, i) => [f, r[i]])));
}

function RoundChart({ b, wacc, solar, life }: { b: Block; wacc: number; solar?: boolean; life: number }) {
  const data = b.by_round.filter((r) => med(r.project_irr) != null).map((r) => ({
    d: new Date(`${r.bid_date}T00:00:00`),
    lo: (r.project_irr as Q)!.p25,
    hi: (r.project_irr as Q)!.p75,
    base: med(r.project_irr)!,
    full: med(r.project_irr_full),
    merch: med(r.project_irr_merchant),
    ppa: med(r.project_irr_ppa),
    hurdle: med(r.hurdle_merchant),
    low: solar ? med(r.project_irr_low_capex) : null,
    n: r.projects,
  }));
  const series = [
    ...data.map((x) => ({ d: x.d, v: x.base, s: "EEG award, 20 years" })),
    ...data.filter((x) => x.full != null).map((x) => ({ d: x.d, v: x.full!, s: `Full life (${life} years)` })),
    ...data.filter((x) => x.merch != null).map((x) => ({ d: x.d, v: x.merch!, s: "EEG, then merchant" })),
    ...data.filter((x) => x.ppa != null).map((x) => ({ d: x.d, v: x.ppa!, s: "EEG, then PPA" })),
    ...(solar ? data.filter((x) => x.low != null).map((x) => ({ d: x.d, v: x.low!, s: "Low investment (DEA)" })) : []),
  ];
  const names = [...new Set(series.map((s) => s.s))];
  return (
    <PlotFigure
      deps={[b, wacc]}
      render={(width) =>
        Plot.plot({
          width,
          height: 300,
          marginLeft: 44,
          ...axis(),
          x: { type: "utc", label: null },
          y: { label: "project IRR", grid: true, tickFormat: (v: number) => `${Math.round(v * 100)} %` },
          color: { domain: names, range: names.map((n) => (n === "EEG, then merchant" ? "#7c3aed" : n === "EEG, then PPA" ? "#db2777" : n.startsWith("EEG") ? "#1d4ed8" : n.startsWith("Full") ? "#0d9488" : "#c2410c")), legend: true },
          marks: [
            Plot.areaY(data, { x: "d", y1: "lo", y2: "hi", fill: "#1d4ed8", fillOpacity: 0.1, curve: "step" }),
            Plot.ruleY([wacc], { stroke: cssVar("--ink-muted"), strokeDasharray: "4,3" }),
            Plot.text([wacc], { x: data[0]?.d, y: (v: number) => v, text: () => `cost of capital ${pct(wacc)}`, dy: -7, textAnchor: "start", fill: cssVar("--ink-muted"), fontSize: 11 }),
            Plot.ruleY([0]),
            Plot.line(series, { x: "d", y: "v", stroke: "s", strokeWidth: 2.2 }),
            Plot.line(data.filter((x) => x.hurdle != null), { x: "d", y: "hurdle", stroke: "#7c3aed", strokeDasharray: "3 3", strokeWidth: 1.5 }),
            ...(data.at(-1)?.hurdle != null ? [Plot.text([data.at(-1)!], { x: "d", y: "hurdle", text: () => "merchant hurdle", dy: 10, textAnchor: "end", fill: "#7c3aed", fontSize: 11 })] : []),
            Plot.dot(series, { x: "d", y: "v", fill: "s", r: 2.5, tip: true, title: (x: { d: Date; v: number; s: string }) => `${x.s}\n${x.d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}: median ${pct(x.v)}` }),
          ],
        })
      }
    />
  );
}

function Rates({ a, solar, example, bench }: { a: Record<string, unknown>; solar: boolean; bench?: Benchmarks; example?: { label: string; hurdle: number | null; irr: number | null } }) {
  const h = (a.hurdles as { regulated: number; contracted: number; merchant: number }) ?? { regulated: a.wacc_nominal as number, contracted: (a.wacc_nominal as number) + 0.01, merchant: (a.wacc_nominal as number) + 0.025 };
  const n = (k: string) => a[k] as number;
  const rows: [string, string, string][] = [
    ["Regulated hurdle (EEG)", pct(h.regulated), "For the EEG award floor and opex; = WACC, also used for NPV and affordable investment. Fraunhofer ISE 2024"],
    ["Contracted hurdle (PPA)", pct(h.contracted), `For PPA revenue after the EEG years (case EEG, then PPA; PPA ${pct(n("ppa_discount") ?? 0.1, 0)} below the market price). Wattlas assumption`],
    ["Merchant hurdle", pct(h.merchant), "For market revenue: the upside above the award in the EEG years and merchant sales after them. Wattlas assumption"],
    ["Hurdle IRR per project", `${pct(h.regulated)} – ${pct(h.merchant)}`, "Each hurdle weighted by its share of the project's revenue"],
    ["Revenue-linked costs", `${(n("marketing_ct") ?? 0).toFixed(1)} ct/kWh · lease ${pct(n("lease_share") ?? 0, 0)}`, "Direct marketing and balancing on every kWh; lease as a share of revenue above the award level (fixed opex already holds a lease at award level). Market practice, Wattlas assumption"],
    ["Tax (after-tax IRR)", `${pct(n("tax_rate") ?? 0.3, 0)}, ${n("depreciation_years") ?? 16} years`, "Trade + corporate tax on profit after straight-line depreciation; losses carried forward; hurdles are compared with the pre-tax IRR"],
    ["Equity target", pct(n("equity_target")), `Return owners expect. ${solar ? "Fraunhofer ISE 2024" : "Deutsche WindGuard 2024"}`],
    ["Debt", `${pct(n("debt_share"), 0)} at ${pct(n("debt_rate"), 2)}`, `Annuity over ${n("debt_years")} years; same in every case. ${solar ? "Fraunhofer ISE 2024" : "Deutsche WindGuard 2024"}`],
  ];
  return (
    <div className="mt-6 rounded-[20px] border border-rule bg-paper p-4">
      <p className="text-sm font-semibold">Hurdle and financing rates used (nominal, pre-tax)</p>
      <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([k, v, d]) => (
          <div key={k}>
            <dt className="text-ink-muted">{k}</dt>
            <dd className="figures font-extrabold">{v}</dd>
            <dd className="text-[12px] leading-snug text-ink-muted">{d}</dd>
          </div>
        ))}
      </dl>
      <HurdleHow h={h} solar={solar} example={example} />
      {bench && <p className="mt-3 text-[12px] text-ink-muted">How these compare with published figures: <a className="underline" href="#hurdles">hurdle benchmark</a>.</p>}
    </div>
  );
}

function HurdleHow({ h, solar, example }: { h: { regulated: number; contracted: number; merchant: number }; solar: boolean; example?: { label: string; hurdle: number | null; irr: number | null } }) {
  const share = example?.hurdle != null ? (example.hurdle - h.regulated) / (h.merchant - h.regulated) : null;
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-semibold">How the hurdles are set</summary>
      <div className="mt-2 space-y-2 text-ink-muted">
        <p>
          <b className="text-ink">Base rates.</b> The regulated hurdle is the nominal WACC for {solar ? "solar" : "onshore wind"} in
          Fraunhofer ISE&apos;s 2024 cost of electricity study: EEG income is fixed by law, so it carries the lowest risk.
          The contracted hurdle adds 1 point: a PPA fixes the price, but it is agreed years later and carries the
          buyer&apos;s credit and profile risk. The merchant hurdle adds 2.5 points for full price risk. Both premiums
          are our assumptions, set from market practice, not taken from a study.
        </p>
        <p>
          <b className="text-ink">Per project.</b> Revenue is split into streams: the award floor in the EEG years, market value above the
          award, and revenue after the EEG years. Each is discounted at its hurdle (opex at the regulated hurdle) to give the
          risk-adjusted value. The project&apos;s hurdle IRR is the average of the hurdles, weighted by each stream&apos;s share of
          revenue (present value at the regulated hurdle): hurdle = {pct(h.regulated)} × floor share + {pct(h.merchant)} × market
          share{" "}(+ {pct(h.contracted)} × PPA share in the case EEG, then PPA).
        </p>
        {example && share != null && example.hurdle != null && (
          <p>
            <b className="text-ink">Example, {example.label} round (median).</b> About {Math.round((1 - share) * 100)} % of revenue is the award
            floor and {Math.round(share * 100)} % market revenue: {pct(h.regulated)} × {(1 - share).toFixed(2)} + {pct(h.merchant)} ×{" "}
            {share.toFixed(2)} ≈ {pct(example.hurdle)}. The project IRR in the case EEG, then merchant ({pct(example.irr)}) is compared with that.
          </p>
        )}
      </div>
    </details>
  );
}

function CapexChart({ b, unit }: { b: Block; unit: string }) {
  const data = b.by_round.flatMap((r) => [
    { d: new Date(`${r.bid_date}T00:00:00`), v: med(r.capex), s: "Estimated investment" },
    { d: new Date(`${r.bid_date}T00:00:00`), v: med(r.max_capex), s: "Affordable at the cost of capital" },
  ]).filter((x) => x.v != null) as { d: Date; v: number; s: string }[];
  return (
    <PlotFigure
      deps={[b]}
      render={(width) =>
        Plot.plot({
          width,
          height: 280,
          marginLeft: 48,
          ...axis(),
          x: { type: "utc", label: null },
          y: { label: unit, grid: true, domain: [0, Math.max(...data.map((x) => x.v)) * 1.1] },
          color: { domain: ["Estimated investment", "Affordable at the cost of capital"], range: ["#64748b", "#1d4ed8"], legend: true },
          marks: [
            Plot.line(data, { x: "d", y: "v", stroke: "s", strokeWidth: 2.2 }),
            Plot.dot(data, { x: "d", y: "v", fill: "s", r: 2.5, tip: true, title: (x: { d: Date; v: number; s: string }) => `${x.s}: ${n0(x.v)} ${unit}` }),
          ],
        })
      }
    />
  );
}

function StateTable({ b, yieldKey, yieldLabel }: { b: Block; yieldKey: string; yieldLabel: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="figures w-full min-w-[460px] text-sm">
        <thead className="text-left text-ink-muted">
          <tr>
            <th className="py-2 pr-3 font-medium">State</th>
            <th className="py-2 pr-3 font-medium">Projects</th>
            <th className="py-2 pr-3 font-medium">{yieldLabel}</th>
            <th className="py-2 pr-3 font-medium">Project IRR</th>
            <th className="py-2 font-medium">Value €/kW</th>
          </tr>
        </thead>
        <tbody>
          {b.by_state.filter((s) => s.projects >= 10).map((s) => (
            <tr key={String(s.state)} className="border-t border-rule">
              <td className="py-1.5 pr-3">{String(s.state)}</td>
              <td className="py-1.5 pr-3">{s.projects}</td>
              <td className="py-1.5 pr-3">{n0(med(s[yieldKey]) ?? 0)}</td>
              <td className="py-1.5 pr-3">{pct(med(s.project_irr))}</td>
              <td className="py-1.5">{n0(med(s.npv) ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Legend() {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: diverging(-1, 0, 1) }} />loses value at the cost of capital</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: diverging(0, 0, 1) }} />about break-even</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: diverging(1, 0, 1) }} />creates value</span>
    </div>
  );
}

export function Profit({ tech, version }: { tech: "wind" | "solar"; version: string }) {
  const [d, setD] = useState<ProfitFile | null>(null);
  const [geo, setGeo] = useState<GeoJSON.FeatureCollection | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([fetch(`/data/costs/profitability.json?v=${version}`).then((r) => r.json()), fetch(`/data/boundaries/states.geojson?v=${version}`).then((r) => r.json())])
      .then(([a, g]) => { setD(a); setGeo(g); })
      .catch(() => setFailed(true));
  }, [version]);
  const projects = useMemo(() => (d ? rows(d[tech]) : []), [d, tech]);
  if (failed) return <p className="py-10 text-ink-muted">Profitability data is not available.</p>;
  if (!d || !geo) return <Loading height={400} />;
  const b = d[tech];
  const a = d.assumptions[tech] as Record<string, number>;
  const wacc = a.wacc_nominal;
  const last = b.by_round.at(-1)!;
  const best = b.by_round.reduce((x, y) => ((med(y.project_irr) ?? -1) > (med(x.project_irr) ?? -1) ? y : x));
  const solar = tech === "solar";
  const unit = solar ? "€/kWp" : "€/kW";
  const mkt = d.market?.last_12m;
  const span = solar ? 300 : 600;
  const dots = projects.filter((p) => p.lat != null && p.npv != null).map((p) => ({ lon: p.lon as number, lat: p.lat as number, color: diverging(p.npv as number, 0, span), r: solar ? 2.4 : 2 }));
  const src = <>Source: own model on Bundesnetzagentur auction results and Marktstammdatenregister (yields: Deutscher Wetterdienst), with costs from {solar ? "Fraunhofer ISE, IRENA and the Danish Energy Agency" : "Deutsche WindGuard (2024)"} and financing from {solar ? "Fraunhofer ISE (2024)" : "Deutsche WindGuard and Fraunhofer ISE (2024)"}{mkt ? "; market values Bundesnetzagentur | SMARD.de" : ""}. Data processed by Wattlas.</>;
  const notes = [
    ...d.assumptions.notes,
    solar ? `Investment by bid year: Fraunhofer ISE midpoints for 2018 and 2021, IRENA's German utility-scale average for 2024 (527 €/kWp), 492 €/kWp from 2026 (mean of IRENA and the Danish Energy Agency's 458); low case Danish Energy Agency (458 €/kWp). Opex ${a.opex_eur_kwp} €/kWp/yr. Debt ${a.debt_share * 100} % at ${(a.debt_rate * 100).toFixed(2)} %; cost of capital ${pct(wacc)}.` : `Investment: WindGuard 2024 formula from rated power, specific power and hub height, plus 506 €/kW ancillary costs, scaled to the bid year with the WindGuard price trend. Opex 49/57 €/kW/yr. Debt ${a.debt_share * 100} % at ${(a.debt_rate * 100).toFixed(2)} % over ${a.debt_years} years; cost of capital ${pct(wacc)}.`,
    `${b.skipped.toLocaleString("en-GB")} awards left out for missing or implausible inputs (no turbine data, yield or price).`,
  ];
  return (
    <>
      <Section
        id="profit"
        eyebrow="What awarded projects earn"
        title={
          solar
            ? `At today's award prices a solar park may cost at most about ${n0(med(last.max_capex)!)} €/kWp to earn its cost of capital from the EEG alone`
            : `Awarded wind projects earn a median ${pct(med(b.overall.project_irr))} project return; in the ${mon(last.bid_date!)} round it fell to ${pct(med(last.project_irr))}`
        }
        subtitle={`Every award with the needed data (${projects.length.toLocaleString("en-GB")} projects): estimated investment, revenue from the award price and our yield model, and the return on the whole project (IRR). Pre-tax, nominal; an illustration with stated assumptions.`}
        asOf={d.as_of}
        source={src}
        takeaways={
          solar
            ? [
                `Median project IRR over the 20 EEG years: ${pct(med(b.overall.project_irr))} at our central investment (527 €/kWp in 2024, 492 from 2026), ${pct(med(b.overall.project_irr_low_capex))} at the Danish Energy Agency's 458 €/kWp.`,
                `Over a ${a.life_years}-year life (the land-lease term), with years 21–${a.life_years} on the merchant price path, the median rises to ${pct(med(b.overall.project_irr_full))}; counting market value above the award in the EEG years too (EEG-then-merchant case), ${pct(med(b.overall.project_irr_merchant))}.`,
                `The affordable investment fell from ${n0(med(b.by_round[0].max_capex)!)} €/kWp (${mon(b.by_round[0].bid_date!)}) to ${n0(med(last.max_capex)!)} (${mon(last.bid_date!)}): winners must build far below the German average, or count on market prices and a long life.`,
              ]
            : [
                `The best round was ${mon(best.bid_date!)} (median ${pct(med(best.project_irr))}). Since then award prices fell faster than costs: a project in the ${mon(last.bid_date!)} round may cost at most about ${n0(med(last.max_capex)!)} €/kW to earn ${pct(wacc)}, against an estimated ${n0(med(last.capex)!)} €/kW.`,
                `Over a ${a.life_years}-year life (the land-lease term), with years 21–${a.life_years} on the merchant price path, the latest round reaches ${pct(med(last.project_irr_full))}; in the EEG-then-merchant case (market value above the award also counts in the EEG years) ${pct(med(last.project_irr_merchant))}. Bids this low bet on the market, not the award.`,
                `With 79 % debt, the owners' return (equity IRR) reacts strongly: median ${pct(med(b.overall.equity_irr))} across all rounds, much lower or negative in the latest rounds.`,
              ]
        }
        caveats={notes}
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Median project IRR" value={pct(med(b.overall.project_irr))} sub="all rounds, EEG 20 years" />
          <Stat label={`Latest round (${mon(last.bid_date!)})`} value={pct(med(last.project_irr))} sub={`EEG, then merchant: ${pct(med(last.project_irr_merchant))} (after tax ${pct(med(last.project_irr_post_tax))})`} />
          <Stat label="Estimated investment" value={`${n0(med(last.capex)!)} ${unit}`} sub="latest round, median" />
          <Stat label="Affordable investment" value={`${n0(med(last.max_capex)!)} ${unit}`} sub={`to earn ${pct(wacc)}`} />
        </div>
        <Rates a={d.assumptions[tech]} solar={solar} bench={d.assumptions.hurdle_benchmarks} example={{ label: mon(last.bid_date!), hurdle: med(last.hurdle_merchant), irr: med(last.project_irr_merchant) }} />
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Median project IRR per round (band: middle half of projects)</p>
            <RoundChart b={b} wacc={wacc} solar={solar} life={a.life_years} />
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">Investment: estimated vs affordable ({unit}, median per round)</p>
            <CapexChart b={b} unit={unit} />
          </div>
        </div>
      </Section>

      <Section
        id="value"
        eyebrow="Where projects are worth most"
        title={`Awarded ${solar ? "solar parks" : "wind projects"} in ${String(b.by_state[0].state)} come out best: median value ${n0(med(b.by_state[0].npv)!)} ${unit} at the cost of capital`}
        subtitle={`Value = net present value per ${solar ? "kWp" : "kW"} at a ${pct(wacc)} cost of capital, EEG years only. Each dot is one award.`}
        asOf={d.as_of}
        source={src}
        takeaways={
          solar
            ? ["Sunshine decides: the south earns more per kWp for the same award price, so southern parks come out best.", "The award price is uniform across Germany, so every extra kWh per kWp goes straight to the return."]
            : ["The EEG correction factor lifts the price at weaker sites, so southern projects with fewer full-load hours are not automatically worse.", "Value differs mostly by round (the price) and by turbine size and hub height (the cost per kW)."]
        }
        caveats={["Locations as published in the award data; projects without a location are left out of the map.", "Yields from our DWD-based model; real sites can differ substantially."]}
      >
        <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
          <div className="min-w-0">
            <DotMap geo={geo} dots={dots} label={`Map of awarded ${solar ? "solar parks" : "wind projects"} coloured by estimated value per kW: red loses value at the cost of capital, blue creates value.`} />
            <Legend />
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">By state (medians, states with ≥ 10 projects)</p>
            <StateTable b={b} yieldKey={solar ? "yield" : "flh"} yieldLabel={solar ? "kWh/kWp" : "Full-load h"} />
          </div>
        </div>
      </Section>

      {d.merchant && (
        <Section
          id="merchant"
          eyebrow="What the market may pay"
          title={`${solar ? "Solar" : "Onshore wind"} earns about ${n0((solar ? d.merchant.solar : d.merchant.wind_onshore)[Math.max(0, d.merchant.years.indexOf(d.merchant.start_year ?? d.merchant.years[0]))] ?? 0)} €/MWh on the market today; on the Ariadne path about ${n0((solar ? d.merchant.solar : d.merchant.wind_onshore)[d.merchant.years.indexOf(2035)] ?? 0)} €/MWh in 2035`}
          subtitle={`Merchant price path for the years when the market pays more than the award and after the EEG period. Baseload from the open Ariadne scenarios (PyPSA-DE, technology mix; band: lowest to highest of six scenarios), ${solar ? "solar" : "wind"} at today's capture rate of ${pct(d.merchant.capture_rate[solar ? "solar" : "wind_onshore"], 0)}. Nominal. A scenario, not a forecast; no forecast of EEG or award prices.`}
          asOf={d.as_of}
          source={<>Source: Kopernikus-Projekt Ariadne (2025), Szenarien zur Klimaneutralität 2045, PyPSA-DE, CC BY 4.0 (<a className="underline" href="https://ariadne2.apps.ece.iiasa.ac.at/en">scenario explorer</a>); capture rates Bundesnetzagentur | SMARD.de. Processed by Wattlas.</>}
          takeaways={[
            `EEG, then merchant, median of all rounds: project IRR ${pct(med(b.overall.project_irr_merchant))} against its hurdle of ${pct(med(b.overall.hurdle_merchant))}; risk-adjusted value ${n0(med(b.overall.npv_merchant) ?? 0)} ${unit}. EEG, then PPA: ${pct(med(b.overall.project_irr_ppa))} against ${pct(med(b.overall.hurdle_ppa))} (value ${n0(med(b.overall.npv_ppa) ?? 0)} ${unit}). Award alone: ${pct(med(b.overall.project_irr))}.`,
            solar ? "Solar's low capture rate (cannibalisation at midday) keeps its market value close to the award; the life after the EEG years does most of the work." : "Wind's market value sits well above recent awards, so the award works as a floor, not as income: the market drives the case.",
            "Capture rates are held at today's level; more wind and solar will push them down. The tornado shows what ±20 % on the merchant price does.",
          ]}
          caveats={[d.merchant.method, "Real 2020 euros converted with the Destatis consumer price index (2025: 1.219 × 2020) and 2 % a year after 2025.", "Annual approximation: no negative-price hours, no direct-marketing fees, no PPA discount."]}
        >
          <MerchantPath m={d.merchant} kind={tech} height={280} />
        </Section>
      )}

      {(b.implied_price?.length ?? 0) > 2 && d.merchant && (() => {
        const ip = b.implied_price!.filter((x) => x.eur_mwh_2030 != null);
        const tk = solar ? "solar" : "wind_onshore";
        const i2030 = d.merchant.years.indexOf(2030);
        const ours = i2030 >= 0 ? (d.merchant[tk] as number[])[i2030] : null;
        const lastI = ip.at(-1);
        const recent = ip.filter((x) => x.bid_date >= "2025");
        const avgRecent = recent.length ? recent.reduce((t, x) => t + x.eur_mwh_2030!, 0) / recent.length : null;
        const pts = ip.map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: x.eur_mwh_2030! }));
        return (
          <Section
            id="implied"
            eyebrow="What bidders price in"
            title={lastI && ours ? `To earn their hurdle, the median winners of the ${mon(lastI.bid_date)} round need ${solar ? "solar" : "wind"} to earn about ${n0(lastI.eur_mwh_2030!)} €/MWh on the market in 2030; our price path assumes ${n0(ours)}` : "Market price needed to earn the hurdle"}
            subtitle={`For each round: the market price at which the round's median project (EEG, then merchant) earns exactly its hurdle. If winners bid at their hurdle, this is roughly the market they expect. Shown as the ${solar ? "solar" : "onshore wind"} market value in 2030, nominal.`}
            asOf={d.as_of}
            source={src}
            takeaways={[
              avgRecent != null && ours != null ? `Rounds since 2025 need on average ${n0(avgRecent)} €/MWh in 2030, ${avgRecent < ours ? `${pct(1 - avgRecent / ours, 0)} below` : `${pct(avgRecent / ours - 1, 0)} above`} our path (${n0(ours)} €/MWh).` : "",
              solar ? "Solar bidders need more than our path gives: either they expect higher solar market values, or they build below the about 490–530 €/kWp we assume." : "In older rounds the award alone almost covered the hurdle, so little market value was needed; in recent rounds, with awards near 5 ct/kWh, the market carries the case.",
              "A gap to our path means either the market is expected lower than our scenario, or costs, yields or hurdles differ from ours. It is a calibration check, not a forecast.",
            ].filter(Boolean) as string[]}
            caveats={["Median project per round; one project's inputs (capex, yield, award) stand for the round.", "Past years keep the actual SMARD values; only future years are scaled.", "Rounds where the award alone clears the hurdle need no market value and are left out."]}
          >
            <PlotFigure
              deps={[ip, ours]}
              render={(width) =>
                Plot.plot({
                  width,
                  height: 260,
                  marginLeft: 44,
                  marginRight: 70,
                  ...axis(),
                  x: { type: "utc", label: null },
                  y: { label: "€/MWh in 2030 (nominal)", grid: true, zero: true },
                  marks: [
                    ...(ours != null ? [Plot.ruleY([ours], { stroke: "#64748b", strokeDasharray: "4 3" }), Plot.text([ours], { x: pts.at(-1)!.d, y: (v: number) => v, text: () => "our path", dx: 6, textAnchor: "start", fill: "#64748b", fontSize: 11 })] : []),
                    Plot.line(pts, { x: "d", y: "v", stroke: solar ? cssVar("--tech-solar") : cssVar("--tech-wind-onshore"), strokeWidth: 2.2 }),
                    Plot.dot(pts, { x: "d", y: "v", fill: solar ? cssVar("--tech-solar") : cssVar("--tech-wind-onshore"), r: 2.5, tip: true, title: (x: { d: Date; v: number }) => `${x.d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}: ${Math.round(x.v)} €/MWh needed` }),
                    Plot.text([pts.at(-1)!], { x: "d", y: "v", text: () => "needed", dx: 6, textAnchor: "start", fill: "currentColor", fontSize: 11 }),
                    Plot.ruleY([0]),
                  ],
                })
              }
            />
          </Section>
        );
      })()}

      {d.assumptions.hurdle_benchmarks && (() => {
        const bm = d.assumptions.hurdle_benchmarks!;
        const ah = a as unknown as { hurdles?: { regulated: number; contracted: number; merchant: number } };
        const h = ah.hurdles ?? { regulated: wacc, contracted: wacc + 0.01, merchant: wacc + 0.025 };
        const sug = suggestHurdles(bm);
        const hm = med(last.hurdle_merchant);
        const im = med(last.project_irr_merchant);
        const share = hm != null ? (hm - h.regulated) / (h.merchant - h.regulated) : null;
        const sugCase = sug && share != null ? sug.regulated + (sug.merchant - sug.regulated) * share : null;
        return (
          <Section
            id="hurdles"
            eyebrow="Hurdle benchmark"
            title={sug ? `Published figures point to hurdles of about ${pct(sug.regulated)} (regulated), ${pct(sug.contracted)} (contracted) and ${pct(sug.merchant)} (merchant)` : "Our hurdles against published cost-of-capital figures"}
            subtitle={`Our regulated, contracted and merchant hurdles (dashed lines) against published cost-of-capital levels for ${solar ? "solar PV" : "onshore wind"} (bars), and a suggested set derived from them (dots). Nominal, project level.`}
            asOf={d.as_of}
            source={<>Sources: IRENA (2023); Fraunhofer ISE (2024); Agora Energiewende (2025); Grant Thornton UK & Clean Energy Pipeline (2026); Sánchez Canales & Hirth (2026); Fraunhofer ISI et al. (2021); German 10-year Bund: ECB. Figures cited with source; suggestion by Wattlas.</>}
            takeaways={[
              `Our regulated hurdle (${pct(h.regulated)}) sits ${h.regulated > (bm.bund_10y?.value ?? 0) / 100 + 0.03 ? "above" : "inside"} today's range implied by IRENA (Bund + 2–3 pts); the merchant premium over contracted (${((h.merchant - h.contracted) * 100).toFixed(1)} pts) is inside Grant Thornton's 1–3 pts.`,
              sug && sugCase != null && im != null ? `With the suggested set, the median ${mon(last.bid_date!)} project in the case EEG, then merchant would face a hurdle of about ${pct(sugCase)} (now ${pct(hm)}) against a project IRR of ${pct(im)}: ${im >= sugCase ? "it still clears it" : "it would fall short"}.` : "",
              "Merchant projects that cannot borrow earn closer to the cost of equity (about 10 % in Sánchez Canales & Hirth 2026); treat the merchant hurdle as a floor for highly merchant cases.",
            ].filter(Boolean)}
            caveats={["German figures from 2019–21 (1–2.5 %) are from the zero-interest years and shown as historic.", "No source splits German cost of capital into regulated, contracted and merchant; the suggestion combines a level (IRENA, today's Bund) with premiums (Grant Thornton) and a +1 pt PPA step (our assumption).", "The Bund yield is entered by hand with its month."]}
          >
            <HurdleBenchmark b={bm} h={h} kind={tech} title={false} />
          </Section>
        );
      })()}

      <Section
        id="sensitivity"
        eyebrow="What moves the return"
        title={`For a typical recent ${solar ? "park" : "project"}, ${s0(b)} a ${b.sensitivity.steps.capex_pct} % change in investment`}
        subtitle={`Representative project: median of the awards since 2025 (${n0(b.sensitivity.representative.capex)} ${unit}, ${b.sensitivity.representative.ct.toFixed(2)} ct/kWh, ${n0(solar ? b.sensitivity.representative.yield : b.sensitivity.representative.flh)} ${solar ? "kWh/kWp" : "full-load hours"}). Base project IRR ${pct(b.sensitivity.base.project_irr)}.`}
        asOf={d.as_of}
        source={src}
        takeaways={[
          `${solar ? "Yield" : "Wind yield"}, the award value, capex and opex are the big levers on the project IRR; a few tenths of a cent on the bid can decide whether a project earns its cost of capital.`,
          "Interest and debt share change the owners' return, not the project return: the project IRR ignores how the project is financed. High leverage makes the equity IRR swing several times as much.",
          `A longer life at today's market value is the largest single upside${solar ? "" : " for wind"}: it is why low bids can still make sense.`,
        ]}
      >
        <IrrTornado kind={tech} rep={b.sensitivity.representative} assumptions={d.assumptions[tech]} merchant={d.merchant ?? null} />
      </Section>
    </>
  );
}

function s0(b: Block) {
  const s = b.sensitivity;
  const base = s.base.project_irr ?? 0;
  const dp = Math.abs((s.cases.price_plus.project_irr ?? base) - base);
  const dc = Math.abs((s.cases.capex_minus.project_irr ?? base) - base);
  const how = dp > dc * 1.2 ? "more than" : dp < dc * 0.8 ? "less than" : "about as much as";
  return `a ${s.steps.price_ct} ct change in the price moves the return ${how}`;
}
