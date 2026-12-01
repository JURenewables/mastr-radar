"use client";

// Competitor pipeline tracker (contract v1.19, auctions/pipeline.json):
// onshore wind and solar ≥ 1 MW by register stage per company group, and the
// new permits of the last 90 days. Filterable, downloadable.
import * as Plot from "@observablehq/plot";
import { useEffect, useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { Loading, Section, Segmented, Stat } from "@/components/monitor/ui";
import { mw } from "@/lib/monitor";
import { cssVar } from "@/lib/theme";

type Tech = "wind_onshore" | "solar";
type Stage = "early" | "permitted" | "awarded" | "built";
type ByStage = Record<Stage, number>;
interface Group {
  group: string;
  category: string;
  mw: Record<Tech, ByStage>;
  units: Record<Tech, ByStage>;
  planned_year_mw: Record<string, number>;
  recent_permits_mw: number;
  top_states: Record<string, number>;
  how_mw: { award: number; name: number; office: number };
}
interface PipelineFile {
  as_of: string;
  rules: { solar_min_kw: number; recent_days: number; built_months: number; top_groups: number; recent_from: string };
  techs: Tech[];
  stages: Stage[];
  totals: Record<Tech, Record<Stage, { units: number; mw: number; attributed_mw: number }>>;
  by_category: Record<Tech, Record<string, ByStage>>;
  by_state: Record<Tech, Record<string, ByStage>>;
  groups: Group[];
  recent: { fields: string[]; rows: (string | number | null)[][] };
}
interface Recent {
  permit_registered: string;
  technology: Tech;
  group: string | null;
  owner: string;
  park: string | null;
  district: string | null;
  state: string | null;
  units: number;
  mw: number;
  stage: Stage;
  planned_year: number | null;
}

const STAGE_LABEL: Record<Stage, string> = { early: "Registered, no permit", permitted: "Permitted, no award", awarded: "Awarded, not built", built: "Built (last 12 months)" };
const CAT_LABEL: Record<string, string> = { developer: "Developers & IPPs", utility: "Utilities", municipal: "Stadtwerke", citizen: "Citizen & local", unattributed: "Not attributed" };
const TECH_LABEL: Record<Tech, string> = { wind_onshore: "Onshore wind", solar: "Solar ≥ 1 MW" };
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "12px", color: cssVar("--ink-muted") } });
const PAGE = 20;

function stageColors(tech: Tech): Record<Stage, string> {
  const base = cssVar(tech === "solar" ? "--tech-solar" : "--tech-wind-onshore");
  const mix = (p: number) => `color-mix(in srgb, ${base} ${p}%, white)`;
  return { early: mix(22), permitted: mix(48), awarded: base, built: `color-mix(in srgb, ${base} 70%, black)` };
}

