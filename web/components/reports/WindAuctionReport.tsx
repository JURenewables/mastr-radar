"use client";

// Onshore wind auction report: the latest round (or ?round=ID) in detail, then
// in the context of all rounds since 2019. Print-ready (A4), so "Download PDF"
// is the browser's print dialog. Reads auctions/onshore.json and awards.json.
import * as Plot from "@observablehq/plot";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { CATEGORY_COLOR, CATEGORY_ORDER } from "@/components/monitor/Auctions";
import { Loading } from "@/components/monitor/ui";
import type { AuctionCategory, Auctions } from "@/lib/monitor";
import { cssVar } from "@/lib/theme";

interface Award {
  round: string;
  bid_date: string;
  award_no: string;
  bidder: string | null;
  group: string | null;
  attribution: string;
  rank_group: string;
  category: AuctionCategory;
  kw: number;
  state: string | null;
  turbines: number | null;
  turbines_in_mastr: number | null;
  maker: string | null;
  model: string | null;
  hub_height_m: number | null;
  rotor_diameter_m: number | null;
  full_load_hours: number | null;
  quality_pct: number | null;
  correction_factor: number | null;
  received_ct_est: number | null;
}

const CAT_LABEL: Record<AuctionCategory, string> = { developer: "Developers & IPPs", utility: "Utilities", municipal: "Stadtwerke & municipal", citizen: "Citizen & local", unattributed: "Not attributed" };
const MAKER_COLOR: Record<string, string> = { Nordex: "#0a62ff", Enercon: "#10b981", Vestas: "#f59e0b", "Siemens Gamesa": "#ef4444", GE: "#8b5cf6", Vensys: "#0f9fa8", "eno energy": "#a3e635", Other: "#94a3b8" };
const makerColor = (m: string) => MAKER_COLOR[m] ?? "#94a3b8";
const ct = (v: number | null | undefined) => (v == null ? "–" : v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const int = (v: number | null | undefined) => (v == null ? "–" : Math.round(v).toLocaleString("en-GB"));
const mwf = (kw: number) => `${Math.round(kw / 1000).toLocaleString("en-GB")} MW`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });

