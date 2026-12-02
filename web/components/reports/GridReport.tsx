"use client";

// Grid and data centres report: where large renewables connect, what
// congestion costs, flows with the neighbours, large new consumers, and
// where data centres can go (capacity, forecasts, siting, costs, permits).
// Reads grid/grid.json, grid/redispatch.json, grid/flows.json,
// datacentres/{sites,economics,siting}.json and auctions/strategy.json.
import * as Plot from "@observablehq/plot";
import { useEffect, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import type { FlowsFile, RedispatchFile } from "@/components/grid/Redispatch";
import { Loading } from "@/components/monitor/ui";
import { DealsTable, type StrategyFile } from "@/components/players/Transactions";
import { Appendix, BackPage, Exhibit, ExecSummary, Implications, MiniTable, ReportContents, ReportCover, axis, day, int, monthYear, numbering, pct, type ChapterDef, type EditionInfo } from "@/components/reports/kit";

type Tech = "wind_onshore" | "solar" | "storage";
type KW = Record<Tech, number>;
interface GridFile {
  as_of: string; scope: string; coverage_share: number;
  control_areas: { name: string; kw: KW; planned_kw: KW; consumers_operating: number; consumers_planned: number }[];
  operators: { registered: number; tsos: number; with_large_units: number; top10_share: number; operators_for_half: number; top: { name: string; tso: boolean; kw: KW; units: number; share: number; high_voltage_share: number | null }[] };
  voltage: { level: string; kw: KW }[];
  consumers: { operating: number; planned: number; sites_with_units_over_50mw: number; by_state: Record<string, [number, number]>; planned_by_year: Record<string, number> };
  context: {
    congestion: { year: number; cost_meur: number; volume_twh?: number; re_compensation_meur?: number; source: string }[];
    congestion_split_2025: { source: string; items: { label: string; meur: number }[] };
    regulation: { date: string; name: string; status: "in_force" | "in_parliament"; what: string; source: string }[];
  };
}
interface Sites { as_of: string; sites: { name: string; operator: string | null; town: string | null; state: string; status: string; it_mw: number | null; invest_eur_bn: number | null; year: number | null; confidence: string }[]; by_state: { state: string; mw_2026: number; mw_2025: number; construction_mw: number }[]; national: { metric: string; year: number; value: number; note: string | null }[]; totals: Record<string, number> }
interface Econ { needs_per_mw: { item: string; label: string; unit: string; low: number; mid: number; high: number; note: string }[]; capex: { announced: { project: string; operator: string; eur_bn: number; mw: number; eur_m_per_mw: number }[] }; opex: { electricity_eur_m_per_mw: [number, number] }; permits: { step: string; law: string; authority: string; months: string; note: string }[] }
interface Siting { weights: Record<string, number>; labels: Record<string, string>; method: string; districts: ({ key: string; name: string; score: number; substation_km: number; ixp: string; ixp_km: number; river_km: number } & Record<string, number | string>)[] }

const TECH: Record<Tech, { label: string; color: string }> = { wind_onshore: { label: "Onshore wind", color: "#2563eb" }, solar: { label: "Solar", color: "#f59e0b" }, storage: { label: "Storage", color: "#8b5cf6" } };
const VOLT: Record<string, string> = { extra_high: "Extra-high voltage", extra_high_to_high: "Substation EHV/HV", high: "High voltage (110 kV)", high_to_medium: "Substation HV/MV", medium: "Medium voltage", medium_to_low: "Substation MV/LV", low: "Low voltage" };
const NAMES: Record<string, string> = { AT: "Austria", BE: "Belgium", CH: "Switzerland", CZ: "Czechia", DK1: "Denmark West", DK2: "Denmark East", FR: "France", NL: "Netherlands", NO2: "Norway", PL: "Poland", SE4: "Sweden" };
const sumKw = (k: KW) => k.wind_onshore + k.solar + k.storage;
const gw = (kw: number) => `${(kw / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW`;
const twh = (mwh: number) => `${(mwh / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })} TWh`;
const SRC_MASTR = "Marktstammdatenregister (grid connection points of large units); analysis Wattlas";
const SRC_RD = "Netztransparenz.de redispatch data of the four TSOs (aggregates); analysis Wattlas";

const CHAPTERS: ChapterDef[] = [
  { n: 1, title: "Where capacity connects", lead: "Control areas, grid operators and voltage levels of large wind, solar and storage.", keys: ["areas", "operators", "voltage"] },
  { n: 2, title: "Congestion and curtailment", lead: "What managing a full grid costs, and where renewables are turned down.", keys: ["costs", "redispatch", "hotspots"] },
  { n: 3, title: "Flows with the neighbours", lead: "Where Germany imports and exports, and when in the day.", keys: ["flows", "hours"] },
  { n: 4, title: "New demand: large consumers and data centres", lead: "Who wants to connect next, and how fast data-centre load grows.", keys: ["consumers", "dcstates", "dcforecast"] },
  { n: 5, title: "Siting, costs, permits and rules", lead: "Where a data centre fits, what it needs and costs, how it is permitted, and the rules changing the grid.", keys: ["siting", "dccost", "permits", "storage", "rules"] },
];
const KICK: Record<string, string> = { areas: "Control areas", operators: "Grid operators", voltage: "Voltage levels", costs: "Congestion cost", redispatch: "Redispatch", hotspots: "Curtailment hotspots", flows: "Cross-border flows", hours: "Imports by hour", consumers: "Large consumers", dcstates: "Data centres by state", dcforecast: "Data-centre forecast", siting: "Siting screen", dccost: "Needs and costs per MW", permits: "Permits", storage: "Storage deals", rules: "Rules" };

export function GridReport({ version, base = "/data", edition }: { version: string; base?: string; edition?: EditionInfo }) {
  const [d, setD] = useState<{ g: GridFile; rd: RedispatchFile | null; fl: FlowsFile | null; sites: Sites | null; econ: Econ | null; siting: Siting | null; strat: StrategyFile | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const j = (p: string) => fetch(`${base}/${p}?v=${version}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([j("grid/grid.json"), j("grid/redispatch.json"), j("grid/flows.json"), j("datacentres/sites.json"), j("datacentres/economics.json"), j("datacentres/siting.json"), j("auctions/strategy.json")]).then(([g, rd, fl, sites, econ, siting, strat]) => {
      if (!g) return setFailed(true);
      setD({ g, rd, fl, sites, econ, siting, strat });
    });
  }, [version, base]);
  if (failed) return <p className="py-10 text-ink-muted">Grid data is not available.</p>;
  if (!d) return <Loading height={700} />;
  const { g, rd, fl, sites, econ, siting, strat } = d;

  // ----- chapter 1 -----
  const areaRows = g.control_areas.flatMap((a) => (Object.keys(TECH) as Tech[]).map((t) => ({ a: a.name, t: TECH[t].label, gw: a.kw[t] / 1e6 })));
  const areaTot = g.control_areas.map((a) => ({ a: a.name, kw: sumKw(a.kw) })).sort((x, y) => y.kw - x.kw);
  const allKw = areaTot.reduce((s, x) => s + x.kw, 0) || 1;
  const ops = g.operators.top.slice(0, 12);
  const opRows = ops.flatMap((o) => (Object.keys(TECH) as Tech[]).map((t) => ({ o: o.name.replace(/ GmbH.*| AG.*| mbH.*/, ""), t: TECH[t].label, gw: o.kw[t] / 1e6 })));
  const voltRows = g.voltage.flatMap((v) => (Object.keys(TECH) as Tech[]).map((t) => ({ v: VOLT[v.level] ?? v.level, t: TECH[t].label, gw: v.kw[t] / 1e6 })));
  const vTot = (lv: string[]) => g.voltage.filter((v) => lv.includes(v.level)).reduce((s, v) => s + sumKw(v.kw), 0);
  const vAll = g.voltage.reduce((s, v) => s + sumKw(v.kw), 0) || 1;
  const hvShare = vTot(["extra_high", "extra_high_to_high", "high", "high_to_medium"]) / vAll;
  const storageEhv = g.voltage.find((v) => v.level === "extra_high")?.kw.storage ?? 0;
  const storageAll = g.voltage.reduce((s, v) => s + v.kw.storage, 0) || 1;

  // ----- chapter 2 -----
  const cong = g.context.congestion;
  const congLast = cong.at(-1);
  const split = g.context.congestion_split_2025.items;
  const months = rd ? rd.monthly.slice(-36) : [];
  const rdRows = months.flatMap((m) => [{ d: new Date(`${m.month}-15T00:00:00`), k: "Renewables turned down", v: m.down_mwh.renewable / 1e6 }, { d: new Date(`${m.month}-15T00:00:00`), k: "Conventional turned down", v: m.down_mwh.conventional / 1e6 }]);
  const l12 = rd?.last_12m;
  const reDown = l12?.down_mwh.renewable ?? 0;
  const allDown = l12 ? l12.down_mwh.renewable + l12.down_mwh.conventional + l12.down_mwh.other : 1;
  const hot = (l12?.renewable_substations ?? []).slice(0, 10);
  const hotTop3 = hot.slice(0, 3).reduce((s, x) => s + x.mwh, 0);

  // ----- chapter 3 -----
  const flowRows = fl ? fl.neighbours.map((n) => ({ n: NAMES[n] ?? n, net: (fl.last_12m[n].import_gwh - fl.last_12m[n].export_gwh) / 1000 })).sort((a, b) => b.net - a.net) : [];
  const netImport = flowRows.reduce((s, x) => s + x.net, 0);
  const hours = fl ? fl.net_import_by_hour_utc_mw.map((v, h) => ({ h, gw: v / 1000 })) : [];
  const peakH = hours.length ? hours.reduce((a, b) => (b.gw > a.gw ? b : a)) : null;
  const lowH = hours.length ? hours.reduce((a, b) => (b.gw < a.gw ? b : a)) : null;

  // ----- chapter 4 -----
  const asYear = Number(version.slice(0, 4)) || new Date().getFullYear();
  const planned = Object.entries(g.consumers.planned_by_year).filter(([y]) => Number(y) >= 2019).map(([y, v]) => ({ y, v }));
  const plannedNext = planned.filter((p) => Number(p.y) >= asYear).reduce((s, p) => s + p.v, 0);
  const consState = Object.entries(g.consumers.by_state).map(([s, [o, p]]) => ({ s, o, p })).sort((a, b) => b.o + b.p - (a.o + a.p));
  const dcStates = (sites?.by_state ?? []).slice().sort((a, b) => b.mw_2026 + b.construction_mw - (a.mw_2026 + a.construction_mw)).slice(0, 10);
  const dcStateRows = dcStates.flatMap((x) => [{ s: x.state, k: "Operating (2026)", v: x.mw_2026 }, { s: x.state, k: "Under construction", v: x.construction_mw }]);
  const hessen = sites?.by_state.find((x) => x.state === "Hessen");
  const nat = (m: string, y: number) => sites?.national.find((x) => x.metric === m && x.year === y)?.value ?? null;
  const cap26 = nat("it_capacity_mw", 2026), cap30 = nat("it_capacity_mw", 2030), cap35 = nat("it_capacity_mw", 2035), goal30 = nat("government_goal_mw", 2030);
  const capRows = [2026, 2030, 2035].map((y) => ({ y: String(y), v: nat("it_capacity_mw", y) ?? 0 }));
  const elec = [2026, 2030, 2035].map((y) => ({ y, lo: nat("electricity_twh_low", y) ?? nat("electricity_twh", y), hi: nat("electricity_twh_high", y) ?? nat("electricity_twh", y) }));
  const announced = (sites?.sites ?? []).filter((x) => x.confidence === "announced" && x.it_mw).sort((a, b) => (b.it_mw ?? 0) - (a.it_mw ?? 0));
  const annMw = announced.reduce((s, x) => s + (x.it_mw ?? 0), 0);

  // ----- chapter 5 -----
  const top = (siting?.districts ?? []).slice().sort((a, b) => b.score - a.score).slice(0, 12);
  const needs = econ?.needs_per_mw ?? [];
  const ann = econ?.capex.announced ?? [];
  const bess = (strat?.public_deals.deals ?? []).filter((x) => x.technology === "bess");
  const regs = g.context.regulation;

  const has: Record<string, boolean> = { redispatch: months.length > 6, hotspots: hot.length > 0, flows: flowRows.length > 0, hours: hours.length === 24, dcstates: dcStates.length > 0, dcforecast: cap26 != null, siting: top.length > 0, dccost: needs.length > 0, permits: (econ?.permits.length ?? 0) > 0, storage: bess.length > 0, rules: regs.length > 0, costs: cong.length > 0 };
  const { shown, chaps, dn, N, chapterFor } = numbering(CHAPTERS, has, [1, 2, 3, 4, 5]);
  const exec = [
    { h: `${areaTot[0].a} hosts ${pct(areaTot[0].kw / allKw)} of large renewables`, t: `${gw(allKw)} of large wind, solar and storage across four control areas; ${g.operators.operators_for_half} grid operators connect half of it.`, ex: N("areas") },
    { h: `${pct(hvShare)} connects at high voltage or above`, t: `Wind mostly at 110 kV, solar mostly at medium voltage; ${pct(storageEhv / storageAll)} of large storage sits at extra-high voltage.`, ex: N("voltage") },
    ...(congLast ? [{ h: `Congestion cost about €${(congLast.cost_meur / 1000).toFixed(1)}bn in ${congLast.year}`, t: `${congLast.volume_twh ? `${congLast.volume_twh} TWh of measures; ` : ""}${congLast.re_compensation_meur ? `€${int(congLast.re_compensation_meur)}m paid for curtailed renewables.` : ""}`, ex: N("costs") }] : []),
    ...(l12 ? [{ h: `${twh(reDown)} of renewables turned down in 12 months`, t: `${pct(reDown / allDown)} of all downward redispatch; the top three substations take ${pct(hotTop3 / (reDown || 1))}.`, ex: N("hotspots") || N("redispatch") }] : []),
    ...(fl ? [{ h: `Net importer: ${netImport >= 0 ? "+" : "−"}${Math.abs(netImport).toFixed(1)} TWh in 12 months`, t: `Most from ${flowRows[0]?.n}; most exported to ${flowRows.at(-1)?.n}. Imports peak at ${peakH?.h}:00 UTC; at ${lowH?.h}:00 UTC (solar noon) Germany exports.`, ex: N("flows") }] : []),
    { h: `${int(g.consumers.planned)} large consumers planned`, t: `Next to ${int(g.consumers.operating)} operating at high voltage; ${int(plannedNext)} want to start from ${asYear}.`, ex: N("consumers") },
    ...(cap26 != null ? [{ h: `Data-centre IT capacity ${int(cap26)} MW, ${int(cap35)} MW by 2035`, t: `Bitkom trend; the government goal is ${int(goal30)} MW by 2030. ${hessen ? `Hessen alone has ${int(hessen.mw_2026)} MW and ${int(hessen.construction_mw)} MW under construction.` : ""}`, ex: N("dcforecast") || N("dcstates") }] : []),
    ...(top.length ? [{ h: `Best screen scores: ${top.slice(0, 3).map((x) => x.name).join(", ")}`, t: "Grid, fibre, water, renewables, waste-heat users and clusters combined; free grid capacity decides in the end.", ex: N("siting") }] : []),
  ].filter((e) => e.ex > 0);

  return (
    <article className="report mx-auto max-w-5xl xl:max-w-none">
      <ReportCover kicker="Grid · data centres · Germany" title="Power meets demand." headline={`${gw(allKw)} of large renewables, ${int(g.consumers.planned)} new big consumers`} scene="grid:full" edition={edition}
        text={`Where wind, solar and storage connect, what congestion costs, how power flows with the neighbours, and where large consumers and data centres can go. ${shown.size} exhibits, each with a finding and what it means.`}
        stats={[["Congestion cost", congLast ? `€${(congLast.cost_meur / 1000).toFixed(1)}bn` : "–"], ["Renewables curtailed", l12 ? twh(reDown) : "–"], ["Data-centre IT", cap26 != null ? `${(cap26 / 1000).toFixed(1)} GW` : "–"]]}
        footer={`Marktstammdatenregister, Netztransparenz, ENTSO-E, Bitkom and sources per exhibit · Data as of ${day(g.as_of)}`} />

      <ReportContents chaps={chaps} dn={dn} N={N} shown={shown} kick={KICK} execCount={exec.length}
        howTo={["Grid figures cover large units (onshore wind, ground-mounted or ≥ 100 kW solar, storage ≥ 100 kW).", "Redispatch and flows are aggregates over the TSOs and borders."]}
        about={<p>Grid connection points of every large unit in the Marktstammdatenregister, redispatch measures of the four TSOs (Netztransparenz), physical cross-border flows (ENTSO-E), data-centre capacity from Bitkom/Borderstep, mapped sites from OpenStreetMap and announced projects. Rebuilt every night by Wattlas.</p>} />

      <ExecSummary title={`${exec.length} things to know about Germany's grid and new demand`} items={exec} asideTitle="Grid in numbers"
        aside={[
          ["Large renewables", gw(allKw), `${pct(g.coverage_share)} with known operator`],
          ["Grid operators", int(g.operators.registered), `${g.operators.with_large_units} with large units`],
          ["Top 10 operators", pct(g.operators.top10_share), "of large capacity"],
          ["Congestion cost", congLast ? `€${int(congLast.cost_meur)}m` : "–", congLast ? String(congLast.year) : ""],
          ["Redispatch measures", l12 ? int(l12.measures) : "–", "last 12 months"],
          ["Large consumers", int(g.consumers.operating), `${int(g.consumers.planned)} planned`],
          ["Data-centre IT", cap26 != null ? `${int(cap26)} MW` : "–", cap30 != null ? `${int(cap30)} MW by 2030` : ""],
        ]} />

      <Exhibit n={N("areas")} chapter={chapterFor("areas")} kicker={KICK.areas} source={SRC_MASTR}
        title={`${areaTot[0].a} hosts ${pct(areaTot[0].kw / allKw)} of large wind, solar and storage; ${areaTot.at(-1)?.a} only ${pct((areaTot.at(-1)?.kw ?? 0) / allKw)}`}
        note={`GW of large units in operation by TSO control area. ${g.scope}.`}
        sowhat={[
          "North and east carry the renewables, south and west the load: the reason for redispatch and the big HVDC lines.",
          "Batteries are moving to where wind and solar meet the grid; storage at the same node can earn from congestion.",
          "Control area decides the TSO rules you deal with (grid connection queue, maturity procedure).",
        ]}>
        <PlotFigure height={0} deps={[areaRows]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 80, ...axis(), x: { label: "GW", grid: true }, y: { label: null, domain: areaTot.map((x) => x.a) }, color: { domain: Object.values(TECH).map((t) => t.label), range: Object.values(TECH).map((t) => t.color), legend: true }, marks: [Plot.barX(areaRows, { y: "a", x: "gw", fill: "t", inset: 1 }), Plot.ruleX([0])] })} />
      </Exhibit>

      <Exhibit n={N("operators")} chapter={chapterFor("operators")} kicker={KICK.operators} source={SRC_MASTR}
        title={`${g.operators.operators_for_half} of ${int(g.operators.registered)} grid operators connect half of all large renewables; the top 10 connect ${pct(g.operators.top10_share)}`}
        note="GW of large units by the network operator named at the grid connection point; the twelve largest."
        sowhat={[
          "A handful of regional DSOs (E.DIS, Avacon, Bayernwerk, Westnetz and others) decide most connection requests outside the TSO level.",
          "Their queue rules and flexible-connection offers (§ 8a EEG) matter more for new projects than national averages.",
        ]}>
        <PlotFigure height={0} deps={[opRows]} render={(width) => Plot.plot({ width, height: 60 + ops.length * 24, marginLeft: 150, ...axis(), x: { label: "GW", grid: true }, y: { label: null, domain: [...new Set(opRows.map((r) => r.o))] }, color: { domain: Object.values(TECH).map((t) => t.label), range: Object.values(TECH).map((t) => t.color), legend: true }, marks: [Plot.barX(opRows, { y: "o", x: "gw", fill: "t", inset: 1 }), Plot.ruleX([0])] })} />
      </Exhibit>

      <Exhibit n={N("voltage")} chapter={chapterFor("voltage")} kicker={KICK.voltage} source={SRC_MASTR}
        title={`${pct(hvShare)} of large capacity connects at high voltage or above; ${pct(storageEhv / storageAll)} of large storage sits at extra-high voltage`}
        note="GW of large units by voltage level of the grid connection."
        sowhat={[
          "Wind connects mostly at 110 kV, solar mostly at medium voltage: solar congestion shows up in distribution grids first.",
          "Grid-scale batteries chase extra-high-voltage nodes, where TSO connection queues are now the bottleneck.",
        ]}>
        <PlotFigure height={0} deps={[voltRows]} render={(width) => Plot.plot({ width, height: 260, marginLeft: 140, ...axis(), x: { label: "GW", grid: true }, y: { label: null, domain: g.voltage.map((v) => VOLT[v.level] ?? v.level) }, color: { domain: Object.values(TECH).map((t) => t.label), range: Object.values(TECH).map((t) => t.color), legend: true }, marks: [Plot.barX(voltRows, { y: "v", x: "gw", fill: "t", inset: 1 }), Plot.ruleX([0])] })} />
      </Exhibit>

      <Exhibit n={N("costs")} chapter={chapterFor("costs")} kicker={KICK.costs} source="Bundesnetzagentur figures as reported (zfk, pv magazine, Bundestag hib); compiled by Wattlas"
        title={congLast ? `Managing congestion cost about €${(congLast.cost_meur / 1000).toFixed(1)}bn in ${congLast.year}, down from €${((cong[0]?.cost_meur ?? 0) / 1000).toFixed(1)}bn in ${cong[0]?.year}` : "Congestion cost"}
        note="€m per year (bars); right: 2025 split by measure."
        sowhat={[
          "Costs fell from the 2022 peak with gas prices, not because the grid caught up: volumes stay around 30 TWh.",
          "Grid reserve and conventional redispatch are most of the bill; compensation for curtailed renewables is the part that hits project revenues.",
          "Network charges carry these costs: a reason why location signals for new load and generation are on the agenda.",
        ]}>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr] [&>*]:min-w-0">
          <PlotFigure height={0} deps={[cong]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 48, ...axis(), x: { type: "band", label: null }, y: { label: "€m", grid: true }, marks: [Plot.barY(cong, { x: (c: { year: number }) => String(c.year), y: "cost_meur", fill: "#0B3D3A", rx: 3 }), Plot.text(cong, { x: (c: { year: number }) => String(c.year), y: "cost_meur", text: (c: { cost_meur: number }) => int(c.cost_meur), dy: -7, fontSize: 10.5 }), Plot.ruleY([0])] })} />
          <PlotFigure height={0} deps={[split]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 150, ...axis(), x: { label: "€m (2025)", grid: true }, y: { label: null, domain: split.map((s) => s.label), tickFormat: (s: string) => (s.length > 26 ? `${s.slice(0, 25)}…` : s) }, marks: [Plot.barX(split, { y: "label", x: "meur", fill: (s: { label: string }) => (s.label.startsWith("Compensation") ? "#0E9F6E" : "#94a3b8"), rx: 3 }), Plot.ruleX([0])] })} />
        </div>
      </Exhibit>

      {rd && (
        <Exhibit n={N("redispatch")} chapter={chapterFor("redispatch")} kicker={KICK.redispatch} source={SRC_RD}
          title={`Renewables now make up ${pct(reDown / allDown)} of the energy turned down for the grid: ${twh(reDown)} in the last 12 months`}
          note={`TWh per month turned down by the TSOs, ${monthYear(months[0]?.month ?? rd.first)} to ${monthYear(rd.last)}. Since Redispatch 2.0 (Oct 2021) renewables are part of TSO redispatch; DSO measures are not included.`}
          sowhat={[
            "Curtailment is concentrated in the north-west, where wind meets the HVDC bottleneck: site choice drives lost revenue.",
            "Compensated curtailment protects revenue today; the planned 'Redispatchvorbehalt' would let grid operators curtail new plants without pay.",
            "Co-located storage or electrolysers at congested nodes turn curtailment into a business case.",
          ]}>
          <PlotFigure height={0} deps={[rdRows]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "TWh per month", grid: true }, color: { domain: ["Renewables turned down", "Conventional turned down"], range: ["#0E9F6E", "#94a3b8"], legend: true }, marks: [Plot.areaY(rdRows, { x: "d", y: "v", fill: "k", fillOpacity: 0.85, curve: "step" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {l12 && hot.length > 0 && (
        <Exhibit n={N("hotspots")} chapter={chapterFor("hotspots")} kicker={KICK.hotspots} source={SRC_RD}
          title={`Three substations take ${pct(hotTop3 / (reDown || 1))} of renewable curtailment: ${hot.slice(0, 3).map((x) => x.asset.replace(/^UW /, "")).join(", ")}`}
          note="GWh of renewables turned down per substation (TSO measures), last 12 months; the ten largest."
          sowhat={[
            "These nodes sit where offshore and onshore wind enter the grid and the north–south lines are full.",
            "Before buying or building near a hotspot, price in curtailment and the risk of losing compensation.",
            "Hotspots are where batteries and flexible demand (electrolysers, data centres with flexible load) find cheap power.",
          ]}>
          <PlotFigure height={0} deps={[hot]} render={(width) => Plot.plot({ width, height: 50 + hot.length * 24, marginLeft: 160, marginRight: 80, ...axis(), x: { label: "GWh", grid: true }, y: { label: null, domain: hot.map((h) => h.asset) }, marks: [Plot.barX(hot, { y: "asset", x: (h: { mwh: number }) => h.mwh / 1000, fill: "#0E9F6E", rx: 3 }), Plot.text(hot, { y: "asset", x: (h: { mwh: number }) => h.mwh / 1000, text: (h: { tso: string }) => h.tso, dx: 5, textAnchor: "start", fontSize: 10, fill: "currentColor" }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {fl && (
        <Exhibit n={N("flows")} chapter={chapterFor("flows")} kicker={KICK.flows} source="ENTSO-E Transparency Platform (physical flows); analysis Wattlas"
          title={`Germany imported ${netImport >= 0 ? "more than it exported" : "less than it exported"}: net ${Math.abs(netImport).toFixed(1)} TWh in 12 months, most from ${flowRows[0]?.n}, most exported to ${flowRows.at(-1)?.n}`}
          note="Net physical import (+) or export (−) per neighbour, TWh, last 12 months."
          sowhat={[
            "France, Norway and Denmark supply cheap low-carbon power when German wind and sun are weak; Poland, Austria and Czechia take German surplus.",
            "Imports cap German peak prices: a lower ceiling for merchant revenue and for battery spreads.",
          ]}>
          <PlotFigure height={0} deps={[flowRows]} render={(width) => Plot.plot({ width, height: 50 + flowRows.length * 22, marginLeft: 100, ...axis(), x: { label: "← net export · TWh · net import →", grid: true }, y: { label: null, domain: flowRows.map((r) => r.n) }, marks: [Plot.barX(flowRows, { y: "n", x: "net", fill: (r: { net: number }) => (r.net >= 0 ? "#2563eb" : "#f59e0b"), rx: 3 }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {fl && hours.length === 24 && (
        <Exhibit n={N("hours")} chapter={chapterFor("hours")} kicker={KICK.hours} source="ENTSO-E Transparency Platform (physical flows); analysis Wattlas"
          title={`Germany imports in the evening and at night (up to ${peakH?.gw.toFixed(1)} GW at ${peakH?.h}:00 UTC) and exports up to ${Math.abs(lowH?.gw ?? 0).toFixed(1)} GW at midday, when its solar peaks`}
          note="Average net import per hour of the day (UTC), GW, over the whole period."
          sowhat={[
            "Germany exports its solar peak and imports at night: the shape storage and flexible load can arbitrage.",
            "Evening and night imports are a structural gap that batteries and new wind fill first.",
          ]}>
          <PlotFigure height={0} deps={[hours]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 40, ...axis(), x: { label: "hour (UTC)", type: "band", tickFormat: (h: number) => (h % 3 === 0 ? String(h) : "") }, y: { label: "GW", grid: true }, marks: [Plot.barY(hours, { x: "h", y: "gw", fill: (r: { gw: number }) => (r.gw >= 0 ? "#2563eb" : "#f59e0b"), rx: 2 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      <Exhibit n={N("consumers")} chapter={chapterFor("consumers")} kicker={KICK.consumers} source="Marktstammdatenregister (consumption units at high and extra-high voltage); analysis Wattlas"
        title={`${int(g.consumers.planned)} large consumers are registered as planned, next to ${int(g.consumers.operating)} in operation; ${consState[0]?.s} leads`}
        note="Planned large consumers (industry, electrolysers, batteries charging from the grid, rail, some data centres) by planned start year. Registration is voluntary before start, so this is a lower bound."
        sowhat={[
          "New load competes with generation and storage for the same scarce connection capacity at high voltage.",
          "Where planned load clusters near renewables, direct supply (PPA, co-location) and less curtailment become possible.",
        ]}>
        <PlotFigure height={0} deps={[planned]} render={(width) => Plot.plot({ width, height: 210, marginLeft: 40, ...axis(), x: { type: "band", label: "planned start year" }, y: { label: "consumers", grid: true }, marks: [Plot.barY(planned, { x: "y", y: "v", fill: (p: { y: string }) => (Number(p.y) >= asYear ? "#0E9F6E" : "#94a3b8"), rx: 3 }), Plot.ruleY([0])] })} />
      </Exhibit>

      {sites && dcStates.length > 0 && (
        <Exhibit n={N("dcstates")} chapter={chapterFor("dcstates")} kicker={KICK.dcstates} source="Bitkom / Borderstep, Rechenzentren in Deutschland 2026; analysis Wattlas"
          title={hessen ? `Hessen (Frankfurt) has ${int(hessen.mw_2026)} MW of IT capacity and ${int(hessen.construction_mw)} MW under construction: more than all other states combined` : "Data-centre capacity by state"}
          note="MW of IT connection capacity in operation (2026) and under construction, by state; the ten largest."
          sowhat={[
            "Frankfurt's grid is the binding constraint: large connections there can take up to 13 years.",
            "New campuses move to Brandenburg, North Rhine-Westphalia's mining area, Saxony and the north, where grid and renewables are available.",
            `${int(annMw)} MW of large announced projects are tracked by name; ${announced.slice(0, 2).map((x) => `${x.name} (${int(x.it_mw)} MW)`).join(", ")} lead.`,
          ]}>
          <PlotFigure height={0} deps={[dcStateRows]} render={(width) => Plot.plot({ width, height: 60 + dcStates.length * 24, marginLeft: 150, ...axis(), x: { label: "MW IT", grid: true }, y: { label: null, domain: dcStates.map((x) => x.state) }, color: { domain: ["Operating (2026)", "Under construction"], range: ["#0B3D3A", "#A3E635"], legend: true }, marks: [Plot.barX(dcStateRows, { y: "s", x: "v", fill: "k", inset: 1 }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {cap26 != null && (
        <Exhibit n={N("dcforecast")} chapter={chapterFor("dcforecast")} kicker={KICK.dcforecast} source="Bitkom / Borderstep 2026 (trend forecast), Netzentwicklungsplan; compiled by Wattlas"
          title={`IT capacity is set to grow from ${int(cap26)} MW to ${int(cap35)} MW by 2035; electricity demand from ${elec[0].lo} TWh to ${elec[2].lo}–${elec[2].hi} TWh`}
          note={`MW of IT capacity (bars, Bitkom trend); dashed: federal goal of ${int(goal30)} MW by 2030. Electricity demand as forecast ranges.`}
          sowhat={[
            `${elec[2].lo}–${elec[2].hi} TWh by 2035 is 10–15% of today's German consumption: data centres become a major offtaker for PPAs.`,
            "AI and HPC raise the share of constant, high load: baseload-shaped PPAs (wind + solar + storage) gain value.",
            "The trend misses the 2030 goal; grid connection, not demand, is the limit.",
          ]}>
          <div className="grid gap-4 sm:grid-cols-[1.2fr_1fr] [&>*]:min-w-0">
            <PlotFigure height={0} deps={[capRows]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 48, ...axis(), x: { type: "band", label: null }, y: { label: "MW IT", grid: true }, marks: [Plot.barY(capRows, { x: "y", y: "v", fill: "#0B3D3A", rx: 3 }), Plot.text(capRows, { x: "y", y: "v", text: (r: { v: number }) => int(r.v), dy: -7, fontSize: 10.5 }), ...(goal30 ? [Plot.ruleY([goal30], { stroke: "#0E9F6E", strokeDasharray: "4 3" }), Plot.text([0], { x: () => "2026", y: () => goal30, text: () => "2030 goal", dy: -7, textAnchor: "start", fill: "#0E9F6E", fontSize: 10.5 })] : []), Plot.ruleY([0])] })} />
            <MiniTable head={["Year", "Electricity, TWh"]} right={[1]} rows={elec.map((e) => [String(e.y), e.lo === e.hi ? String(e.lo) : `${e.lo}–${e.hi}`])} />
          </div>
        </Exhibit>
      )}

      {siting && top.length > 0 && (
        <Exhibit n={N("siting")} chapter={chapterFor("siting")} kicker={KICK.siting} source="Wattlas screening from OpenStreetMap (ODbL), PeeringDB, Marktstammdatenregister, Destatis; method below"
          title={`A first screen favours ${top.slice(0, 3).map((x) => x.name).join(", ")}: extra-high-voltage grid, fibre and water close together`}
          note={`Districts with the highest score (0–100). Weights: ${Object.entries(siting.weights).map(([k, v]) => `${siting.labels[k]?.split(" ")[0] ?? k} ${v}%`).join(", ")}. Adjustable on the data-centres page.`}
          sowhat={[
            "A screen, not a site study: free grid capacity, land, water permits and fibre routes decide in the end.",
            "High scores outside Frankfurt point to where campuses can avoid the Rhine-Main connection queue.",
            "Districts with many wind and solar parks offer local PPAs and waste heat users nearby.",
          ]}>
          <MiniTable head={["District", "Score", "EHV substation", "Internet exchange", "River"]} right={[1, 2, 4]}
            rows={top.map((x) => [x.name, int(x.score), `${x.substation_km.toFixed(0)} km`, `${x.ixp} (${x.ixp_km.toFixed(0)} km)`, `${x.river_km.toFixed(0)} km`])} />
        </Exhibit>
      )}

      {econ && needs.length > 0 && (
        <Exhibit n={N("dccost")} chapter={chapterFor("dccost")} kicker={KICK.dccost} source="Energy Efficiency Act, NEP, Bitkom, Arcadis, KPMG, project announcements; compiled by Wattlas"
          title={`Each MW of IT needs about ${needs.find((x) => x.item === "grid_mw")?.mid ?? "1.25"} MW of grid and ${int(needs.find((x) => x.item === "energy_mwh")?.mid)} MWh a year; announced projects invest €${Math.min(...ann.map((a) => a.eur_m_per_mw)).toFixed(0)}–${Math.max(...ann.map((a) => a.eur_m_per_mw)).toFixed(0)}m per MW`}
          note={`Typical needs per MW of IT capacity (low – mid – high), and announced German investments per MW including IT. Electricity alone costs about €${econ.opex.electricity_eur_m_per_mw[0]}–${econ.opex.electricity_eur_m_per_mw[1]}m per MW a year.`}
          sowhat={[
            "Electricity is usually the largest running cost: a long-term PPA is as important as the site.",
            "Announced €/MW figures differ by a factor of four because some include servers and AI hardware.",
          ]}>
          <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            <MiniTable head={["Per MW IT", "Low", "Mid", "High"]} right={[1, 2, 3]} rows={needs.map((n) => [`${n.label} (${n.unit})`, n.low.toLocaleString("en-GB"), n.mid.toLocaleString("en-GB"), n.high.toLocaleString("en-GB")])} />
            <MiniTable head={["Project", "MW", "€bn", "€m/MW"]} right={[1, 2, 3]} rows={ann.map((a) => [a.project, int(a.mw), a.eur_bn.toLocaleString("en-GB"), a.eur_m_per_mw.toFixed(1)])} />
          </div>
        </Exhibit>
      )}

      {econ && econ.permits.length > 0 && (
        <Exhibit n={N("permits")} chapter={chapterFor("permits")} kicker={KICK.permits} source="BauGB, BImSchG, WHG, EnWG, EnEfG; Bitkom; compiled by Wattlas"
          title="A large data centre needs a land-use plan, building and emissions permits, often a water permit and a grid connection: the land-use plan takes longest"
          note="Main steps, law, authority and typical duration."
          sowhat={[
            "The land-use plan (12–24 months) and the grid connection usually set the timeline, not the building permit.",
            "Sites with an existing industrial plan and grid connection (former power stations, mining areas) save years.",
          ]}>
          <MiniTable head={["Step", "Law", "Who decides", "Months"]} rows={econ.permits.map((p) => [p.step, p.law, p.authority, p.months])} />
        </Exhibit>
      )}

      {bess.length > 0 && (
        <Exhibit n={N("storage")} chapter={chapterFor("storage")} kicker={KICK.storage} source="Company releases as linked; compiled by Wattlas"
          title={`Battery storage is starting to trade: ${bess.length} announced German storage deals, mostly ready-to-build rights`}
          note="Announced German battery deals; full list and prices in the transactions report."
          sowhat={[
            "Investors buy grid positions as much as batteries: a confirmed connection is the scarce asset.",
            "Ready-to-build battery rights traded at about €0.05–0.16m per MW (transactions report).",
          ]}>
          <DealsTable deals={bess} />
        </Exhibit>
      )}

      {regs.length > 0 && (
        <Exhibit n={N("rules")} chapter={chapterFor("rules")} kicker={KICK.rules} source="Federal law gazette, BNetzA, Bundestag; compiled by Wattlas"
          title="From first come, first served to capped connections and curtailment without pay: the rules for connecting are changing"
          note="Rules on grid connection, curtailment and redispatch that shape where wind, solar, batteries and data centres connect."
          sowhat={[
            "Flexible connection agreements trade guaranteed capacity for faster connection: often the only way into a full grid.",
            "The planned 'Redispatchvorbehalt' would shift curtailment risk to new projects in congested areas.",
            "Data centres now carry a waste-heat duty: sites near heat networks gain.",
          ]}>
          <MiniTable head={["Since", "Rule", "Status", "What changes"]} rows={regs.map((r) => [r.date, r.name, r.status === "in_force" ? "in force" : "in parliament", r.what])} />
        </Exhibit>
      )}

      <Implications title="What this means for developers, IPPs, investors and data-centre builders" items={[
        ["Grid first", "secure a connection (or a flexible one) before land: queues, not permits, now set the timeline."],
        ["Location", "curtailment concentrates at a few northern substations; price lost revenue and the risk of unpaid curtailment into bids and deals."],
        ["Storage", "co-locate batteries at congested nodes and on solar parks: midday exports and night imports are the spread."],
        ["New demand", `${int(g.consumers.planned)} planned large consumers and fast-growing data centres are PPA offtakers; baseload-shaped supply wins.`],
        ["Data centres", "look beyond Frankfurt: districts with EHV substations, fibre, water and renewables nearby score high."],
        ["Policy", "watch the grid package: connection caps and curtailment without pay change project value in congested regions."],
      ]} />

      <Appendix title="Method and sources" notes={[
        `Grid: large units only (${g.scope}); operator and voltage from the unit's grid connection point in the Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0.`,
        "Redispatch: TSO measures from Netztransparenz.de, used as aggregates only; DSO measures and compensation payments per plant are not included.",
        "Flows: physical cross-border flows from the ENTSO-E Transparency Platform; net import = import − export.",
        "Congestion cost: Bundesnetzagentur annual figures as reported in the press; 2025 split from a Bundestag answer.",
        `Data centres: Bitkom / Borderstep 2026 (state capacity and forecasts), announced projects as linked on the data-centres page, ${sites?.totals.osm_sites ?? "–"} sites mapped in OpenStreetMap (ODbL, © OpenStreetMap contributors).`,
        siting?.method ?? "Siting screen: percentiles per district, weighted.",
        "Data processed by Wattlas. Live pages: /grid and /datacentres.",
      ]} />
      <BackPage />
    </article>
  );
}
