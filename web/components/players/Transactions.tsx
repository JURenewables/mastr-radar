"use client";

// Parks built from several bids, player strategies, public deals and price
// ranges (auctions/strategy.json, contract v1.21). Building blocks shared by
// the /transactions page and the auction report.
import * as Plot from "@observablehq/plot";
import { useMemo, useState } from "react";

import { PlotFigure } from "@/components/explorer/PlotFigure";
import { cssVar } from "@/lib/theme";

export interface Deal {
  id: string; date: string; technology: string; stage: string | null; mw: number | null;
  seller: string | null; seller_type: string | null; buyer: string; buyer_type: string;
  price: string | null; note?: string; scope?: string; flow?: string; status?: string;
  source: string; source_url: string;
}
export interface PricePoint {
  id: string; kind: "deal" | "developer" | "benchmark"; technology: string; stage: string; year: number;
  value: number | null; low?: number; high?: number; basis: string; source: string; source_url: string;
}
export interface GroupStrategy {
  group: string; category: string; awards: number; mw: number; rounds: number; median_award_mw: number | null;
  top_maker: string | null; top_maker_share: number | null; top_model: string | null; top_model_share: number | null; models: number;
  multi_park_share: number; operating_awards: number; held_share: number | null; sold_share: number | null; unclear_share: number | null;
  public_sales: number; public_buys: number; model: string;
}
export interface StrategyFile {
  as_of: string;
  parks: {
    summary: Record<string, number | null>;
    awards_per_park: Record<string, number>;
    largest: { park: string | null; state: string | null; district: string | null; group: string | null; awards: number; rounds: number; bidders: number; turbines: number; mw: number; first_bid: string; last_bid: string; ct_min: number | null; ct_max: number | null }[];
  };
  strategies: { groups: GroupStrategy[]; buyers: { group: string; awards: number; mw: number; from: string[] }[]; transfers: unknown[]; coverage: Record<string, number> };
  public_deals: { deals: Deal[]; notes: string[]; price_points?: PricePoint[] };
  deal_matches?: { deal: string; park: string; units: number; mw?: number; operator_group?: string | null; seller?: string; buyer?: string; mw_match?: boolean }[];
  deal_match_summary?: Record<string, number>;
}

