"use client";

// Repowering targets (contract v1.18, outlook/targets.json): old onshore wind
// parks per owner company and district, with signals an IPP uses to screen for
// repowering and acquisition targets. Filterable, sortable, downloadable.
import { useEffect, useMemo, useState } from "react";

import { Loading, Section, Segmented, Stat } from "@/components/monitor/ui";
import { mw } from "@/lib/monitor";

type OwnerType = "group" | "citizen" | "municipal" | "other";
interface Row {
  owner: string;
  group: string | null;
  owner_type: OwnerType;
  single_site: boolean;
  small_office: boolean;
  status: "past" | "next";
  turbines: number;
  mw: number;
  year_first: number;
  year_last: number;
  eeg_end: number;
  model: string | null;
  hub_m: number | null;
  rotor_m: number | null;
  wind_ms: number | null;
  planned_mw_nearby: number;
  potential_mw: number | null;
  park: string | null;
  state: string;
  district: string;
  lat: number | null;
  lon: number | null;
}
interface TargetsFile {
  as_of: string;
  assumptions: { eeg_years: number; next_wave_years: number; owner_min_kw: number; planned_km: number; small_office_max: number; replacement_ratio: number; new_turbine_mw: number };
  totals: { past: { units: number; mw: number }; next: { units: number; mw: number }; listed: { holdings: number; mw: number }; not_listed: { units: number; mw: number } };
  by_owner_type: Record<OwnerType, { holdings: number; mw: number; past_mw: number; no_plan_mw: number }>;
  screen: { rule: string; holdings: number; mw: number; single_site_mw: number; potential_mw: number; by_state_mw: Record<string, number> };
  fields: (keyof Row)[];
  rows: unknown[][];
}

type Age = "past" | "next" | "all";
type Owners = "independent" | "all" | "group";
type Plan = "none" | "any" | "planned";
type SortKey = "mw" | "year_first" | "wind_ms" | "planned_mw_nearby" | "potential_mw" | "turbines";

const TYPE_LABEL: Record<OwnerType, string> = { group: "Known group", citizen: "Citizen", municipal: "Municipal", other: "Company" };
const OLD = "#1e3a8a";
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const PAGE = 25;

