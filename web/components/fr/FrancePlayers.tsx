"use client";

import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { FrSection } from "@/components/fr/FranceDashboard";
import * as T from "@/components/fr/tenderCharts";
import { Loading } from "@/components/monitor/ui";
import { FR_TENDER_SOURCE, type FrPlayers, type FrTendersFile, TENDER_COLOR, TENDER_LABEL, frDate, useFrJson, useFranceTenders } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const SRC_ICPE = "Source: Géorisques, installations classées (ICPE, rubrique 2980 wind farms); owners from the Annuaire des entreprises (legal-entity directors); capacity from the national register (RTE/ODRÉ, Licence Ouverte 2.0); analysis Wattlas.";
const SRC_DEALS = "Source: company, adviser and trade-press releases as linked; compiled and checked by Wattlas.";
const TYPE: Record<string, string> = { developer: "Developers", ipp: "IPPs", utility: "Utilities", municipal: "Municipal / local utilities", financial: "Funds and investors", energy_major: "Energy majors", private: "Private investors", public_market: "Listed shareholders", public: "Public investors" };
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function FrancePlayers({ version }: { version: string }) {
  const p = useFrJson<FrPlayers>("players.json", version);
  const t = useFranceTenders(version);
  if (p === null || t === null) return <Loading height={600} />;
  if (p === false) return <div className="rounded-[24px] border border-rule bg-surface p-6 font-bold">The player files arrive with the next data run.</div>;
  return (
    <div>
      <Operators p={p} />
      <Conversion p={p} />
      {t && <TenderGroups t={t} />}
      <Deals p={p} />
    </div>
  );
}

function Operators({ p }: { p: FrPlayers }) {
  const w = p.wind_farms;
  if (!w) return null;
  const top = w.groups.filter((g) => g.mw_est > 0).slice(0, 15);
  const rows = top.flatMap((g) => [{ group: g.group, what: "Operating (MW, est.)", v: g.mw_est }]);
  const lead = top[0];
  const top5 = top.slice(0, 5).reduce((a, g) => a + g.mw_est, 0);
  const total = w.groups.reduce((a, g) => a + g.mw_est, 0);
  return (
    <FrSection id="operators" eyebrow="Wind operators" title={lead ? `${lead.group} operates the most onshore wind we can attribute: about ${Math.round(lead.mw_est).toLocaleString("en-GB")} MW; the top five hold ${pct(top5 / Math.max(1, total))} of attributed capacity` : "Wind operators"} lead={`${w.count.toLocaleString("en-GB")} wind farms in the permit register (ICPE); ${pct(w.with_group)} linked to a parent group through the company register. Capacity is estimated from the national register by commune.`} source={SRC_ICPE} note="Estimate: where several operating farms share a commune, its capacity is split evenly. Groups are the top legal-entity parent; funds may own through several layers.">
      <PlotFigure deps={[top.length]} render={(width) => Plot.plot({ width, height: 26 * top.length + 40, style: axis(), marginLeft: width < 520 ? 120 : 180, x: { label: "operating MW (estimate)", grid: true }, y: { label: null, domain: top.map((g) => g.group) }, marks: [Plot.barX(rows, { y: "group", x: "v", fill: TENDER_COLOR("wind"), tip: true }), Plot.ruleX([0])] })} />
      <div className="mt-5 overflow-x-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Group</th><th className="px-3 py-2 text-right">Operating farms</th><th className="px-3 py-2 text-right">MW (est.)</th><th className="px-3 py-2 text-right">Under construction</th><th className="px-3 py-2 text-right">Permitting</th><th className="px-3 py-2">Main regions</th></tr></thead>
          <tbody>{w.groups.slice(0, 30).map((g) => <tr key={g.group} className="border-t border-rule"><td className="px-3 py-1.5 font-semibold">{g.group}</td><td className="px-3 py-1.5 text-right">{g.operating}</td><td className="px-3 py-1.5 text-right">{Math.round(g.mw_est).toLocaleString("en-GB")}</td><td className="px-3 py-1.5 text-right">{g.construction}</td><td className="px-3 py-1.5 text-right">{g.permitting}</td><td className="px-3 py-1.5 text-ink-muted">{g.regions.join(", ")}</td></tr>)}</tbody>
        </table>
      </div>
    </FrSection>
  );
}

