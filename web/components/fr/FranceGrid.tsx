"use client";

import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { FrSection } from "@/components/fr/FranceDashboard";
import { Loading } from "@/components/monitor/ui";
import { FR_GEO_SOURCE, type FrData, type FrGrid, frColor, frGridTechColor, gw, useFrJson, useFrance } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const SRC_RTE = "Source: RTE via ODRÉ (Licence Ouverte 2.0); analysis Wattlas.";
const SRC_REG = "Source: national register of production sites (RTE/ODRÉ, Licence Ouverte 2.0); analysis Wattlas.";
const SEASON: Record<string, string> = { printemps: "Spring", ete: "Summer", automne: "Autumn", hiver: "Winter" };

export function FranceGrid({ version }: { version: string }) {
  const g = useFrJson<FrGrid>("grid.json", version);
  const d = useFrance(version);
  if (g === null || d === null) return <Loading height={600} />;
  if (g === false) return <div className="rounded-[24px] border border-rule bg-surface p-6 font-bold">The grid files arrive with the next data run.</div>;
  return (
    <div>
      {d && <Constraints g={g} d={d} />}
      <Regional g={g} />
      <Projects g={g} />
      <Substations g={g} />
    </div>
  );
}

function Constraints({ g, d }: { g: FrGrid; d: FrData }) {
  const c = g.constraints;
  if (!c) return null;
  const pts = c.rows.filter((r) => r.lat != null && r.lon != null);
  const top = c.by_region[0];
  return (
    <FrSection id="constraints" eyebrow="Transmission constraints" title={`RTE expects ${c.count} transmission constraints within 3–5 years${top ? `; ${top.region} has the most (${top.n})` : ""}`} lead="Grid elements (lines and transformers) where RTE's outlook shows residual constraints once planned reinforcements are done, with the substations that drive them. Where new generation will face curtailment or slower connection." source={`${SRC_RTE} ${FR_GEO_SOURCE}`} note="RTE's 3–5-year outlook as of December 2024 (S3REnR context).">
      <div className={pts.length ? "grid gap-6 lg:grid-cols-[1.2fr_1fr]" : ""}>
        {pts.length > 0 && <PlotFigure height={0} deps={[pts.length]} render={(width) => Plot.plot({ width, height: Math.min(520, width * 0.95), style: axis(), projection: { type: "conic-conformal", parallels: [44, 49], rotate: [-3, 0], domain: d.geo }, marks: [Plot.geo(d.geo.features, { fill: "#eef3f1", stroke: "white", strokeWidth: 0.5 }), Plot.dot(pts, { x: "lon", y: "lat", r: 4, fill: "#ef4444", fillOpacity: 0.75, stroke: "white", strokeWidth: 0.5, tip: true, title: (r) => `${r.element} (${r.region})\nmax ${r.max_mw ?? "–"} MW · ${r.occurrence ?? ""} · ${r.duration ?? ""}\n${r.substations.map((s: { name: string; share: number | null }) => `${s.name}${s.share != null ? ` ${s.share}%` : ""}`).join(", ")}` })] })} />}
        <PlotFigure deps={[c.by_region.length]} render={(width) => Plot.plot({ width, height: 26 * c.by_region.length + 40, style: axis(), marginLeft: width < 520 ? 140 : 180, x: { label: "constraints", grid: true }, y: { label: null, domain: c.by_region.map((r) => r.region) }, marks: [Plot.barX(c.by_region, { y: "region", x: "n", fill: "#ef4444", tip: true }), Plot.ruleX([0])] })} />
      </div>
      <ConstraintTable rows={c.rows} />
    </FrSection>
  );
}