function csvCell(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(name: string, header: string[], rows: unknown[][], asOf: string) {
  const lines = [
    `# Source: Marktstammdatenregister and BNetzA award lists, © Bundesnetzagentur, DL-DE-BY-2.0 (https://www.govdata.de/dl-de/by-2-0). Data as of ${asOf}, processed by Wattlas.`,
    header.join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function PipelineTracker({ version }: { version: string }) {
  const [d, setD] = useState<PipelineFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [tech, setTech] = useState<Tech>("wind_onshore");
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    fetch(`/data/auctions/pipeline.json?v=${version}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setD)
      .catch(() => setFailed(true));
  }, [version]);
  const recent = useMemo<Recent[]>(
    () => (d ? d.recent.rows.map((r) => Object.fromEntries(d.recent.fields.map((f, i) => [f, r[i]])) as unknown as Recent) : []),
    [d],
  );
  if (failed) return null;
  if (!d) return <Loading height={500} />;

  const asOf = day(d.as_of);
  const t = d.totals[tech];
  const pipeOf = (g: Group) => g.mw[tech].permitted + g.mw[tech].awarded + g.mw[tech].early;
  const groups = d.groups
    .filter((g) => pipeOf(g) + g.mw[tech].built > 0)
    .sort((a, b) => pipeOf(b) - pipeOf(a));
  const top = groups.slice(0, 15);
  const colors = stageColors(tech);
  const bars = top.flatMap((g) => d.stages.map((s) => ({ group: g.group, stage: STAGE_LABEL[s], mw: g.mw[tech][s] })));
  const recentTech = recent.filter((r) => r.technology === tech);
  const states = [...new Set(recentTech.map((r) => r.state).filter(Boolean) as string[])].sort();
  const needle = q.trim().toLowerCase();
  const feed = recentTech
    .filter((r) => !state || r.state === state)
    .filter((r) => !needle || `${r.owner} ${r.group ?? ""} ${r.park ?? ""} ${r.district ?? ""}`.toLowerCase().includes(needle));
  const recentMw = recentTech.reduce((x, r) => x + r.mw, 0);
  const lead = groups[0];
  const pipeTotal = t.permitted.mw + t.awarded.mw + t.early.mw;
  const pipeAttr = t.permitted.attributed_mw + t.awarded.attributed_mw + t.early.attributed_mw;
  const cats = Object.entries(d.by_category[tech])
    .map(([c, v]) => ({ c, mw: v.early + v.permitted + v.awarded }))
    .sort((a, b) => b.mw - a.mw);
  const years = lead ? Object.keys(lead.planned_year_mw) : [];
  const recentByGroup = Object.entries(
    recentTech.reduce<Record<string, number>>((acc, r) => {
      if (r.group) acc[r.group] = (acc[r.group] ?? 0) + r.mw;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);
  const recentMap = new Map(recentByGroup);

  return (
    <Section
      id="pipeline"
      eyebrow="Competitor pipeline"
      title={lead ? `${lead.group} has the largest ${tech === "solar" ? "solar" : "onshore wind"} pipeline: ${mw(pipeOf(lead))} registered, permitted or awarded; ${mw(t.awarded.mw)} of awarded ${tech === "solar" ? "solar" : "wind"} is still waiting to be built` : "Competitor pipeline"}
      subtitle="Who is building what next. Every planned park in the register, followed from registration to permit, award and commissioning, and assigned to the company group behind it."
      asOf={asOf}
      source={<>Source: Marktstammdatenregister and Bundesnetzagentur award lists, as of {asOf}. Data processed by Wattlas.</>}
      takeaways={[
        `Pipeline: ${mw(t.permitted.mw)} permitted without an award and ${mw(t.awarded.mw)} awarded but not yet built; ${mw(t.built.mw)} went online in the last ${d.rules.built_months} months.`,
        recentByGroup.length ? `Most new permits in the last ${d.rules.recent_days} days: ${recentByGroup.slice(0, 3).map(([g, v]) => `${g} (${mw(v)})`).join(", ")}.` : "",
        cats.length ? `By owner type, ${CAT_LABEL[cats[0].c] ?? cats[0].c} hold the most (${mw(cats[0].mw)}, ${Math.round((cats[0].mw / (pipeTotal || 1)) * 100)}%).` : "",
        `${Math.round((pipeAttr / (pipeTotal || 1)) * 100)}% of the pipeline is tied to a named group; the rest belongs to citizen, municipal or unknown owners.`,
      ]}
      caveats={[
        "Stages from the register: a permit date without an award is \"permitted\"; an award number in MaStR or a turbine on a BNetzA award list is \"awarded\". Planned registrations can be stale or registered late.",
        "Groups: the award's attribution first, then the operator's company name, then its office address (likely). Projects sold after the award stay with the bidder's group.",
        `Solar only for parks of ${d.rules.solar_min_kw / 1000} MW or more. Names only for companies.`,
      ]}
    >
      <Segmented<Tech> label="Technology" value={tech} onChange={(v) => { setTech(v); setShown(PAGE); setState(""); }} options={d.techs.map((x) => ({ value: x, label: TECH_LABEL[x], swatch: cssVar(x === "solar" ? "--tech-solar" : "--tech-wind-onshore") }))} />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Permitted, no award" value={mw(t.permitted.mw)} sub={`${t.permitted.units.toLocaleString("en-GB")} units`} swatch={colors.permitted} />
        <Stat label="Awarded, not built" value={mw(t.awarded.mw)} sub={`${t.awarded.units.toLocaleString("en-GB")} units`} swatch={colors.awarded} />
        <Stat label={`Built, last ${d.rules.built_months} months`} value={mw(t.built.mw)} sub={`${t.built.units.toLocaleString("en-GB")} units`} swatch={colors.built} />
        <Stat label={`New permits, last ${d.rules.recent_days} days`} value={mw(recentMw)} sub={`${recentTech.length} parks (companies)`} />
      </div>

      <div className="mt-8 min-w-0">
        <p className="text-sm font-semibold">The 15 largest pipelines (MW)</p>
        <PlotFigure
          deps={[bars, tech]}
          render={(width) =>
            Plot.plot({
              width, height: 30 * top.length + 60, marginLeft: Math.min(150, width * 0.32), ...axis(),
              x: { label: null, grid: true },
              y: { label: null, domain: top.map((g) => g.group) },
              color: { domain: d.stages.map((s) => STAGE_LABEL[s]), range: d.stages.map((s) => colors[s]), legend: true },
              marks: [Plot.barX(bars, { y: "group", x: "mw", fill: "stage", order: d.stages.map((s) => STAGE_LABEL[s]), tip: true }), Plot.ruleX([0])],
            })
          }
        />
      </div>

      <div className="mt-8 overflow-x-auto rounded-[20px] border border-rule bg-paper">
        <table className="figures w-full min-w-[760px] text-sm">
          <thead className="border-b border-rule text-xs text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold">Group</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Permitted</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Awarded</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">Built 12 m</th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">New permits 90 d</th>
              <th scope="col" className="px-2 py-2 text-left font-semibold">Planned online {years[0]}–{years.at(-1)?.slice(2)}</th>
              <th scope="col" className="px-2 py-2 text-left font-semibold">Main states</th>
            </tr>
          </thead>
          <tbody>
            {groups.slice(0, 25).map((g) => {
              const py = years.map((y) => g.planned_year_mw[y] ?? 0);
              const pmax = Math.max(...py, 1);
              return (
                <tr key={g.group} className="border-b border-rule/60 last:border-0">
                  <td className="px-3 py-2"><span className="font-semibold">{g.group}</span><span className="block text-[11px] text-ink-muted">{CAT_LABEL[g.category] ?? g.category}</span></td>
                  <td className="px-2 py-2 text-right">{mw(g.mw[tech].permitted)}</td>
                  <td className="px-2 py-2 text-right font-semibold">{mw(g.mw[tech].awarded)}</td>
                  <td className="px-2 py-2 text-right">{mw(g.mw[tech].built)}</td>
                  <td className="px-2 py-2 text-right">{recentMap.get(g.group) ? mw(recentMap.get(g.group)!) : "–"}</td>
                  <td className="px-2 py-2">
                    <span className="flex h-6 items-end gap-0.5" aria-label={years.map((y, i) => `${y}: ${Math.round(py[i])} MW`).join(", ")} role="img">
                      {py.map((v, i) => <span key={years[i]} title={`${years[i]}: ${Math.round(v)} MW`} className="w-3 rounded-sm" style={{ height: `${Math.max(2, (v / pmax) * 24)}px`, background: colors.awarded, opacity: v ? 1 : 0.2 }} />)}
                    </span>
                  </td>
                  <td className="max-w-[12rem] truncate px-2 py-2 text-xs text-ink-muted">{Object.keys(g.top_states).join(", ") || "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() =>
          downloadCsv(
            `wattlas-pipeline-${tech}-${d.as_of}.csv`,
            ["group", "category", ...d.stages.map((s) => `${s}_mw`), ...years.map((y) => `planned_${y}_mw`), "top_states"],
            groups.map((g) => [g.group, g.category, ...d.stages.map((s) => g.mw[tech][s]), ...years.map((y) => g.planned_year_mw[y] ?? 0), Object.keys(g.top_states).join("; ")]),
            d.as_of,
          )
        }
        className="mt-3 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-paper"
      >
        Download groups CSV
      </button>

      <div className="mt-10">
        <p className="text-sm font-semibold">New permits in the last {d.rules.recent_days} days ({TECH_LABEL[tech]})</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <select aria-label="State" value={state} onChange={(e) => { setState(e.target.value); setShown(PAGE); }} className="rounded-full border border-rule bg-surface px-3.5 py-1.5">
            <option value="">All states</option>
            {states.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input type="search" aria-label="Search company, park or district" placeholder="Search company, park, district" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} className="min-w-0 flex-1 rounded-full border border-rule bg-surface px-3.5 py-1.5 sm:max-w-xs" />
          <button type="button" onClick={() => downloadCsv(`wattlas-new-permits-${tech}-${d.as_of}.csv`, d.recent.fields, feed.map((r) => d.recent.fields.map((f) => r[f as keyof Recent])), d.as_of)} className="rounded-full bg-ink px-4 py-1.5 font-semibold text-paper">
            Download CSV ({feed.length})
          </button>
        </div>
        <div className="mt-3 overflow-x-auto rounded-[20px] border border-rule bg-paper">
          <table className="figures w-full min-w-[720px] text-sm">
            <thead className="border-b border-rule text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-semibold">Registered</th>
                <th scope="col" className="px-2 py-2 text-left font-semibold">Company · group</th>
                <th scope="col" className="px-2 py-2 text-left font-semibold">Park · district</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">MW</th>
                <th scope="col" className="px-2 py-2 text-left font-semibold">Stage</th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">Online</th>
              </tr>
            </thead>
            <tbody>
              {feed.slice(0, shown).map((r, i) => (
                <tr key={`${r.owner}-${r.park}-${i}`} className="border-b border-rule/60 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2 align-top">{day(r.permit_registered)}</td>
                  <td className="max-w-[15rem] px-2 py-2 align-top"><span className="block truncate font-semibold" title={r.owner}>{r.owner}</span><span className="text-[11px] text-ink-muted">{r.group ?? "no known group"}</span></td>
                  <td className="max-w-[14rem] px-2 py-2 align-top"><span className="block truncate" title={r.park ?? ""}>{r.park ?? "–"}</span><span className="block truncate text-[11px] text-ink-muted">{[r.district, r.state].filter(Boolean).join(", ")}</span></td>
                  <td className="px-2 py-2 text-right align-top font-semibold">{r.mw.toLocaleString("en-GB", { maximumFractionDigits: 1 })}<span className="block text-[11px] font-normal text-ink-muted">{r.units} {tech === "solar" ? (r.units > 1 ? "units" : "unit") : r.units > 1 ? "turbines" : "turbine"}</span></td>
                  <td className="px-2 py-2 align-top text-xs">{r.stage === "awarded" ? "awarded" : "permit"}</td>
                  <td className="px-2 py-2 text-right align-top">{r.planned_year ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {feed.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="mt-3 rounded-full border border-rule bg-surface px-4 py-1.5 text-sm font-semibold">
            Show more ({feed.length - shown} left)
          </button>
        )}
      </div>
    </Section>
  );
}