function Conversion({ p }: { p: FrPlayers }) {
  const c = (p.conversion ?? []).filter((r) => r.bid_share != null);
  if (!c.length) return null;
  const rows = c.map((r) => ({ ...r, label: `${r.parent} (${TENDER_LABEL[r.family]} ${r.period})`, fam: TENDER_LABEL[r.family] }));
  const best = [...rows].sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))[0];
  const max = Math.max(...rows.map((r) => Math.max(r.award_share, r.bid_share!))) * 1.1;
  const fams = [...new Set(c.map((r) => r.family))];
  return (
    <FrSection id="conversion" eyebrow="Competition" title={`Who converts bids into awards: ${best.parent} won ${pct(best.award_share)} of ${TENDER_LABEL[best.family].toLowerCase()} round ${best.period} with ${pct(best.bid_share!)} of the bids`} lead="Parent companies' share of the capacity bid (x) and awarded (y) in rounds where CRE names both. Above the line: more awarded than bid, i.e. sharper prices or better sites. CRE no longer publishes the names of eliminated bids, so this is the closest public measure of a win rate." source={FR_TENDER_SOURCE}>
      <PlotFigure deps={[c.length]} render={(width) => Plot.plot({ width, height: Math.min(420, width * 0.75), style: axis(), x: { label: "share of capacity bid", tickFormat: "%", domain: [0, max], grid: true }, y: { label: "share of capacity awarded", tickFormat: "%", domain: [0, max], grid: true }, color: { domain: fams.map((f) => TENDER_LABEL[f]), range: fams.map(TENDER_COLOR), legend: true }, marks: [Plot.line([[0, 0], [max, max]], { stroke: "currentColor", strokeDasharray: "4,3", strokeOpacity: 0.5 }), Plot.dot(rows, { x: "bid_share", y: "award_share", fill: "fam", r: 5, tip: true, title: (r) => `${r.label}: ${pct(r.bid_share!)} of bids → ${pct(r.award_share)} of awards` }), Plot.text(rows.filter((r) => (r.ratio ?? 0) >= 1.8 || r.award_share >= 0.12), { x: "bid_share", y: "award_share", text: "parent", dx: 6, textAnchor: "start", fontSize: 10 })] })} />
    </FrSection>
  );
}

function TenderGroups({ t }: { t: FrTendersFile }) {
  const fams = ["wind", "solar_ground", "solar_roof", "neutral"] as const;
  const g = T.groups(t, [...fams]);
  if (!g) return null;
  return (
    <FrSection id="tender-groups" eyebrow="Tender winners by group" title={g.title} lead="Awarded capacity since 2021 by group recognisable from the project-company names in CRE's winner lists (all PPE2 tenders)." source={FR_TENDER_SOURCE}>
      <PlotFigure deps={["g"]} render={g.render} />
    </FrSection>
  );
}

function Deals({ p }: { p: FrPlayers }) {
  const [q, setQ] = useState("");
  const ds = useMemo(() => [...(p.deals?.deals ?? [])].reverse(), [p]);
  if (!ds.length) return null;
  const byType = Object.entries(ds.reduce<Record<string, number>>((m, d) => ({ ...m, [d.buyer_type]: (m[d.buyer_type] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const entries = ds.filter((d) => d.flow === "entry").map((d) => d.buyer);
  const exits = ds.filter((d) => d.flow === "exit").map((d) => d.seller ?? "");
  const shown = ds.filter((d) => !q || `${d.buyer} ${d.seller} ${d.note ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <FrSection id="deals" eyebrow="Transactions" title={`${ds.length} public French deals since 2023: ${TYPE[byType[0][0]]?.toLowerCase() ?? byType[0][0]} buy most often; ${exits.length ? `${exits.join(", ")} sold out of France` : "few exits"}`} lead={`Hand-checked public announcements, each linked to its source. Entering France: ${entries.join(", ") || "–"}. A selection, not a complete list.`} source={SRC_DEALS} note="MW as reported; platform deals include pipelines. 'Reported' = tracker or media, not confirmed by the parties.">
      <PlotFigure deps={[ds.length]} render={(width) => Plot.plot({ width, height: 30 * byType.length + 40, style: axis(), marginLeft: 170, x: { label: "deals", grid: true }, y: { label: null, domain: byType.map(([k]) => TYPE[k] ?? k) }, marks: [Plot.barX(byType, { y: (d) => TYPE[d[0]] ?? d[0], x: (d) => d[1], fill: cssVar("--accent") }), Plot.ruleX([0])] })} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search buyer, seller or note" className="mb-3 mt-5 w-full rounded-full border border-rule bg-paper px-4 py-2 text-sm" />
      <div className="overflow-x-auto rounded-[16px] border border-rule bg-paper">
        <table className="figures w-full text-[13px]">
          <thead className="bg-surface text-left text-ink-muted"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Buyer</th><th className="px-3 py-2">Seller</th><th className="px-3 py-2">What</th><th className="px-3 py-2 text-right">MW</th><th className="px-3 py-2">Price</th><th className="px-3 py-2">Source</th></tr></thead>
          <tbody>{shown.map((d) => (
            <tr key={d.id} className="border-t border-rule align-top">
              <td className="whitespace-nowrap px-3 py-1.5">{d.date}</td>
              <td className="px-3 py-1.5 font-semibold">{d.buyer}{d.flow === "entry" ? <span className="ml-1 rounded-full bg-accent px-1.5 text-[11px] text-white">entry</span> : null}</td>
              <td className="px-3 py-1.5">{d.seller ?? "–"}{d.flow === "exit" ? <span className="ml-1 rounded-full bg-ink px-1.5 text-[11px] text-paper">exit</span> : null}</td>
              <td className="px-3 py-1.5 text-ink-muted">{[d.technology, d.stage].filter(Boolean).join(", ")}{d.note ? ` · ${d.note}` : ""}{d.status === "reported" ? " · reported" : ""}</td>
              <td className="px-3 py-1.5 text-right">{d.mw?.toLocaleString("en-GB") ?? "–"}</td>
              <td className="px-3 py-1.5">{d.price ?? "–"}</td>
              <td className="px-3 py-1.5"><a href={d.source_url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{d.source} ↗</a></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-muted">As of {frDate(p.as_of)}.</p>
    </FrSection>
  );
}
