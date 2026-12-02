"use client";

import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { FrSection } from "@/components/fr/FranceDashboard";
import { Loading } from "@/components/monitor/ui";
import { FR_TENDER_SOURCE, type FrPlayers, type FrTendersFile, TENDER_COLOR, TENDER_LABEL, useFrJson, useFranceTenders } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const SRC_ICPE = "Source: Géorisques, installations classées (ICPE, wind farms); owners from the Annuaire des entreprises; analysis Wattlas.";
const SRC_REG = "Source: national register of production sites (RTE/ODRÉ, Licence Ouverte 2.0); operators from Géorisques where one farm operates in the commune; analysis Wattlas.";
const STAGE_LABEL: Record<string, string> = { construction: "Under construction", permitting: "Permitted / in procedure" };

export function FrancePipeline({ version }: { version: string }) {
  const p = useFrJson<FrPlayers>("players.json", version);
  const t = useFranceTenders(version);
  if (p === null || t === null) return <Loading height={600} />;
  if (p === false) return <div className="rounded-[24px] border border-rule bg-surface p-6 font-bold">The pipeline files arrive with the next data run.</div>;
  return (
    <div>
      <WindPipeline p={p} />
      {t && <Unbuilt t={t} />}
      <Repowering p={p} />
    </div>
  );
}

function WindPipeline({ p }: { p: FrPlayers }) {
  const [q, setQ] = useState("");
  const w = p.wind_farms;
  const rows = useMemo(() => (w?.pipeline ?? []).filter((f) => !q || `${f.name} ${f.group ?? ""} ${f.commune} ${f.region ?? ""}`.toLowerCase().includes(q.toLowerCase())), [w, q]);
  if (!w) return null;
  const reg = w.regions.filter((r) => r.construction + r.permitting > 0).sort((a, b) => b.construction + b.permitting - (a.construction + a.permitting));
  const long = reg.flatMap((r) => [{ region: r.region, s: STAGE_LABEL.construction, n: r.construction }, { region: r.region, s: STAGE_LABEL.permitting, n: r.permitting }]);
  const n = (w.stages.construction ?? 0) + (w.stages.permitting ?? 0);
  const topGroups = w.groups.filter((g) => g.construction + g.permitting > 0).sort((a, b) => b.construction + b.permitting - (a.construction + a.permitting)).slice(0, 12);
  return (
    <FrSection id="wind-pipeline" eyebrow="Wind pipeline" title={`${n.toLocaleString("en-GB")} wind farms are permitted or under construction${reg[0] ? `; ${reg[0].region} leads with ${reg[0].construction + reg[0].permitting}` : ""}`} lead="Wind farms in the permit register (ICPE) that are not yet operating, by region and by parent group. Farms, not MW: the permit register gives no capacity." source={SRC_ICPE} note="Status as recorded by the regional environment authorities (DREAL); updates can lag.">
      <PlotFigure deps={[reg.length]} render={(width) => Plot.plot({ width, height: 26 * reg.length + 50, style: axis(), marginLeft: width < 520 ? 140 : 190, x: { label: "wind farms", grid: true }, y: { label: null, domain: reg.map((r) => r.region) }, color: { domain: Object.values(STAGE_LABEL), range: [TENDER_COLOR("wind"), "#93c5fd"], legend: true }, marks: [Plot.barX(long, { y: "region", x: "n", fill: "s", tip: true }), Plot.ruleX([0])] })} />
      {topGroups.length > 0 && (
        <>
          <p className="mt-6 text-sm font-bold">Largest pipelines by group (farms)</p>
          <PlotFigure deps={[topGroups.length, "g"]} render={(width) => Plot.plot({ width, height: 26 * topGroups.length + 40, style: axis(), marginLeft: width < 520 ? 120 : 170, x: { label: "wind farms", grid: true }, y: { label: null, domain: topGroups.map((g) => g.group) }, color: { domain: Object.values(STAGE_LABEL), range: [TENDER_COLOR("wind"), "#93c5fd"], legend: false }, marks: [Plot.barX(topGroups.flatMap((g) => [{ g: g.group, s: STAGE_LABEL.construction, n: g.construction }, { g: g.group, s: STAGE_LABEL.permitting, n: g.permitting }]), { y: "g", x: "n", fill: "s", tip: true }), Plot.ruleX([0])] })} />
        </>
      )}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search farm, group, commune or region" className="mb-3 mt-5 w-full rounded-full border border-rule bg-paper px-4 py-2 text-sm" />
      <div className="max-h-[420px] overflow-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="sticky top-0 bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Farm (project company)</th><th className="px-3 py-2">Group</th><th className="px-3 py-2">Commune</th><th className="px-3 py-2">Region</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Authorised</th></tr></thead>
          <tbody>{rows.slice(0, 300).map((f, i) => <tr key={`${f.name}${i}`} className="border-t border-rule"><td className="px-3 py-1.5">{f.name}</td><td className="px-3 py-1.5">{f.group ?? "–"}</td><td className="px-3 py-1.5">{f.commune} ({f.department})</td><td className="px-3 py-1.5">{f.region ?? "–"}</td><td className="px-3 py-1.5 text-ink-muted">{f.state}</td><td className="whitespace-nowrap px-3 py-1.5">{f.authorised ?? "–"}</td></tr>)}</tbody>
        </table>
      </div>
    </FrSection>
  );
}

