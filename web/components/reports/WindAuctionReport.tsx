"use client";

// Onshore wind auction intelligence report. Consulting-style: an executive
// summary, then numbered exhibits, each with an action title (the finding),
// one chart and a "So what" box. Part 1 covers the latest round (or
// ?round=ID), part 2 puts it in context. Print-ready (A4).
// Reads auctions/onshore.json, awards.json, market_risk.json,
// costs/profitability.json, outlook/outlook.json, boundaries/states.geojson.
import * as Plot from "@observablehq/plot";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { IrrTornado } from "@/components/costs/IrrTornado";
import { PlotFigure } from "@/components/explorer/PlotFigure";
import { tornado, type Merchant } from "@/lib/irrModel";
import { THEMES, THEME_KEYS, theme, type ThemeId } from "@/lib/reportThemes";
import { MerchantPath } from "@/components/costs/MerchantPath";
import { ReportScene } from "@/components/reports/ReportScene";
import { ProfitCompare } from "@/components/costs/ProfitCompare";
import { DealsByBuyer, DealsTable, HoldSell, ParksPanel, PriceRanges, Scaling, modelRefs, scalingStats, type StrategyFile } from "@/components/players/Transactions";
import { HurdleBenchmark, suggestHurdles, type Benchmarks } from "@/components/costs/HurdleBenchmark";
import { CATEGORY_COLOR, CATEGORY_ORDER } from "@/components/monitor/Auctions";
import { Logo, LogoMark } from "@/components/layout/Logo";
import { BackPage, Chapter, Exhibit, MiniTable } from "@/components/reports/kit";
import { Loading } from "@/components/monitor/ui";
import type { AuctionCategory, AuctionRound, Auctions } from "@/lib/monitor";
import { cssVar } from "@/lib/theme";

// ---------- types for the files we read ----------
interface Award {
  round: string; bid_date: string; award_no: string; bidder: string | null; group: string | null; attribution: string;
  rank_group: string; category: AuctionCategory; kw: number; state: string | null; turbines: number | null;
  maker: string | null; model: string | null; hub_height_m: number | null; rotor_diameter_m: number | null;
  full_load_hours: number | null; quality_pct: number | null; correction_factor: number | null; received_ct_est: number | null;
  lat: number | null; lon: number | null; months_to_operation?: number | null; turbines_operating?: number | null; grid_voltage?: string | null;
}
type Q = { p25: number; median: number; p75: number; n: number };
interface ProfRound { round: string; bid_date: string; projects: number; project_irr: Q; equity_irr: Q; npv: Q; capex: Q; ct: Q; flh: Q; project_irr_full: Q; max_capex: Q; project_irr_merchant?: Q | null; equity_irr_merchant?: Q | null; hurdle_merchant?: Q | null; npv_merchant?: Q | null; project_irr_ppa?: Q | null; hurdle_ppa?: Q | null; npv_ppa?: Q | null; project_irr_post_tax?: Q | null }
interface Prof {
  as_of: string;
  merchant?: Merchant | null;
  assumptions: { wind: { wacc_nominal: number; equity_target: number; debt_share: number; debt_rate: number; debt_years: number; years: number; life_years: number; ancillary_eur_kw: number; opex_inflation: number; opex_eur_kw: { years_1_10: number; years_11_20: number } } & Record<string, unknown> };
  market: { last_12m: { baseload: number; solar: number; wind_onshore: number }; monthly: { month: string; baseload: number; wind_onshore: number }[]; period: string[] };
  wind: {
    projects: { fields: string[]; rows: (string | number | null)[][] };
    skipped?: number;
    by_round: ProfRound[];
    implied_price?: { round: string; bid_date: string; projects: number; scale: number | null; status: string; eur_mwh_2030?: number; eur_mwh_2030_45?: number }[];
    sensitivity: { representative: { capex: number; ct: number; flh: number }; base: { project_irr: number; equity_irr: number }; cases: Record<string, { project_irr: number; equity_irr: number }>; steps: { capex_pct: number; price_ct: number; rate_points: number } };
  };
}
interface Risk {
  wind: {
    unbuilt_kw: number; unbuilt_expiring_12m_kw: number; past_deadline_unbuilt_kw: number;
    market: { bid_date: string; tender_mw: number; submitted_mw: number; bids?: number; source: string }[];
    exposure: { company: string; group: string; kind: string; date: string; awarded_kw: number; unbuilt_kw: number }[];
    rounds: { id: string; bid_date: string; awarded_kw: number; operating_kw: number; unbuilt_kw: number; expires: string | null }[];
  };
}
interface Stats { targets_2030_mw: Record<string, number> }
interface Coloc { combos: { tier: string; combo: string; sites: number; wind_mw: number; battery_mw: number; solar_mw: number; planned_sites: number }[]; by_group: { group: string; battery_mw: number; solar_mw: number; "wind+battery": number; "wind+solar": number; "wind+solar+battery": number }[] }
interface RunupR { id: string; bid_date: string; permit_deadline?: string | null; permit: { median_days: number; share_last_8_weeks: number } | null; eligible_earlier: { share_1plus: number; share_2plus: number } | null }
interface ServiceFleet { bands: string[]; older_than_years: number; total_mw: number; older_mw: number; older_share: number; legacy_mw: number; legacy_share: number; makers: { maker: string; kind: "current" | "legacy" | "other"; units: number; mw: number; mw_by_band: number[] }[] }
interface Rep { added_mw_by_year: Record<string, number>; retired_mw_by_year: Record<string, number>; service_fleet?: ServiceFleet | null }
interface Weekly { weeks: string[]; units: number[]; mw: number[] }
interface OutlookW { next_bid_dates: string[]; permitted_pool_mw: number; permitted_pool_by_permit_year_mw: Record<string, number>; awarded_not_built_mw: number; avg_volume_mw: number | null; rounds_covered: number | null }

// ---------- formatting ----------
const CAT_LABEL: Record<AuctionCategory, string> = { developer: "Developers & IPPs", utility: "Utilities", municipal: "Stadtwerke", citizen: "Citizen & local", unattributed: "Not attributed" };
const MAKER_COLOR: Record<string, string> = { Nordex: "#0a62ff", Enercon: "#10b981", Vestas: "#f59e0b", "Siemens Gamesa": "#ef4444", GE: "#8b5cf6", Vensys: "#0f9fa8", "eno energy": "#a3e635", Other: "#94a3b8" };
const MAIN_MAKERS = ["Nordex", "Enercon", "Vestas", "Siemens Gamesa", "GE", "Vensys", "eno energy", "Other"];
const makerOf = (m: string | null) => (m && MAIN_MAKERS.includes(m) ? m : "Other");
const ct = (v: number | null | undefined, d = 2) => (v == null ? "–" : v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }));
const int = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "–" : Math.round(v).toLocaleString("en-GB"));
const mw = (kw: number) => (kw >= 1e6 ? `${(kw / 1e6).toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW` : `${int(kw / 1000)} MW`);
const pct = (v: number, d = 0) => `${(v * 100).toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d })}%`;
const pp = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(1)} pp`;
const sign = (v: number, d = 2, unit = "") => `${v >= 0 ? "+" : "−"}${ct(Math.abs(v), d)}${unit}`;
const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const mon = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
const axis = () => ({ style: { fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") } });
const WIND = () => cssVar("--tech-wind-onshore");
const ACCENT = () => cssVar("--accent");
const GREY = "#94a3b8";
const median = (xs: number[]) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
const kwOf = (r: AuctionRound) => r.awarded_kw ?? r.list_kw;
/** Every k-th band tick so labels never collide; always keeps the last one. */
const tickEvery = (ds: string[], width: number, px = 46) => {
  const k = Math.max(1, Math.ceil((ds.length * px) / Math.max(1, width - 70)));
  return ds.filter((_, i) => (ds.length - 1 - i) % k === 0);
};
function sumBy<T>(rows: T[], key: (r: T) => string, val: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function methodSteps(a: Prof["assumptions"]["wind"]) {
  return [
    { t: "Capex", d: `WindGuard 2024 cost formula from rated power, specific power (W/m²) and hub height, set to the bid year with the WindGuard turbine-price trend, plus ${a.ancillary_eur_kw} €/kW ancillary costs (grid, roads, planning).` },
    { t: "Yield", d: "DWD 200 m wind grid at the site, extrapolated to hub height; generic power curve from rated power and rotor; minus 12% for wake, availability and electrical losses; calibrated against MaStR declared site ratios → full-load hours." },
    { t: "Revenue", d: `EEG years 1–${a.years}: the higher of the award (round average × the site's correction factor, § 36h) and wind's market value, per MWh. Years ${a.years + 1}–${a.life_years}: market value on the price path. Starts two years after the bid.` },
    { t: "Returns", d: `Year 0: −capex; then revenue − opex for ${a.life_years} years. Project IRR on these flows, equity IRR after debt service, compared with the project's blended hurdle.` },
  ];
}

function MethodSteps({ a }: { a: Prof["assumptions"]["wind"] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {methodSteps(a).map((x, i) => (
        <li key={x.t} className="rounded-[14px] border border-rule bg-paper p-3">
          <p className="flex items-center gap-2 text-sm font-extrabold"><span className="figures flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[12px] text-lime">{i + 1}</span>{x.t}</p>
          <p className="mt-1.5 text-[12px] leading-snug text-ink-muted">{x.d}</p>
        </li>
      ))}
    </ol>
  );
}