function sumBy<T>(rows: T[], key: (r: T) => string, val: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function Part({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="report-part mt-12 break-before-page first:mt-0">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Part {n}</p>
      <h2 className="mt-1 text-3xl leading-tight sm:text-4xl">{title}</h2>
      <div className="mt-6 space-y-10">{children}</div>
    </section>
  );
}

function Block({ title, finding, children, note }: { title: string; finding?: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="report-block break-inside-avoid">
      <h3 className="text-xl font-extrabold tracking-[-0.02em]">{title}</h3>
      {finding && <p className="mt-1 text-[15px] font-semibold text-ink-muted">{finding}</p>}
      <div className="mt-4">{children}</div>
      {note && <p className="mt-2 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[16px] border border-rule bg-paper p-4">
      <p className="text-xs text-ink-muted">{label}</p>
      <p className="figures mt-1 text-2xl font-extrabold tracking-tight">{value}</p>
      {sub && <p className="figures mt-0.5 text-xs text-ink-muted">{sub}</p>}
    </div>
  );
}

function Table({ head, rows, right = [] }: { head: string[]; rows: (string | number)[][]; right?: number[] }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-rule">
      <table className="figures w-full text-sm">
        <thead className="border-b border-rule bg-surface text-xs text-ink-muted">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-semibold ${right.includes(i) ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={j} className="border-b border-rule/60 last:border-0">
              {r.map((c, i) => <td key={i} className={`px-3 py-1.5 ${right.includes(i) ? "text-right" : ""}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function WindAuctionReport({ version }: { version: string }) {
  const params = useSearchParams();
  const [a, setA] = useState<Auctions | null>(null);
  const [awards, setAwards] = useState<Award[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    Promise.all([
      fetch(`/data/auctions/onshore.json?v=${version}`).then((r) => r.json()),
      fetch(`/data/auctions/awards.json?v=${version}`).then((r) => r.json()),
    ])
      .then(([o, w]) => { setA(o); setAwards(w.awards); })
      .catch(() => setFailed(true));
  }, [version]);

  const data = useMemo(() => {
    if (!a || !awards) return null;
    const rounds = a.rounds.filter((r) => r.avg_ct);
    const id = params.get("round") && rounds.some((r) => r.id === params.get("round")) ? params.get("round")! : rounds.at(-1)!.id;
    const i = rounds.findIndex((r) => r.id === id);
    const r = rounds[i];
    const prev = i > 0 ? rounds[i - 1] : null;
    const ra = awards.filter((x) => x.round === id);
    return { rounds, r, prev, ra, i };
  }, [a, awards, params]);

  if (failed) return <p className="py-10 text-ink-muted">Auction data is not available.</p>;
  if (!a || !data) return <Loading height={600} />;
  const { rounds, r, prev, ra } = data;
  const tot = ra.reduce((s, x) => s + x.kw, 0) || 1;
  const label = day(r.bid_date);
  const src = `Source: Bundesnetzagentur (round results and award list) and Marktstammdatenregister, round of ${label}; processed by Wattlas.`;

  // Part 1 numbers
  const byGroup = sumBy(ra, (x) => x.rank_group || x.group || "Not attributed", (x) => x.kw);
  const awardsOf = (g: string) => ra.filter((x) => (x.rank_group || x.group || "Not attributed") === g).length;
  const byCat = CATEGORY_ORDER.map((c) => ({ c, kw: r.kw_by_category?.[c] ?? 0 }));
  const byState = sumBy(ra, (x) => x.state ?? "Unknown", (x) => x.kw);
  const byMaker = sumBy(ra, (x) => x.maker ?? "Other", (x) => x.kw);
  const byModel = sumBy(ra.filter((x) => x.model), (x) => `${x.maker ?? ""} ${x.model}`.trim(), (x) => x.kw).slice(0, 8);
  const largest = [...ra].sort((x, y) => y.kw - x.kw).slice(0, 10);
  const dPrice = prev ? r.avg_ct - prev.avg_ct : null;
  const over = r.volume_kw ? (r.awarded_kw ?? r.list_kw) / r.volume_kw : null;
  const merit = (a.merit_order[r.id] ?? []).reduce<{ x1: number; x2: number; flh: number; cat: AuctionCategory }[]>((acc, [m, flh, , ci]) => {
    const x1 = acc.at(-1)?.x2 ?? 0;
    return [...acc, { x1, x2: x1 + m, flh, cat: CATEGORY_ORDER[ci] }];
  }, []);
  const qBands = [60, 70, 80, 90, 100, 110, 120, 130, 150];
  const qRows = qBands.slice(0, -1).map((lo, k) => {
    const hi = qBands[k + 1];
    const inBand = ra.filter((x) => x.quality_pct != null && x.quality_pct >= lo && x.quality_pct < hi);
    const kw = inBand.reduce((s, x) => s + x.kw, 0);
    const cf = inBand.length ? inBand.reduce((s, x) => s + (x.correction_factor ?? 0) * x.kw, 0) / (kw || 1) : null;
    return { band: `${lo}–${hi}%`, mw: kw / 1000, cf };
  });
  const lowQ = ra.filter((x) => (x.quality_pct ?? 100) < 80).reduce((s, x) => s + x.kw, 0) / tot;
  const topNamed = byGroup.filter(([g]) => !["Not attributed", "Citizen & local (all)", "Other Stadtwerke"].includes(g));
  const unattributed = (r.kw_by_category?.unattributed ?? 0) / tot;

  // Part 2 numbers
  const years = a.race.years;
  const catYear = years.flatMap((y, k) => CATEGORY_ORDER.map((c) => ({ y, c: CAT_LABEL[c], mw: (a.kw_by_category_year[c]?.[k] ?? 0) / 1000 })));
  const makerYear = years.flatMap((y) => {
    const rs = rounds.filter((x) => x.bid_date.startsWith(y));
    const m = new Map<string, number>();
    for (const x of rs) for (const [k, v] of Object.entries(x.kw_by_maker ?? {})) m.set(k, (m.get(k) ?? 0) + v);
    const t = [...m.values()].reduce((s, v) => s + v, 0) || 1;
    return [...m.entries()].map(([k, v]) => ({ y, maker: k, share: v / t }));
  });
  const profiles = [...a.company_profiles].sort((x, y) => y.kw_by_year.reduce((s, v) => s + v, 0) - x.kw_by_year.reduce((s, v) => s + v, 0));
  const top12 = profiles.slice(0, 12);
  const dyn = new Map((a.dynamics?.groups ?? []).map((g) => [g.group, g]));
  const oemMix = top12.flatMap((p) => {
    const t = Object.values(p.kw_by_maker).reduce((s, v) => s + v, 0) || 1;
    return Object.entries(p.kw_by_maker).map(([m, v]) => ({ group: p.group, maker: m, share: v / t }));
  });
  const loyal = top12.map((p) => {
    const e = Object.entries(p.kw_by_maker).sort((x, y) => y[1] - x[1]);
    const t = e.reduce((s, [, v]) => s + v, 0) || 1;
    return { g: p.group, m: e[0]?.[0] ?? "–", s: (e[0]?.[1] ?? 0) / t };
  });
  const mostLoyal = [...loyal].sort((x, y) => y.s - x.s).slice(0, 3);
  const mostMixed = [...loyal].sort((x, y) => x.s - y.s).slice(0, 3);
  const last8 = rounds.slice(-8);
  const firstAvg = last8[0]?.avg_ct;

  const makers = [...new Set([...byMaker.map(([m]) => m), ...makerYear.map((x) => x.maker)])];

  return (
    <article className="report mx-auto max-w-4xl">
      {/* Cover */}
      <header className="brand-hero rounded-[28px] p-6 text-brand-ink sm:p-10 print:rounded-none">
        <p className="text-sm font-bold text-lime">Wattlas · Auction report</p>
        <h1 className="mt-3 text-[2.3rem] leading-[1.02] sm:text-6xl">Onshore wind auction, round of {label}</h1>
        <p className="mt-4 max-w-2xl text-brand-muted">
          Who won, at what price, on which sites and with which turbines, and how this round compares with all {rounds.length} rounds since May 2019.
        </p>
        <div className="mt-6 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-white/10 px-3 py-1">Published {r.published ? day(r.published) : "–"}</span>
          <span className="rounded-full bg-white/10 px-3 py-1">Data as of {day(version)}</span>
          <span className="rounded-full bg-white/10 px-3 py-1">{r.awards ?? ra.length} awards · {mwf(r.awarded_kw ?? r.list_kw)}</span>
        </div>
        <div className="no-print mt-6 flex flex-wrap gap-2">
          <button type="button" onClick={() => window.print()} className="rounded-full bg-lime px-4 py-2 text-sm font-bold text-brand-deep">Download PDF</button>
          <select aria-label="Round" value={r.id} onChange={(e) => { const u = new URL(window.location.href); u.searchParams.set("round", e.target.value); window.location.href = u.toString(); }} className="rounded-full bg-white/10 px-3 py-2 text-sm">
            {[...rounds].reverse().map((x) => <option key={x.id} value={x.id} className="text-ink">{day(x.bid_date)}</option>)}
          </select>
        </div>
      </header>

      {/* Summary */}
      <section className="mt-8 break-inside-avoid">
        <h2 className="text-2xl">Summary</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed">
          <li>{mwf(r.awarded_kw ?? r.list_kw)} awarded in {r.awards ?? ra.length} awards{r.volume_kw ? ` against a volume of ${mwf(r.volume_kw)} (${pct(over ?? 0)} of volume)` : ""}.</li>
          <li>Average award price {ct(r.avg_ct)} ct/kWh{dPrice != null ? ` (${dPrice > 0 ? "+" : ""}${ct(dPrice)} ct vs ${day(prev!.bid_date)})` : ""}, range {ct(r.min_ct)}–{ct(r.max_ct)} ct; price cap {ct(r.ceiling_ct)} ct.</li>
          {firstAvg && <li>Over the last {last8.length} rounds the average fell from {ct(firstAvg)} to {ct(r.avg_ct)} ct/kWh.</li>}
          <li>After the site correction, projects receive about {ct(r.received_ct_est)} ct/kWh on average (correction factor {r.correction_factor_avg?.toFixed(2) ?? "–"}; site quality {r.quality_pct_avg ?? "–"}% of the reference site).</li>
          <li>By owner type: {byCat.filter((x) => x.kw > 0).sort((x, y) => y.kw - x.kw).map((x) => `${CAT_LABEL[x.c]} ${pct(x.kw / tot)}`).join(", ")}.</li>
          {topNamed.length > 0 && <li>Largest named winners: {topNamed.slice(0, 5).map(([g, kw]) => `${g} (${mwf(kw)})`).join(", ")}.</li>}
          <li>Turbines: {byMaker.slice(0, 3).map(([m, kw]) => `${m} ${pct(kw / tot)}`).join(", ")}. Top states: {byState.slice(0, 3).map(([s, kw]) => `${s} ${pct(kw / tot)}`).join(", ")}.</li>
        </ul>
      </section>

      <Part n="1" title="This round">
        <Block title="Key figures">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Awarded" value={mwf(r.awarded_kw ?? r.list_kw)} sub={`${r.awards ?? ra.length} awards · ${int(r.turbines)} turbines`} />
            <Kpi label="Volume" value={r.volume_kw ? mwf(r.volume_kw) : "–"} sub={over ? `${pct(over)} awarded` : undefined} />
            <Kpi label="Average award" value={`${ct(r.avg_ct)} ct`} sub={dPrice != null ? `${dPrice > 0 ? "+" : ""}${ct(dPrice)} ct vs last round` : undefined} />
            <Kpi label="Range" value={`${ct(r.min_ct)}–${ct(r.max_ct)}`} sub={`cap ${ct(r.ceiling_ct)} ct/kWh`} />
            <Kpi label="Received (est.)" value={`${ct(r.received_ct_est)} ct`} sub="after site correction" />
            <Kpi label="Correction factor" value={r.correction_factor_avg?.toFixed(3) ?? "–"} sub="capacity-weighted" />
            <Kpi label="Site quality" value={`${r.quality_pct_avg ?? "–"}%`} sub="of the EEG reference site" />
            <Kpi label="Full-load hours (est.)" value={`${int(r.full_load_hours_avg)} h`} sub="DWD wind, power curve" />
          </div>
        </Block>

        <Block title="Who won" finding={topNamed.length ? `${topNamed[0][0]} is the largest named winner with ${mwf(topNamed[0][1])}; ${pct(unattributed)} of the capacity has no known owner.` : undefined} note="Groups by company name, office address, hand-checked sources and the local-company rule (likely). Projects sold after the award count for the bidder.">
          <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
            <Table head={["Group", "MW", "Share", "Awards"]} right={[1, 2, 3]} rows={byGroup.slice(0, 15).map(([g, kw]) => [g, int(kw / 1000), pct(kw / tot), awardsOf(g)])} />
            <div>
              <p className="text-sm font-semibold">By owner type</p>
              <PlotFigure deps={[byCat]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 130, ...axis(), x: { label: "MW", grid: true }, y: { label: null }, marks: [Plot.barX(byCat.filter((x) => x.kw > 0), { y: (d) => CAT_LABEL[d.c as AuctionCategory], x: (d) => d.kw / 1000, fill: (d) => CATEGORY_COLOR[d.c as AuctionCategory], rx: 3, sort: { y: "-x" } }), Plot.text(byCat.filter((x) => x.kw > 0), { y: (d) => CAT_LABEL[d.c as AuctionCategory], x: (d) => d.kw / 1000, text: (d) => pct(d.kw / tot), dx: 4, textAnchor: "start" })] })} />
            </div>
          </div>
        </Block>

        <Block title="Merit order by site" finding={`The median awarded project reaches about ${int(merit.find((m) => m.x2 >= (merit.at(-1)?.x2 ?? 0) / 2)?.flh)} full-load hours; ${pct(lowQ)} of the capacity sits on sites below 80% of the reference.`} note="Awards sorted from the windiest site to the weakest (estimated full-load hours). The BNetzA does not publish individual bid prices, so the merit order is shown by site, not by price.">
          <PlotFigure deps={[merit]} render={(width) => Plot.plot({ width, height: 260, marginLeft: 48, ...axis(), x: { label: "Awarded capacity (MW), cumulative →" }, y: { label: "Full-load hours", grid: true, zero: true }, color: { domain: CATEGORY_ORDER.map((c) => CAT_LABEL[c]), range: CATEGORY_ORDER.map((c) => CATEGORY_COLOR[c]), legend: true }, marks: [Plot.rectY(merit, { x1: "x1", x2: "x2", y: "flh", fill: (d) => CAT_LABEL[d.cat as AuctionCategory] }), Plot.ruleY([0])] })} />
        </Block>

        <Block title="Correction factor: weaker sites get more" finding={`On average the correction lifts the award from ${ct(r.avg_ct)} to about ${ct(r.received_ct_est)} ct/kWh.`} note="The EEG multiplies the award value by a correction factor that depends on site quality (Gütefaktor): below 100% the factor is above 1. Quality is estimated from DWD wind data and calibrated against declared values.">
          <PlotFigure deps={[qRows]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 48, ...axis(), x: { label: "Site quality band", domain: qRows.map((q) => q.band) }, y: { label: "MW awarded", grid: true }, marks: [Plot.barY(qRows, { x: "band", y: "mw", fill: cssVar("--tech-wind-onshore"), rx: 3 }), Plot.text(qRows.filter((q) => q.mw > 0), { x: "band", y: "mw", text: (q) => (q.cf ? `×${q.cf.toFixed(2)}` : ""), dy: -8 }), Plot.ruleY([0])] })} />
        </Block>

        <Block title="Where and with which turbines">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-sm font-semibold">By state</p>
              <PlotFigure deps={[byState]} render={(width) => Plot.plot({ width, height: 24 * Math.min(10, byState.length) + 40, marginLeft: 150, ...axis(), x: { label: "MW", grid: true }, y: { label: null }, marks: [Plot.barX(byState.slice(0, 10), { y: "0", x: (d) => d[1] / 1000, fill: cssVar("--tech-wind-onshore"), rx: 3, sort: { y: "-x" } })] })} />
            </div>
            <div>
              <p className="text-sm font-semibold">By turbine maker</p>
              <PlotFigure deps={[byMaker]} render={(width) => Plot.plot({ width, height: 24 * Math.min(8, byMaker.length) + 40, marginLeft: 110, ...axis(), x: { label: "MW", grid: true }, y: { label: null }, marks: [Plot.barX(byMaker.slice(0, 8), { y: "0", x: (d) => d[1] / 1000, fill: (d) => makerColor(d[0]), rx: 3, sort: { y: "-x" } }), Plot.text(byMaker.slice(0, 8), { y: "0", x: (d) => d[1] / 1000, text: (d) => pct(d[1] / tot), dx: 4, textAnchor: "start" })] })} />
            </div>
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Table head={["Most-used models", "MW"]} right={[1]} rows={byModel.map(([m, kw]) => [m, int(kw / 1000)])} />
            <Table head={["Largest awards", "Group", "MW"]} right={[2]} rows={largest.map((x) => [x.bidder ?? "(private)", x.rank_group || x.group || "–", (x.kw / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })])} />
          </div>
        </Block>
      </Part>

      <Part n="2" title="In context: all rounds since 2019">
        <Block title="Prices and volumes" finding={`${rounds.length} rounds, ${mwf(rounds.reduce((s, x) => s + (x.awarded_kw ?? x.list_kw), 0))} awarded in total; the average price peaked at ${ct(Math.max(...rounds.map((x) => x.avg_ct)))} ct and is now ${ct(r.avg_ct)} ct.`}>
          <PlotFigure
            deps={[rounds]}
            render={(width) =>
              Plot.plot({
                width, height: 260, marginLeft: 44, marginRight: 44, ...axis(),
                x: { type: "band", label: null, tickFormat: (d: string) => short(d), ticks: rounds.filter((_, k) => k % 3 === 0).map((x) => x.bid_date) },
                y: { label: "MW awarded", grid: true },
                marks: [
                  Plot.barY(rounds, { x: "bid_date", y: (d) => (d.awarded_kw ?? d.list_kw) / 1000, fill: (d) => (d.id === r.id ? cssVar("--accent") : "color-mix(in srgb, var(--tech-wind-onshore) 35%, white)"), rx: 2 }),
                  Plot.ruleY([0]),
                ],
              })
            }
          />
          <PlotFigure
            deps={[rounds]}
            render={(width) =>
              Plot.plot({
                width, height: 200, marginLeft: 44, ...axis(),
                x: { type: "utc", label: null },
                y: { label: "ct/kWh", grid: true, domain: [0, Math.max(...rounds.map((x) => x.ceiling_ct ?? x.avg_ct)) + 0.5] },
                marks: [
                  Plot.line(rounds.filter((x) => x.ceiling_ct), { x: (d) => new Date(d.bid_date), y: "ceiling_ct", stroke: "#94a3b8", strokeDasharray: "4 3" }),
                  Plot.areaY(rounds, { x: (d) => new Date(d.bid_date), y1: "min_ct", y2: "max_ct", fill: cssVar("--tech-wind-onshore"), fillOpacity: 0.15 }),
                  Plot.line(rounds, { x: (d) => new Date(d.bid_date), y: "avg_ct", stroke: cssVar("--tech-wind-onshore"), strokeWidth: 2 }),
                  Plot.dot([r], { x: (d) => new Date(d.bid_date), y: "avg_ct", fill: cssVar("--accent"), r: 5 }),
                  Plot.text([rounds.find((x) => x.ceiling_ct)!].filter(Boolean), { x: (d) => new Date(d.bid_date), y: "ceiling_ct", text: () => "price cap", dy: -8, textAnchor: "start", fill: "#64748b" }),
                ],
              })
            }
          />
          <p className="text-xs text-ink-muted">Top: MW awarded per round (this round highlighted). Bottom: average award (line), lowest to highest award (band) and price cap (dashed).</p>
        </Block>

        <Block title="Who is successful" finding={`Since 2019 the largest winners are ${profiles.slice(0, 3).map((p) => p.group).join(", ")}.`} note="Realised: share of turbines awarded more than three years ago that are running. Momentum: change in share between the first two and the last two years, in percentage points.">
          <Table
            head={["Group", "Type", "MW since 2019", "Rounds won", "Realised", "Momentum"]}
            right={[2, 3, 4, 5]}
            rows={profiles.slice(0, 15).map((p) => {
              const d = dyn.get(p.group);
              return [p.group, CAT_LABEL[p.category], int(p.kw_by_year.reduce((s, v) => s + v, 0) / 1000), p.rounds, p.realised_share != null ? pct(Math.min(1, p.realised_share)) : "–", d ? `${d.momentum_pp > 0 ? "+" : ""}${d.momentum_pp.toFixed(1)} pp` : "–"];
            })}
          />
          <p className="mt-6 text-sm font-semibold">Awarded capacity by owner type and year (MW)</p>
          <PlotFigure deps={[catYear]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 48, ...axis(), x: { type: "band", label: null }, y: { label: null, grid: true }, color: { domain: CATEGORY_ORDER.map((c) => CAT_LABEL[c]), range: CATEGORY_ORDER.map((c) => CATEGORY_COLOR[c]), legend: true }, marks: [Plot.barY(catYear, { x: "y", y: "mw", fill: "c", order: CATEGORY_ORDER.map((c) => CAT_LABEL[c]) }), Plot.ruleY([0])] })} />
        </Block>

        <Block title="OEM strategy of the main participants" finding={`Most single-maker: ${mostLoyal.map((x) => `${x.g} (${pct(x.s)} ${x.m})`).join(", ")}. Most mixed: ${mostMixed.map((x) => `${x.g} (top maker ${pct(x.s)})`).join(", ")}.`} note="Turbine maker of awarded projects as registered in MaStR, share of each group's awarded capacity since 2019.">
          <PlotFigure deps={[oemMix]} render={(width) => Plot.plot({ width, height: 28 * top12.length + 60, marginLeft: 120, ...axis(), x: { label: "Share of awarded MW", tickFormat: "%", domain: [0, 1] }, y: { label: null, domain: top12.map((p) => p.group) }, color: { domain: makers, range: makers.map(makerColor), legend: true }, marks: [Plot.barX(oemMix, { y: "group", x: "share", fill: "maker", order: makers })] })} />
          <p className="mt-6 text-sm font-semibold">Turbine makers in all awards, by year</p>
          <PlotFigure deps={[makerYear]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, ...axis(), x: { type: "band", label: null }, y: { label: null, tickFormat: "%", domain: [0, 1] }, color: { domain: makers, range: makers.map(makerColor), legend: true }, marks: [Plot.barY(makerYear, { x: "y", y: "share", fill: "maker", order: makers })] })} />
        </Block>

        <Block title="Method, sources and caveats">
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-muted">
            <li>Round results and award lists: Bundesnetzagentur, Ausschreibungen Wind an Land (Datenlizenz Deutschland – Namensnennung). Turbines, makers, locations and status: Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0. Wind: Deutscher Wetterdienst, CC BY 4.0. Data processed by Wattlas.</li>
            <li>Full-load hours, site quality and correction factor are estimates from the DWD wind atlas and a generic power curve, calibrated against declared site quality; individual projects can differ.</li>
            <li>Company groups: by name, office address (likely), hand-checked sources and the local-company rule (likely). Names only for companies.</li>
            <li>Recent rounds: some awarded turbines are registered late, so maker and site figures can still change.</li>
            <li>Live version and method: mastr-radar.vercel.app/reports/wind-auction · /methodology</li>
          </ul>
        </Block>
      </Part>
      <p className="mt-10 text-xs text-ink-muted">{src}</p>
    </article>
  );
}