const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
const n0 = (v: number) => Math.round(v).toLocaleString("en-GB");
const p0 = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)}%`);
export const TYPE_LABEL: Record<string, string> = { developer: "Developer", ipp: "IPP", utility: "Utility", municipal: "Municipal utility", financial: "Fund / investor", energy_major: "Energy major", private: "Private investors", public_market: "Listed shareholders" };
const TYPE_COLOR: Record<string, string> = { developer: "#0d9488", ipp: "#2563eb", utility: "#7c3aed", municipal: "#a855f7", financial: "#f59e0b", energy_major: "#dc2626", private: "#64748b", public_market: "#94a3b8" };
const TECH_LABEL: Record<string, string> = { wind: "Wind", solar: "Solar", bess: "Storage", mixed: "Mixed" };
const STAGE_LABEL: Record<string, string> = { platform: "Whole company", operating: "Operating", construction: "Under construction", ready_to_build: "Ready to build", development: "Development", mixed: "Mixed stages" };

/** Deals per year by buyer type (Germany). */
export function DealsByBuyer({ deals }: { deals: Deal[] }) {
  const rows = deals.filter((d) => d.scope !== "europe").map((d) => ({ y: d.date.slice(0, 4), t: TYPE_LABEL[d.buyer_type] ?? d.buyer_type }));
  const types = Object.keys(TYPE_LABEL).map((k) => TYPE_LABEL[k]).filter((t) => rows.some((r) => r.t === t));
  return (
    <PlotFigure height={0} deps={[deals]} render={(width) => Plot.plot({
      width, height: 240, marginLeft: 36, ...axis(),
      x: { label: null, type: "band" }, y: { label: "deals", grid: true },
      color: { domain: types, range: types.map((t) => TYPE_COLOR[Object.keys(TYPE_LABEL).find((k) => TYPE_LABEL[k] === t)!]), legend: true },
      marks: [Plot.barY(rows, Plot.groupX({ y: "count" }, { x: "y", fill: "t", rx: 2 })), Plot.ruleY([0])],
    })} />
  );
}

/** Who sells to whom: deal counts by seller type → buyer type. */
export function FlowMatrix({ deals }: { deals: Deal[] }) {
  const ds = deals.filter((d) => d.scope !== "europe" && d.seller_type);
  const sellers = [...new Set(ds.map((d) => d.seller_type!))];
  const buyers = [...new Set(ds.map((d) => d.buyer_type))];
  const cells = sellers.flatMap((s) => buyers.map((b) => ({ s: TYPE_LABEL[s] ?? s, b: TYPE_LABEL[b] ?? b, n: ds.filter((d) => d.seller_type === s && d.buyer_type === b).length }))).filter((c) => c.n > 0);
  return (
    <PlotFigure height={0} deps={[deals]} render={(width) => Plot.plot({
      width, height: 60 + sellers.length * 34, marginLeft: 120, marginBottom: 60, ...axis(),
      x: { label: "buyer →", tickRotate: -30 }, y: { label: "seller", tickSize: 0 },
      color: { scheme: "greens", type: "sqrt" },
      marks: [Plot.cell(cells, { x: "b", y: "s", fill: "n", inset: 1.5, rx: 4 }), Plot.text(cells, { x: "b", y: "s", text: "n", fill: (c: { n: number }) => (c.n >= 4 ? "white" : "currentColor"), fontWeight: 700 })],
    })} />
  );
}

export function DealsTable({ deals, limit }: { deals: Deal[]; limit?: number }) {
  const [tech, setTech] = useState("all");
  const techs = ["all", ...new Set(deals.map((d) => d.technology))];
  const rows = useMemo(() => deals.filter((d) => tech === "all" || d.technology === tech).slice().sort((a, b) => b.date.localeCompare(a.date)), [deals, tech]);
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {techs.map((t) => (
          <button key={t} type="button" onClick={() => setTech(t)} aria-pressed={tech === t} className={`rounded-full px-3 py-1 text-sm font-semibold ${tech === t ? "bg-ink text-paper" : "border border-rule text-ink-muted"}`}>{t === "all" ? `All (${deals.length})` : `${TECH_LABEL[t] ?? t} (${deals.filter((d) => d.technology === t).length})`}</button>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-[13px]">
          <thead><tr className="border-b border-rule text-ink-muted"><th className="py-1.5 pr-2 font-semibold">Date</th><th className="py-1.5 pr-2 font-semibold">What</th><th className="py-1.5 pr-2 text-right font-semibold">MW</th><th className="py-1.5 pr-2 font-semibold">Seller → buyer</th><th className="py-1.5 pr-2 font-semibold">Price</th><th className="py-1.5 font-semibold">Source</th></tr></thead>
          <tbody>
            {shown.map((d) => (
              <tr key={d.id} className="border-b border-rule/60 align-top">
                <td className="figures py-1.5 pr-2 whitespace-nowrap">{d.date}</td>
                <td className="py-1.5 pr-2">{TECH_LABEL[d.technology] ?? d.technology} · {STAGE_LABEL[d.stage ?? ""] ?? "–"}{d.scope === "europe" && <span className="ml-1 rounded-full bg-surface px-1.5 text-[11px]">Europe</span>}{d.status === "reported" && <span className="ml-1 rounded-full bg-surface px-1.5 text-[11px]">reported</span>}{d.flow && <span className="ml-1 rounded-full bg-surface px-1.5 text-[11px]">{d.flow === "entry" ? "market entry" : "market exit"}</span>}{d.note && <span className="block text-[12px] text-ink-muted">{d.note}</span>}</td>
                <td className="figures py-1.5 pr-2 text-right">{d.mw == null ? "–" : n0(d.mw)}</td>
                <td className="py-1.5 pr-2"><span className="text-ink-muted">{d.seller ?? "not named"}</span> → <b>{d.buyer}</b></td>
                <td className="py-1.5 pr-2 text-[12px]">{d.price ?? "–"}</td>
                <td className="py-1.5 text-[12px]"><a className="underline" href={d.source_url} target="_blank" rel="noreferrer">{d.source}</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {limit && rows.length > limit && <p className="mt-2 text-[12px] text-ink-muted">Showing the {limit} most recent of {rows.length}; all on the Transactions page.</p>}
    </div>
  );
}

/** Who keeps and who sells: share of operating awarded parks still with the group. */
export function HoldSell({ groups, top = 18 }: { groups: GroupStrategy[]; top?: number }) {
  const gs = groups.filter((g) => g.operating_awards >= 3).slice(0, top);
  const rows = gs.flatMap((g) => [
    { g: g.group, k: "still with the group", v: g.held_share ?? 0 },
    { g: g.group, k: "with another group", v: g.sold_share ?? 0 },
    { g: g.group, k: "unclear", v: g.unclear_share ?? 0 },
  ]);
  return (
    <PlotFigure height={0} deps={[groups]} render={(width) => Plot.plot({
      width, height: 50 + gs.length * 24, marginLeft: 120, marginRight: width < 500 ? 8 : 190, ...axis(),
      x: { label: "share of operating awarded parks", tickFormat: "%", domain: [0, 1] }, y: { label: null, domain: gs.map((g) => g.group), tickSize: 0 },
      color: { domain: ["still with the group", "with another group", "unclear"], range: ["#0d9488", "#f59e0b", "#cbd5e1"], legend: true },
      marks: [
        Plot.barX(rows, { y: "g", x: "v", fill: "k", insetTop: 3, insetBottom: 3 }),
        ...(width < 500 ? [] : [Plot.text(gs, { y: "group", x: () => 1, text: (g: GroupStrategy) => `${g.model}${g.public_sales ? ` · ${g.public_sales} public sale${g.public_sales > 1 ? "s" : ""}` : ""}`, dx: 6, textAnchor: "start", fontSize: 10.5, fill: "currentColor" })]),
      ],
    })} />
  );
}

/** Median share of the main turbine model: the 10 largest groups vs the rest. */
export function scalingStats(groups: GroupStrategy[]) {
  const gs = groups.filter((g) => g.top_model_share != null && g.awards >= 10).sort((a, b) => b.mw - a.mw);
  const med = (xs: number[]) => { const v = xs.slice().sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  return { top: gs[0], bigMed: med(gs.slice(0, 10).map((g) => g.top_model_share!)), restMed: med(gs.slice(10).map((g) => g.top_model_share!)), bigMaker: med(gs.slice(0, 10).map((g) => g.top_maker_share ?? 0)) };
}

/** Scaling: volume against standardisation (share of the main turbine model). */
export function Scaling({ groups }: { groups: GroupStrategy[] }) {
  const gs = groups.filter((g) => g.top_model_share != null && g.awards >= 10);
  const ranked = gs.slice().sort((a, b) => b.mw - a.mw);
  return (
    <PlotFigure height={0} deps={[groups]} render={(width) => Plot.plot({
      width, height: 300, marginLeft: 44, marginRight: 20, ...axis(),
      x: { label: "awarded MW since 2019 →", type: "log", grid: true }, y: { label: "↑ share of the main turbine model", tickFormat: "%", grid: true, domain: [0, 1] },
      r: { range: [3, 14] },
      marks: [
        Plot.dot(gs, { x: "mw", y: "top_model_share", r: "awards", fill: (g: GroupStrategy) => (g.category === "utility" || g.category === "municipal" ? "#7c3aed" : "#0d9488"), fillOpacity: 0.55, stroke: "white", tip: true, title: (g: GroupStrategy) => `${g.group}\n${n0(g.mw)} MW, ${g.awards} awards\nMain model ${g.top_model} (${p0(g.top_model_share)}); main maker ${g.top_maker} (${p0(g.top_maker_share)})` }),
        Plot.text(ranked.slice(0, width < 500 ? 4 : 10), { x: "mw", y: "top_model_share", text: "group", dy: -11, fontSize: 10.5, fill: "currentColor" }),
      ],
    })} />
  );
}

/** Parks built from several awards. */
export function ParksPanel({ p }: { p: StrategyFile["parks"] }) {
  const s = p.summary;
  const dist = Object.entries(p.awards_per_park).sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => ({ k: k === "10" ? "10+" : k, v }));
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Parks with several awards", `${n0(s.multi_award_parks ?? 0)} of ${n0(s.parks ?? 0)}`],
          ["Their share of awarded MW", p0((s.mw_multi ?? 0) / (s.mw_total || 1))],
          ["Bids spread over several rounds", n0(s.multi_round_parks ?? 0)],
          ["Median park: several vs one award", `${s.median_mw_multi ?? "–"} vs ${s.median_mw_single ?? "–"} MW`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[16px] border border-rule bg-paper p-3"><p className="text-[12px] text-ink-muted">{k}</p><p className="figures mt-1 text-lg font-extrabold">{v}</p></div>
        ))}
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
        <div>
          <p className="mb-1 text-sm font-semibold">Awards per park (grid connection point)</p>
          <PlotFigure height={0} deps={[dist]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, ...axis(), x: { label: "awards", type: "band", domain: dist.map((d) => d.k) }, y: { label: "parks", grid: true, type: "sqrt" }, marks: [Plot.barY(dist, { x: "k", y: "v", fill: (d: { k: string }) => (d.k === "1" ? "#cbd5e1" : "#0d9488"), rx: 2 }), Plot.text(dist, { x: "k", y: "v", text: (d: { v: number }) => n0(d.v), dy: -6, fontSize: 10 }), Plot.ruleY([0])] })} />
        </div>
        <div className="overflow-x-auto">
          <p className="mb-1 text-sm font-semibold">Largest parks built from several awards</p>
          <table className="w-full min-w-[460px] text-left text-[12px]">
            <thead><tr className="border-b border-rule text-ink-muted"><th className="py-1 pr-2">Park</th><th className="py-1 pr-2">District</th><th className="py-1 pr-2 text-right">Awards</th><th className="py-1 pr-2 text-right">Rounds</th><th className="py-1 pr-2 text-right">MW</th><th className="py-1 text-right">ct/kWh</th></tr></thead>
            <tbody>
              {p.largest.slice(0, 10).map((r, i) => (
                <tr key={i} className="border-b border-rule/60"><td className="py-1 pr-2">{r.park ?? "–"}{r.group && <span className="block text-ink-muted">{r.group}</span>}</td><td className="py-1 pr-2">{r.district ?? "–"}</td><td className="figures py-1 pr-2 text-right">{r.awards}</td><td className="figures py-1 pr-2 text-right">{r.rounds}</td><td className="figures py-1 pr-2 text-right">{n0(r.mw)}</td><td className="figures py-1 text-right">{r.ct_min == null ? "–" : r.ct_min === r.ct_max ? r.ct_min.toFixed(2) : `${r.ct_min.toFixed(1)}–${r.ct_max!.toFixed(1)}`}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export interface ModelRef { technology: string; stage: string; value: number; label: string }

/** Price ranges in €m per MW: disclosed deals, developer revenue, benchmarks, model values. */
export function PriceRanges({ points, model = [] }: { points: PricePoint[]; model?: ModelRef[] }) {
  const rowOf = (t: string, s: string) => `${TECH_LABEL[t] ?? t} · ${STAGE_LABEL[s] ?? s}`;
  const order = ["wind|ready_to_build", "wind|mixed", "wind|operating", "mixed|operating", "solar|ready_to_build", "solar|operating", "bess|ready_to_build"];
  const rows = [...new Set([...points.map((p) => `${p.technology}|${p.stage}`), ...model.map((m) => `${m.technology}|${m.stage}`)])].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
  const domain = rows.map((r) => rowOf(...(r.split("|") as [string, string])));
  const ranges = points.filter((p) => p.low != null && p.high != null).map((p) => ({ ...p, row: rowOf(p.technology, p.stage) }));
  const dots = points.filter((p) => p.value != null).map((p) => ({ ...p, row: rowOf(p.technology, p.stage) }));
  const mrefs = model.map((m) => ({ ...m, row: rowOf(m.technology, m.stage) }));
  const COL = { deal: "#dc2626", developer: "#2563eb", benchmark: "#64748b" } as const;
  return (
    <div>
      <PlotFigure height={0} deps={[points, model]} render={(width) => Plot.plot({
        width, height: 50 + domain.length * 36, marginLeft: 150, marginRight: 30, ...axis(),
        x: { label: "€m per MW →", grid: true, domain: [0, Math.max(2.4, ...dots.map((d) => d.value!), ...mrefs.map((m) => m.value)) * 1.05] },
        y: { label: null, domain, tickSize: 0 },
        marks: [
          Plot.barX(ranges, { y: "row", x1: "low", x2: "high", fill: "#cbd5e1", insetTop: 9, insetBottom: 9, rx: 4 }),
          Plot.tickX(mrefs, { y: "row", x: "value", stroke: cssVar("--accent"), strokeWidth: 2.5, strokeDasharray: "3 2" }),
          Plot.dot(dots, { y: "row", x: "value", r: 6, fill: (d: PricePoint) => COL[d.kind], stroke: "white", tip: true, title: (d: PricePoint) => `${d.basis}\n${d.year} · ${d.source}` }),
          Plot.text(dots, { y: "row", x: "value", text: (d: PricePoint) => `${d.value!.toFixed(2)}`, dy: -11, fontSize: 10 }),
        ],
      })} />
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL.deal }} />disclosed deal price</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL.developer }} />listed developer: sales revenue ÷ MW sold</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COL.benchmark }} />published benchmark (grey bar: range)</span>
        <span><span className="mr-1 inline-block h-0 w-4 border-t-2 border-dashed border-accent" />our model (estimate, not a market price)</span>
      </p>
      <ul className="mt-3 space-y-1 text-[12px] text-ink-muted">
        {points.map((p) => (<li key={p.id}><b className="text-ink">{rowOf(p.technology, p.stage)}, {p.year}:</b> {p.basis}. <a className="underline" href={p.source_url} target="_blank" rel="noreferrer">{p.source}</a>.</li>))}
        {model.map((m) => (<li key={m.label}><b className="text-ink">{rowOf(m.technology, m.stage)}, model:</b> {m.label}</li>))}
      </ul>
    </div>
  );
}

/** Model reference values from costs/profitability.json (latest round, median). */
export function modelRefs(prof: unknown): ModelRef[] {
  const p = prof as { wind?: { by_round: Record<string, unknown>[] }; solar?: { by_round: Record<string, unknown>[] } } | null;
  const out: ModelRef[] = [];
  for (const t of ["wind", "solar"] as const) {
    const r = p?.[t]?.by_round?.at(-1);
    const med = (k: string) => (r?.[k] as { median: number } | null | undefined)?.median ?? null;
    const capex = med("capex");
    const v = med("npv_merchant");
    if (capex == null || v == null) continue;
    out.push({ technology: t, stage: "operating", value: (capex + v) / 1000, label: `value of a newly built park at our hurdle rates = investment ${Math.round(capex)} + risk-adjusted value ${Math.round(v)} €/kW (latest round, median, EEG then merchant, pre-tax)` });
    if (v > 0) out.push({ technology: t, stage: "ready_to_build", value: v / 1000, label: `what ready-to-build rights could be worth = risk-adjusted value ${Math.round(v)} €/kW (same case)` });
  }
  return out;
}