function MethodBlock({ a, merchant, example, bench }: { a: Prof["assumptions"]["wind"]; merchant: Merchant | null; example?: { label: string; hurdle: number; irr: number } | null; bench?: Benchmarks }) {
  const hr = (a.hurdles as { regulated: number; contracted: number; merchant: number } | undefined) ?? { regulated: a.wacc_nominal, contracted: a.wacc_nominal + 0.01, merchant: a.wacc_nominal + 0.025 };
  const share = example ? (example.hurdle - hr.regulated) / (hr.merchant - hr.regulated) : null;
  const f = a.hik_formula as { a: number; b: number; c: number; d: number };
  const rows: [string, string, string][] = [
    ["Capex formula", `${f.a} ${f.b} × MW ${f.c} × W/m² + ${f.d} × hub m (€/kW, clamped 700–2,000)`, "WindGuard 2024"],
    ["Ancillary capex", `${a.ancillary_eur_kw} €/kW`, "WindGuard 2024"],
    ["Opex", `${a.opex_eur_kw.years_1_10} €/kW/yr (yr 1–10), ${a.opex_eur_kw.years_11_20} (11–20), 2024 prices, +${pct(a.opex_inflation)}/yr`, "WindGuard 2024"],
    ["EEG period", `${a.years} years, award value flat (nominal)`, "EEG 2023"],
    ["Debt", `${pct(a.debt_share)} of capex at ${pct(a.debt_rate, 2)}, annuity over ${a.debt_years} years`, "WindGuard 2024 (KfW 270)"],
    ["WACC (for NPV)", pct(a.wacc_nominal, 1), "Fraunhofer ISE 2024"],
    ["Hurdle rates", `Regulated (EEG award floor, opex) ${pct(Number((a.hurdles as { regulated: number })?.regulated ?? a.wacc_nominal), 1)}; contracted (PPA) ${pct(Number((a.hurdles as { contracted: number })?.contracted ?? a.wacc_nominal + 0.01), 1)}; merchant (market revenue) ${pct(Number((a.hurdles as { merchant: number })?.merchant ?? a.wacc_nominal + 0.025), 1)}. Hurdle IRR per project: each hurdle weighted by its share of revenue`, "Regulated = WACC (Fraunhofer ISE 2024); contracted and merchant: Wattlas assumption"],
    ["Equity target", pct(a.equity_target, 1), "WindGuard 2024"],
    ["Life", `${a.life_years} years (land-lease term): ${a.years} EEG years, then ${a.life_years - a.years} merchant years`, "Land-lease practice"],
    ["Merchant price path", merchant ? `Wholesale price: Ariadne scenario (PyPSA-DE, technology mix), from ${Math.round(merchant.baseload[merchant.years.indexOf(merchant.start_year ?? merchant.years[0])] ?? 0)} €/MWh today (SMARD; past years actual) to ${Math.round(merchant.baseload[merchant.years.indexOf(2035)] ?? 0)} in 2035 (nominal); wind at today's capture rate ${pct(merchant.capture_rate.wind_onshore)}` : "–", "Ariadne 2025 (CC BY 4.0), SMARD"],
    ["Revenue in the EEG years", "Higher of award and market value in each year (floating market premium: the award is a floor, the upside is kept); annual approximation, no negative-price hours", "EEG § 20, § 23a"],
    ["Revenue-linked costs", `Direct marketing and balancing ${Number(a.marketing_ct ?? 0).toFixed(1)} ct/kWh; lease ${pct(Number(a.lease_share ?? 0))} of revenue above the award level`, "Market practice; Wattlas assumption"],
    ["Tax", `After-tax IRR shown next to the pre-tax one: ${pct(Number(a.tax_rate ?? 0.3))} on profit after ${Number(a.depreciation_years ?? 16)}-year depreciation`, "Trade + corporate tax"],
    ["Not included", "Curtailment pay, negative-price hours, PPA premia, residual value", "–"],
  ];
  return (
    <div>
      <table className="mt-4 w-full text-left text-[12px]">
        <thead><tr className="border-b border-rule text-ink-muted"><th className="py-1 pr-3 font-semibold">Assumption</th><th className="py-1 pr-3 font-semibold">Value</th><th className="py-1 font-semibold">Source</th></tr></thead>
        <tbody>
          {rows.map(([k, v, src]) => (
            <tr key={k} className="border-b border-rule/60 align-top"><td className="py-1 pr-3 font-semibold">{k}</td><td className="figures py-1 pr-3">{v}</td><td className="py-1 text-ink-muted">{src}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 rounded-[14px] border border-rule bg-paper p-3 text-[12px] leading-snug text-ink-muted">
        <p className="text-sm font-extrabold text-ink">How the hurdles are set</p>
        <p className="mt-1.5"><b className="text-ink">Base rates.</b> Regulated {pct(hr.regulated, 1)}: the nominal WACC for onshore wind in Fraunhofer ISE (2024); EEG income is fixed by law. Contracted {pct(hr.contracted, 1)}: +1 point, because a PPA fixes the price but is agreed years later and carries buyer credit and profile risk. Merchant {pct(hr.merchant, 1)}: +2.5 points for full price risk. Both premiums are Wattlas assumptions from market practice, not taken from a study.</p>
        <p className="mt-1.5"><b className="text-ink">Both hurdles over one life.</b> A project is partly regulated and partly merchant, so it gets both hurdles, each on its own part of the cash flow: the award floor in the EEG years (and opex) at the regulated hurdle; market value above the award in the EEG years and all revenue after year {a.years} at the merchant hurdle. The project&apos;s value is the sum of these parts. Its hurdle is the blend of the two rates, weighted by each part&apos;s share of lifetime revenue (present value), so a project that earns more from the market faces a higher hurdle.</p>
        {example && share != null && <p className="mt-1.5"><b className="text-ink">Example, {example.label} round (median).</b> About {Math.round((1 - share) * 100)}% of revenue is the award floor and {Math.round(share * 100)}% market revenue: {pct(hr.regulated, 1)} × {(1 - share).toFixed(2)} + {pct(hr.merchant, 1)} × {share.toFixed(2)} ≈ {pct(example.hurdle, 1)}, against a project IRR of {pct(example.irr, 1)} .</p>}
        {bench && <p className="mt-1.5">Benchmark against published figures: see the exhibit &quot;Hurdle benchmark&quot;.</p>}
      </div>
    </div>
  );
}

// ---------- report ----------
export function WindAuctionReport({ version, base = "/data", themeId = "full", edition }: { version: string; base?: string; themeId?: ThemeId; edition?: { label: string; frozen: boolean; asOf?: string } }) {
  const th = theme(themeId, "wind") ?? THEMES[0];
  const params = useSearchParams();
  const [d, setD] = useState<{ a: Auctions; awards: Award[]; prof: Prof | null; risk: Risk | null; out: OutlookW | null; states: GeoJSON.FeatureCollection | null; stats: Stats | null; coloc: Coloc | null; runup: RunupR[]; weekly: Weekly | null; rep: Rep | null; strat: StrategyFile | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const j = (p: string) => fetch(`${base}/${p}?v=${version}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([j("auctions/onshore.json"), j("auctions/awards.json"), j("costs/profitability.json"), j("auctions/market_risk.json"), j("outlook/outlook.json"), j("boundaries/states.geojson"), j("monitor/stats.json"), j("auctions/colocation.json"), j("auctions/runup.json"), j("auctions/strategy.json")])
      .then(([a, w, prof, risk, out, states, stats, coloc, runup, strat]) => {
        if (!a || !w) return setFailed(true);
        setD({ a, awards: w.awards, prof, risk, out: out?.auction_outlook?.wind ?? null, states, stats, coloc, runup: runup?.wind?.rounds ?? [], weekly: runup?.wind?.weekly_permits ?? null, rep: out?.repowering ?? null, strat });
      })
      .catch(() => setFailed(true));
  }, [version, base]);

  const m = useMemo(() => {
    if (!d) return null;
    const { a, awards, prof, risk } = d;
    const rounds = a.rounds.filter((r) => r.avg_ct);
    const want = params.get("round");
    const i = want && rounds.some((r) => r.id === want) ? rounds.findIndex((r) => r.id === want) : rounds.length - 1;
    const r = rounds[i];
    const prev = i > 0 ? rounds[i - 1] : null;
    const last4 = rounds.slice(Math.max(0, i - 4), i);
    const avg4 = (f: (x: AuctionRound) => number | null) => {
      const v = last4.map(f).filter((x): x is number => x != null);
      return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
    };
    const ra = awards.filter((x) => x.round === r.id);
    const pa = prev ? awards.filter((x) => x.round === prev.id) : [];
    const tot = ra.reduce((s, x) => s + x.kw, 0) || 1;
    const market = risk?.wind.market.find((x) => x.bid_date === r.bid_date) ?? null;
    const profRounds = prof?.wind.by_round ?? [];
    const profR = profRounds.find((x) => x.round === r.id) ?? null;
    const profPrev = prev ? profRounds.find((x) => x.round === prev.id) ?? null : null;
    const pf = prof?.wind.projects.fields ?? [];
    const col = (k: string) => pf.indexOf(k);
    const projAll = prof?.wind.projects.rows ?? [];
    const econRound = profR ? r : [...rounds.slice(0, i + 1)].reverse().find((x) => profRounds.some((p) => p.round === x.id)) ?? null;
    const econR = econRound ? profRounds.find((p) => p.round === econRound.id) ?? null : null;
    const proj = econRound ? projAll.filter((row) => row[col("round")] === econRound.id) : [];
    return { a, rounds, r, prev, i, last4, avg4, ra, pa, tot, market, profR, profPrev, econRound, econR, proj, col, profRounds };
  }, [d, params]);

  if (failed) return <p className="py-10 text-ink-muted">Auction data is not available.</p>;
  if (!d || !m) return <Loading height={700} />;
  const { a, rounds, r, prev, ra, pa, tot, market, econRound, econR, proj, col, profRounds, avg4 } = m;
  const { prof, risk, out, states, stats, coloc, runup, rep, awards } = d;
  const ORDER_ALL = ["target", "backlog", "glance", "trend", "competition", "merit", "yield", "correction", "breakeven", "winrate", "geo", "method", "irr", "irrtrend", "capex", "sens", "market", "merchant", "hurdles", "implied", "techcompare", "irrstate", "winners", "mix", "concentration", "momentum", "benchmark", "sellhold", "scaling", "financing", "runup", "regwave", "buildtime", "speed", "buildco", "risk", "split", "permits", "grid", "hybrid", "parks", "oem", "size", "oemstrategy", "service", "pipeline", "deals", "prices"];
  const N = (k: string) => ORDER.indexOf(k) + 1;
  const KICK: Record<string, string> = { financing: "Project vs corporate finance", regwave: "Registration waves", buildtime: "Time to build", buildco: "Speed by company and maker", split: "Bid splitting", service: "O&M and service fleet", target: "2030 target gap", backlog: "Awards vs construction", glance: "Round at a glance", trend: "Price and volume trend", competition: "Competition", merit: "Merit order", yield: "Wind yield", correction: "Correction factor", breakeven: "Break-even award", winrate: "Win rate by site quality", geo: "Geography", method: "How the IRR is built", irr: "Project returns", irrtrend: "Return trend", capex: "Capex vs affordable capex", sens: "Sensitivities", market: "Market value", merchant: "EEG, then merchant", hurdles: "Hurdle benchmark", implied: "What bidders price in", sellhold: "Keep or sell", scaling: "Scaling", parks: "One park, several bids", deals: "Transactions", prices: "Price ranges", techcompare: "Wind vs solar", irrstate: "Returns by state", winners: "Winners", mix: "Owner mix", concentration: "Concentration", momentum: "Momentum", benchmark: "Player benchmark", speed: "Speed to operation", risk: "Build-out risk", runup: "Permit timing", permits: "Permit conversion", grid: "Grid connection", hybrid: "Hybrid sites", oem: "OEM share", size: "Turbine size", oemstrategy: "OEM strategy", pipeline: "Pipeline" };
  const CHAPTERS = [
    { n: 1, title: "Market context, prices and competition", lead: "How far the 2030 target is, how much was on offer, how many wanted it, and what it cost.", keys: ["target", "backlog", "glance", "trend", "competition"] },
    { n: 2, title: "Sites, yield and merit order", lead: "Where the projects are, how windy their sites are, and what the EEG correction adds.", keys: ["merit", "yield", "correction", "breakeven", "winrate", "geo"] },
    { n: 3, title: "Project economics", lead: "What a typical awarded project earns: IRR, capex, opex and market value. Model estimates, not company figures.", keys: ["method", "irr", "irrtrend", "capex", "sens", "market", "merchant", "hurdles", "implied", "techcompare", "irrstate"] },
    { n: 4, title: "Winners and competitive landscape", lead: "Who won this round, how the owner mix is shifting, and which players gain or lose ground.", keys: ["winners", "mix", "concentration", "momentum", "benchmark", "sellhold", "scaling", "financing"] },
    { n: 5, title: "Execution and project development", lead: "Permit timing, registration waves, how fast awards get built and by whom, build-out risk, bid splitting, permits, grid connection and hybrid sites.", keys: ["runup", "regwave", "buildtime", "speed", "buildco", "risk", "split", "permits", "grid", "hybrid", "parks"] },
    { n: 6, title: "Technology, OEM strategy and service", lead: "Which turbines win, how big they get, how the main bidders buy, and who services the fleet.", keys: ["oem", "size", "oemstrategy", "service"] },
    { n: 7, title: "Outlook and implications", lead: "How much is waiting to bid, and what it means for developers and IPPs.", keys: ["pipeline", "deals", "prices"] },
  ];
  const label = day(r.bid_date);
  const SRC = "Bundesnetzagentur (round results, award list), Marktstammdatenregister; analysis Wattlas";

  // ----- round at a glance -----
  const dAvg = prev ? r.avg_ct - prev.avg_ct : null;
  const a4 = avg4((x) => x.avg_ct);
  const yearAgo = rounds[Math.max(0, m.i - 4)];
  const over = market ? market.submitted_mw / market.tender_mw : null;
  const awardedShare = r.volume_kw ? kwOf(r) / r.volume_kw : null;
  const comp = (risk?.wind.market ?? []).slice(-6).flatMap((x) => [
    { d: x.bid_date, k: "Tendered", v: x.tender_mw },
    { d: x.bid_date, k: "Bids submitted", v: x.submitted_mw },
    { d: x.bid_date, k: "Awarded", v: (rounds.find((y) => y.bid_date === x.bid_date)?.awarded_kw ?? 0) / 1000 },
  ]);
  const recent = rounds.slice(Math.max(0, m.i - 15), m.i + 1);

  // ----- sites, yield, merit order -----
  const curve = (id: string) => {
    const mo = a.merit_order[id] ?? [];
    const total = mo.reduce((s, x) => s + x[0], 0) || 1;
    let c = 0;
    return mo.map(([mwv, flh, q]) => { c += mwv; return { share: c / total, flh, q }; });
  };
  const curR = curve(r.id);
  const curP = prev ? curve(prev.id) : [];
  const medFlh = (cv: { share: number; flh: number }[]) => cv.find((x) => x.share >= 0.5)?.flh ?? NaN;
  const mR = medFlh(curR), mP = medFlh(curP);
  const yearCurve = (y: string) => {
    const mo = rounds.filter((x) => x.bid_date.startsWith(y) && x.id !== r.id).flatMap((x) => a.merit_order[x.id] ?? []).sort((p1, p2) => p2[1] - p1[1]);
    const total = mo.reduce((s2, x) => s2 + x[0], 0) || 1;
    let c = 0;
    return mo.map(([mwv, flh, q]) => { c += mwv; return { share: c / total, flh, q }; });
  };
  const yr = Number(r.bid_date.slice(0, 4));
  const yearLines = [String(yr - 1), String(yr - 2)].map((y) => ({ y, cv: yearCurve(y) })).filter((x) => x.cv.length > 0);
  const LR = day(r.bid_date), LP = prev ? day(prev.bid_date) : "";
  const meritData = [
    ...yearLines.flatMap((l) => l.cv.map((x) => ({ ...x, round: `All rounds ${l.y}` }))),
    ...curP.map((x) => ({ ...x, round: LP })),
    ...curR.map((x) => ({ ...x, round: LR })),
  ];
  const meritDomain = [LR, LP, ...yearLines.map((l) => `All rounds ${l.y}`)].filter(Boolean);
  const meritRange = [ACCENT(), GREY, "#93c5fd", "#c7d2fe"].slice(0, meritDomain.length);
  const flhTrend = recent.filter((x) => x.full_load_hours_avg).map((x) => ({ d: new Date(x.bid_date), flh: x.full_load_hours_avg!, q: x.quality_pct_avg ?? NaN, cur: x.id === r.id }));
  const weak = ra.filter((x) => (x.quality_pct ?? 100) < 80).reduce((s, x) => s + x.kw, 0) / tot;
  const weakPrev = pa.length ? pa.filter((x) => (x.quality_pct ?? 100) < 80).reduce((s, x) => s + x.kw, 0) / (pa.reduce((s, x) => s + x.kw, 0) || 1) : null;
  const corr = recent.filter((x) => x.received_ct_est).flatMap((x) => [
    { d: new Date(x.bid_date), k: "Award value", v: x.avg_ct },
    { d: new Date(x.bid_date), k: "Received after correction (est.)", v: x.received_ct_est! },
  ]);
  const uplift = r.received_ct_est ? r.received_ct_est - r.avg_ct : null;
  const pts = ra.filter((x) => x.lat != null && x.lon != null);
  const byState = sumBy(ra, (x) => x.state ?? "Unknown", (x) => x.kw);
  const south = ra.filter((x) => x.state === "Bayern" || x.state === "Baden-Württemberg").reduce((s, x) => s + x.kw, 0) / tot;

  // ----- economics -----
  const wacc = prof?.assumptions.wind.wacc_nominal ?? 0.058;
  // Main (and only) case: EEG for 20 years with the award as a floor and market upside kept, then merchant to the end of the land lease.
  const projPairs = proj.map((row) => ({ irr: Number(row[col("project_irr_merchant")]), hurdle: Number(row[col("hurdle_merchant")]) })).filter((x) => Number.isFinite(x.irr) && Number.isFinite(x.hurdle));
  const irrs = projPairs.map((x) => x.irr);
  const irrHist = irrs.map((v) => ({ v: Math.max(0, Math.min(0.2, v)) }));
  const aboveHurdle = projPairs.length ? projPairs.filter((x) => x.irr >= x.hurdle).length / projPairs.length : null;
  const econTrend = profRounds.filter((x) => rounds.some((y) => y.id === x.round) && x.project_irr_merchant && x.hurdle_merchant).slice(-16);
  const CASE = `EEG with market upside, then merchant to year ${prof?.assumptions.wind.life_years ?? 30}`;
  const sens = prof?.wind.sensitivity;
  const mkt = prof?.market;
  const merch = prof?.merchant ?? null;
  const solarRounds = (prof as unknown as { solar?: { by_round: ProfRound[] } } | null)?.solar?.by_round ?? [];
  const solarLast = solarRounds.at(-1) ?? null;
  const benchR = (prof?.assumptions as unknown as { hurdle_benchmarks?: Benchmarks } | undefined)?.hurdle_benchmarks ?? null;
  const hR = ((prof?.assumptions.wind as unknown as { hurdles?: { regulated: number; contracted: number; merchant: number } } | undefined)?.hurdles) ?? { regulated: wacc, contracted: wacc + 0.01, merchant: wacc + 0.025 };
  const sugR = benchR ? suggestHurdles(benchR) : null;
  const tor = sens && prof ? tornado("wind", sens.representative, prof.assumptions.wind, merch, merch ? "merchant" : "award") : null;
  const swing = (k: "project" | "equity") => (tor ? tor.rows.filter((x) => x[k][0] != null && x[k][1] != null).map((x) => ({ d: x.driver, v: Math.abs(x[k][1]! - x[k][0]!) })).sort((x, y) => y.v - x.v) : []);
  const swP = swing("project");
  const swE = swing("equity");
  const mv = (mkt?.monthly ?? []).map((x) => ({ d: new Date(`${x.month}-15T00:00:00`), base: x.baseload, wind: x.wind_onshore }));
  const awardEur = r.avg_ct * 10;

  // ----- winners -----
  const BUCKETS = ["Not attributed", "Citizen & local (all)", "Other Stadtwerke"];
  const byGroup = sumBy(ra, (x) => x.rank_group || x.group || "Not attributed", (x) => x.kw);
  const named = byGroup.filter(([g]) => !BUCKETS.includes(g));
  const winBars = named.slice(0, 12).map(([g, kw]) => ({ g, mw: kw / 1000, cat: ra.find((x) => (x.rank_group || x.group) === g)?.category ?? "developer" }));
  const shareRounds = rounds.slice(Math.max(0, m.i - 11), m.i + 1);
  const catShare = shareRounds.flatMap((x) => {
    const t = CATEGORY_ORDER.reduce((s, c) => s + (x.kw_by_category?.[c] ?? 0), 0) || 1;
    return CATEGORY_ORDER.map((c) => ({ d: x.bid_date, c: CAT_LABEL[c], v: (x.kw_by_category?.[c] ?? 0) / t }));
  });
  const catNow = (c: AuctionCategory) => (r.kw_by_category?.[c] ?? 0) / (CATEGORY_ORDER.reduce((s, k) => s + (r.kw_by_category?.[k] ?? 0), 0) || 1);
  const catAvg = (c: AuctionCategory) => {
    const xs = shareRounds.slice(0, -1).map((x) => (x.kw_by_category?.[c] ?? 0) / (CATEGORY_ORDER.reduce((s, k) => s + (x.kw_by_category?.[k] ?? 0), 0) || 1));
    return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0;
  };
  const prevGroups = new Set(awards_groups(d.awards, rounds.slice(0, m.i).map((x) => x.id)));
  const newcomers = named.filter(([g]) => !prevGroups.has(g));
  const dyn = (a.dynamics?.groups ?? []).filter((g) => !BUCKETS.includes(g.group)).slice(0, 14);
  const dumb = dyn.flatMap((g) => [{ g: g.group, k: `${a.dynamics!.early.join("–")}`, v: g.share_early }, { g: g.group, k: `${a.dynamics!.late.join("–")}`, v: g.share_late }]);
  const risers = [...dyn].sort((x, y) => y.momentum_pp - x.momentum_pp).slice(0, 3);
  const fallers = [...dyn].sort((x, y) => x.momentum_pp - y.momentum_pp).slice(0, 3);

  // ----- technology -----
  const oemRounds = rounds.slice(Math.max(0, m.i - 11), m.i + 1);
  const oem = oemRounds.flatMap((x) => {
    const e = Object.entries(x.kw_by_maker ?? {});
    const t = e.reduce((s, [, v]) => s + v, 0) || 1;
    const mm = new Map<string, number>();
    for (const [k, v] of e) mm.set(makerOf(k), (mm.get(makerOf(k)) ?? 0) + v);
    return [...mm.entries()].map(([k, v]) => ({ d: x.bid_date, maker: k, v: v / t }));
  });
  const oemNow = sumBy(ra, (x) => makerOf(x.maker), (x) => x.kw);
  const oemPrev = sumBy(pa, (x) => makerOf(x.maker), (x) => x.kw);
  const pTot = pa.reduce((s, x) => s + x.kw, 0) || 1;
  const sizeTrend = oemRounds.map((x) => {
    const aw = d.awards.filter((y) => y.round === x.id && y.rotor_diameter_m);
    return { d: new Date(x.bid_date), rotor: median(aw.map((y) => y.rotor_diameter_m!)), hub: median(aw.map((y) => y.hub_height_m ?? NaN)) };
  }).filter((x) => Number.isFinite(x.rotor));
  const profiles = [...a.company_profiles].sort((x, y) => y.kw_by_year.reduce((s, v) => s + v, 0) - x.kw_by_year.reduce((s, v) => s + v, 0)).slice(0, 12);
  const mix = profiles.flatMap((p) => {
    const t = Object.values(p.kw_by_maker).reduce((s, v) => s + v, 0) || 1;
    const mm = new Map<string, number>();
    for (const [k, v] of Object.entries(p.kw_by_maker)) mm.set(makerOf(k), (mm.get(makerOf(k)) ?? 0) + v);
    return [...mm.entries()].map(([k, v]) => ({ g: p.group, maker: k, v: v / t }));
  });
  const loyal = profiles.map((p) => {
    const e = Object.entries(p.kw_by_maker).sort((x, y) => y[1] - x[1]);
    const t = e.reduce((s, [, v]) => s + v, 0) || 1;
    return { g: p.group, m: e[0]?.[0] ?? "–", s: (e[0]?.[1] ?? 0) / t };
  });
  const single = loyal.filter((x) => x.s >= 0.75);
  const topModel = sumBy(ra.filter((x) => x.model), (x) => `${x.maker ?? ""} ${x.model}`.trim(), (x) => x.kw)[0];

  // ----- outlook -----
  const pool = out ? Object.entries(out.permitted_pool_by_permit_year_mw).filter(([y]) => Number(y) >= 2021).map(([y, v]) => ({ y, v })) : [];
  const unbuilt = risk?.wind.unbuilt_kw ?? null;
  const expiring = risk?.wind.unbuilt_expiring_12m_kw ?? null;

  // ----- market context -----
  const installed = a.fleet?.total_mw ?? null;
  const target = stats?.targets_2030_mw?.wind_onshore ?? null;
  const asYear = Number(version.slice(0, 4));
  const yearsLeft = 2030 - asYear;
  const needPerYear = installed != null && target != null && yearsLeft > 0 ? (target - installed) / yearsLeft : null;
  const netYears = rep ? Object.keys(rep.added_mw_by_year).filter((y) => Number(y) >= 2017).map((y) => ({ y, net: (rep.added_mw_by_year[y] ?? 0) - (rep.retired_mw_by_year[y] ?? 0), added: rep.added_mw_by_year[y] ?? 0, cur: Number(y) === asYear })) : [];
  const netNow = netYears.find((x) => x.cur)?.net ?? null;
  const awardedByYear = new Map<string, number>();
  for (const x of rounds.slice(0, m.i + 1)) awardedByYear.set(x.bid_date.slice(0, 4), (awardedByYear.get(x.bid_date.slice(0, 4)) ?? 0) + kwOf(x) / 1000);
  const backlog = netYears.filter((x) => Number(x.y) >= 2019).flatMap((x) => [{ y: x.y, k: "Awarded in auctions", v: awardedByYear.get(x.y) ?? 0 }, { y: x.y, k: "Commissioned", v: x.added }]);
  const aw3 = [...awardedByYear.entries()].filter(([y]) => Number(y) >= asYear - 2).reduce((s2, [, v]) => s2 + v, 0);
  const built3 = netYears.filter((x) => Number(x.y) >= asYear - 2).reduce((s2, x) => s2 + x.added, 0);

  // ----- bid strategy: break-even award -----
  const slopeRep = sens && "max_capex" in (sens.cases.price_plus as object) ? ((sens.cases.price_plus as unknown as { max_capex: number }).max_capex - (sens.cases.price_minus as unknown as { max_capex: number }).max_capex) / (2 * sens.steps.price_ct) : null;
  const be = slopeRep && sens ? proj.map((row) => {
    const flh = Number(row[col("flh")]), ctv = Number(row[col("ct")]), cap = Number(row[col("capex")]), mx = Number(row[col("max_capex")]);
    const slope = slopeRep * (flh / sens.representative.flh);
    return { flh, req: ctv + (cap - mx) / slope, ct: ctv };
  }).filter((x) => Number.isFinite(x.req) && Number.isFinite(x.flh) && x.req > 0 && x.req < 15) : [];
  const beMed = median(be.map((x) => x.req));
  const recMed = median(be.map((x) => x.ct));
  const fit = (() => {
    if (be.length < 10) return null;
    const mx = be.reduce((s2, x) => s2 + x.flh, 0) / be.length, my = be.reduce((s2, x) => s2 + x.req, 0) / be.length;
    const b = be.reduce((s2, x) => s2 + (x.flh - mx) * (x.req - my), 0) / (be.reduce((s2, x) => s2 + (x.flh - mx) ** 2, 0) || 1);
    return { b, a: my - b * mx };
  })();
  const winQ = a.success?.awarded_by_quality ?? [];
  const permitsConv = a.success?.permits_by_year ?? [];

  // ----- returns by state -----
  const irrState = (prof?.wind as unknown as { by_state?: { state: string; projects: number; project_irr_merchant?: Q | null; flh: Q; ct: Q }[] })?.by_state?.filter((x) => x.projects >= 20 && x.project_irr_merchant).map((x) => ({ s: x.state, v: x.project_irr_merchant!.median, n: x.projects, flh: x.flh.median, ct: x.ct.median })).sort((x, y) => y.v - x.v) ?? [];
  const stTop = irrState.slice(0, 3), stLow = irrState.slice(-3);
  const avgOf = (xs: typeof irrState, k: "flh" | "ct") => (xs.length ? xs.reduce((t, x) => t + x[k], 0) / xs.length : NaN);

  // ----- competitive structure -----
  const conc = rounds.slice(Math.max(0, m.i - 15), m.i + 1).map((x) => {
    const aw = d.awards.filter((y) => y.round === x.id);
    const t = aw.reduce((s2, y) => s2 + y.kw, 0) || 1;
    const g = sumBy(aw.filter((y) => !BUCKETS.includes(y.rank_group || y.group || "Not attributed")), (y) => y.rank_group || y.group || "", (y) => y.kw);
    return { d: x.bid_date, top5: g.slice(0, 5).reduce((s2, [, v]) => s2 + v, 0) / t, winners: g.length };
  });
  const bench = [...a.company_profiles].sort((x, y) => y.kw_by_year.reduce((s2, v) => s2 + v, 0) - x.kw_by_year.reduce((s2, v) => s2 + v, 0)).slice(0, 15).filter((p2) => p2.quality_pct_avg != null && p2.realised_share != null).map((p2) => ({ g: p2.group, q: p2.quality_pct_avg!, real: Math.min(1, p2.realised_share!), mwv: p2.kw_by_year.reduce((s2, v) => s2 + v, 0) / 1000, cat: p2.category }));
  const speed = CATEGORY_ORDER.filter((c) => a.drivers?.[c]).map((c) => ({ c: CAT_LABEL[c], cat: c, months: a.drivers[c].median_months_to_operation ?? NaN, real: a.drivers[c].realised_share ?? NaN })).filter((x) => Number.isFinite(x.months));

  // ----- execution -----
  const run = runup.filter((x) => x.permit && x.eligible_earlier).slice(-12).flatMap((x) => [
    { d: new Date(x.bid_date), k: "Permitted in the last 8 weeks before the bid", v: x.permit!.share_last_8_weeks },
    { d: new Date(x.bid_date), k: "Eligible in 2+ earlier rounds (re-bids)", v: x.eligible_earlier!.share_2plus },
  ]);
  const runNow = runup.find((x) => x.id === r.id) ?? runup.at(-1);

  // ----- registration waves: permits per week and per-round timing -----
  const weekRows = d.weekly ? d.weekly.weeks.map((w, k) => ({ d: new Date(`${w}T00:00:00`), mw: d.weekly!.mw[k] })).filter((x) => x.d >= new Date("2023-01-01T00:00:00")) : [];
  const deadlines = runup.filter((x) => x.permit_deadline && x.permit_deadline >= "2023-01-01").map((x) => ({ d: new Date(`${x.permit_deadline}T00:00:00`) }));
  const permMed = runup.filter((x) => x.permit && x.bid_date >= "2021-01-01").map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: -x.permit!.median_days / 7 }));
  const peakWeek = weekRows.length ? weekRows.reduce((m0, x) => (x.mw > m0.mw ? x : m0), weekRows[0]) : null;

  // ----- time to build: share of awards with half their turbines running within H months -----
  const asOfD = new Date(`${version.slice(0, 10)}T00:00:00`);
  const ageMo = (x: Award) => (asOfD.getTime() - new Date(`${x.bid_date}T00:00:00`).getTime()) / (30.44 * 864e5);
  const HORIZONS = [18, 24, 30, 36];
  const awYears = [...new Set(awards.map((x) => x.bid_date.slice(0, 4)))].sort();
  const builtWithin = (xs: Award[], h: number) => { const el = xs.filter((x) => ageMo(x) >= h); return el.length >= 20 ? { v: el.filter((x) => x.months_to_operation != null && x.months_to_operation <= h).length / el.length, n: el.length } : null; };
  const buildRows = awYears.flatMap((y) => HORIZONS.map((h) => ({ y, h, r: builtWithin(awards.filter((x) => x.bid_date.startsWith(y)), h) }))).filter((x) => x.r).map((x) => ({ d: new Date(`${x.y}-07-01T00:00:00`), k: `within ${x.h} months`, v: x.r!.v, n: x.r!.n, y: x.y }));
  const b24 = buildRows.filter((x) => x.k === "within 24 months");
  const b24first = b24.find((x) => x.y === "2019") ?? b24[0];
  const b24last = b24.at(-1);

  // ----- speed by company and maker: awards old enough to be judged (36+ months) -----
  const judged = awards.filter((x) => ageMo(x) >= 36);
  const speedBy = (key: (x: Award) => string | null, min: number) => {
    const g = new Map<string, Award[]>();
    for (const x of judged) { const k = key(x); if (k) g.set(k, [...(g.get(k) ?? []), x]); }
    return [...g].filter(([, xs]) => xs.length >= min).map(([k, xs]) => {
      const done = xs.map((x) => x.months_to_operation).filter((v): v is number => v != null && v >= 0).sort((p, q) => p - q);
      return { k, n: xs.length, med: done.length ? done[Math.floor(done.length / 2)] : NaN, within30: xs.filter((x) => x.months_to_operation != null && x.months_to_operation <= 30).length / xs.length };
    }).filter((x) => Number.isFinite(x.med)).sort((p, q) => p.med - q.med);
  };
  const BAD_GROUP = new Set(["Partnerships (GbR)", "Local companies (likely)", "Citizen wind farms", "Raiffeisen & farmers", "Stadtwerke (other)"]);
  const coSpeed = speedBy((x) => (x.group && x.category !== "unattributed" && !BAD_GROUP.has(x.group) ? x.group : null), 15);
  const makerSpeed = speedBy((x) => (x.maker ? makerOf(x.maker) : null), 20).filter((x) => x.k !== "Other");

  // ----- bid splitting: single-turbine awards -----
  const splitRows = awYears.map((y) => { const xs = awards.filter((x) => x.bid_date.startsWith(y) && x.turbines != null); const kw = xs.reduce((t, x) => t + x.kw, 0) || 1; return { y, n: xs.length, share: xs.filter((x) => x.turbines === 1).length / (xs.length || 1), kwShare: xs.filter((x) => x.turbines === 1).reduce((t, x) => t + x.kw, 0) / kw }; }).filter((x) => x.n >= 50);
  const splitPlot = splitRows.flatMap((x) => [{ d: new Date(`${x.y}-07-01T00:00:00`), k: "Share of awards", v: x.share }, { d: new Date(`${x.y}-07-01T00:00:00`), k: "Share of awarded capacity", v: x.kwShare }]);
  const splitEarly = splitRows.filter((x) => x.y >= "2023" && x.y <= "2024");
  const splitLate = splitRows.filter((x) => x.y >= "2025");
  const avgShare = (xs: typeof splitRows) => (xs.length ? xs.reduce((t, x) => t + x.share, 0) / xs.length : NaN);
  const splitGroups = (() => {
    const g = new Map<string, Award[]>();
    for (const x of awards) if (x.bid_date >= "2025-01-01" && x.turbines != null && x.group && x.category !== "unattributed" && !BAD_GROUP.has(x.group)) g.set(x.group, [...(g.get(x.group) ?? []), x]);
    return [...g].filter(([, xs]) => xs.length >= 20).map(([k, xs]) => ({ k, n: xs.length, single: xs.filter((x) => x.turbines === 1).length / xs.length, turbines: xs.reduce((t, x) => t + (x.turbines ?? 0), 0) })).sort((p, q) => q.n - p.n).slice(0, 10);
  })();

  // ----- O&M: service fleet by maker and age band -----
  const sf = d.rep?.service_fleet ?? null;
  const sfMakers = sf ? sf.makers.filter((x) => x.mw >= 150) : [];
  const sfRows = sf ? sfMakers.flatMap((x) => sf.bands.map((b, k) => ({ maker: x.maker, kind: x.kind, band: b, v: x.mw_by_band[k] / 1000 }))) : [];
  const opex = prof?.assumptions.wind.opex_eur_kw ?? null;
  const VOLT: Record<string, string> = { "Höchstspannung": "Extra-high voltage", Hochspannung: "High voltage", "Umspannebene Hochspannung/Mittelspannung": "HV/MV substation", Mittelspannung: "Medium voltage" };
  const VOLTS = ["Extra-high voltage", "High voltage", "HV/MV substation", "Medium voltage", "Low / other"];
  const voltRows = Object.entries(a.success?.voltage_by_category ?? {}).flatMap(([c, v]) => {
    const e = Object.entries(v as Record<string, number>);
    const t = e.reduce((s2, [, x]) => s2 + x, 0) || 1;
    const mm = new Map<string, number>();
    for (const [k, x] of e) mm.set(VOLT[k] ?? "Low / other", (mm.get(VOLT[k] ?? "Low / other") ?? 0) + x);
    return [...mm.entries()].map(([k, x]) => ({ c: CAT_LABEL[c as AuctionCategory] ?? c, k, v: x / t }));
  });
  const HV = new Set(["Höchstspannung", "Hochspannung", "Umspannebene Hochspannung/Mittelspannung"]);
  const gridByGroup = (() => {
    const g = new Map<string, { kw: number; hv: number; n: number }>();
    for (const x of awards) {
      if (x.bid_date < "2023-01-01" || !x.grid_voltage || !x.group || x.category === "unattributed" || BAD_GROUP.has(x.group)) continue;
      const e = g.get(x.group) ?? { kw: 0, hv: 0, n: 0 };
      e.kw += x.kw; e.n += 1; if (HV.has(x.grid_voltage)) e.hv += x.kw;
      g.set(x.group, e);
    }
    return [...g].map(([k, e]) => ({ k, mw: e.kw / 1000, hv: e.hv / e.kw, n: e.n })).sort((p, q) => q.mw - p.mw).slice(0, 12);
  })();
  const hvShare = (() => {
    const all = Object.values(a.success?.voltage_by_category ?? {}).flatMap((v) => Object.entries(v as Record<string, number>));
    const t = all.reduce((s2, [, x]) => s2 + x, 0) || 1;
    return all.filter(([k]) => k === "Hochspannung" || k === "Höchstspannung" || k.startsWith("Umspannebene Hoch")).reduce((s2, [, x]) => s2 + x, 0) / t;
  })();
  const combos = coloc?.combos ?? [];
  const hybWind = combos.reduce((s2, x) => s2 + x.wind_mw, 0);
  const hybBatt = combos.reduce((s2, x) => s2 + x.battery_mw, 0);
  const hybSolar = combos.reduce((s2, x) => s2 + x.solar_mw, 0);
  const hybPlanned = combos.reduce((s2, x) => s2 + x.planned_sites, 0);
  const hybGroups = (coloc?.by_group ?? []).filter((x) => !["Citizen wind farms", "Not attributed"].includes(x.group)).map((x) => ({ g: x.group, b: x.battery_mw, s: x.solar_mw })).sort((x, y) => y.b + y.s - (x.b + x.s)).slice(0, 10);
  const hybRows = hybGroups.flatMap((x) => [{ g: x.g, k: "Battery", v: x.b }, { g: x.g, k: "Solar", v: x.s }]);

  // ----- executive summary -----
  const has: Record<string, boolean> = {
    target: installed != null && target != null && needPerYear != null, backlog: backlog.length > 0, breakeven: false /* EEG-only view removed (user, 2 Dec 2026) */, winrate: winQ.length > 0,
    method: !!(econR && econRound), irr: !!(econR && econRound), irrtrend: !!(econR && econRound), capex: false /* EEG-only capex view removed */, sens: !!(econR && econRound && sens), market: !!(econR && econRound && mv.length > 0), merchant: !!(econR && econRound && merch && econR.project_irr_merchant), hurdles: !!(econR && econRound && benchR), sellhold: !!d.strat, scaling: !!d.strat, parks: !!d.strat, deals: !!d.strat, prices: (d.strat?.public_deals.price_points?.length ?? 0) > 0, techcompare: !!(econR && econRound && solarLast), implied: (prof?.wind.implied_price?.filter((x) => x.eur_mwh_2030 != null).length ?? 0) > 2 && !!merch,
    irrstate: irrState.length > 3, concentration: conc.length > 2, momentum: dumb.length > 0, benchmark: bench.length > 3, speed: speed.length > 0, risk: unbuilt != null,
    financing: !!(econR?.project_irr_merchant && econR.equity_irr_merchant), runup: run.length > 0 && !!runNow?.permit, regwave: weekRows.length > 20, buildtime: b24.length > 2, buildco: coSpeed.length > 3, split: splitRows.length > 3, service: !!sf && sfMakers.length > 3, permits: permitsConv.length > 0, grid: voltRows.length > 0, hybrid: combos.length > 0, size: sizeTrend.length > 2, pipeline: !!out,
  };
  const tk = THEME_KEYS[th.id];
  const allowed = new Set(CHAPTERS.filter((c) => th.chapters.includes(c.n)).flatMap((c) => c.keys).filter((k) => (!tk?.only || tk.only.includes(k) || !CHAPTERS.find((c) => c.keys.includes(k) && [4, 7].includes(c.n))) && !tk?.without?.includes(k)));
  if (tk?.only) for (const k of [...allowed]) if (!tk.only.includes(k)) allowed.delete(k);
  const ORDER = ORDER_ALL.filter((k) => (has[k] ?? true) && allowed.has(k));
  const chaps = CHAPTERS.filter((c) => th.chapters.includes(c.n) && c.keys.some((k) => allowed.has(k)));
  const dn = (n: number) => chaps.findIndex((c) => c.n === n) + 1;
  const inTheme = (n: number) => dn(n) > 0;
  const shown = new Set(ORDER);
  const firstOf = (n: number) => CHAPTERS.find((c) => c.n === n)?.keys.find((k) => shown.has(k)) ?? null;
  const chapterFor = (k: string) => {
    const c = CHAPTERS.find((x) => x.keys.includes(k));
    return c && firstOf(c.n) === k ? { n: dn(c.n), title: c.title, lead: c.lead } : undefined;
  };
  const execAll: { h: string; t: string; ex: number }[] = [
    ...(needPerYear != null && target != null ? [{ h: `2030 target needs ~${(needPerYear / 1000).toFixed(1)} GW a year`, t: `${int((target - (installed ?? 0)) / 1000)} GW left to build in ${yearsLeft} years${netNow ? `; ${asYear} adds about ${(netNow / 1000).toFixed(1)} GW net` : ""}. Tender volumes will stay high.`, ex: N("target") }] : []),
    { h: `Price down to ${ct(r.avg_ct)} ct/kWh`, t: `${dAvg != null ? `${sign(dAvg)} ct vs the previous round` : ""}${yearAgo && yearAgo.id !== r.id ? `, ${sign(r.avg_ct - yearAgo.avg_ct)} ct in a year` : ""}; awards now sit ${ct((r.ceiling_ct ?? 0) - r.avg_ct)} ct below the cap.`, ex: N("trend") },
    { h: over ? `Competition stays fierce: ${over.toFixed(1)}× oversubscribed` : "Fully subscribed round", t: market ? `${int(market.submitted_mw)} MW bid for ${int(market.tender_mw)} MW${market.bids ? ` (${market.bids} bids, ${r.awards ?? ra.length} won)` : ""}.` : `${mw(kwOf(r))} awarded.`, ex: N("competition") },
    { h: Number.isFinite(mR) && Number.isFinite(mP) ? `Merit order ${mR >= mP ? "shifted to better" : "shifted to weaker"} sites` : "Merit order by site", t: Number.isFinite(mR) && Number.isFinite(mP) ? `Median awarded site ${int(mR)} full-load hours (${sign(mR - mP, 0, " h")}); ${pct(weak)} of capacity on sites below 80% quality.` : "", ex: N("merit") },
    { h: econR?.project_irr_merchant && econR.hurdle_merchant ? `Median project IRR ${pct(econR.project_irr_merchant.median, 1)} vs ${pct(econR.hurdle_merchant.median, 1)} hurdle` : "Project economics", t: econR?.project_irr_merchant ? `${CASE}; ${aboveHurdle != null ? `${pct(aboveHurdle)} of projects clear their own hurdle.` : ""}` : "", ex: N("irr") },
    { h: named[0] ? `${named[0][0]} leads; ${CAT_LABEL.citizen.toLowerCase()} take ${pct(catNow("citizen"))}` : "Winners", t: `Developers & IPPs ${pct(catNow("developer"))}, utilities ${pct(catNow("utility"))}, Stadtwerke ${pct(catNow("municipal"))}; ${newcomers.length} first-time winners in this round.`, ex: N("winners") },
    { h: `${oemNow[0]?.[0] ?? "–"} remains the turbine of choice`, t: `${oemNow.slice(0, 3).map(([k, v]) => `${k} ${pct(v / tot)}`).join(", ")}; ${topModel ? `${topModel[0]} is the most-awarded model.` : ""}`, ex: N("oem") },
    { h: out ? `Pipeline covers ~${out.rounds_covered ?? "–"} rounds` : "Outlook", t: out ? `${mw(out.permitted_pool_mw * 1000)} permitted without award vs ~${int(out.avg_volume_mw)} MW per round; next bid date ${day(out.next_bid_dates[0])}.` : "", ex: N("pipeline") },
  ];
  const exec = execAll.filter((e) => e.ex > 0);

  return (
    <article className="report mx-auto max-w-5xl">
      {/* ===== Cover (full page, landing-page look) ===== */}
      <header className="report-cover brand-hero relative overflow-hidden rounded-[28px] text-brand-ink print:rounded-none">
        <div className="relative z-10 flex min-h-[620px] flex-col p-6 sm:p-10 print:min-h-[265mm]">
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-brand-muted"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-lime" />{edition ? `${edition.label} edition${edition.frozen && edition.asOf ? ` · data as of ${day(edition.asOf)}` : edition.frozen ? "" : " · updated daily"}` : "Auction intelligence"}</span>
          </div>
          <div className="mt-12 grid flex-1 items-center gap-6 lg:grid-cols-[1.1fr_0.9fr] print:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-lime">Onshore wind · Germany</p>
              <h1 className="mt-4 text-[2.6rem] leading-[1.0] sm:text-6xl">{th.id === "full" ? <>The wind auction, <span className="text-lime">decoded.</span></> : (() => { const w = th.coverTitle.split(" "); return <>{w.slice(0, -1).join(" ")} <span className="text-lime">{w.at(-1)}</span></>; })()}</h1>
              <p className="mt-5 text-2xl font-extrabold sm:text-3xl">Round of {label}</p>
              <p className="mt-4 max-w-md text-brand-muted">{th.id === "full" ? "Prices, competition, sites, project economics, winners, execution and turbines" : th.text.replace(/\.$/, "")}, in the context of all {rounds.length} rounds since May 2019. {ORDER.length} exhibits, each with a finding and what it means.</p>
              <div className="mt-6 grid max-w-md grid-cols-3 gap-2">
                {[
                  ["Awarded", mw(kwOf(r))],
                  ["Average award", `${ct(r.avg_ct)} ct`],
                  ["Bid vs volume", over ? `${over.toFixed(1)}×` : "–"],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-[14px] bg-white/10 p-3">
                    <p className="text-[11px] text-brand-muted">{k}</p>
                    <p className="figures text-xl font-extrabold">{v}</p>
                  </div>
                ))}
              </div>
            </div>
            <ReportScene scene={`wind:${th.id}`} className="mx-auto max-w-[420px]" />
          </div>
          <div className="mt-8 flex flex-wrap items-end justify-between gap-3 border-t border-white/15 pt-4 text-xs text-brand-muted">
            <span>Published by the Bundesnetzagentur {r.published ? day(r.published) : ""} · Data as of {day(version)}</span>
            <span>mastr-radar.vercel.app · Free, updated daily</span>
          </div>
          <div className="no-print mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => window.print()} className="rounded-full bg-lime px-4 py-2 text-sm font-bold text-brand-deep">Download PDF</button>
            <select aria-label="Round" value={r.id} onChange={(e) => { const u = new URL(window.location.href); u.searchParams.set("round", e.target.value); window.location.href = u.toString(); }} className="rounded-full bg-white/10 px-3 py-2 text-sm">
              {[...rounds].reverse().map((x) => <option key={x.id} value={x.id} className="text-ink">{day(x.bid_date)}</option>)}
            </select>
          </div>
        </div>
      </header>

      {/* ===== Contents ===== */}
      <section className="report-page mt-12">
        <div className="flex items-center gap-3"><LogoMark size={22} /><p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Contents</p></div>
        <h2 className="mt-2 text-3xl leading-tight sm:text-4xl">What is in this report</h2>
        <div className="mt-6 gap-x-10 md:columns-2 print:columns-2 [&>div]:mb-5 [&>div]:break-inside-avoid">
          <div className="border-t-2 border-ink pt-2">
            <p className="flex justify-between text-sm font-extrabold"><span>Executive summary</span><span className="text-ink-muted">{exec.length} key messages</span></p>
          </div>
          {chaps.map((c) => (
            <div key={c.n} className="border-t-2 border-ink pt-2">
              <p className="text-sm font-extrabold"><span className="text-accent">{dn(c.n)}</span>&nbsp;&nbsp;{c.title}</p>
              <ul className="mt-1.5 space-y-0.5 text-[13px]">
                {c.keys.filter((k) => shown.has(k)).map((k) => (
                  <li key={k} className="flex gap-2"><span className="figures w-6 shrink-0 text-ink-muted">{N(k)}</span><span>{KICK[k]}</span></li>
                ))}
                {c.n === 7 && <li className="flex gap-2"><span className="w-6 shrink-0" /><span>Implications for developers and IPPs</span></li>}
              </ul>
            </div>
          ))}
          <div className="border-t-2 border-ink pt-2">
            <p className="text-sm font-extrabold">Appendix</p>
            <p className="mt-1.5 text-[13px]">Largest awards · method, sources and caveats</p>
          </div>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 print:grid-cols-2">
          <div className="rounded-[18px] bg-surface p-5">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">How to read this report</p>
            <ul className="mt-3 space-y-2 text-[13px] leading-snug">
              <li><b>Title = finding.</b> Every exhibit states its conclusion in the headline.</li>
              <li><b>So what.</b> The grey box says what the finding means for developers and IPPs.</li>
              <li><b>Context.</b> This round is highlighted in green against earlier rounds.</li>
              <li><b>Estimates</b> (yield, returns, break-even) come from the Wattlas model and are marked as such.</li>
            </ul>
          </div>
          <div className="brand-hero rounded-[18px] p-5 text-brand-ink">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-lime">About the data</p>
            <p className="mt-3 text-[13px] leading-snug text-brand-muted">Bundesnetzagentur round results, award lists and press releases, linked turbine by turbine to the Marktstammdatenregister ({int(r.turbines)} turbines in this round). Wind from the DWD atlas, prices from SMARD, costs from Deutsche WindGuard. Rebuilt every night by Wattlas, the free atlas of Germany&apos;s energy transition.</p>
            <p className="mt-3 text-[12px] font-semibold text-lime">mastr-radar.vercel.app/reports/wind-auction</p>
          </div>
        </div>
      </section>

      {/* ===== Executive summary ===== */}
      <section className="report-page mt-12">
        <div className="flex items-center gap-3"><LogoMark size={22} /><p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Executive summary</p></div>
        <h2 className="mt-2 max-w-3xl text-3xl leading-tight sm:text-4xl">{exec.length} things to know about the {label} round</h2>
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_15rem] print:grid-cols-[1fr_13rem]">
          <ol className="divide-y divide-rule border-y border-rule">
            {exec.map((e, k) => (
              <li key={e.h} className="grid grid-cols-[2rem_1fr_auto] items-baseline gap-x-3 py-3">
                <span className="figures text-xl font-extrabold text-accent">{k + 1}</span>
                <div>
                  <p className="font-extrabold leading-snug">{e.h}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">{e.t}</p>
                </div>
                <span className="figures whitespace-nowrap text-[11px] font-semibold text-ink-muted">Ex. {e.ex}</span>
              </li>
            ))}
          </ol>
          <aside className="self-start rounded-[18px] bg-surface p-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-muted">Round in numbers</p>
            <dl className="mt-2 divide-y divide-rule text-sm">
              {([
                ["Awarded", mw(kwOf(r)), awardedShare ? `${pct(awardedShare)} of volume` : ""],
                ["Average award", `${ct(r.avg_ct)} ct`, dAvg != null ? `${sign(dAvg)} ct vs prev.` : ""],
                ["Range", `${ct(r.min_ct)}–${ct(r.max_ct)}`, `cap ${ct(r.ceiling_ct)} ct`],
                ["Oversubscription", over ? `${over.toFixed(2)}×` : "–", market ? `${int(market.submitted_mw)} MW bid` : ""],
                ["Received (est.)", `${ct(r.received_ct_est)} ct`, uplift != null ? `${sign(uplift)} ct correction` : ""],
                ["Full-load hours", `${int(r.full_load_hours_avg)} h`, prev?.full_load_hours_avg && r.full_load_hours_avg ? `${sign(r.full_load_hours_avg - prev.full_load_hours_avg, 0, " h")} vs prev.` : ""],
                ["Site quality", `${r.quality_pct_avg ?? "–"}%`, "of reference site"],
                ["Median project IRR", econR ? pct(econR.project_irr.median, 1) : "–", "EEG award only"],
                ["Turbines", int(r.turbines), oemNow[0] ? `${oemNow[0][0]} ${pct(oemNow[0][1] / tot)}` : ""],
              ] as [string, string, string][]).map(([k, v, dl]) => (
                <div key={k} className="flex items-baseline justify-between gap-2 py-1.5">
                  <dt className="text-[12px] text-ink-muted">{k}</dt>
                  <dd className="text-right"><span className="figures font-extrabold">{v}</span>{dl && <span className="figures block text-[10px] text-ink-muted">{dl}</span>}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      </section>

      {/* ===== Chapter 1 ===== */}
      {inTheme(1) && !firstOf(1) && <Chapter n={dn(1)} title="Market context, prices and competition" lead="How far the 2030 target is, how much was on offer, how many wanted it, and what it cost." />}

      {installed != null && target != null && needPerYear != null && (
        <Exhibit n={N("target")} chapter={chapterFor("target")} kicker="2030 target" title={`Reaching ${int(target / 1000)} GW onshore by 2030 needs about ${(needPerYear / 1000).toFixed(1)} GW of net additions a year; ${asYear} is on course for ${netNow != null ? `${(netNow / 1000).toFixed(1)} GW` : "less"}`} source={"Marktstammdatenregister, EEG 2023 §4; analysis Wattlas"}
          note={`Installed ${int(installed / 1000)} GW onshore in operation (as of ${day(version)}); ${asYear} is not yet complete and late registrations add to it.`}
          sowhat={[
            `${int((target - installed) / 1000)} GW still to build in ${yearsLeft} years: the market has to roughly ${netNow ? `${(needPerYear / netNow).toFixed(1)}×` : "multiply"} its current pace.`,
            "Policy pressure keeps tender volumes high, which favours bidders with deep permitted pipelines.",
            "Supply chain, cranes and grid connections become the bottleneck, not awards.",
          ]}>
          <PlotFigure height={0} deps={[netYears]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 48, ...axis(), x: { type: "band", label: null }, y: { label: "MW net added per year", grid: true, domain: [0, Math.max(needPerYear, ...netYears.map((x) => x.net)) * 1.18] }, marks: [Plot.barY(netYears, { x: "y", y: "net", fill: (x) => (x.cur ? ACCENT() : WIND()), rx: 2 }), Plot.ruleY([needPerYear], { stroke: "#dc2626", strokeDasharray: "5 3", strokeWidth: 2 }), Plot.text([0], { x: () => netYears.at(-1)?.y, y: () => needPerYear, text: () => `needed ${int(needPerYear)} MW/yr`, dy: -9, textAnchor: "end", fill: "#dc2626", fontWeight: 700 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {backlog.length > 0 && (
        <Exhibit n={N("backlog")} chapter={chapterFor("backlog")} kicker="Backlog" title={`Awards run ahead of construction: ${mw(aw3 * 1000)} awarded vs ${mw(built3 * 1000)} commissioned since ${asYear - 2}`} source={"Marktstammdatenregister, Bundesnetzagentur; analysis Wattlas"}
          sowhat={[
            "A growing backlog of awarded projects is heading into construction in the next 2–3 years.",
            "Turbine slots, transformers and installation crews will be scarce: secure them early.",
            `Projects that cannot build within 36 months lose their award${N("risk") ? ` (Exhibit ${N("risk")})` : ""}.`,
          ]}>
          <PlotFigure height={0} deps={[backlog]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 48, ...axis(), fx: { label: null }, x: { axis: null, domain: ["Awarded in auctions", "Commissioned"] }, y: { label: "MW", grid: true }, color: { domain: ["Awarded in auctions", "Commissioned"], range: [WIND(), ACCENT()], legend: true }, marks: [Plot.barY(backlog, { fx: "y", x: "k", y: "v", fill: "k", rx: 2 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      <Exhibit n={N("glance")} chapter={chapterFor("glance")} kicker="Round at a glance" title={`${mw(kwOf(r))} awarded at ${ct(r.avg_ct)} ct/kWh on average, the ${dAvg != null && dAvg < 0 ? "lowest" : "latest"} level since ${rounds.find((x) => x.avg_ct <= r.avg_ct && x.id !== r.id)?.bid_date.slice(0, 4) ?? "auctions began in 2019"}`} source={SRC}
        sowhat={[
          a4 != null && `Average award ${sign(r.avg_ct - a4)} ct vs the mean of the previous four rounds (${ct(a4)} ct).`,
          `Spread ${ct(r.min_ct)}–${ct(r.max_ct)} ct: ${ct((r.max_ct ?? 0) - (r.min_ct ?? 0))} ct between the cheapest and dearest winner.`,
          r.ceiling_ct != null && `The ${ct(r.ceiling_ct)} ct cap no longer binds; bids clear ${pct(1 - r.avg_ct / r.ceiling_ct)} below it.`,
        ]}>
        <PlotFigure height={0} deps={[recent]} render={(width) => Plot.plot({ width, height: 250, marginLeft: 40, ...axis(), x: { type: "utc", label: null }, y: { label: "ct/kWh", grid: true, domain: [0, Math.max(...recent.map((x) => x.ceiling_ct ?? x.avg_ct)) + 0.6] }, marks: [
          Plot.areaY(recent, { x: (x) => new Date(x.bid_date), y1: "min_ct", y2: "max_ct", fill: WIND(), fillOpacity: 0.14, curve: "step" }),
          Plot.line(recent.filter((x) => x.ceiling_ct), { x: (x) => new Date(x.bid_date), y: "ceiling_ct", stroke: GREY, strokeDasharray: "4 3", curve: "step" }),
          Plot.line(recent, { x: (x) => new Date(x.bid_date), y: "avg_ct", stroke: WIND(), strokeWidth: 2.5 }),
          Plot.dot(recent, { x: (x) => new Date(x.bid_date), y: "avg_ct", fill: (x) => (x.id === r.id ? ACCENT() : WIND()), r: (x) => (x.id === r.id ? 6 : 3) }),
          Plot.text([r], { x: (x) => new Date(x.bid_date), y: "avg_ct", text: (x) => `${ct(x.avg_ct)} ct`, dy: -14, dx: -4, textAnchor: "end", fontWeight: 700 }),
          Plot.text(recent.filter((x) => x.ceiling_ct).slice(-1), { x: (x) => new Date(x.bid_date), y: "ceiling_ct", text: () => "price cap", dy: -8, textAnchor: "end", fill: GREY }),
        ] })} />
        <p className="text-[11px] text-ink-muted">Line: volume-weighted average award; band: lowest to highest award; dashed: price cap. Last {recent.length} rounds.</p>
      </Exhibit>

      <Exhibit n={N("trend")} chapter={chapterFor("trend")} kicker="Price trend" title={`Awards fell ${ct((Math.max(...rounds.map((x) => x.avg_ct)) - r.avg_ct))} ct/kWh from the ${ct(Math.max(...rounds.map((x) => x.avg_ct)))} ct peak, while volumes stayed high`} source={SRC}
        sowhat={[
          `Since the peak, each round has cleared lower: competition, not the cap, now sets the price.`,
          `${mw(rounds.slice(Math.max(0, m.i - 3), m.i + 1).reduce((s, x) => s + kwOf(x), 0))} awarded in the last four rounds vs ${mw(rounds.slice(Math.max(0, m.i - 7), Math.max(0, m.i - 3)).reduce((s, x) => s + kwOf(x), 0))} in the four before.`,
          "Lower awards shift value from the EEG premium to market revenues and PPAs.",
        ]}>
        <PlotFigure height={0} deps={[rounds]} render={(width) => Plot.plot({ width, height: 190, marginLeft: 44, marginRight: 40, ...axis(), x: { type: "band", label: null, tickFormat: (x: string) => x.slice(0, 4), ticks: tickEvery(rounds.filter((x, k) => k === 0 || x.bid_date.slice(0, 4) !== rounds[k - 1].bid_date.slice(0, 4)).map((x) => x.bid_date), width, 40) }, y: { label: "MW awarded", grid: true }, marks: [
          Plot.barY(rounds.slice(0, m.i + 1), { x: "bid_date", y: (x) => kwOf(x) / 1000, fill: (x) => (x.id === r.id ? ACCENT() : `color-mix(in srgb, ${WIND()} 30%, white)`), rx: 2 }),
          Plot.ruleY([0]),
        ] })} />
        <PlotFigure height={0} deps={[rounds]} render={(width) => Plot.plot({ width, height: 120, marginLeft: 44, marginRight: 40, ...axis(), x: { type: "band", label: null, axis: null }, y: { label: "ct/kWh", grid: true, domain: [3, 8] }, marks: [
          Plot.line(rounds.slice(0, m.i + 1), { x: "bid_date", y: "avg_ct", stroke: WIND(), strokeWidth: 2 }),
          Plot.dot([r], { x: "bid_date", y: "avg_ct", fill: ACCENT(), r: 5 }),
        ] })} />
        <p className="text-[11px] text-ink-muted">Bars: MW awarded per round (this round highlighted); line: average award. All rounds since May 2019.</p>
      </Exhibit>

      <Exhibit n={N("competition")} chapter={chapterFor("competition")} kicker="Competition" title={over ? `${over.toFixed(1)} MW bid for every MW on offer: the ${risk?.wind.market.filter((x) => x.submitted_mw > x.tender_mw).length ?? ""} rounds we track were all oversubscribed` : "Bids, volume and awards"} source={`${SRC}; bid volumes from BNetzA press releases and trade press (links in methodology)`}
        sowhat={[
          market && `${int(market.submitted_mw - market.tender_mw)} MW of bids went home empty-handed${market.bids ? `; ${market.bids - (r.awards ?? 0)} of ${market.bids} bids lost` : ""}.`,
          "Unsuccessful permitted projects return in the next rounds, so competition is likely to stay high.",
          "Bid discipline matters: the clearing price is set by the marginal bid in a deep pool.",
        ]}>
        {comp.length ? (
          <PlotFigure height={0} deps={[comp]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 48, ...axis(), fx: { label: null, tickFormat: (x: string) => mon(x) }, x: { axis: null, domain: ["Tendered", "Bids submitted", "Awarded"] }, y: { label: "MW", grid: true }, color: { domain: ["Tendered", "Bids submitted", "Awarded"], range: [GREY, WIND(), ACCENT()], legend: true }, marks: [Plot.barY(comp, { fx: "d", x: "k", y: "v", fill: "k", rx: 2 }), Plot.ruleY([0])] })} />
        ) : <p className="text-sm text-ink-muted">Bid volumes not yet published for these rounds.</p>}
      </Exhibit>

      {/* ===== Chapter 2 ===== */}
      {inTheme(2) && !firstOf(2) && <Chapter n={dn(2)} title="Sites, yield and merit order" lead="Where the projects are, how windy their sites are, and what the EEG correction adds." />}

      <Exhibit n={N("merit")} chapter={chapterFor("merit")} kicker="Merit order" title={Number.isFinite(mR) && Number.isFinite(mP) ? `The merit order ${mR >= mP ? "moved up" : "moved down"}: the median awarded site yields ${int(mR)} full-load hours, ${sign(mR - mP, 0, " h")} vs the previous round` : `Merit order of the ${label} awards`} source={`${SRC}; yield: DWD wind atlas, Wattlas model`}
        note="BNetzA does not publish individual bids, so awards are ranked by site (estimated full-load hours), best first."
        sowhat={[
          weakPrev != null ? `${pct(weak)} of capacity on sites below 80% quality (previous round ${pct(weakPrev)}).` : `${pct(weak)} of capacity on sites below 80% quality.`,
          yearLines.length > 0 ? `Median site this round ${int(mR)} h vs ${yearLines.map((l) => `${int(medFlh(l.cv))} h in ${l.y}`).join(" and ")}.` : `The top quarter of capacity reaches ${int(curR.find((x) => x.share >= 0.25)?.flh)} h, the bottom quarter ${int(curR.find((x) => x.share >= 0.75)?.flh)} h.`,
          `Weaker sites remain competitive because the correction factor compensates them${N("correction") ? ` (Exhibit ${N("correction")})` : ""}.`,
        ]}>
        <PlotFigure height={0} deps={[meritData]} render={(width) => Plot.plot({ width, height: 260, marginLeft: 48, ...axis(), x: { label: "Share of awarded capacity →", tickFormat: "%", domain: [0, 1] }, y: { label: "Full-load hours", grid: true, zero: true }, color: { domain: meritDomain, range: meritRange, legend: true }, marks: [Plot.line(meritData, { x: "share", y: "flh", stroke: "round", curve: "step-before", strokeWidth: 2.5 }), Plot.ruleX([0.5], { stroke: "#cbd5e1", strokeDasharray: "3 3" }), Plot.ruleY([0])] })} />
      </Exhibit>

      <Exhibit n={N("yield")} chapter={chapterFor("yield")} kicker="Wind yield" title={r.full_load_hours_avg && prev?.full_load_hours_avg ? `Average yield ${r.full_load_hours_avg >= prev.full_load_hours_avg ? "up" : "down"} to ${int(r.full_load_hours_avg)} full-load hours (${sign(r.full_load_hours_avg - prev.full_load_hours_avg, 0, " h")}); site quality ${r.quality_pct_avg}%` : "Wind yield and site quality"} source={`${SRC}; DWD wind atlas`}
        sowhat={[
          flhTrend.length > 4 && `Over the last ${flhTrend.length} rounds yields ranged ${int(Math.min(...flhTrend.map((x) => x.flh)))}–${int(Math.max(...flhTrend.map((x) => x.flh)))} h.`,
          "Bigger rotors and taller towers lift yields even on inland sites.",
          "Higher yields at lower prices keep revenue per kW roughly stable; capex decides the return.",
        ]}>
        <PlotFigure height={0} deps={[flhTrend]} render={(width) => Plot.plot({ width, height: 180, marginLeft: 48, ...axis(), x: { type: "utc", label: null }, y: { label: "Full-load hours (est.)", grid: true }, marks: [Plot.line(flhTrend, { x: "d", y: "flh", stroke: WIND(), strokeWidth: 2 }), Plot.dot(flhTrend, { x: "d", y: "flh", fill: (x) => (x.cur ? ACCENT() : WIND()), r: (x) => (x.cur ? 6 : 3) }), Plot.text(flhTrend.filter((x) => x.cur), { x: "d", y: "flh", text: (x) => `${int(x.flh)} h`, dy: -12, fontWeight: 700 })] })} />
        <PlotFigure height={0} deps={[flhTrend]} render={(width) => Plot.plot({ width, height: 120, marginLeft: 48, ...axis(), x: { type: "utc", label: null }, y: { label: "Site quality %", grid: true }, marks: [Plot.line(flhTrend.filter((x) => Number.isFinite(x.q)), { x: "d", y: "q", stroke: "#0f9fa8", strokeWidth: 2 }), Plot.dot(flhTrend.filter((x) => Number.isFinite(x.q)), { x: "d", y: "q", fill: (x) => (x.cur ? ACCENT() : "#0f9fa8"), r: 3 })] })} />
      </Exhibit>

      <Exhibit n={N("correction")} chapter={chapterFor("correction")} kicker="Correction factor" title={uplift != null ? `The correction factor adds ${ct(uplift)} ct/kWh on average: projects receive about ${ct(r.received_ct_est)} ct, not ${ct(r.avg_ct)} ct` : "Award value and value received"} source={`${SRC}; EEG §36h correction tables`}
        note="Received value = award × correction factor for the estimated site quality (Gütefaktor), capacity-weighted."
        sowhat={[
          `Average correction factor ${r.correction_factor_avg?.toFixed(3) ?? "–"}: sites below the reference earn a premium.`,
          "Comparing awards across regions needs the received value, not the headline price.",
          south > 0 ? `Bavaria and Baden-Württemberg won ${pct(south)} of capacity.` : "Southern states won no capacity in this round.",
        ]}>
        <PlotFigure height={0} deps={[corr]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 40, ...axis(), x: { type: "utc", label: null }, y: { label: "ct/kWh", grid: true, domain: [3, 9] }, color: { domain: ["Award value", "Received after correction (est.)"], range: [WIND(), ACCENT()], legend: true }, marks: [Plot.line(corr, { x: "d", y: "v", stroke: "k", strokeWidth: 2 }), Plot.dot(corr, { x: "d", y: "v", fill: "k", r: 2.5 })] })} />
      </Exhibit>

      {be.length > 10 && (
        <Exhibit n={N("breakeven")} chapter={chapterFor("breakeven")} kicker="Bid strategy" title={`To earn the WACC on the award alone, the median project would need about ${ct(beMed)} ct/kWh received, vs ${ct(recMed)} ct it actually gets`} source="Wattlas profitability model; capex Deutsche WindGuard 2024; yields DWD"
          note="Break-even = received value at which the project NPV at the WACC is zero, scaled from the model's price sensitivity per project; received = award × correction factor."
          sowhat={[
            fit ? `Every extra 100 full-load hours lowers the break-even by about ${ct(Math.abs(fit.b * 100))} ct/kWh.` : null,
            `Gap of ${ct(beMed - recMed)} ct/kWh at the median: winners assume lower capex, cheaper money or market revenue above the award.`,
            "Use the break-even curve to test your own bid against site quality.",
          ]}>
          <PlotFigure height={0} deps={[be]} render={(width) => Plot.plot({ width, height: 260, marginLeft: 44, ...axis(), x: { label: "Full-load hours (est.) →", grid: true }, y: { label: "ct/kWh", grid: true }, color: { domain: ["Break-even (WACC)", "Received"], range: [WIND(), ACCENT()], legend: true }, marks: [Plot.dot(be, { x: "flh", y: "req", r: 2.5, fill: WIND(), fillOpacity: 0.55 }), Plot.dot(be, { x: "flh", y: "ct", r: 2, fill: ACCENT(), fillOpacity: 0.7 }), ...(fit ? [Plot.line([Math.min(...be.map((x) => x.flh)), Math.max(...be.map((x) => x.flh))].map((x) => ({ x, y: fit.a + fit.b * x })), { x: "x", y: "y", stroke: WIND(), strokeWidth: 2 })] : [])] })} />
        </Exhibit>
      )}

      {winQ.length > 0 && (
        <Exhibit n={N("winrate")} chapter={chapterFor("winrate")} kicker="Win rate" title={`Almost every mature permitted project eventually wins: ${pct(Math.min(...winQ.map((x) => x.awarded_share ?? 0)))}–${pct(Math.max(...winQ.map((x) => x.awarded_share ?? 0)))} across all site-quality bands`} source="Marktstammdatenregister (permits), BNetzA award lists; analysis Wattlas"
          note="Share of turbines permitted at least two years ago that have received an award, by site quality."
          sowhat={[
            "Site quality hardly decides whether a project wins, only how much it receives.",
            "The real filter is the permit: securing BImSchG permits is the scarce asset.",
            `Overall ${pct(a.success?.mature_pool_awarded_share ?? 0)} of the mature permitted pool has an award.`,
          ]}>
          <PlotFigure height={0} deps={[winQ]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { type: "band", label: "Site quality band", domain: winQ.map((x) => x.band) }, y: { label: "Awarded share", tickFormat: "%", domain: [0, 1], grid: true }, marks: [Plot.barY(winQ, { x: "band", y: "awarded_share", fill: WIND(), rx: 3 }), Plot.text(winQ, { x: "band", y: "awarded_share", text: (x) => pct(x.awarded_share), dy: -8 })] })} />
        </Exhibit>
      )}

      <Exhibit n={N("geo")} chapter={chapterFor("geo")} kicker="Geography" title={`${byState.slice(0, 3).map(([s]) => s).join(", ")} won ${pct(byState.slice(0, 3).reduce((s, [, v]) => s + v, 0) / tot)} of capacity`} source={`${SRC}; boundaries © GeoBasis-DE / BKG`}
        sowhat={[
          `${byState.length} states won awards; the largest single award was ${mw(Math.max(...ra.map((x) => x.kw)))}.`,
          "The north wins on wind; NRW wins on many smaller, often citizen-owned projects.",
          "Grid connection and permitting speed decide where the next rounds go.",
        ]}>
        <div className="grid gap-4 md:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
          {states ? (
            <PlotFigure height={0} deps={[pts, states]} render={(width) => Plot.plot({ width, height: Math.min(340, width * 1.15), projection: { type: "mercator", domain: states }, color: { domain: CATEGORY_ORDER.map((c) => CAT_LABEL[c]), range: CATEGORY_ORDER.map((c) => CATEGORY_COLOR[c]), legend: false }, r: { range: [2, 11] }, marks: [Plot.geo(states, { fill: "#f1f5f4", stroke: "#cbd5e1" }), Plot.dot(pts, { x: "lon", y: "lat", r: "kw", fill: (x) => CAT_LABEL[x.category as AuctionCategory], fillOpacity: 0.75, stroke: "white", strokeWidth: 0.5 })] })} />
          ) : null}
          <PlotFigure height={0} deps={[byState]} render={(width) => Plot.plot({ width, height: 24 * Math.min(12, byState.length) + 30, marginLeft: 150, ...axis(), x: { label: "MW", grid: true }, y: { label: null }, marks: [Plot.barX(byState.slice(0, 12), { y: "0", x: (x) => x[1] / 1000, fill: WIND(), rx: 3, sort: { y: "-x" } }), Plot.text(byState.slice(0, 12), { y: "0", x: (x) => x[1] / 1000, text: (x) => pct(x[1] / tot), dx: 4, textAnchor: "start" })] })} />
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-ink-muted">{CATEGORY_ORDER.map((c) => <span key={c} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_COLOR[c] }} />{CAT_LABEL[c]}</span>)}<span>· dot size = MW</span></div>
      </Exhibit>

      {/* ===== Chapter 3 ===== */}
      {inTheme(3) && !firstOf(3) && <Chapter n={dn(3)} title="Project economics" lead="What a typical awarded project earns over its life: IRR against its hurdle, what moves it, and the market behind it. Model estimates, not company figures." />}

      {econR && econRound ? (
        <>
          <Exhibit n={N("method")} chapter={chapterFor("method")} kicker="Method" title={`One cash-flow model per awarded project: ${CASE}`} source="Wattlas profitability model; Deutsche WindGuard 2024, Fraunhofer ISE 2024, DWD, SMARD, Ariadne"
            sowhat={[
              `Applied to ${int(prof!.wind.projects.rows.length)} awards since 2019 (${int(irrs.length)} in this round)${prof!.wind.skipped ? `; ${int(prof!.wind.skipped)} left out for missing turbine data or implausible inputs` : ""}.`,
              `During the 20 EEG years a project earns the higher of its award (with the correction factor) and wind's market value; afterwards it sells at market prices until year ${prof!.assumptions.wind.life_years}.`,
              "Pre-tax, nominal, per kW. Every assumption, the hurdle method and the price path are in the appendix.",
            ]}>
            <MethodSteps a={prof!.assumptions.wind} />
            <a href="#assumptions" className="mt-3 inline-flex items-center gap-1 rounded-full border border-rule px-3 py-1 text-[12px] font-semibold text-accent hover:bg-surface print:hidden">All assumptions, hurdles and price path in the appendix ↓</a>
          </Exhibit>

          <Exhibit n={N("irr")} chapter={chapterFor("irr")} kicker="Returns" title={`The median project earns ${pct(econR.project_irr_merchant!.median, 1)} project IRR against a ${pct(econR.hurdle_merchant!.median, 1)} hurdle${aboveHurdle != null ? `; ${pct(aboveHurdle)} of projects clear their own hurdle` : ""}`} source={`Wattlas profitability model (${econRound.id === r.id ? "this round" : `round of ${day(econRound.bid_date)}`}); capex/opex Deutsche WindGuard 2024; yields DWD; prices SMARD and Ariadne`}
            note={`${CASE}. Hurdle = each project's blend of the regulated and merchant hurdles, weighted by how much of its revenue is award floor and how much is market revenue (see appendix).${econRound.id !== r.id ? ` Economics for this round follow with the next model update; shown: round of ${day(econRound.bid_date)}.` : ""}`}
            sowhat={[
              econR.project_irr_post_tax && `After tax the median is ${pct(econR.project_irr_post_tax.median, 1)}.`,
              `Wind's capture price over the last 12 months was ${int(mkt?.last_12m.wind_onshore)} €/MWh against an average award of ${int(awardEur)} €/MWh: the award works as a floor, market revenue carries the case.`,
              "Projects below their hurdle rely on lower capex than our benchmark, better sites than the model sees, or a more optimistic price view.",
            ]}>
            <PlotFigure height={0} deps={[irrHist]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 44, ...axis(), x: { label: "Project IRR (pre-tax, nominal) →", tickFormat: "%", domain: [0, 0.2] }, y: { label: "Projects", grid: true }, marks: [Plot.rectY(irrHist, { ...Plot.binX({ y: "count" }, { x: "v", thresholds: 32 }), fill: WIND(), inset: 0.5 }), Plot.ruleX([econR.hurdle_merchant!.median], { stroke: ACCENT(), strokeWidth: 2 }), Plot.text([econR.hurdle_merchant!.median], { x: (v) => v, frameAnchor: "top", text: () => `median hurdle ${pct(econR.hurdle_merchant!.median, 1)}`, dy: 8, dx: 4, textAnchor: "start", fill: ACCENT(), fontWeight: 700 }), Plot.ruleY([0])] })} />
          </Exhibit>

          {econTrend.length > 2 && (
            <Exhibit n={N("irrtrend")} chapter={chapterFor("irrtrend")} kicker="Return trend" title={`Median project IRR ${pct(econTrend[0].project_irr_merchant!.median, 1)} → ${pct(econTrend.at(-1)!.project_irr_merchant!.median, 1)} over ${econTrend.length} rounds, against hurdles of ${pct(econTrend.at(-1)!.hurdle_merchant!.median, 1)}`} source="Wattlas profitability model"
              note={`${CASE}. Band: middle half of projects (25th–75th percentile). Hurdle: median project hurdle per round; it rises as awards fall, because a larger share of revenue is market revenue.`}
              sowhat={[
                "Falling awards matter less than they seem: with market value above the award, most revenue comes from the market in every round.",
                `Equity IRR (${pct(prof!.assumptions.wind.debt_share)} debt at ${pct(prof!.assumptions.wind.debt_rate, 2)}) median ${pct(econR.equity_irr_merchant?.median ?? NaN, 1)} in the latest modelled round: leverage amplifies the margin over the hurdle, in both directions.`,
              ]}>
              <PlotFigure height={0} deps={[econTrend]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 44, marginRight: 58, ...axis(), x: { type: "utc", label: null }, y: { label: "Project IRR", grid: true, tickFormat: "%", zero: true }, marks: [
                Plot.areaY(econTrend, { x: (x) => new Date(x.bid_date), y1: (x) => x.project_irr_merchant!.p25, y2: (x) => x.project_irr_merchant!.p75, fill: WIND(), fillOpacity: 0.15 }),
                Plot.line(econTrend, { x: (x) => new Date(x.bid_date), y: (x) => x.project_irr_merchant!.median, stroke: WIND(), strokeWidth: 2.5 }),
                Plot.line(econTrend, { x: (x) => new Date(x.bid_date), y: (x) => x.hurdle_merchant!.median, stroke: ACCENT(), strokeDasharray: "4 3", strokeWidth: 2 }),
                Plot.text([econTrend.at(-1)!], { x: (x) => new Date(x.bid_date), y: (x) => x.project_irr_merchant!.median, text: () => "IRR", dx: 6, textAnchor: "start", fill: WIND() }),
                Plot.text([econTrend.at(-1)!], { x: (x) => new Date(x.bid_date), y: (x) => x.hurdle_merchant!.median, text: () => "hurdle", dx: 6, textAnchor: "start", fill: ACCENT() }),
                Plot.ruleY([0]),
              ] })} />
            </Exhibit>
          )}

          {sens && (
            <Exhibit n={N("sens")} chapter={chapterFor("sens")} kicker="Sensitivities" title={swP.length > 1 ? `${merch ? "EEG, then merchant: " : ""}${merch ? swP[0].d.split(" ±")[0].toLowerCase() : swP[0].d.split(" ±")[0]} and ${swP[1].d.split(" ±")[0].toLowerCase()} move the project IRR most; ${swP[0].d.split(" ±")[0].toLowerCase()} alone swings it by ${(swP[0].v * 100).toFixed(1)} pp` : "What moves the return"} source="Wattlas profitability model, representative project"
              note={`Representative project = median of awards since 2025: ${int(sens.representative.capex)} €/kW capex, ${ct(sens.representative.ct)} ct/kWh received, ${int(sens.representative.flh)} full-load hours. Each bar changes one input and keeps the rest at base.`}
              sowhat={[
                swP.length > 1 && `Project IRR: ${swP[0].d.toLowerCase()} (${(swP[0].v * 100).toFixed(1)} pp swing) and ${swP[1].d.toLowerCase()} (${(swP[1].v * 100).toFixed(1)} pp) matter most.`,
                swE.length > 0 && swP.length > 0 && `Equity IRR swings about ${(swE[0].v / swP[0].v).toFixed(1)}× as much: with ${pct(prof!.assumptions.wind.debt_share)} debt, the owners carry every change on a thin slice of capital.`,
                "Interest and debt share move only the equity IRR; the project IRR ignores financing.",
                (() => { const l = tor?.rows.find((x) => x.driver.startsWith("Life")); return l && l.project[1] != null && l.project[0] != null && `Five years more or less on the land lease move the project IRR from ${pct(l.project[0], 1)} to ${pct(l.project[1], 1)}.`; })(),
                (() => { const w = tor?.rows.find((x) => x.driver.startsWith("Award")); return merch && w && w.project[0] != null && w.project[1] != null && Math.abs(w.project[1] - w.project[0]) < 0.003 && "With today's market values the award value barely matters: the market pays more in almost every year, so the award works as insurance against a price crash."; })(),
              ]}>
              <IrrTornado kind="wind" rep={sens.representative} assumptions={prof!.assumptions.wind} merchant={merch} mode={merch ? "merchant" : "award"} />
            </Exhibit>
          )}

          {mv.length > 0 && (
            <Exhibit n={N("market")} chapter={chapterFor("market")} kicker="Capture price vs baseload" title={`Onshore wind captured ${int(mkt!.last_12m.wind_onshore)} €/MWh over the last 12 months, ${pct(mkt!.last_12m.wind_onshore / mkt!.last_12m.baseload)} of the ${int(mkt!.last_12m.baseload)} €/MWh baseload price and ${pct(mkt!.last_12m.wind_onshore / awardEur - 1)} above the average award`} source="Bundesnetzagentur | SMARD.de (CC BY 4.0), day-ahead DE-LU; analysis Wattlas"
              note="Baseload price: the plain average of all hourly day-ahead prices in a month. Capture price (the EEG 'Marktwert'): the average price weighted by when wind actually produces, so what a wind park really earns per MWh. Capture rate = capture price ÷ baseload; below 100 % because windy hours push prices down."
              sowhat={[
                `Capture rate of wind: ${pct(mkt!.last_12m.wind_onshore / mkt!.last_12m.baseload)}; the gap to baseload is the cost of producing when other wind parks also produce.`,
                "While market value exceeds the award, the floating premium pays nothing; the award acts as a floor.",
                "PPA pricing and hedging are now central to the bid case.",
              ]}>
              <PlotFigure height={0} deps={[mv]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, marginRight: 62, ...axis(), x: { type: "utc", label: null }, y: { label: "€/MWh", grid: true, zero: true }, marks: [Plot.line(mv, { x: "d", y: "base", stroke: GREY, strokeWidth: 2 }), Plot.line(mv, { x: "d", y: "wind", stroke: WIND(), strokeWidth: 2.5 }), Plot.ruleY([awardEur], { stroke: ACCENT(), strokeDasharray: "4 3" }), Plot.text([mv.at(-1)!], { x: "d", y: "base", text: () => "baseload", dx: 4, textAnchor: "start", fill: GREY }), Plot.text([mv.at(-1)!], { x: "d", y: "wind", text: () => "wind", dx: 4, textAnchor: "start", fill: WIND() }), Plot.text([mv[0]], { x: "d", y: () => awardEur, text: () => `award ${int(awardEur)} €/MWh`, dy: -8, textAnchor: "start", fill: ACCENT() })] })} />
            </Exhibit>
          )}
          {merch && econR.project_irr_merchant && econR.equity_irr_merchant && (
            <Exhibit n={N("merchant")} chapter={chapterFor("merchant")} kicker="Market price path" title={`On the open Ariadne price path, wind earns about ${int(merch.wind_onshore[merch.years.indexOf(2035)] ?? 0)} €/MWh in 2035; counting that, this round's median project reaches ${pct(econR.project_irr_merchant.median, 1)} project IRR`} source="Kopernikus-Projekt Ariadne (2025), PyPSA-DE KN2045_Mix, CC BY 4.0; SMARD capture rates; Wattlas profitability model"
              note={`Baseload band: lowest to highest of six PyPSA-DE scenarios. Wind = baseload × capture rate, from today's ${pct(merch.capture_rate.wind_onshore)} falling linearly to ${pct((merch as unknown as { capture_target?: { wind_onshore: number } }).capture_target?.wind_onshore ?? merch.capture_rate.wind_onshore)} in 2035 (more wind, lower prices in windy hours), flat after; nominal (Destatis CPI, then 2 %/yr). A scenario, not a forecast; award values are the past auction results, nothing about future rounds is forecast.`}
              sowhat={[
                `This round (median): project IRR ${pct(econR.project_irr_merchant.median, 1)}, equity IRR ${pct(econR.equity_irr_merchant.median, 1)}.`,
                econR.hurdle_merchant && `Risk priced in: the award floor at the regulated hurdle ${pct(wacc, 1)}, market revenue at the merchant hurdle ${pct(Number((prof!.assumptions.wind.hurdles as { merchant: number } | undefined)?.merchant ?? wacc + 0.025), 1)}, so the project hurdle is ${pct(econR.hurdle_merchant.median, 1)}; the median project clears it by ${((econR.project_irr_merchant.median - econR.hurdle_merchant.median) * 100).toFixed(1)} pp${econR.npv_merchant ? ` (risk-adjusted value ${int(econR.npv_merchant.median)} €/kW)` : ""}.`,
                "With market value far above the award, the award works as insurance against low prices, not as income: bidders price the floor, not the revenue.",
                econR.project_irr_ppa && econR.hurdle_ppa && `Alternative EEG, then PPA (PPA at the contracted hurdle ${pct(Number((prof!.assumptions.wind.hurdles as { contracted: number } | undefined)?.contracted ?? wacc + 0.01), 1)}): ${pct(econR.project_irr_ppa.median, 1)} against ${pct(econR.hurdle_ppa.median, 1)}.`,
                "Capture rates will fall as wind build-out grows; at −20 % merchant price the case weakens markedly (see sensitivities).",
                `Equity IRRs here assume the same ${pct(prof!.assumptions.wind.debt_share)} debt as the award case; lenders size debt on the award floor, so treat merchant equity returns as an upper bound.`,
              ]}>
              <MerchantPath m={merch} kind="wind" awardEur={(econRound.received_ct_est ?? econRound.avg_ct) * 10} />
            </Exhibit>
          )}
          {benchR && econR.hurdle_merchant && econR.project_irr_merchant && (() => {
            const share = (econR.hurdle_merchant!.median - hR.regulated) / (hR.merchant - hR.regulated);
            const sugCase = sugR ? sugR.regulated + (sugR.merchant - sugR.regulated) * share : null;
            return (
              <Exhibit n={N("hurdles")} chapter={chapterFor("hurdles")} kicker="Hurdle benchmark" title={sugR ? `Published figures point to hurdles of about ${pct(sugR.regulated, 1)} regulated, ${pct(sugR.contracted, 1)} contracted and ${pct(sugR.merchant, 1)} merchant; ours are ${pct(hR.regulated, 1)}, ${pct(hR.contracted, 1)} and ${pct(hR.merchant, 1)}` : "Our hurdles against published cost-of-capital figures"} source="IRENA (2023); Fraunhofer ISE (2024); Agora Energiewende (2025); Grant Thornton UK & Clean Energy Pipeline (2026); Sánchez Canales & Hirth (2026); Fraunhofer ISI et al. (2021); Bund yield: ECB. Suggestion: Wattlas"
                note="No source splits German cost of capital into regulated, contracted and merchant; how our hurdles are set and blended per project is explained in the appendix (Assumptions)."
                sowhat={[
                  sugCase != null && `With the suggested set, this round's median project (EEG, then merchant) faces a hurdle of about ${pct(sugCase, 1)} instead of ${pct(econR.hurdle_merchant!.median, 1)}, against a project IRR of ${pct(econR.project_irr_merchant!.median, 1)}: ${econR.project_irr_merchant!.median >= sugCase ? "it still clears it comfortably" : "it would fall short"}.`,
                  `Our merchant premium over contracted (${((hR.merchant - hR.contracted) * 100).toFixed(1)} pts) sits inside the 1–3 pts investors report; our regulated hurdle matches Fraunhofer ISE.`,
                  "If merchant projects cannot borrow, their cost of capital approaches the cost of equity (about 10 %): a floor for highly merchant cases.",
                ]}>
                <HurdleBenchmark b={benchR} h={hR} kind="wind" title={false} />
              </Exhibit>
            );
          })()}
          {merch && (prof?.wind.implied_price?.filter((x) => x.eur_mwh_2030 != null).length ?? 0) > 2 && (() => {
            const ip = prof!.wind.implied_price!.filter((x) => x.eur_mwh_2030 != null).slice(-16);
            const i30 = merch.years.indexOf(2030);
            const ours = i30 >= 0 ? merch.wind_onshore[i30] : null;
            const cur = ip.find((x) => x.round === econRound.id) ?? ip.at(-1)!;
            const recent = ip.filter((x) => x.bid_date >= "2025");
            const avgR = recent.length ? recent.reduce((t, x) => t + x.eur_mwh_2030!, 0) / recent.length : null;
            const pts = ip.map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: x.eur_mwh_2030!, cur: x.round === cur.round }));
            return (
              <Exhibit n={N("implied")} chapter={chapterFor("implied")} kicker="Break-even market price" title={`The median winner of this round just earns its hurdle if wind captures about ${int(cur.eur_mwh_2030!)} €/MWh in 2030${ours ? `; our price path has ${int(ours)} €/MWh` : ""}`} source="Wattlas profitability model; market price path SMARD and Ariadne (CC BY 4.0)"
                note={`We lower or raise the whole future price path until the round's median project earns exactly its hurdle, and show that path's 2030 wind capture price (nominal). If winners bid at their hurdle, this is the market they implicitly expect.${ours ? ` Our path: Ariadne 2030 wholesale price × today's wind capture rate, in 2030 money = ${int(ours)} €/MWh.` : ""} Details in the appendix.`}
                sowhat={[
                  avgR != null && ours != null && `Rounds since 2025 need on average ${int(avgR)} €/MWh in 2030, ${avgR < ours ? `${pct(1 - avgR / ours)} below` : `${pct(avgR / ours - 1)} above`} our path: ${avgR < ours ? "bidders price in a lower market, higher costs or higher hurdles than we do" : "bidders expect more from the market than our path"}.`,
                  "In older rounds the award alone nearly covered the hurdle; with awards near 5 ct/kWh the market now carries the case.",
                  "Use it as a read-out of competitors' price expectations: a bid below this round's level only works with a more optimistic market view or lower costs.",
                ]}>
                <PlotFigure height={0} deps={[pts, ours]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 44, marginRight: 62, ...axis(), x: { type: "utc", label: null, ticks: Math.max(3, Math.floor(width / 110)) }, y: { label: "€/MWh in 2030 (nominal)", grid: true, zero: true }, marks: [
                  ...(ours != null ? [Plot.ruleY([ours], { stroke: GREY, strokeDasharray: "4 3" }), Plot.text([ours], { x: pts.at(-1)!.d, y: (v: number) => v, text: () => "our path", dx: 4, textAnchor: "start", fill: GREY })] : []),
                  Plot.line(pts, { x: "d", y: "v", stroke: WIND(), strokeWidth: 2.5 }),
                  Plot.dot(pts, { x: "d", y: "v", fill: (x: { cur: boolean }) => (x.cur ? ACCENT() : WIND()), r: (x: { cur: boolean }) => (x.cur ? 5 : 2.5) }),
                  Plot.text([pts.at(-1)!], { x: "d", y: "v", text: () => "needed", dx: 6, textAnchor: "start", fill: WIND() }),
                  Plot.ruleY([0]),
                ] })} />
              </Exhibit>
            );
          })()}
          {solarLast && econR.project_irr_merchant && econR.hurdle_merchant && (
            <Exhibit n={N("techcompare")} chapter={chapterFor("techcompare")} kicker="Wind vs solar" title={`Wind earns ${pct(econR.project_irr_merchant.median, 1)} against a ${pct(econR.hurdle_merchant.median, 1)} hurdle; the latest solar round ${pct(solarLast.project_irr_merchant?.median ?? 0, 1)} against ${pct(solarLast.hurdle_merchant?.median ?? 0, 1)}`} source="Wattlas profitability model (see the Profitability page); Bundesnetzagentur auction results, Marktstammdatenregister, SMARD, Ariadne"
              note="Median project of the latest round per technology, case EEG, then merchant; solar investment from IRENA's German utility-scale average and the Danish Energy Agency. Full detail on the Profitability page."
              sowhat={[
                `Wind clears its hurdle by ${((econR.project_irr_merchant.median - econR.hurdle_merchant.median) * 100).toFixed(1)} pp, solar by ${(((solarLast.project_irr_merchant?.median ?? 0) - (solarLast.hurdle_merchant?.median ?? 0)) * 100).toFixed(1)} pp: solar bids sit almost exactly at the hurdle, as competitive auctions predict.`,
                "Solar's low capture rate (midday cannibalisation) keeps its market upside small; its case rests on low capex and the award floor.",
                "For a portfolio, wind carries more market upside and more price risk; solar earns less but closer to a contracted profile.",
              ]}>
              <ProfitCompare version={prof!.as_of} base={base} />
            </Exhibit>
          )}
        </>
      ) : (
        <p className="mt-6 text-sm text-ink-muted">Project economics are not available yet.</p>
      )}

      {irrState.length > 3 && (
        <Exhibit n={N("irrstate")} chapter={chapterFor("irrstate")} kicker="Where returns are best" title={`Windy northern sites earn most: ${irrState[0].s} ${pct(irrState[0].v, 1)}, ${irrState[1].s} ${pct(irrState[1].v, 1)}; ${irrState.at(-1)!.s} lowest at ${pct(irrState.at(-1)!.v, 1)}`} source="Wattlas profitability model, all awarded projects since 2019"
          note={`Median project IRR by state over all rounds (${CASE}); states with at least 20 projects. Full-load hours and received award (ct/kWh, after the correction factor) are state medians.`}
          sowhat={[
            `Top three states average ${int(avgOf(stTop, "flh"))} full-load hours, the bottom three ${int(avgOf(stLow, "flh"))}: yield is the main driver.`,
            `The correction factor pays weaker sites more (received ${ct(avgOf(stLow, "ct"))} vs ${ct(avgOf(stTop, "ct"))} ct/kWh), but only while the award binds. Market revenue is paid per MWh without any correction, so once the market pays more than the award, windy sites pull ahead.`,
            "On the award alone the picture flips toward the south, which is why older, award-based comparisons showed southern states on top.",
          ]}>
          <PlotFigure height={0} deps={[irrState]} render={(width) => Plot.plot({ width, height: 24 * irrState.length + 30, marginLeft: 150, ...axis(), x: { label: "Median project IRR", tickFormat: "%", grid: true }, y: { label: null, domain: irrState.map((x) => x.s) }, marks: [Plot.barX(irrState, { y: "s", x: "v", fill: WIND(), rx: 3 }), Plot.text(irrState, { y: "s", x: "v", text: (x) => `${pct(x.v, 1)} · ${int(x.flh)} h`, dx: 4, textAnchor: "start" })] })} />
        </Exhibit>
      )}

      {/* ===== Chapter 4 ===== */}
      {inTheme(4) && !firstOf(4) && <Chapter n={dn(4)} title="Winners and competitive landscape" lead="Who won this round, how the owner mix is shifting, and which players gain or lose ground." />}

      <Exhibit n={N("winners")} chapter={chapterFor("winners")} kicker="Winners" title={named[0] ? `${named[0][0]} is the largest named winner with ${mw(named[0][1])}; ${pct((r.kw_by_category?.unattributed ?? 0) / tot)} of capacity sits with project companies of unknown owners` : "Winners of this round"} source={`${SRC}; company groups by name, office address (likely), local rule (likely) and hand-checked sources`}
        sowhat={[
          `Top 5 named winners hold ${pct(named.slice(0, 5).reduce((s, [, v]) => s + v, 0) / tot)} of capacity: the market stays fragmented.`,
          newcomers.length > 0 && `First-time winners: ${newcomers.slice(0, 4).map(([g]) => g).join(", ")}${newcomers.length > 4 ? " …" : ""}.`,
          `Citizen & local projects: ${mw(byGroup.find(([g]) => g === "Citizen & local (all)")?.[1] ?? 0)}.`,
        ]}>
        <PlotFigure height={0} deps={[winBars]} render={(width) => Plot.plot({ width, height: 24 * winBars.length + 40, marginLeft: 150, ...axis(), x: { label: "MW", grid: true }, y: { label: null, domain: winBars.map((w) => w.g) }, marks: [Plot.barX(winBars, { y: "g", x: "mw", fill: (w) => CATEGORY_COLOR[w.cat as AuctionCategory], rx: 3 }), Plot.text(winBars, { y: "g", x: "mw", text: (w) => `${int(w.mw)}`, dx: 4, textAnchor: "start" })] })} />
      </Exhibit>

      <Exhibit n={N("mix")} chapter={chapterFor("mix")} kicker="Owner mix" title={`Citizen & local owners took ${pct(catNow("citizen"))} (avg. ${pct(catAvg("citizen"))} in the previous ${shareRounds.length - 1} rounds); developers & IPPs ${pct(catNow("developer"))}`} source={SRC}
        sowhat={[
          `Utilities ${pct(catNow("utility"))} vs ${pct(catAvg("utility"))} on average: ${catNow("utility") < catAvg("utility") ? "retreating at today's prices" : "holding up"}.`,
          `Stadtwerke ${pct(catNow("municipal"))} vs ${pct(catAvg("municipal"))}.`,
          "Low-cost-of-capital owners (citizens, municipal) can accept thinner margins.",
        ]}>
        <PlotFigure height={0} deps={[catShare]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 40, ...axis(), x: { type: "band", label: null, tickFormat: (x: string) => mon(x), ticks: tickEvery(shareRounds.map((x) => x.bid_date), width) }, y: { label: null, tickFormat: "%", domain: [0, 1] }, color: { domain: CATEGORY_ORDER.map((c) => CAT_LABEL[c]), range: CATEGORY_ORDER.map((c) => CATEGORY_COLOR[c]), legend: true }, marks: [Plot.barY(catShare, { x: "d", y: "v", fill: "c", order: CATEGORY_ORDER.map((c) => CAT_LABEL[c]) })] })} />
      </Exhibit>

      {conc.length > 2 && (
        <Exhibit n={N("concentration")} chapter={chapterFor("concentration")} kicker="Concentration" title={`A fragmented market: the top 5 named groups won ${pct(conc.at(-1)!.top5)} of this round, with ${conc.at(-1)!.winners} named groups among the winners`} source={SRC}
          sowhat={[
            `Average top-5 share over the last ${conc.length} rounds: ${pct(conc.reduce((s2, x) => s2 + x.top5, 0) / conc.length)}.`,
            "No player can set prices: the auction stays a volume game for many mid-sized developers.",
            "Consolidation opportunities exist among small developers with permitted pipelines.",
          ]}>
          <PlotFigure height={0} deps={[conc]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, marginRight: 44, ...axis(), x: { type: "band", label: null, tickFormat: (x: string) => mon(x), ticks: tickEvery(conc.map((x) => x.d), width) }, y: { label: "Top-5 share", tickFormat: "%", domain: [0, 0.6], grid: true }, marks: [Plot.barY(conc, { x: "d", y: "top5", fill: (x) => (x.d === r.bid_date ? ACCENT() : `color-mix(in srgb, ${WIND()} 45%, white)`), rx: 2 }), Plot.text(conc, { x: "d", y: "top5", text: (x) => `${x.winners}`, dy: -7, fontSize: 9, fill: "#64748b" })] })} />
          <p className="text-[11px] text-ink-muted">Bars: share of the round won by the five largest named groups; numbers: named groups that won.</p>
        </Exhibit>
      )}

      {dumb.length > 0 && (
        <Exhibit n={N("momentum")} chapter={chapterFor("momentum")} kicker="Momentum" title={`Gaining ground: ${risers.map((x) => x.group).join(", ")}; losing: ${fallers.map((x) => x.group).join(", ")}`} source={SRC}
          note={`Share of all awarded capacity in ${a.dynamics!.early.join("–")} vs ${a.dynamics!.late.join("–")}.`}
          sowhat={[
            `${risers[0]?.group} gained ${pp((risers[0]?.momentum_pp ?? 0) / 100)} of market share.`,
            `${fallers[0]?.group} lost ${pp(Math.abs(fallers[0]?.momentum_pp ?? 0) / 100).replace("+", "")}.`,
            "Restructured developers and new financial owners reshape the field.",
          ]}>
          <PlotFigure height={0} deps={[dumb]} render={(width) => Plot.plot({ width, height: 22 * dyn.length + 50, marginLeft: 130, ...axis(), x: { label: "Share of awarded MW", tickFormat: "%", grid: true }, y: { label: null, domain: dyn.map((g) => g.group) }, color: { domain: [a.dynamics!.early.join("–"), a.dynamics!.late.join("–")], range: [GREY, ACCENT()], legend: true }, marks: [Plot.link(dyn, { y1: "group", y2: "group", x1: "share_early", x2: "share_late", stroke: "#cbd5e1", strokeWidth: 3 }), Plot.dot(dumb, { y: "g", x: "v", fill: "k", r: 5 })] })} />
        </Exhibit>
      )}

      {bench.length > 3 && (
        <Exhibit n={N("benchmark")} chapter={chapterFor("benchmark")} kicker="Player benchmark" title={`Scale is not everything: among the 15 largest winners, site quality ranges ${int(Math.min(...bench.map((x) => x.q)))}–${int(Math.max(...bench.map((x) => x.q)))}% and delivery ${pct(Math.min(...bench.map((x) => x.real)))}–${pct(Math.max(...bench.map((x) => x.real)))}`} source={SRC}
          note="Bars: average site quality of awarded projects; labels: share of turbines awarded more than three years ago that are running, and MW awarded since 2019."
          sowhat={[
            `Best delivery: ${[...bench].sort((x, y) => y.real - x.real).slice(0, 3).map((x) => x.g).join(", ")}.`,
            `Windiest portfolios: ${[...bench].sort((x, y) => y.q - x.q).slice(0, 3).map((x) => x.g).join(", ")}.`,
            "Benchmark your own pipeline on both axes before choosing partners or targets.",
          ]}>
          <PlotFigure height={0} deps={[bench]} render={(width) => Plot.plot({ width, height: 24 * bench.length + 40, marginLeft: 120, marginRight: 8, ...axis(), x: { label: "Average site quality of awarded projects (%) →", grid: true, domain: [0, 100] }, y: { label: null, domain: [...bench].sort((x, y) => y.q - x.q).map((x) => x.g) }, marks: [Plot.barX(bench, { y: "g", x: "q", fill: (x) => CATEGORY_COLOR[x.cat as AuctionCategory], fillOpacity: 0.85, rx: 3 }), Plot.text(bench, { y: "g", x: "q", text: (x) => `${int(x.q)}% · ${pct(x.real)} built · ${mw(x.mwv * 1000)}`, dx: -6, textAnchor: "end", fill: "white", fontSize: 10, fontWeight: 600 })] })} />
        </Exhibit>
      )}

      {d.strat && (() => {
        const st = d.strat!;
        const sellers = st.strategies.groups.filter((g) => g.model === "sells projects").map((g) => g.group);
        const dm = st.deal_match_summary;
        return (
          <>
            <Exhibit n={N("sellhold")} chapter={chapterFor("sellhold")} kicker="Keep or sell" title={`Developers such as ${sellers.slice(0, 3).join(", ")} sell what they win; utilities keep it, but the register hides most sales`} source="Marktstammdatenregister, Bundesnetzagentur award lists, public deal announcements; analysis Wattlas"
              note="Share of a group's operating awarded parks still operated by the group, by another group, or unclear (operator by name, then office address). Labels add the group's public sales from the deal list."
              sowhat={[
                "Parks are usually sold as share deals: the project company keeps its name and address and the developer stays on as operator, so the register still shows the developer.",
                dm && `Of ${dm.deals_with_parks} public deals naming parks, ${dm.deals_matched} match the register; in ${dm.still_seller_or_unknown} the register still shows the seller or no group.`,
                "For competitor analysis: count a group's public sales, not its register footprint, to judge whether it builds to own or to sell.",
              ]}>
              <HoldSell groups={st.strategies.groups} top={14} />
            </Exhibit>
            <Exhibit n={N("scaling")} chapter={chapterFor("scaling")} kicker="Scaling" title={(() => { const sc = scalingStats(st.strategies.groups); return sc.top ? `${sc.top.group} wins most and builds ${Math.round((sc.top.top_model_share ?? 0) * 100)}% with one model; the ten largest groups use their main maker for a median ${Math.round((sc.bigMaker ?? 0) * 100)}% of their MW` : "Volume and turbine standardisation"; })()} source="Bundesnetzagentur award lists, Marktstammdatenregister; analysis Wattlas"
              note="Awarded MW since 2019 against the share of the group's main turbine model; dot size = awards. Turbine prices are not published; standardisation is a proxy for buying power."
              sowhat={[
                "Framework orders and repeat designs lower turbine prices and engineering cost per MW.",
                "Scale spreads permitting, grid, legal and financing teams over more MW: lower overhead per MW lets volume players bid lower.",
                "Smaller developers mix makers from park to park; they compete on sites and local acceptance rather than on purchasing.",
              ]}>
              <Scaling groups={st.strategies.groups} />
            </Exhibit>
          </>
        );
      })()}

      {econR?.project_irr_merchant && econR.equity_irr_merchant && (
        <Exhibit n={N("financing")} chapter={chapterFor("financing")} kicker={KICK.financing} title={`Project-financed developers and IPPs win most capacity (${pct(catNow("developer"))} of this round); ${pct(prof!.assumptions.wind.debt_share)} non-recourse debt turns a ${pct(econR.project_irr_merchant.median, 1)} project IRR into ${pct(econR.equity_irr_merchant.median, 1)} on equity`} source="Wattlas profitability model (debt terms: Deutsche WindGuard 2024); qualitative comparison: Wattlas"
          note="The register does not record how a park is financed. Owner types are a proxy: developers and IPPs mostly use non-recourse project finance per park; utilities often fund from the balance sheet. Leverage figures: median project of the latest modelled round, debt terms as in the appendix; an upper bound, because lenders size debt on the award floor and lend less against merchant revenue. Strengths and weaknesses are a general comparison, not company-specific."
          sowhat={[
            "Project finance lets a lean developer win many parks with little equity: the bank's due diligence enforces a structured path to FID (permits, grid, turbine contract, yield report, insurance) that also makes the park easy to sell.",
            "Corporate finance is faster and more flexible (no lender approvals, cheaper documentation, portfolio-level risk), but ties up the balance sheet and competes with every other use of group capital.",
            "In tight auctions the cheaper money wins: project finance is cheap while the EEG floor makes revenue bankable; as more revenue becomes merchant, lenders size less debt and the balance-sheet players' advantage grows.",
          ]}>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { t: "Project finance (non-recourse, per park)", plus: ["High leverage (often 70–80 %) lifts equity returns", "Risk ring-fenced in the project company", "Lender due diligence forces a disciplined, documented route to FID", "Park is ready to sell or refinance (clean SPV, bankable contracts)", "Lets lean developers scale with little equity"], minus: ["Slower: term sheets, technical and legal advisers, credit approval", "Higher transaction costs per park; small parks carry the same fixed effort", "Covenants (DSCR, reserve accounts, cash sweeps) limit flexibility", "Debt sized on contracted revenue; merchant exposure cuts debt capacity"] },
              { t: "Corporate finance (balance sheet)", plus: ["Speed and flexibility: no lender approvals per park", "Low transaction cost; refinance later as a portfolio", "Can carry merchant and technology risk lenders avoid", "Group's credit rating can mean cheap debt at company level"], minus: ["Ties up group equity and rating headroom", "Capital competes with other group priorities and hurdle rates", "Less external discipline: FID quality depends on internal governance", "Lower leverage per park means lower equity IRR on the same project"] },
            ].map((c) => (
              <div key={c.t} className="rounded-[14px] border border-rule bg-paper p-3 text-[12px] leading-snug">
                <p className="text-sm font-extrabold">{c.t}</p>
                <p className="mt-2 font-semibold text-accent">Strengths</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">{c.plus.map((x) => <li key={x}>{x}</li>)}</ul>
                <p className="mt-2 font-semibold text-[#b45309]">Weaknesses</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">{c.minus.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            ))}
          </div>
        </Exhibit>
      )}

      {/* ===== Chapter 5 ===== */}
      {inTheme(5) && !firstOf(5) && <Chapter n={dn(5)} title="Execution and project development" lead="Permit timing, registration waves, how fast awards get built and by whom, build-out risk, bid splitting, permits, grid connection and hybrid sites." />}

      {run.length > 0 && runNow?.permit && (
        <Exhibit n={N("runup")} chapter={chapterFor("runup")} kicker="Permit timing" title={`${pct(runNow.permit.share_last_8_weeks)} of awarded turbines got their permit in the last 8 weeks before the bid; ${pct(runNow.eligible_earlier?.share_2plus ?? 0)} had been eligible in two or more earlier rounds`} source="Marktstammdatenregister (permit dates), BNetzA award lists; analysis Wattlas"
          sowhat={[
            `Median permit ${Math.abs(runNow.permit.median_days)} days before the bid date: many projects bid at the first chance.`,
            "Re-bids are common: losing projects come back, often with lower prices.",
            "Plan permits to land before a bid deadline; a missed deadline costs three months.",
          ]}>
          <PlotFigure height={0} deps={[run]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, ...axis(), x: { type: "utc", label: null }, y: { label: null, tickFormat: "%", domain: [0, 1], grid: true }, color: { domain: ["Permitted in the last 8 weeks before the bid", "Eligible in 2+ earlier rounds (re-bids)"], range: [WIND(), ACCENT()], legend: true }, marks: [Plot.line(run, { x: "d", y: "v", stroke: "k", strokeWidth: 2 }), Plot.dot(run, { x: "d", y: "v", fill: "k", r: 2.5 })] })} />
        </Exhibit>
      )}

      {weekRows.length > 20 && (
        <Exhibit n={N("regwave")} chapter={chapterFor("regwave")} kicker={KICK.regwave} title={peakWeek ? `Permits arrive in waves before each deadline: up to ${mw(peakWeek.mw * 1000)} registered in a single week (${day(peakWeek.d.toISOString().slice(0, 10))})` : "Permits arrive in waves before each deadline"} source="Marktstammdatenregister (permit registrations), Bundesnetzagentur (bid dates and permit deadlines); analysis Wattlas"
          note={`Top: all onshore wind permits registered per week (MW) since 2023; dashed lines are permit deadlines. Bottom: median weeks between the permit of awarded turbines and the bid date, per round. The latest weeks are incomplete (late registrations).`}
          sowhat={[
            "Developers time permit registration to the deadline: the register fills in bursts, not evenly.",
            permMed.length > 3 && `Awarded turbines got their permit a median ${int(permMed.at(-1)!.v)} weeks before the latest bid, vs ${int(permMed[0].v)} weeks in ${permMed[0].d.getFullYear()}.`,
            "A permit wave right before a deadline signals the volume and competition of the next round.",
          ]}>
          <PlotFigure height={0} deps={[weekRows, deadlines]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { type: "utc", label: null }, y: { label: "MW per week", grid: true }, marks: [Plot.rectY(weekRows, { x1: "d", x2: (x: { d: Date }) => new Date(x.d.getTime() + 6 * 864e5), y: "mw", fill: WIND() }), Plot.ruleX(deadlines, { x: "d", stroke: "#ef4444", strokeDasharray: "3 3" }), Plot.ruleY([0])] })} />
          {permMed.length > 3 && <PlotFigure height={0} deps={[permMed]} render={(width) => Plot.plot({ width, height: 150, marginLeft: 44, ...axis(), x: { type: "utc", label: null }, y: { label: "weeks before bid", grid: true, zero: true }, marks: [Plot.line(permMed, { x: "d", y: "v", stroke: WIND(), strokeWidth: 2, marker: "dot" })] })} />}
        </Exhibit>
      )}

      {b24.length > 2 && (
        <Exhibit n={N("buildtime")} chapter={chapterFor("buildtime")} kicker={KICK.buildtime} title={b24first && b24last ? `Building takes longer: ${pct(b24last.v)} of ${b24last.y} awards were running within 24 months, vs ${pct(b24first.v)} for ${b24first.y}` : "How fast awards get built"} source={`${SRC}; award ↔ unit links`}
          note="Share of awards per award year with at least half their turbines in operation within 18, 24, 30 or 36 months of the bid date. Only award years old enough for each horizon (at least 20 awards) are shown; unfinished awards count as not built. Plain medians would flatter recent years because only fast projects are finished. Late registrations can lower the latest values slightly."
          sowhat={[
            "Most awards make the 30-month mark, but fewer are running within two years than before.",
            "Longer build times push revenue back and raise exposure to cost and rate changes between bid and COD.",
            "The realisation deadline is the outer limit, not the plan: grid and turbine slots should be secured for 24–30 months.",
          ]}>
          <PlotFigure height={0} deps={[buildRows]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 44, ...axis(), x: { type: "utc", label: "award year" }, y: { label: "share built", grid: true, tickFormat: "%", domain: [0, 1] }, color: { domain: HORIZONS.map((h) => `within ${h} months`), range: ["#bfdbfe", "#60a5fa", "#2563eb", "#1e3a8a"], legend: true }, marks: [Plot.line(buildRows, { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" })] })} />
        </Exhibit>
      )}

      {speed.length > 0 && (
        <Exhibit n={N("speed")} chapter={chapterFor("speed")} kicker="Speed to COD" title={`From award to operation takes ${int(Math.min(...speed.map((x) => x.months)))}–${int(Math.max(...speed.map((x) => x.months)))} months (median) depending on owner type`} source={SRC}
          note={`Median months from bid date to commissioning; realised share: turbines awarded before ${a.drivers_realised_cutoff ?? "three years ago"} that are running.`}
          sowhat={[
            `Fastest: ${[...speed].sort((x, y) => x.months - y.months)[0].c} (${int([...speed].sort((x, y) => x.months - y.months)[0].months)} months).`,
            "Most awards are built well within the 36-month deadline.",
            "Faster COD means earlier revenue and less exposure to cost inflation.",
          ]}>
          <PlotFigure height={0} deps={[speed]} render={(width) => Plot.plot({ width, height: 30 * speed.length + 40, marginLeft: 130, ...axis(), x: { label: "Median months to operation", grid: true }, y: { label: null, domain: speed.map((x) => x.c) }, marks: [Plot.barX(speed, { y: "c", x: "months", fill: (x) => CATEGORY_COLOR[x.cat as AuctionCategory], rx: 3 }), Plot.text(speed, { y: "c", x: "months", text: (x) => `${x.months.toFixed(1)} mo · ${Number.isFinite(x.real) ? pct(Math.min(1, x.real)) : "–"} built`, dx: -6, textAnchor: "end", fill: "white", fontWeight: 600 })] })} />
        </Exhibit>
      )}

      {coSpeed.length > 3 && (
        <Exhibit n={N("buildco")} chapter={chapterFor("buildco")} kicker={KICK.buildco} title={`${coSpeed[0].k} builds fastest (${int(coSpeed[0].med)} months median), ${coSpeed.at(-1)!.k} slowest (${int(coSpeed.at(-1)!.med)}): a spread of more than a year between groups`} source={`${SRC}; award ↔ unit links`}
          note="Awards at least 36 months old, so every project had its full window. Median months from bid date to operation of the finished awards (half the turbines running), and the share running within 30 months. Groups with at least 15 such awards; makers with at least 20."
          sowhat={[
            `Fastest groups: ${coSpeed.slice(0, 3).map((x) => `${x.k} (${int(x.med)} mo)`).join(", ")}.`,
            makerSpeed.length > 1 && `By maker: ${makerSpeed.map((x) => `${x.k} ${int(x.med)} mo`).join(", ")}.`,
            "Owner type explains little: the spread between groups is far wider than between owner types in the previous exhibit.",
          ]}>
          <PlotFigure height={0} deps={[coSpeed]} render={(width) => Plot.plot({ width, height: 26 * coSpeed.length + 40, marginLeft: 140, ...axis(), x: { label: "median months to operation", grid: true }, y: { label: null, domain: coSpeed.map((x) => x.k) }, marks: [Plot.barX(coSpeed, { y: "k", x: "med", fill: WIND(), rx: 3 }), Plot.text(coSpeed, { y: "k", x: "med", text: (x: { med: number; within30: number; n: number }) => `${x.med.toFixed(0)} mo · ${pct(x.within30)} in 30 mo · ${x.n} awards`, dx: 4, textAnchor: "start", fontSize: 10 }), Plot.ruleX([0])] })} />
          {makerSpeed.length > 1 && <div className="mt-3"><MiniTable head={["Maker", "Awards", "Median months", "Within 30 months"]} right={[1, 2, 3]} rows={makerSpeed.map((x) => [x.k, int(x.n), int(x.med), pct(x.within30)])} /></div>}
        </Exhibit>
      )}

      {unbuilt != null && (
        <Exhibit n={N("risk")} chapter={chapterFor("risk")} kicker="Build-out risk" title={`${mw(unbuilt)} of awarded wind is not built yet; ${mw(expiring ?? 0)} of it lapses within 12 months`} source={`${SRC}; award lapses 36 months after publication (EEG §36e)`}
          sowhat={[
            `${mw(risk!.wind.past_deadline_unbuilt_kw)} is already past its deadline without commissioning.`,
            risk!.wind.exposure.length > 0 && `Exposed bidders: ${risk!.wind.exposure.map((x) => `${x.company} (${x.kind}, ${mw(x.unbuilt_kw)} unbuilt)`).join("; ")}.`,
            "Lapsed awards are not re-tendered automatically, which can tighten later rounds.",
          ]}>
          <PlotFigure height={0} deps={[risk]} render={(width) => {
            const rows = risk!.wind.rounds.slice(-12).flatMap((x) => [{ d: x.bid_date, k: "Operating", v: x.operating_kw / 1000 }, { d: x.bid_date, k: "Not yet built", v: x.unbuilt_kw / 1000 }]);
            return Plot.plot({ width, height: 230, marginLeft: 48, ...axis(), x: { type: "band", label: null, tickFormat: (x: string) => mon(x), ticks: tickEvery(risk!.wind.rounds.slice(-12).map((x) => x.bid_date), width) }, y: { label: "MW", grid: true }, color: { domain: ["Operating", "Not yet built"], range: [WIND(), "#fda4af"], legend: true }, marks: [Plot.barY(rows, { x: "d", y: "v", fill: "k" }), Plot.ruleY([0])] });
          }} />
        </Exhibit>
      )}

      {splitRows.length > 3 && (
        <Exhibit n={N("split")} chapter={chapterFor("split")} kicker={KICK.split} title={`Bids get split into single turbines: ${pct(avgShare(splitLate))} of awards since 2025 cover one turbine, up from ${pct(avgShare(splitEarly))} in 2023–24`} source={SRC}
          note="Share of awards (and of awarded capacity) that cover a single turbine, per award year. Groups: awards since 2025, groups with at least 20 awards. The register does not show losing bids, so we cannot measure the effect on win rates directly."
          sowhat={[
            "Splitting a park into one bid per turbine spreads the risk: in oversubscribed rounds, some turbines win even if others fall above the cut-off.",
            "It also leaves room to price turbines on better and weaker spots differently; the parks exhibit shows how many parks end up built from several awards.",
            splitGroups.length > 0 && `Most split since 2025: ${[...splitGroups].sort((p, q) => q.single - p.single).slice(0, 3).map((x) => `${x.k} (${pct(x.single)} single-turbine)`).join(", ")}.`,
          ]}>
          <PlotFigure height={0} deps={[splitPlot]} render={(width) => Plot.plot({ width, height: 210, marginLeft: 44, ...axis(), x: { type: "utc", label: "award year" }, y: { label: "single-turbine", grid: true, tickFormat: "%", domain: [0, 1] }, color: { domain: ["Share of awards", "Share of awarded capacity"], range: [WIND(), GREY], legend: true }, marks: [Plot.line(splitPlot, { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" })] })} />
          {splitGroups.length > 0 && <div className="mt-3"><MiniTable head={["Group (since 2025)", "Awards", "Turbines", "Single-turbine"]} right={[1, 2, 3]} rows={splitGroups.map((x) => [x.k, int(x.n), int(x.turbines), pct(x.single)])} /></div>}
        </Exhibit>
      )}

      {permitsConv.length > 0 && (
        <Exhibit n={N("permits")} chapter={chapterFor("permits")} kicker="Permit conversion" title={`Permits are surging (${mw((permitsConv.at(-1)?.mw ?? 0) * 1000)} in ${permitsConv.at(-1)?.year}), and only ${pct(permitsConv.at(-1)?.awarded_share ?? 0)} of them have an award so far`} source="Marktstammdatenregister (permits), BNetzA award lists; analysis Wattlas"
          note="Dark: permitted MW that has an award; light: still waiting; label: awarded share."
          sowhat={[
            `Permitted MW grew ${permitsConv[0] ? `${((permitsConv.at(-1)!.mw) / (permitsConv[0].mw || 1)).toFixed(1)}×` : ""} since ${permitsConv[0]?.year}.`,
            "More permits than tender volume: competition per round will stay high.",
            "Older permits converted at >90%: patience pays, but capital is tied up while waiting.",
          ]}>
          <PlotFigure height={0} deps={[permitsConv]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 48, marginRight: 48, ...axis(), x: { type: "band", label: "Permit year" }, y: { label: "MW permitted", grid: true }, marks: [Plot.barY(permitsConv, { x: (x) => String(x.year), y: "mw", fill: `color-mix(in srgb, ${WIND()} 35%, white)`, rx: 2 }), Plot.barY(permitsConv, { x: (x) => String(x.year), y: (x) => x.mw * x.awarded_share, fill: WIND(), rx: 2 }), Plot.text(permitsConv, { x: (x) => String(x.year), y: "mw", text: (x) => pct(x.awarded_share), dy: -8 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {voltRows.length > 0 && (
        <Exhibit n={N("grid")} chapter={chapterFor("grid")} kicker="Grid connection" title={`${pct(hvShare)} of awarded capacity connects at high voltage or a HV/MV substation: grid access shapes project size`} source="Marktstammdatenregister (connection voltage), BNetzA award lists; analysis Wattlas"
          sowhat={[
            "Larger developer parks go to high voltage; citizen projects use medium voltage more often.",
            gridByGroup.length > 3 && `Among the largest winners, ${[...gridByGroup].sort((p, q) => q.hv - p.hv).slice(0, 3).map((x) => `${x.k} (${pct(x.hv)})`).join(", ")} connect almost only at high voltage; ${[...gridByGroup].sort((p, q) => p.hv - q.hv)[0].k} uses medium voltage most (${pct(1 - [...gridByGroup].sort((p, q) => p.hv - q.hv)[0].hv)} of its MW).`,
            "HV connections need longer lead times and own substations: factor them into capex and COD.",
            "Grid capacity, not wind, is increasingly the binding constraint for new sites.",
          ]}>
          <PlotFigure height={0} deps={[voltRows]} render={(width) => Plot.plot({ width, height: 30 * new Set(voltRows.map((x) => x.c)).size + 60, marginLeft: 130, ...axis(), x: { label: "Share of awarded MW", tickFormat: "%", domain: [0, 1] }, y: { label: null }, color: { domain: VOLTS, range: ["#0b2f7a", WIND(), "#60a5fa", "#0f9fa8", GREY], legend: true }, marks: [Plot.barX(voltRows, { y: "c", x: "v", fill: "k", order: VOLTS })] })} />
          {gridByGroup.length > 3 && <div className="mt-3"><p className="mb-1 text-xs font-semibold text-ink-muted">Largest named winners since 2023: where their built awards connect</p><MiniTable head={["Group", "Awards", "MW (known voltage)", "HV / EHV / HV-MV"]} right={[1, 2, 3]} rows={gridByGroup.map((x) => [x.k, int(x.n), int(x.mw), pct(x.hv)])} /></div>}
        </Exhibit>
      )}

      {combos.length > 0 && (
        <Exhibit n={N("hybrid")} chapter={chapterFor("hybrid")} kicker="Hybrid sites" title={`${mw(hybWind * 1000)} of wind already shares a site with ${mw(hybSolar * 1000)} of solar and ${mw(hybBatt * 1000)} of batteries`} source="Marktstammdatenregister (same grid connection point or within 500 m); analysis Wattlas"
          sowhat={[
            `${hybPlanned} further hybrid sites are planned.`,
            "Shared grid connections lower cost per MW and raise capture value.",
            hybGroups[0] ? `Most active: ${hybGroups.slice(0, 3).map((x) => x.g).join(", ")}.` : null,
          ]}>
          <PlotFigure height={0} deps={[hybRows]} render={(width) => Plot.plot({ width, height: 24 * hybGroups.length + 50, marginLeft: 130, ...axis(), x: { label: "MW of partner assets next to wind", grid: true }, y: { label: null, domain: hybGroups.map((x) => x.g) }, color: { domain: ["Solar", "Battery"], range: [cssVar("--tech-solar"), cssVar("--tech-storage")], legend: true }, marks: [Plot.barX(hybRows, { y: "g", x: "v", fill: "k" })] })} />
        </Exhibit>
      )}

      {d.strat && (
        <Exhibit n={N("parks")} chapter={chapterFor("parks")} kicker="One park, several bids" title={`${d.strat.parks.summary.multi_award_parks} wind parks were built from several awards, ${Math.round(((d.strat.parks.summary.mw_multi ?? 0) / (d.strat.parks.summary.mw_total || 1)) * 100)}% of awarded MW`} source="Marktstammdatenregister (grid connection point), Bundesnetzagentur award lists; analysis Wattlas"
          note="Awards grouped by the grid connection point (Lokation) their turbines share."
          sowhat={[
            `Parks with several awards are larger (median ${d.strat.parks.summary.median_mw_multi} vs ${d.strat.parks.summary.median_mw_single} MW) and share grid connection, substation, roads, permits, O&M and financing: the main synergies.`,
            `${d.strat.parks.summary.multi_round_parks} parks were bid across rounds, a median ${d.strat.parks.summary.median_months_first_last_bid} months apart with ${d.strat.parks.summary.median_ct_spread_split_rounds} ct/kWh between their awards: splitting manages permit timing and price risk.`,
            "Bid strategy: splitting a park keeps each bid small enough to win at a good price and lets later turbines catch better rounds.",
          ]}>
          <ParksPanel p={d.strat.parks} />
        </Exhibit>
      )}

      {inTheme(6) && !firstOf(6) && <Chapter n={dn(6)} title="Technology, OEM strategy and service" lead="Which turbines win, how big they get, how the main bidders buy, and who services the fleet." />}

      <Exhibit n={N("oem")} chapter={chapterFor("oem")} kicker="OEM share" title={`${oemNow[0]?.[0]} won ${pct((oemNow[0]?.[1] ?? 0) / tot)} of this round${oemPrev.length ? ` (previous round ${pct((oemPrev.find(([k]) => k === oemNow[0]?.[0])?.[1] ?? 0) / pTot)})` : ""}; the top three makers supply ${pct(oemNow.slice(0, 3).reduce((s, [, v]) => s + v, 0) / tot)}`} source={SRC}
        sowhat={[
          `This round: ${oemNow.slice(0, 4).map(([k, v]) => `${k} ${pct(v / tot)}`).join(", ")}.`,
          topModel && `Most-awarded model: ${topModel[0]} (${mw(topModel[1])}).`,
          "A concentrated supplier base gives OEMs pricing power when volumes stay high.",
        ]}>
        <PlotFigure height={0} deps={[oem]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 40, ...axis(), x: { type: "band", label: null, tickFormat: (x: string) => mon(x), ticks: tickEvery(oemRounds.map((x) => x.bid_date), width) }, y: { label: null, tickFormat: "%", domain: [0, 1] }, color: { domain: MAIN_MAKERS, range: MAIN_MAKERS.map((k) => MAKER_COLOR[k]), legend: true }, marks: [Plot.barY(oem, { x: "d", y: "v", fill: "maker", order: MAIN_MAKERS })] })} />
      </Exhibit>

      {sizeTrend.length > 2 && (
        <Exhibit n={N("size")} chapter={chapterFor("size")} kicker="Turbine size" title={`Median rotor ${int(sizeTrend.at(-1)!.rotor)} m and hub ${int(sizeTrend.at(-1)!.hub)} m: turbines keep growing`} source={SRC}
          sowhat={[
            `Rotor diameter ${int(sizeTrend[0].rotor)} → ${int(sizeTrend.at(-1)!.rotor)} m over ${sizeTrend.length} rounds.`,
            "Larger rotors raise yield per MW on weak-wind sites and support lower bids.",
            "Height limits and distance rules decide where these turbines can go.",
          ]}>
          <PlotFigure height={0} deps={[sizeTrend]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 44, marginRight: 72, ...axis(), x: { type: "utc", label: null }, y: { label: "metres", grid: true, zero: false }, marks: [Plot.line(sizeTrend, { x: "d", y: "rotor", stroke: WIND(), strokeWidth: 2.5 }), Plot.line(sizeTrend, { x: "d", y: "hub", stroke: "#0f9fa8", strokeWidth: 2.5 }), Plot.text([sizeTrend.at(-1)!], { x: "d", y: "rotor", text: () => "rotor", dx: 6, textAnchor: "start", fill: WIND() }), Plot.text([sizeTrend.at(-1)!], { x: "d", y: "hub", text: () => "hub height", dx: 6, textAnchor: "start", fill: "#0f9fa8" })] })} />
        </Exhibit>
      )}

      <Exhibit n={N("oemstrategy")} chapter={chapterFor("oemstrategy")} kicker="OEM strategy" title={`${single.length} of the 12 largest bidders buy at least three quarters of their turbines from one maker`} source={`${SRC}; makers as registered in MaStR, awards since 2019`}
        sowhat={[
          single.length > 0 && `Single-sourcing: ${single.slice(0, 4).map((x) => `${x.g} (${pct(x.s)} ${x.m})`).join(", ")}.`,
          `Most diversified: ${[...loyal].sort((x, y) => x.s - y.s).slice(0, 3).map((x) => `${x.g} (top maker ${pct(x.s)})`).join(", ")}.`,
          "Frame agreements secure slots and prices; multi-sourcing buys flexibility.",
        ]}>
        <PlotFigure height={0} deps={[mix]} render={(width) => Plot.plot({ width, height: 26 * profiles.length + 60, marginLeft: 120, ...axis(), x: { label: "Share of awarded MW", tickFormat: "%", domain: [0, 1] }, y: { label: null, domain: profiles.map((p) => p.group) }, color: { domain: MAIN_MAKERS, range: MAIN_MAKERS.map((k) => MAKER_COLOR[k]), legend: true }, marks: [Plot.barX(mix, { y: "g", x: "v", fill: "maker", order: MAIN_MAKERS })] })} />
      </Exhibit>

      {sf && sfMakers.length > 3 && (
        <Exhibit n={N("service")} chapter={chapterFor("service")} kicker={KICK.service} title={`${mw(sf.older_mw * 1000)} of the onshore fleet (${pct(sf.older_share)}) is ${sf.older_than_years}+ years old, and ${mw(sf.legacy_mw * 1000)} comes from makers that no longer exist`} source={`Marktstammdatenregister (operating units, maker, commissioning year); opex: Deutsche WindGuard (2024), Kostensituation der Windenergie an Land; analysis Wattlas`}
          note={`Operating onshore capacity (GW) by maker and age (years since the commissioning year). Legacy makers: brands no longer in business or absorbed into another group (e.g. Senvion/REpower, NEG Micon, Fuhrländer, Tacke). The register records the operator, not the service provider, so who maintains each turbine is not shown.${opex ? ` Opex benchmark: ${int(opex.years_1_10)} €/kW a year in years 1–10, ${int(opex.years_11_20)} €/kW in years 11–20 (maintenance, lease, commercial and technical management, insurance).` : ""}`}
          sowhat={[
            "New turbines usually come with the maker's long-term service contract; as fleets age and contracts end, owners can retender service to independents or bring it in-house.",
            `Legacy fleets (${pct(sf.legacy_share)} of capacity) have no original maker to service them: that work goes to successors and independent service providers.`,
            opex ? `Opex rises with age (${int(opex.years_1_10)} → ${int(opex.years_11_20)} €/kW a year in the WindGuard benchmark): for older parks the service contract and technical management matter more for returns.` : null,
          ]}>
          <PlotFigure height={0} deps={[sfRows]} render={(width) => Plot.plot({ width, height: 26 * sfMakers.length + 60, marginLeft: 130, ...axis(), x: { label: "operating GW", grid: true }, y: { label: null, domain: sfMakers.map((x) => x.maker), tickFormat: (m: string) => (sfMakers.find((x) => x.maker === m)?.kind === "legacy" ? `${m} †` : m) }, color: { domain: sf.bands, range: ["#dbeafe", "#93c5fd", "#3b82f6", "#1d4ed8", "#1e3a8a"], legend: true }, marks: [Plot.barX(sfRows, { y: "maker", x: "v", fill: "band", order: sf.bands, inset: 0.5 }), Plot.ruleX([0])] })} />
          <p className="mt-2 text-xs text-ink-muted">† maker no longer in business or absorbed. Age bands in years.</p>
        </Exhibit>
      )}

      {/* ===== Chapter 6 ===== */}
      {inTheme(7) && !firstOf(7) && <Chapter n={dn(7)} title="Outlook and implications" lead="How much is waiting to bid, and what it means for developers and IPPs." />}

      {out && (
        <Exhibit n={N("pipeline")} chapter={chapterFor("pipeline")} kicker="Pipeline" title={`${mw(out.permitted_pool_mw * 1000)} of permitted wind has no award yet: enough for about ${out.rounds_covered ?? "–"} rounds at today's volumes`} source="Marktstammdatenregister (permits), Bundesnetzagentur; analysis Wattlas"
          sowhat={[
            `Next bid dates: ${out.next_bid_dates.slice(0, 2).map(day).join(" and ")}.`,
            `${mw(out.awarded_not_built_mw * 1000)} is awarded but not yet built: a construction wave is coming.`,
            "With a pool this deep, expect continued oversubscription and further price pressure.",
          ]}>
          <PlotFigure height={0} deps={[pool]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 48, ...axis(), x: { type: "band", label: "Year of permit" }, y: { label: "MW permitted, not awarded", grid: true }, marks: [Plot.barY(pool, { x: "y", y: "v", fill: WIND(), rx: 3 }), Plot.ruleY([out.avg_volume_mw ?? 0], { stroke: ACCENT(), strokeDasharray: "4 3" }), Plot.text([0], { x: () => pool[0]?.y, y: () => out.avg_volume_mw ?? 0, text: () => "one round", dy: -8, textAnchor: "start", fill: ACCENT() }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {d.strat && (
        <Exhibit n={N("deals")} chapter={chapterFor("deals")} kicker="Transactions" title={`${d.strat.public_deals.deals.filter((x) => x.scope !== "europe").length} announced German deals since 2023: developers sell, funds and utilities buy`} source="Company, fund, utility and advisor releases as linked; compiled by Wattlas"
          note="A hand-checked selection of announced deals, not a complete list; MW as reported. Full list on the Transactions page."
          sowhat={[
            "Funds and asset managers buy parks under construction or just finished; utilities and municipal utilities buy finished or ready-to-build parks.",
            "Whole developers change hands: TotalEnergies (VSB), Vattenfall (Solizer), KKR (Encavis), CIP (Ørsted's onshore business).",
            "Exit routes for awarded projects are deep: a developer that wins can usually sell before or at commissioning.",
          ]}>
          <DealsByBuyer deals={d.strat.public_deals.deals} />
          <div className="mt-4"><DealsTable deals={d.strat.public_deals.deals} limit={12} /></div>
        </Exhibit>
      )}

      {d.strat && (d.strat.public_deals.price_points?.length ?? 0) > 0 && (
        <Exhibit n={N("prices")} chapter={chapterFor("prices")} kicker="Price ranges" title="Disclosed prices are rare: operating wind at about €1.2–1.7m per MW, battery rights at about €0.15m" source="Deal announcements, Energiekontor results, Enerdatics, Voltpark; model values Wattlas"
          note="€m per MW. Dots: disclosed deal prices and a listed developer's sales revenue per MW sold; grey bars: published ranges; dashed: our model value (estimate, not a market price)."
          sowhat={[
            "Use disclosed prices as orientation: they mix countries, turbine ages and stages.",
            "Ready-to-build rights are worth a fraction of a built park; the premium depends on grid access, permit quality and the award.",
            "Our model values a newly built park above disclosed deals; given its market path, treat it as an upper reference.",
          ]}>
          <PriceRanges points={d.strat.public_deals.price_points ?? []} model={modelRefs(d.prof)} />
        </Exhibit>
      )}

      <section className="report-block mt-10 break-inside-avoid rounded-[20px] border-2 border-ink p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Implications</p>
        <h3 className="mt-1 text-2xl font-extrabold tracking-[-0.02em]">What this means for developers and IPPs</h3>
        <ul className="mt-4 grid gap-3 text-sm leading-relaxed md:grid-cols-2">
          <li><b>Price:</b> plan bids around {ct(r.avg_ct - 0.2)}–{ct(r.avg_ct + 0.2)} ct for an average site; the cap is irrelevant while the pool is this deep.</li>
          <li><b>Returns:</b> the EEG award alone {econR && econR.project_irr.median < wacc ? "does not cover a market WACC" : "is close to a market WACC"}; secure PPAs or merchant upside before bidding.</li>
          <li><b>Capex:</b> {econR ? `close the ~${int(Math.max(0, econR.capex.median - econR.max_capex.median))} €/kW gap through turbine frame deals, BoP and financing.` : "turbine prices and BoP are the main levers."}</li>
          <li><b>Sites:</b> weaker sites stay competitive thanks to the correction factor; large rotors make inland sites bankable.</li>
          <li><b>Competition:</b> citizen and municipal bidders with low cost of capital set the pace in many regions; partnering can help.</li>
          <li><b>Execution:</b> {mw(expiring ?? 0)} of awards lapse within a year; delivery capability is a differentiator.</li>
        </ul>
      </section>

      <section className="report-block mt-6 grid gap-4 break-inside-avoid md:grid-cols-2 print:grid-cols-2">
        <div className="rounded-[20px] bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Watch list</p>
          <h3 className="mt-1 text-xl font-extrabold tracking-[-0.02em]">What to watch before the next round</h3>
          <ul className="mt-3 space-y-2 text-sm leading-snug">
            {out && <li><b>Next bid date:</b> {day(out.next_bid_dates[0])}, then {day(out.next_bid_dates[1])}.</li>}
            <li><b>Price floor:</b> six falling rounds in a row; a pause would signal the pool is thinning.</li>
            {out && <li><b>Pool vs volume:</b> {mw(out.permitted_pool_mw * 1000)} permitted without award vs ~{int(out.avg_volume_mw)} MW per round.</li>}
            {expiring != null && <li><b>Lapses:</b> {mw(expiring)} of awards expire within 12 months; watch for capacity returning to the market.</li>}
            <li><b>Market values:</b> wind capture price vs award ({int(mkt?.last_12m.wind_onshore)} vs {int(awardEur)} €/MWh) drives PPA appetite.</li>
            <li><b>Policy:</b> the move from the sliding premium to contracts for difference would change bid economics.</li>
          </ul>
        </div>
        <div className="brand-hero rounded-[20px] p-5 text-brand-ink">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-lime">Round in one line</p>
          <p className="mt-2 text-xl font-extrabold leading-snug">{mw(kwOf(r))} at {ct(r.avg_ct)} ct, {over ? `${over.toFixed(1)}× oversubscribed` : "fully subscribed"}, {pct(catNow("citizen"))} citizen-owned, {oemNow[0]?.[0]} {oemNow[0] ? pct(oemNow[0][1] / tot) : ""}.</p>
          <p className="mt-4 text-sm text-brand-muted">Track every round, winner and turbine live on Wattlas, free and updated daily. Datasheets (CSV) for this report: mastr-radar.vercel.app/downloads.</p>
          <div className="mt-4 flex items-center gap-2"><LogoMark size={22} /><span className="font-extrabold">Wattlas</span><span className="text-xs text-brand-muted">The atlas of Germany&apos;s energy transition</span></div>
        </div>
      </section>

      {/* ===== Appendix ===== */}
      <section className="mt-12 print:mt-6">
        <div className="break-inside-avoid">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Appendix</p>
        <h2 className="mt-1 text-3xl">Largest awards and method</h2>
        <div className="mt-5 overflow-x-auto rounded-[16px] border border-rule">
          <table className="figures w-full text-[12px]">
            <thead className="border-b border-rule bg-surface text-xs text-ink-muted"><tr><th className="px-3 py-2 text-left">Bidder</th><th className="px-3 py-2 text-left">Group</th><th className="px-3 py-2 text-left">State</th><th className="px-3 py-2 text-left">Turbine</th><th className="px-3 py-2 text-right">MW</th><th className="px-3 py-2 text-right">Quality</th></tr></thead>
            <tbody>
              {[...ra].sort((x, y) => y.kw - x.kw).slice(0, 12).map((x) => (
                <tr key={x.award_no} className="border-b border-rule/60 last:border-0"><td className="px-3 py-1.5">{x.bidder ?? "(private)"}</td><td className="px-3 py-1.5">{x.rank_group || x.group || "–"}</td><td className="px-3 py-1.5">{x.state ?? "–"}</td><td className="px-3 py-1.5">{[x.maker, x.model].filter(Boolean).join(" ") || "–"}</td><td className="px-3 py-1.5 text-right">{(x.kw / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })}</td><td className="px-3 py-1.5 text-right">{x.quality_pct != null ? `${int(x.quality_pct)}%` : "–"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
        <ul className="mt-5 list-disc space-y-1 pl-5 text-[12px] leading-snug text-ink-muted print:columns-2 print:gap-6">
          <li>Sources: Bundesnetzagentur round results, award lists and press releases (Datenlizenz Deutschland – Namensnennung); Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0; DWD wind atlas (CC BY 4.0); SMARD (CC BY 4.0); Deutsche WindGuard 2024 cost study; BKG boundaries (© GeoBasis-DE / BKG). Data processed by Wattlas.</li>
          <li>Yield, site quality and correction factor are model estimates from DWD wind data and a generic power curve, calibrated against declared site quality.</li>
          <li>Economics: pre-tax, nominal; base case counts only the EEG award (× correction factor) for 20 years; full-life case adds years 21–{prof?.assumptions.wind.life_years ?? 30} at today&apos;s market value. Capex from the WindGuard formula with turbine price trend; not company figures.</li>
          <li>Company groups: by name, office address (likely), local rule (likely) and hand-checked sources; names only for companies. Awards sold after the award count for the bidder.</li>
          <li>Recent rounds: turbines may be registered late; makers, sites and economics can change. Live version: mastr-radar.vercel.app/reports/wind-auction · method: /methodology.</li>
        </ul>
      </section>
      {econR && prof && (
        <section id="assumptions" className="mt-12 scroll-mt-20 print:mt-6">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent">Appendix</p>
          <h2 className="mt-1 text-3xl">Assumptions and methods</h2>
          <details open className="mt-4 rounded-[16px] border border-rule p-4 [&_summary]:cursor-pointer">
            <summary className="text-sm font-extrabold">A. Profitability model: every assumption and source</summary>
            <div className="mt-3"><MethodSteps a={prof.assumptions.wind} /></div>
            <div className="mt-3"><MethodBlock a={prof.assumptions.wind} merchant={merch} bench={benchR ?? undefined} example={econR.hurdle_merchant && econR.project_irr_merchant ? { label: day(econRound!.bid_date), hurdle: econR.hurdle_merchant.median, irr: econR.project_irr_merchant.median } : null} /></div>
          </details>
          {merch && (
            <details open className="mt-3 rounded-[16px] border border-rule p-4 text-[12px] leading-snug text-ink-muted [&_summary]:cursor-pointer">
              <summary className="text-sm font-extrabold text-ink">B. The market price path (Ariadne)</summary>
              <p className="mt-2"><b className="text-ink">What it is.</b> Kopernikus-Projekt Ariadne is a German research project funded by the Federal Research Ministry that models routes to climate neutrality in 2045. Its scenarios are computed with PyPSA-DE, an open-source model of the German power and energy system, and published openly (CC BY 4.0). We use the scenario KN2045_Mix (climate neutrality with a technology mix) and its variable &quot;Price|Secondary Energy|Electricity&quot;: the modelled annual average wholesale power price for Germany, in 2020 euros.</p>
              <p className="mt-2"><b className="text-ink">What kind of curve.</b> A scenario of the yearly baseload price, not a forecast and not hourly. It is the price that clears the modelled system in a climate-neutral pathway; it says nothing about future auctions or EEG changes.</p>
              <p className="mt-2"><b className="text-ink">How we use it.</b> {merch.method}</p>
              <p className="mt-2"><b className="text-ink">Sources.</b> {merch.source}. <a className="text-accent underline" href="https://ariadne2.apps.ece.iiasa.ac.at/en" target="_blank" rel="noreferrer">Ariadne scenario explorer</a> · <a className="text-accent underline" href="https://doi.org/10.48485/pik.2025.003" target="_blank" rel="noreferrer">dataset DOI</a></p>
            </details>
          )}
          <details open className="mt-3 rounded-[16px] border border-rule p-4 text-[12px] leading-snug text-ink-muted [&_summary]:cursor-pointer">
            <summary className="text-sm font-extrabold text-ink">C. Terms used in the economics chapter</summary>
            <p className="mt-2"><b className="text-ink">Baseload price:</b> average of all hourly day-ahead prices. <b className="text-ink">Capture price</b> (EEG &quot;Marktwert&quot;): average price weighted by wind output, i.e. what a wind park earns per MWh on the market. <b className="text-ink">Capture rate:</b> capture price ÷ baseload.</p>
            <p className="mt-2"><b className="text-ink">Hurdle:</b> the minimum return investors require. Regulated revenue (the award floor) is discounted at the regulated hurdle, market revenue at the merchant hurdle; the project hurdle is their revenue-weighted blend (section A).</p>
            <p className="mt-2"><b className="text-ink">Break-even market price:</b> we scale the whole future price path up or down until the round&apos;s median project earns exactly its hurdle and report that path&apos;s 2030 wind capture price. If winners bid at their hurdle, it is the market they implicitly need. Below our path means bidders work with a lower price view, higher costs or higher hurdles than we assume; above means they expect more.</p>
          </details>
          {benchR && (
            <details className="mt-3 rounded-[16px] border border-rule p-4 [&_summary]:cursor-pointer">
              <summary className="text-sm font-extrabold">D. Published cost-of-capital figures behind the hurdles</summary>
              <p className="mt-2 text-[12px] text-ink-muted">No source splits German cost of capital into regulated, contracted and merchant. The suggestion combines today&apos;s Bund yield with IRENA&apos;s 2–3 pt premium (regulated), a +1 pt PPA step (our assumption) and Grant Thornton&apos;s 1–3 pt merchant uplift (middle: 2 pts). German figures from 2019–21 are from the zero-interest years.</p>
            </details>
          )}
        </section>
      )}

      <BackPage />
    </article>
  );
}

function awards_groups(awards: Award[], ids: string[]): string[] {
  const set = new Set(ids);
  return awards.filter((x) => set.has(x.round)).map((x) => x.rank_group || x.group || "").filter(Boolean);
}