function ConstraintTable({ rows }: { rows: NonNullable<FrGrid["constraints"]>["rows"] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => rows.filter((r) => !q || `${r.element} ${r.region} ${r.substations.map((s) => s.name).join(" ")}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (b.max_mw ?? 0) - (a.max_mw ?? 0)), [rows, q]);
  return (
    <>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search line, transformer, region or substation" className="mb-3 mt-5 w-full rounded-full border border-rule bg-paper px-4 py-2 text-sm" />
      <div className="max-h-[420px] overflow-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="sticky top-0 bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Grid element</th><th className="px-3 py-2">Region</th><th className="px-3 py-2 text-right">Max MW</th><th className="px-3 py-2">How often</th><th className="px-3 py-2">Driving substations</th></tr></thead>
          <tbody>{shown.map((r, i) => <tr key={`${r.element}${i}`} className="border-t border-rule"><td className="px-3 py-1.5">{r.element}</td><td className="px-3 py-1.5">{r.region}</td><td className="px-3 py-1.5 text-right">{r.max_mw != null ? Math.round(r.max_mw).toLocaleString("en-GB") : "–"}</td><td className="px-3 py-1.5 text-ink-muted">{[r.occurrence?.replace(/\s*:.*/, ""), r.duration].filter(Boolean).join(" · ") || "–"}</td><td className="px-3 py-1.5 text-ink-muted">{r.substations.map((s) => s.name).join(", ")}</td></tr>)}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-muted">Occurrence and duration as RTE labels them (in French: “Moyenne” about 25–75 times a year; duration per event in hours).</p>
    </>
  );
}

function Regional({ g }: { g: FrGrid }) {
  const r = (g.regional ?? []).filter((x) => x.re_installed_mw != null);
  if (!r.length) return null;
  const rows = r.flatMap((x) => Object.entries(x.not_evacuated_mwh).filter(([, v]) => v != null).map(([s, v]) => ({ region: x.region, season: SEASON[s] ?? s, gwh: (v as number) / 1000 })));
  const tot = (reg: string) => rows.filter((x) => x.region === reg).reduce((a, b) => a + b.gwh, 0);
  const order = [...new Set(rows.map((x) => x.region))].sort((a, b) => tot(b) - tot(a));
  if (!order.length) return null;
  return (
    <FrSection id="curtailment" eyebrow="Energy that cannot be evacuated" title={`${order[0]} stands to lose the most renewable energy to grid limits: about ${Math.round(tot(order[0])).toLocaleString("en-GB")} GWh a year`} lead="RTE's estimate of renewable energy that the grid could not take away once constraints bind, by region and season, with the capacity that would need to be compensated." source={SRC_RTE}>
      <PlotFigure deps={[rows.length]} render={(width) => Plot.plot({ width, height: 26 * order.length + 50, style: axis(), marginLeft: width < 520 ? 140 : 180, x: { label: "GWh not evacuated (average year)", grid: true }, y: { label: null, domain: order }, color: { domain: Object.values(SEASON), range: ["#86efac", "#f59e0b", "#a16207", "#60a5fa"], legend: true }, marks: [Plot.barX(rows, { y: "region", x: "gwh", fill: "season", tip: true }), Plot.ruleX([0])] })} />
    </FrSection>
  );
}

function Projects({ g }: { g: FrGrid }) {
  const p = g.projects;
  if (!p?.rows.length) return null;
  const rows = p.rows.filter((r) => (r.mw ?? 0) > 0);
  const tot = (reg: string) => rows.filter((x) => x.region === reg).reduce((a, b) => a + (b.mw ?? 0), 0);
  const order = [...new Set(rows.map((x) => x.region))].sort((a, b) => tot(b) - tot(a));
  const techs = [...new Set(rows.map((r) => r.technology))];
  const all = rows.reduce((a, b) => a + (b.mw ?? 0), 0);
  return (
    <FrSection id="projects" eyebrow="Projects in development" title={`${gw(all)} of renewable projects are in development${order[0] ? `; ${order[0]} leads with ${gw(tot(order[0]))}` : ""}`} lead={`Projects in the connection process on ${p.as_of_label ?? "the last reporting date"}, by region and technology (transmission and distribution grids together). The French counterpart of a planning pipeline.`} source={SRC_RTE}>
      <PlotFigure deps={[rows.length]} render={(width) => Plot.plot({ width, height: 26 * order.length + 50, style: axis(), marginLeft: width < 520 ? 140 : 180, x: { label: "GW", grid: true, tickFormat: (v: number) => (v / 1000).toLocaleString("en-GB") }, y: { label: null, domain: order }, color: { domain: techs, range: techs.map(frGridTechColor), legend: true }, marks: [Plot.barX(rows, Plot.groupY({ x: "sum" }, { y: "region", x: "mw", fill: "technology", tip: true })), Plot.ruleX([0])] })} />
    </FrSection>
  );
}

function Substations({ g }: { g: FrGrid }) {
  const s = g.substations;
  if (!s?.top.length) return null;
  const top = s.top.slice(0, 20);
  const rows = top.flatMap((x) => [
    { name: x.name, t: "Solar", v: x.solar },
    { name: x.name, t: "Onshore wind", v: x.wind_onshore },
    { name: x.name, t: "Batteries", v: x.storage },
  ]);
  return (
    <FrSection id="substations" eyebrow="Where capacity connects" title={`Substation ${top[0].name}${top[0].department_code ? ` (département ${top[0].department_code})` : ""} carries the most renewable capacity of ${s.count.toLocaleString("en-GB")}: ${gw(top[0].total)}; the top 20 hold ${Math.round(s.share_top20 * 100)}%`} lead="Single sites (not small-site totals) by the grid substation (poste source) they connect to. Substations with much connected capacity are where hosting capacity runs out first." source={SRC_REG} note="Substations are shown by their five-letter grid code as the register gives it. Hosting capacity per substation (Caparéseau) is not published as open data, so this shows what is connected, not what is free.">
      <PlotFigure deps={[top.length]} render={(width) => Plot.plot({ width, height: 24 * top.length + 50, style: axis(), marginLeft: width < 520 ? 120 : 160, x: { label: "MW connected", grid: true }, y: { label: null, domain: top.map((x) => x.name), tickFormat: (n: string) => { const x = top.find((t) => t.name === n); return x?.department_code ? `${n} (${x.department_code})` : n; } }, color: { domain: ["Solar", "Onshore wind", "Batteries"], range: [frColor("solar"), frColor("wind_onshore"), frColor("storage")], legend: true }, marks: [Plot.barX(rows, { y: "name", x: "v", fill: "t", tip: true, title: (r) => `${r.name} · ${r.t}: ${Math.round(r.v)} MW` }), Plot.ruleX([0])] })} />
    </FrSection>
  );
}