function csvCell(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(rows: Row[], fields: (keyof Row)[], asOf: string) {
  const lines = [
    `# Source: Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0 (https://www.govdata.de/dl-de/by-2-0). Data as of ${asOf}, processed by Wattlas (repowering targets; screening signals, not a valuation).`,
    fields.join(","),
    ...rows.map((r) => fields.map((f) => csvCell(r[f])).join(",")),
  ];
  const blob = new Blob([lines.join("\n") + "\n"], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `wattlas-repowering-targets-${asOf}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function RepoweringTargets({ version }: { version: string }) {
  const [d, setD] = useState<TargetsFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [age, setAge] = useState<Age>("past");
  const [owners, setOwners] = useState<Owners>("independent");
  const [plan, setPlan] = useState<Plan>("none");
  const [singleOnly, setSingleOnly] = useState(false);
  const [state, setState] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("mw");
  const [shown, setShown] = useState(PAGE);
  useEffect(() => {
    fetch(`/data/outlook/targets.json?v=${version}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setD)
      .catch(() => setFailed(true));
  }, [version]);
  const rows = useMemo<Row[]>(
    () => (d ? d.rows.map((r) => Object.fromEntries(d.fields.map((f, i) => [f, r[i]])) as unknown as Row) : []),
    [d],
  );
  const states = useMemo(() => [...new Set(rows.map((r) => r.state))].sort(), [rows]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => age === "all" || r.status === age)
      .filter((r) => owners === "all" || (owners === "group" ? r.owner_type === "group" : r.owner_type !== "group"))
      .filter((r) => plan === "any" || (plan === "none" ? r.planned_mw_nearby === 0 : r.planned_mw_nearby > 0))
      .filter((r) => !singleOnly || r.single_site)
      .filter((r) => !state || r.state === state)
      .filter((r) => !needle || `${r.owner} ${r.park ?? ""} ${r.district} ${r.group ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => (sort === "year_first" ? a.year_first - b.year_first : ((b[sort] as number | null) ?? -1) - ((a[sort] as number | null) ?? -1)));
  }, [rows, age, owners, plan, singleOnly, state, q, sort]);

  if (failed) return null;
  if (!d) return <Loading height={500} />;
  const asOf = day(d.as_of);
  const s = d.screen;
  const a = d.assumptions;
  const sumMw = filtered.reduce((x, r) => x + r.mw, 0);
  const sumPot = filtered.reduce((x, r) => x + (r.potential_mw ?? 0), 0);
  const topStates = Object.entries(s.by_state_mw).slice(0, 8);
  const maxState = Math.max(...topStates.map(([, v]) => v), 1);
  const th = (k: SortKey, label: string) => (
    <th scope="col" className="px-2 py-2 text-right font-semibold">
      <button type="button" onClick={() => { setSort(k); setShown(PAGE); }} className={`whitespace-nowrap ${sort === k ? "text-ink" : "text-ink-muted hover:text-ink"}`} aria-pressed={sort === k}>
        {label}{sort === k ? " ↓" : ""}
      </button>
    </th>
  );
  const reset = () => setShown(PAGE);

  return (
    <Section
      id="targets"
      eyebrow="Repowering targets"
      title={`${mw(s.mw)} of wind parks past EEG support sit with owners outside the big groups and nothing new is planned next to them; ${mw(s.single_site_mw)} of it with single-park companies`}
      subtitle="A screening list for repowering and acquisitions: every company that runs old onshore turbines, per district, with the signals a buyer looks at first: who owns it, how old it is, how windy the site is, and whether someone already plans new turbines there."
      asOf={asOf}
      source={<>Source: Marktstammdatenregister, DWD wind atlas (100 m), as of {asOf}. Data processed by Wattlas.</>}
      takeaways={[
        `${s.holdings.toLocaleString("en-GB")} holdings pass the screen (${s.rule}). Replacing them at one new turbine per two old ones would give about ${mw(s.potential_mw)} on the same sites.`,
        `Most screened capacity is in ${topStates.slice(0, 3).map(([k]) => k).join(", ")}.`,
        `Known groups hold ${mw(d.by_owner_type.group.past_mw)} past EEG support; they usually repower themselves. Independent companies hold ${mw(d.by_owner_type.other.past_mw + d.by_owner_type.citizen.past_mw + d.by_owner_type.municipal.past_mw)}.`,
      ]}
      caveats={[
        "Screening signals, not a valuation. Whether a site can be repowered depends on the new permit (distance rules, birds, height limits) and the land lease.",
        `Only companies with turbines of ${a.owner_min_kw / 1000} MW or more are listed (privacy rule); ${d.totals.not_listed.units.toLocaleString("en-GB")} older turbines (${mw(d.totals.not_listed.mw)}) of private owners or below 1 MW count only in the totals.`,
        `"Single park" means the company runs turbines in this district only; "own office" means at most ${a.small_office_max} companies share its address. "Planned nearby" counts planned onshore turbines of any owner within ${a.planned_km} km.`,
        `EEG support ends ${a.eeg_years} years after the commissioning year. Potential: one new turbine per ${1 / a.replacement_ratio} old ones at ${a.new_turbine_mw} MW (illustration).`,
      ]}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Screened holdings" value={s.holdings.toLocaleString("en-GB")} sub="past EEG, independent, nothing planned" swatch={OLD} />
        <Stat label="Their capacity" value={mw(s.mw)} sub={`${mw(s.single_site_mw)} single-park`} />
        <Stat label="Repowering potential" value={mw(s.potential_mw)} sub="illustration" />
        <Stat label="All listed holdings" value={d.totals.listed.holdings.toLocaleString("en-GB")} sub={`${mw(d.totals.listed.mw)} aged ${a.next_wave_years}+ years`} />
      </div>

      <div className="mt-8">
        <p className="mb-3 text-sm font-semibold">Screened capacity by state</p>
        <ol className="space-y-1.5">
          {topStates.map(([k, v]) => (
            <li key={k} className="grid grid-cols-[9.5rem_1fr] items-center gap-2 text-sm sm:grid-cols-[12rem_1fr]">
              <span className="truncate">{k}</span>
              <span className="flex items-center gap-2"><span className="h-2.5 rounded-full" style={{ width: `${(v / maxState) * 65}%`, background: OLD }} /><span className="figures shrink-0 text-xs text-ink-muted">{mw(v)}</span></span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-8 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Segmented<Age> label="Age" value={age} onChange={(v) => { setAge(v); reset(); }} options={[{ value: "past", label: `Past EEG (${a.eeg_years}+ y)` }, { value: "next", label: `${a.next_wave_years}–${a.eeg_years} years` }, { value: "all", label: "All" }]} />
          <Segmented<Owners> label="Owners" value={owners} onChange={(v) => { setOwners(v); reset(); }} options={[{ value: "independent", label: "Independent" }, { value: "group", label: "Known groups" }, { value: "all", label: "All owners" }]} />
          <Segmented<Plan> label="New turbines planned nearby" value={plan} onChange={(v) => { setPlan(v); reset(); }} options={[{ value: "none", label: "Nothing planned" }, { value: "planned", label: "Planned nearby" }, { value: "any", label: "Either" }]} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="inline-flex items-center gap-2 rounded-full border border-rule bg-surface px-3.5 py-1.5">
            <input type="checkbox" checked={singleOnly} onChange={(e) => { setSingleOnly(e.target.checked); reset(); }} />
            Single-park companies only
          </label>
          <select aria-label="State" value={state} onChange={(e) => { setState(e.target.value); reset(); }} className="rounded-full border border-rule bg-surface px-3.5 py-1.5">
            <option value="">All states</option>
            {states.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input type="search" aria-label="Search owner, park or district" placeholder="Search owner, park, district" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} className="min-w-0 flex-1 rounded-full border border-rule bg-surface px-3.5 py-1.5 sm:max-w-xs" />
          <button type="button" onClick={() => downloadCsv(filtered, d.fields, d.as_of)} className="rounded-full bg-ink px-4 py-1.5 font-semibold text-paper">
            Download CSV ({filtered.length.toLocaleString("en-GB")})
          </button>
        </div>
        <p className="figures text-sm text-ink-muted">
          {filtered.length.toLocaleString("en-GB")} holdings · {mw(sumMw)} today · about {mw(sumPot)} after repowering
        </p>
      </div>

      <div className="mt-3 overflow-x-auto rounded-[20px] border border-rule bg-paper">
        <table className="figures w-full min-w-[860px] text-sm">
          <thead className="border-b border-rule text-xs">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-semibold text-ink-muted">Owner</th>
              <th scope="col" className="px-2 py-2 text-left font-semibold text-ink-muted">Park · district</th>
              {th("turbines", "Turbines")}
              {th("mw", "MW")}
              {th("year_first", "Since")}
              <th scope="col" className="px-2 py-2 text-left font-semibold text-ink-muted">Model</th>
              {th("wind_ms", "Wind m/s")}
              {th("planned_mw_nearby", "Planned nearby")}
              {th("potential_mw", "Potential MW")}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, shown).map((r, i) => (
              <tr key={`${r.owner}-${r.district}-${i}`} className="border-b border-rule/60 last:border-0">
                <td className="max-w-[16rem] px-3 py-2 align-top">
                  <span className="block truncate font-semibold" title={r.owner}>{r.owner}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1 text-[11px] text-ink-muted">
                    <span>{r.group ?? TYPE_LABEL[r.owner_type]}</span>
                    {r.single_site && <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-1.5 text-accent">single park</span>}
                    {r.small_office && <span className="rounded-full border border-rule px-1.5">own office</span>}
                  </span>
                </td>
                <td className="max-w-[14rem] px-2 py-2 align-top">
                  <span className="block truncate" title={r.park ?? ""}>{r.park ?? "–"}</span>
                  <span className="block truncate text-[11px] text-ink-muted">{r.district}, {r.state}</span>
                </td>
                <td className="px-2 py-2 text-right align-top">{r.turbines}</td>
                <td className="px-2 py-2 text-right align-top font-semibold">{r.mw.toLocaleString("en-GB", { maximumFractionDigits: 1 })}</td>
                <td className="whitespace-nowrap px-2 py-2 text-right align-top">{r.year_first === r.year_last ? r.year_first : `${r.year_first}–${String(r.year_last).slice(2)}`}</td>
                <td className="max-w-[10rem] truncate px-2 py-2 align-top" title={r.model ?? ""}>{r.model ?? "–"}</td>
                <td className="px-2 py-2 text-right align-top">{r.wind_ms?.toFixed(1) ?? "–"}</td>
                <td className="px-2 py-2 text-right align-top">{r.planned_mw_nearby ? `${r.planned_mw_nearby.toLocaleString("en-GB")} MW` : "–"}</td>
                <td className="px-2 py-2 text-right align-top">{r.potential_mw?.toLocaleString("en-GB", { maximumFractionDigits: 0 }) ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="mt-3 rounded-full border border-rule bg-surface px-4 py-1.5 text-sm font-semibold">
          Show more ({(filtered.length - shown).toLocaleString("en-GB")} left)
        </button>
      )}
    </Section>
  );
}
