"use client";

import * as Plot from "@observablehq/plot";
import { useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { FrSection } from "@/components/fr/FranceDashboard";
import { Loading, Segmented } from "@/components/monitor/ui";
import { type FrEconomics, TENDER_COLOR, TENDER_LABEL, useFrJson } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const SRC = "Source: CRE award prices per round; capacity factors from the national register (RTE/ODRÉ); costs, tail prices and hurdles are Wattlas assumptions (shown below); model Wattlas.";
const pct1 = (v: number | null) => (v == null ? "–" : `${(v * 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`);
type Fam = "wind" | "solar_ground" | "solar_roof";

function fmtAssumption(k: string, v: unknown) {
  if (typeof v !== "number") return v == null ? "–" : String(v);
  if (k === "hurdle" || k === "degradation") return `${(v * 100).toLocaleString("en-GB", { maximumFractionDigits: 2 })}%`;
  return v.toLocaleString("en-GB");
}

export function FranceEconomics({ version }: { version: string }) {
  const e = useFrJson<FrEconomics>("economics.json", version);
  const [f, setF] = useState<Fam>("wind");
  if (e === null) return <Loading height={600} />;
  if (e === false) return <div className="rounded-[24px] border border-rule bg-surface p-6 font-bold">The economics file arrives with the next data run.</div>;
  const fam = e.families.find((x) => x.family === f)!;
  const a = fam.assumptions as Record<string, number>;
  const last = fam.rounds.at(-1)!;
  const peak = fam.rounds.reduce((x, y) => ((y.irr ?? 0) > (x.irr ?? 0) ? y : x));
  const hurdle = a.hurdle;
  const color = TENDER_COLOR(f);
  return (
    <div>
      <div className="sticky top-16 z-20 -mx-1 bg-paper/90 px-1 py-2 backdrop-blur">
        <Segmented label="Technology" value={f} onChange={setF} options={e.families.map((x) => ({ value: x.family, label: x.label, swatch: TENDER_COLOR(x.family) }))} />
      </div>

      <FrSection id="irr" eyebrow="Returns by round" title={`${fam.label}: round ${last.period} at ${last.award_price.toLocaleString("en-GB")} €/MWh returns about ${pct1(last.irr)}, ${last.irr != null && last.irr < hurdle ? "below" : "above"} a ${pct1(hurdle)} hurdle (peak ${pct1(peak.irr)} in round ${peak.period})`} lead={`A representative project per round: the round's average award price for ${a.cfd_years} years (CfD), then a merchant price of ${a.tail_price_eur_mwh} €/MWh (2026 money) to year ${a.life_years}; capex ${a.capex_eur_kw} €/kW; capacity factor ${pct1(fam.capacity_factor)} ${fam.cf_from_register ? "from recent sites in the register" : "(fallback)"}.`} source={SRC} note="Project IRR, pre-tax, nominal, unlevered. Award prices are round averages; individual bids are confidential.">
        <PlotFigure deps={[f]} render={(width) => Plot.plot({ width, height: 280, style: axis(), x: { label: null, domain: fam.rounds.map((r) => `R${r.period}`) }, y: { label: "project IRR", tickFormat: "%", grid: true }, marks: [Plot.ruleY([hurdle], { stroke: "currentColor", strokeDasharray: "4,3" }), Plot.text([hurdle], { x: () => `R${fam.rounds[0].period}`, y: (v: number) => v, text: () => `hurdle ${pct1(hurdle)}`, dy: -7, textAnchor: "start", fontSize: 10 }), Plot.line(fam.rounds, { x: (r) => `R${r.period}`, y: "irr", stroke: color, strokeWidth: 2.5 }), Plot.dot(fam.rounds, { x: (r) => `R${r.period}`, y: "irr", fill: color, r: 4, tip: true, title: (r) => `Round ${r.period} (${r.result_date}): ${r.award_price} €/MWh → IRR ${pct1(r.irr)}` })] })} />
      </FrSection>

      <FrSection id="breakeven" eyebrow="Break-even capex" title={`To clear the hurdle at round ${last.period}'s price, ${/^[aeiou]/i.test(fam.label) ? "an" : "a"} ${fam.label.toLowerCase()} project must cost under ${last.breakeven_capex.toLocaleString("en-GB")} €/kW (assumed ${a.capex_eur_kw})`} lead="Highest capex per kW at which the project still earns the hurdle rate, per round; the band is the assumed cost range." source={SRC}>
        <PlotFigure deps={[f, "b"]} render={(width) => Plot.plot({ width, height: 260, style: axis(), x: { label: null, domain: fam.rounds.map((r) => `R${r.period}`) }, y: { label: "€/kW", grid: true }, marks: [Plot.rectY([0], { x1: () => `R${fam.rounds[0].period}`, x2: () => `R${last.period}`, y1: (a.capex_range as unknown as number[])[0], y2: (a.capex_range as unknown as number[])[1], fill: "#94a3b8", fillOpacity: 0.15 }), Plot.ruleY([a.capex_eur_kw], { stroke: "#94a3b8", strokeDasharray: "4,3" }), Plot.barY(fam.rounds, { x: (r) => `R${r.period}`, y: "breakeven_capex", fill: color, fillOpacity: 0.85, tip: true })] })} />
      </FrSection>

      <FrSection id="sensitivity" eyebrow="What moves returns" title={`Yield and the price after the CfD move ${fam.label.toLowerCase()} returns most`} lead={`Change in project IRR for round ${last.period} (base ${pct1(last.irr)}).`} source={SRC}>
        <PlotFigure deps={[f, "s"]} render={(width) => Plot.plot({ width, height: 30 * fam.sensitivities.length + 40, style: axis(), marginLeft: 150, x: { label: "change in IRR (percentage points)", grid: true, tickFormat: (v: number) => (v * 100).toFixed(1) }, y: { label: null, domain: fam.sensitivities.map((s) => s.case) }, marks: [Plot.barX(fam.sensitivities.filter((s) => s.delta != null), { y: "case", x: "delta", fill: (s) => ((s.delta ?? 0) >= 0 ? cssVar("--accent") : "#ef4444"), tip: true }), Plot.ruleX([0])] })} />
      </FrSection>

      <FrSection id="assumptions" eyebrow="Assumptions" title="Every assumption, in one table" lead={e.hurdle_source} source={SRC}>
        <div className="overflow-x-auto rounded-[16px] border border-rule bg-paper">
          <table className="figures w-full text-[13px]">
            <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Item</th>{e.families.map((x) => <th key={x.family} className="px-3 py-2 text-right">{TENDER_LABEL[x.family]}</th>)}</tr></thead>
            <tbody>
              {[["capex_eur_kw", "Capex (€/kW)"], ["opex_eur_kw_yr", "Opex (€/kW/yr)"], ["tax_eur_kw_yr", "IFER tax (€/kW/yr)"], ["build_years", "Award to commissioning (years)"], ["cfd_years", "CfD years"], ["life_years", "Lifetime (years)"], ["tail_price_eur_mwh", "Price after the CfD (€/MWh, 2026)"], ["degradation", "Yield loss per year"], ["hurdle", "Hurdle (IRR)"]].map(([k, l]) => (
                <tr key={k} className="border-t border-rule"><td className="px-3 py-1.5">{l}</td>{e.families.map((x) => <td key={x.family} className="px-3 py-1.5 text-right">{fmtAssumption(k, (x.assumptions as Record<string, unknown>)[k])}</td>)}</tr>
              ))}
              <tr className="border-t border-rule"><td className="px-3 py-1.5">Capacity factor</td>{e.families.map((x) => <td key={x.family} className="px-3 py-1.5 text-right">{pct1(x.capacity_factor)}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-muted">Inflation {pct1(e.inflation)} on costs and the merchant price; the CfD price is kept flat (its partial indexation is ignored, which is conservative).</p>
      </FrSection>
    </div>
  );
}