function Unbuilt({ t }: { t: FrTendersFile }) {
  const rows = t.periods.map((r) => ({ round: `${TENDER_LABEL[r.family]} ${r.period}`, fam: TENDER_LABEL[r.family], family: r.family, date: r.result_date, open: Math.max(0, r.awarded_mw - r.matched_mw) }));
  const byFam = (["wind", "solar_ground", "solar_roof", "neutral"] as const).map((f) => ({ f, mw: rows.filter((r) => r.family === f).reduce((a, r) => a + r.open, 0) }));
  const total = byFam.reduce((a, b) => a + b.mw, 0);
  return (
    <FrSection id="unbuilt" eyebrow="Awarded, not yet found built" title={`About ${(total / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW of CRE awards since 2021 are not yet found in the register`} lead={`An upper bound on the tender pipeline: awarded capacity minus what Wattlas can link to a register site (the link is a lower bound). Wind ${Math.round(byFam[0].mw).toLocaleString("en-GB")} MW, ground solar ${Math.round(byFam[1].mw).toLocaleString("en-GB")} MW, rooftop ${Math.round(byFam[2].mw).toLocaleString("en-GB")} MW, neutral ${Math.round(byFam[3].mw).toLocaleString("en-GB")} MW.`} source={FR_TENDER_SOURCE}>
      <PlotFigure deps={["u"]} render={(width) => Plot.plot({ width, height: 260, style: axis(), x: { label: "result year" }, y: { label: "MW not yet found built", grid: true }, color: { domain: byFam.map((b) => TENDER_LABEL[b.f]), range: byFam.map((b) => TENDER_COLOR(b.f)), legend: true }, marks: [Plot.barY(rows, Plot.groupX({ y: "sum" }, { x: (r) => r.date.slice(0, 4), y: "open", fill: "fam", tip: true })), Plot.ruleY([0])] })} />
    </FrSection>
  );
}

function Repowering({ p }: { p: FrPlayers }) {
  const r = p.repowering;
  const [n, setN] = useState(30);
  if (!r) return null;
  const csv = () => {
    const head = ["mw", "year", "municipality", "department_code", "region", "group"];
    const body = r.sites_list.map((s) => head.map((h) => { const v = (s as Record<string, unknown>)[h]; return v == null ? "" : /[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v); }).join(","));
    const url = URL.createObjectURL(new Blob([[head.join(","), ...body].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "wattlas-fr-repowering-candidates.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <FrSection id="repowering" eyebrow="Repowering" title={`${r.mw.toLocaleString("en-GB")} MW of onshore wind is ${p.repower_years} years or older: ${Math.round(r.fleet_share * 100)}% of the fleet, ${r.sites} sites`} lead={`Wind sites commissioned ${p.repower_years}+ years ago, by commissioning year and region. French feed-in contracts ran 15 years, so these parks are on market prices or near the end of their permits: prime repowering candidates.`} source={SRC_REG}>
      <PlotFigure deps={["y"]} render={(width) => Plot.plot({ width, height: 220, style: axis(), x: { label: "commissioning year", tickFormat: (y: number) => String(y) }, y: { label: "MW", grid: true }, marks: [Plot.barY(r.by_year, { x: "year", y: "mw", fill: TENDER_COLOR("wind"), tip: true }), Plot.ruleY([0])] })} />
      <p className="mt-6 text-sm font-bold">By region</p>
      <PlotFigure deps={["r"]} render={(width) => Plot.plot({ width, height: 26 * r.by_region.length + 40, style: axis(), marginLeft: width < 520 ? 140 : 190, x: { label: "MW", grid: true }, y: { label: null, domain: r.by_region.map((x) => x.region) }, marks: [Plot.barX(r.by_region, { y: "region", x: "mw", fill: TENDER_COLOR("wind"), tip: true }), Plot.ruleX([0])] })} />
      <p className="mt-6 text-sm font-bold">Largest old sites (1 MW and more)</p>
      <div className="mt-2 overflow-x-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2 text-right">MW</th><th className="px-3 py-2">Commissioned</th><th className="px-3 py-2">Commune</th><th className="px-3 py-2">Region</th><th className="px-3 py-2">Operator group (if known)</th></tr></thead>
          <tbody>{r.sites_list.slice(0, n).map((s, i) => <tr key={i} className="border-t border-rule"><td className="px-3 py-1.5 text-right font-semibold">{s.mw}</td><td className="px-3 py-1.5">{s.year}</td><td className="px-3 py-1.5">{s.municipality} ({s.department_code})</td><td className="px-3 py-1.5">{s.region}</td><td className="px-3 py-1.5">{s.group ?? "–"}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {n < r.sites_list.length && <button type="button" onClick={() => setN(n + 50)} className="rounded-full border border-rule px-4 py-1.5 text-sm font-semibold">Show 50 more</button>}
        <button type="button" onClick={csv} className="rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper">Download {r.sites_list.length} sites as CSV</button>
      </div>
    </FrSection>
  );
}
