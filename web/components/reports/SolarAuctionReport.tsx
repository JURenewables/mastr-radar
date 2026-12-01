"use client";

// Solar auction intelligence report: ground-mounted solar (first segment) and
// innovation rounds. Same structure as the wind report: cover, contents,
// executive summary, numbered exhibits with a "So what", implications,
// appendix and the Wattlas back page. Topic reports pick chapters.
// Reads auctions/solar.json, solar_awards.json, market_risk.json, runup.json,
// strategy.json, costs/profitability.json, outlook/outlook.json, monitor/stats.json.
import * as Plot from "@observablehq/plot";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { IrrTornado } from "@/components/costs/IrrTornado";
import { PlotFigure } from "@/components/explorer/PlotFigure";
import { CATEGORY_COLOR, CATEGORY_ORDER } from "@/components/monitor/Auctions";
import { Loading } from "@/components/monitor/ui";
import { DealsTable, PriceRanges, modelRefs, type StrategyFile } from "@/components/players/Transactions";
import { ACCENT, Appendix, BackPage, Exhibit, ExecSummary, GREY, Implications, MiniTable, ReportContents, ReportCover, axis, ct, day, int, mon, mw, numbering, pct, sign, sumBy, type ChapterDef, type EditionInfo } from "@/components/reports/kit";
import type { Merchant } from "@/lib/irrModel";
import type { AuctionCategory, SolarAuctions, SolarRound, TechRisk } from "@/lib/monitor";
import { theme, THEMES, type ThemeId } from "@/lib/reportThemes";

interface Award {
  programme: string; round: string; bid_date: string; award_no: string; bidder: string | null; group: string | null; rank_group: string;
  category: AuctionCategory; kw: number; state: string | null; district: string | null; kw_operating: number; months_to_operation: number | null;
  co_located: boolean | null; tracker_share: number | null; specific_yield_kwh_kwp: number | null;
}
type Q = { p25: number; median: number; p75: number; n: number };
interface ProfRound { round: string; bid_date: string; projects: number; project_irr: Q; project_irr_merchant?: Q | null; hurdle_merchant?: Q | null; project_irr_post_tax?: Q | null; capex: Q; max_capex: Q; ct: Q; yield: Q; npv_merchant?: Q | null }
interface Prof {
  merchant?: Merchant | null;
  assumptions: { solar: Record<string, unknown> & { hurdles?: { regulated: number; contracted: number; merchant: number }; life_years?: number } };
  market: { annual?: Record<string, { baseload: number; solar: number; wind_onshore: number }>; last_12m: { baseload: number; solar: number } };
  solar: { by_round: ProfRound[]; sensitivity?: { representative: Record<string, number> }; implied_price?: { round: string; bid_date: string; eur_mwh_2030?: number }[] };
}
interface RunupSolar { rounds: { id: string; bid_date: string; awards: number; unit: { n: number; median_days: number; share_before_bid?: number | null } | null }[]; weekly_ground_mounted?: { weeks: string[]; units: number[]; mw: number[] } }
interface OutlookSolar { next_bid_dates: string[]; recent_rounds: { bid_date: string; avg_ct: number; ceiling_ct: number; volume_mw: number }[] }

const SUN = "#f59e0b";
const SUN_DARK = "#b45309";
const INN = "#8b5cf6";
const CAT_LABEL: Record<AuctionCategory, string> = { developer: "Developers & IPPs", utility: "Utilities", municipal: "Stadtwerke", citizen: "Citizen & local", unattributed: "Not attributed" };
const BUCKETS = ["Not attributed", "Citizen & local (all)", "Other Stadtwerke"];
const VOLT: Record<string, string> = { "Höchstspannung": "Extra-high voltage", "Umspannebene Höchstspannung/Hochspannung": "Substation EHV/HV", Hochspannung: "High voltage", "Umspannebene Hochspannung/Mittelspannung": "Substation HV/MV", Mittelspannung: "Medium voltage", "Umspannebene Mittelspannung/Niederspannung": "Substation MV/LV", "Niederspannung (= Hausanschluss/Haushaltsstrom)": "Low voltage" };
const SRC = "Bundesnetzagentur (solar and innovation round results, award lists), Marktstammdatenregister; analysis Wattlas";

const CHAPTERS: ChapterDef[] = [
  { n: 1, title: "Market context, prices and competition", lead: "How far the 2030 target is, what solar costs, how many want it, and what a battery adds.", keys: ["target", "trend", "competition", "innovation"] },
  { n: 2, title: "Sites, yield and design", lead: "Where the parks go, how sunny they are, how they are built and where they connect.", keys: ["geo", "yield", "design", "batteries", "gridlevel"] },
  { n: 3, title: "Project economics", lead: "What a typical awarded park earns. Model estimates, not company figures.", keys: ["irr", "capex", "capture", "sens", "implied"] },
  { n: 4, title: "Winners, strategies and deals", lead: "Who wins, how the owner mix moves, who builds portfolios, and who buys solar parks.", keys: ["winners", "mix", "momentum", "portfolios", "crosstech", "deals"] },
  { n: 5, title: "Build-out and outlook", lead: "How fast awards get built, what stays unbuilt, who is exposed, and what comes next.", keys: ["speed", "regwave", "buildout", "exposure", "outlook"] },
];
const KICK: Record<string, string> = { target: "2030 target gap", trend: "Price trend", competition: "Competition", innovation: "Innovation rounds", geo: "Geography", yield: "Solar yield", design: "Design: batteries and trackers", batteries: "Where batteries go", gridlevel: "Grid level", irr: "Project returns", capex: "Capex vs break-even capex", capture: "Capture rate", sens: "Sensitivities", implied: "What bidders price in", winners: "Winners", mix: "Owner mix", momentum: "Momentum", portfolios: "Portfolios", crosstech: "Wind players in solar", deals: "Solar deals", speed: "Time to registration", regwave: "Registration waves", buildout: "Built and unbuilt", exposure: "Exposure", outlook: "Outlook" };

export function SolarAuctionReport({ version, base = "/data", themeId = "full", edition }: { version: string; base?: string; themeId?: ThemeId; edition?: EditionInfo }) {
  const th = theme(themeId, "solar") ?? THEMES[0];
  const params = useSearchParams();
  const [d, setD] = useState<{ so: SolarAuctions; awards: Award[]; prof: Prof | null; risk: TechRisk | null; runup: RunupSolar | null; out: OutlookSolar | null; strat: StrategyFile | null; stats: { installed_mw: Record<string, number>; targets_2030_mw: Record<string, number>; solar_by_type?: { years: number[]; mw: Record<string, number[]> } } | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const j = (p: string) => fetch(`${base}/${p}?v=${version}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all([j("auctions/solar.json"), j("auctions/solar_awards.json"), j("costs/profitability.json"), j("auctions/market_risk.json"), j("auctions/runup.json"), j("outlook/outlook.json"), j("auctions/strategy.json"), j("monitor/stats.json")]).then(([so, aw, prof, risk, runup, out, strat, stats]) => {
      if (!so || !aw) return setFailed(true);
      setD({ so, awards: aw.awards, prof, risk: risk?.solar ?? null, runup: runup?.solar ?? null, out: out?.auction_outlook?.solar ?? null, strat, stats });
    });
  }, [version, base]);

  const m = useMemo(() => {
    if (!d) return null;
    const sol = d.so.rounds.filter((r) => r.programme === "solar" && r.avg_ct != null);
    const inn = d.so.rounds.filter((r) => r.programme === "innovation" && r.avg_ct != null);
    const want = params.get("round");
    const i = want && sol.some((r) => r.id === want) ? sol.findIndex((r) => r.id === want) : sol.length - 1;
    const r = sol[i];
    const prev = i > 0 ? sol[i - 1] : null;
    const ra = d.awards.filter((x) => x.round === r.id);
    return { sol, inn, i, r, prev, ra };
  }, [d, params]);

  if (failed) return <p className="py-10 text-ink-muted">Solar auction data is not available.</p>;
  if (!d || !m) return <Loading height={700} />;
  const { so, prof, risk, runup, out, strat, stats } = d;
  const { sol, inn, r, prev, ra } = m;
  const label = day(r.bid_date);
  const kwOf = (x: SolarRound) => x.awarded_kw ?? x.list_kw;
  const tot = ra.reduce((s, x) => s + x.kw, 0) || kwOf(r) || 1;
  const asYear = Number(version.slice(0, 4)) || new Date().getFullYear();

  // ----- chapter 1 -----
  const installed = stats?.installed_mw.solar ?? null;
  const target = stats?.targets_2030_mw.solar ?? null;
  const yearsLeft = 2030 - asYear;
  const needPerYear = installed != null && target != null && yearsLeft > 0 ? (target - installed) / yearsLeft : null;
  const sbt = stats?.solar_by_type;
  const typeRows = sbt ? sbt.years.map((y, k) => ({ y, k })).filter((x) => x.y >= 2017).flatMap(({ y, k }) => [{ y: String(y), t: "Ground-mounted", v: sbt.mw.ground_mounted[k] / 1000 }, { y: String(y), t: "Rooftop", v: sbt.mw.rooftop[k] / 1000 }, { y: String(y), t: "Balcony and other", v: (sbt.mw.balcony[k] + sbt.mw.other[k]) / 1000 }]) : [];
  const lastFull = sbt ? sbt.years.indexOf(asYear - 1) : -1;
  const addedLast = sbt && lastFull >= 0 ? (sbt.mw.ground_mounted[lastFull] + sbt.mw.rooftop[lastFull] + sbt.mw.balcony[lastFull] + sbt.mw.other[lastFull]) : null;
  const aw12 = sol.filter((x) => x.bid_date > `${asYear - 1}${version.slice(4, 10)}`).reduce((s, x) => s + kwOf(x), 0);
  const peak = sol.reduce((a, b) => ((b.avg_ct ?? 0) > (a.avg_ct ?? 0) ? b : a), sol[0]);
  const yearAgo = sol[Math.max(0, m.i - 3)];
  const dAvg = prev?.avg_ct != null && r.avg_ct != null ? r.avg_ct - prev.avg_ct : null;
  const priceRows = [
    ...sol.flatMap((x) => [{ d: new Date(`${x.bid_date}T00:00:00`), k: "Solar (average)", v: x.avg_ct }, ...(x.ceiling_ct ? [{ d: new Date(`${x.bid_date}T00:00:00`), k: "Price cap", v: x.ceiling_ct }] : [])]),
    ...inn.map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), k: "Innovation (average)", v: x.avg_ct })),
  ];
  const market = (risk?.market ?? []).filter((x) => x.tech === "solar");
  const mNow = market.find((x) => x.bid_date === r.bid_date) ?? market.at(-1) ?? null;
  const over = mNow ? mNow.submitted_mw / mNow.tender_mw : null;
  const compRows = market.slice().sort((a, b) => a.bid_date.localeCompare(b.bid_date)).flatMap((x) => [{ d: day(x.bid_date), k: "Volume", v: x.tender_mw }, { d: day(x.bid_date), k: "Bids", v: x.submitted_mw }]);
  const innLast = inn.at(-1) ?? null;
  const solSameYear = innLast ? sol.filter((x) => x.bid_date.slice(0, 4) === innLast.bid_date.slice(0, 4)) : [];
  const solYearAvg = solSameYear.length ? solSameYear.reduce((s, x) => s + (x.avg_ct ?? 0), 0) / solSameYear.length : r.avg_ct ?? 0;
  const innPremium = innLast?.avg_ct != null ? innLast.avg_ct - solYearAvg : null;

  // ----- chapter 2 -----
  const years = so.race.years;
  const yLast = years.length - 1;
  const stateRows = Object.entries(so.kw_by_state_year).map(([s, v]) => ({ s, now: v[yLast] ?? 0, before: v.slice(0, yLast).reduce((a, b) => a + b, 0) / Math.max(1, yLast) })).sort((a, b) => b.now - a.now);
  const stateTot = stateRows.reduce((s, x) => s + x.now, 0) || 1;
  const byState = sumBy(ra, (x) => x.state ?? "Unknown", (x) => x.kw);
  const bavShare = (y: number) => (so.kw_by_state_year.Bayern?.[y] ?? 0) / (Object.values(so.kw_by_state_year).reduce((s, v) => s + (v[y] ?? 0), 0) || 1);
  const lvl = sol.filter((x) => x.award_level);
  const ys = lvl.filter((x) => x.specific_yield_avg);
  const yieldRows = ys.map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: x.specific_yield_avg!, cur: x.id === r.id }));
  const designRows = lvl.filter((x) => x.co_located_known_kw > 300_000).flatMap((x) => [{ d: new Date(`${x.bid_date}T00:00:00`), k: "Battery on site", v: x.co_located_share ?? 0 }, { d: new Date(`${x.bid_date}T00:00:00`), k: "Trackers", v: x.tracker_share ?? 0 }]);
  const coNow = lvl.filter((x) => x.co_located_known_kw > 300_000).at(-1);
  const coFirst = lvl.filter((x) => x.co_located_known_kw > 300_000)[0];
  // ----- where batteries go: regular solar awards with a known storage flag -----
  const known = d.awards.filter((x) => x.programme === "solar" && x.co_located != null);
  const share = (xs: Award[]) => { const kw = xs.reduce((t, x) => t + x.kw, 0); return kw ? xs.filter((x) => x.co_located).reduce((t, x) => t + x.kw, 0) / kw : 0; };
  const batByState = new Map<string, Award[]>();
  for (const x of known) if (x.state) batByState.set(x.state, [...(batByState.get(x.state) ?? []), x]);
  const batState = [...batByState].filter(([, xs]) => xs.length >= 30).map(([st, xs]) => ({ st, v: share(xs), n: xs.length })).sort((a, b) => b.v - a.v);
  const bands: [string, number, number][] = [["below 1,000", 0, 1000], ["1,000–1,100", 1000, 1100], ["1,100 and above", 1100, 9999]];
  const batBand = bands.map(([k, lo, hi]) => { const xs = known.filter((x) => x.specific_yield_kwh_kwp != null && x.specific_yield_kwh_kwp >= lo && x.specific_yield_kwh_kwp < hi); return { k, v: share(xs), n: xs.length }; }).filter((x) => x.n >= 30);
  const batAll = share(known);
  const voltEntries = Object.entries(so.grid_voltage_kw).map(([k, v]) => ({ k: VOLT[k] ?? k, v: v / 1000 }));
  const voltOrder = Object.values(VOLT);
  const voltTot = voltEntries.reduce((s, x) => s + x.v, 0) || 1;
  const mvShare = voltEntries.filter((x) => x.k.startsWith("Medium") || x.k === "Substation HV/MV").reduce((s, x) => s + x.v, 0) / voltTot;

  // ----- chapter 3 -----
  const pr = prof?.solar.by_round ?? [];
  const econR = pr.find((x) => x.round === r.id) ?? pr.at(-1) ?? null;
  const hr = prof?.assumptions.solar.hurdles ?? { regulated: 0.053, contracted: 0.063, merchant: 0.078 };
  const irrRows = pr.flatMap((x) => [
    { d: new Date(`${x.bid_date}T00:00:00`), k: "EEG, then merchant", v: x.project_irr_merchant?.median ?? NaN },
    { d: new Date(`${x.bid_date}T00:00:00`), k: "Hurdle (blended)", v: x.hurdle_merchant?.median ?? NaN },
    { d: new Date(`${x.bid_date}T00:00:00`), k: "EEG award only (20 years)", v: x.project_irr.median },
  ]).filter((x) => Number.isFinite(x.v));
  const above = econR?.project_irr_merchant && econR.hurdle_merchant ? econR.project_irr_merchant.median - econR.hurdle_merchant.median : null;
  const capexRows = pr.flatMap((x) => [
    { d: new Date(`${x.bid_date}T00:00:00`), k: "Estimated capex", v: x.capex.median },
    { d: new Date(`${x.bid_date}T00:00:00`), k: "Break-even: EEG, then merchant", v: x.npv_merchant ? x.capex.median + x.npv_merchant.median : NaN },
    { d: new Date(`${x.bid_date}T00:00:00`), k: "Break-even: EEG award only", v: x.max_capex.median },
  ]);
  const beMerchant = econR?.npv_merchant ? econR.capex.median + econR.npv_merchant.median : null;
  const annual = prof?.market.annual ?? {};
  const capRows = Object.entries(annual).map(([y, v]) => ({ y, rate: v.solar / v.baseload, solar: v.solar, base: v.baseload }));
  const capLast = capRows.at(-1);
  const capFirst = capRows[0];
  const awardEur = (r.avg_ct ?? 0) * 10;
  const merch = prof?.merchant ?? null;
  const rep = prof?.solar.sensitivity?.representative ?? null;
  const implied = (prof?.solar.implied_price ?? []).filter((x) => x.eur_mwh_2030 != null);
  const impLast = implied.at(-1);

  // ----- chapter 4 -----
  const byGroup = sumBy(ra, (x) => x.rank_group || x.group || "Not attributed", (x) => x.kw);
  const named = byGroup.filter(([g]) => !BUCKETS.includes(g));
  const winBars = named.slice(0, 12).map(([g, kw]) => ({ g, mw: kw / 1000, cat: ra.find((x) => (x.rank_group || x.group) === g)?.category ?? "developer" }));
  const catNow = (c: AuctionCategory) => (r.kw_by_category?.[c] ?? 0) / (CATEGORY_ORDER.reduce((s, k) => s + (r.kw_by_category?.[k] ?? 0), 0) || 1);
  const mixRows = years.flatMap((y, k) => CATEGORY_ORDER.map((c) => ({ y, c: CAT_LABEL[c], v: (so.kw_by_category_year[c]?.[k] ?? 0) / 1e6 })));
  const unattrNow = (so.kw_by_category_year.unattributed?.[yLast] ?? 0) / (CATEGORY_ORDER.reduce((s, c) => s + (so.kw_by_category_year[c]?.[yLast] ?? 0), 0) || 1);
  const dyn = (so.dynamics?.groups ?? []).filter((g) => !BUCKETS.includes(g.group)).slice(0, 14);
  const dumb = dyn.flatMap((g) => [{ g: g.group, k: so.dynamics!.early.join("–"), v: g.share_early }, { g: g.group, k: so.dynamics!.late.join("–"), v: g.share_late }]);
  const risers = [...dyn].sort((a, b) => b.momentum_pp - a.momentum_pp).slice(0, 3);
  const pf = so.portfolios;
  const pfRows = pf.by_round.map((x) => ({ d: mon(x.bid_date), v: x.share_in_portfolios }));
  const pfAvg = pf.by_round.reduce((s, x) => s + x.share_in_portfolios, 0) / (pf.by_round.length || 1);
  const cross = so.cross_tech.filter((x) => x.wind_kw_since_2023 > 0 && x.solar_kw_since_2023 > 0).sort((a, b) => b.solar_kw_since_2023 - a.solar_kw_since_2023).slice(0, 10);
  const crossRows = cross.flatMap((x) => [{ g: x.group, k: "Solar", v: x.solar_kw_since_2023 / 1000 }, { g: x.group, k: "Wind", v: x.wind_kw_since_2023 / 1000 }]);
  const deals = (strat?.public_deals.deals ?? []).filter((x) => x.technology === "solar" || x.technology === "mixed");
  const solarPts = (strat?.public_deals.price_points ?? []).filter((x) => x.technology === "solar");

  // ----- chapter 5 -----
  const run = (runup?.rounds ?? []).filter((x) => x.unit && x.unit.n >= 10).map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: x.unit!.median_days / 30.4, n: x.unit!.n }));
  const wk = runup?.weekly_ground_mounted;
  const solWeeks = wk ? wk.weeks.map((w, k) => ({ d: new Date(`${w}T00:00:00`), mw: wk.mw[k] })).filter((x) => x.d >= new Date("2023-01-01T00:00:00")) : [];
  const solBids = (runup?.rounds ?? []).filter((x) => x.bid_date >= "2023-01-01").map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`) }));
  const solBefore = (runup?.rounds ?? []).filter((x) => x.unit && x.unit.n >= 10 && x.unit.share_before_bid != null).map((x) => ({ d: new Date(`${x.bid_date}T00:00:00`), v: x.unit!.share_before_bid! }));
  const solPeak = solWeeks.length ? solWeeks.reduce((m0, x) => (x.mw > m0.mw ? x : m0), solWeeks[0]) : null;
  const runMed = run.length ? run.slice(-4).reduce((s, x) => s + x.v, 0) / Math.min(4, run.length) : null;
  const rr = (risk?.rounds ?? []).filter((x) => x.programme === "solar");
  const buildRows = rr.flatMap((x) => [{ d: day(x.bid_date), k: "Operating", v: x.operating_kw / 1000 }, { d: day(x.bid_date), k: "Not yet operating", v: x.unbuilt_kw / 1000 }]);
  const oldRounds = rr.filter((x) => x.bid_date < `${asYear - 2}${version.slice(4, 10)}`);
  const builtOld = oldRounds.reduce((s, x) => s + x.operating_kw, 0) / (oldRounds.reduce((s, x) => s + x.awarded_kw, 0) || 1);
  const exp = (risk?.exposure ?? []).slice(0, 8);
  const vols = (out?.recent_rounds ?? []).filter((x) => x.volume_mw > 0);

  const has: Record<string, boolean> = {
    target: needPerYear != null && typeRows.length > 0, competition: compRows.length > 0, innovation: inn.length > 0,
    yield: yieldRows.length > 2, design: designRows.length > 2, batteries: batState.length > 3, gridlevel: voltEntries.length > 0,
    irr: !!econR && irrRows.length > 0, capex: !!econR, capture: capRows.length > 2, sens: !!(rep && prof), implied: implied.length > 1,
    winners: winBars.length > 0, momentum: dumb.length > 0, portfolios: pfRows.length > 0, crosstech: cross.length > 0, deals: deals.length > 0,
    speed: run.length > 2, regwave: solWeeks.length > 20, buildout: buildRows.length > 0, exposure: exp.length > 0, outlook: !!out,
  };
  const { shown, chaps, dn, N, chapterFor } = numbering(CHAPTERS, has, th.chapters);

  const exec = [
    ...(needPerYear != null && target != null ? [{ h: `2030 target needs ~${(needPerYear / 1000).toFixed(0)} GW of solar a year`, t: `${int((target - (installed ?? 0)) / 1000)} GW left to ${int(target / 1000)} GW${addedLast ? `; ${asYear - 1} added ${(addedLast / 1000).toFixed(1)} GW` : ""}. Ground-mounted auctions award about ${(aw12 / 1e6).toFixed(1)} GW a year.`, ex: N("target") }] : []),
    { h: `Award at ${ct(r.avg_ct)} ct/kWh`, t: `${dAvg != null ? `${sign(dAvg)} ct vs the previous round; ` : ""}${ct((peak.avg_ct ?? 0) - (r.avg_ct ?? 0))} ct below the ${peak.bid_date.slice(0, 4)} peak; cap ${ct(r.ceiling_ct)} ct.`, ex: N("trend") },
    ...(over ? [{ h: `${over.toFixed(1)}× oversubscribed`, t: mNow ? `${int(mNow.submitted_mw)} MW bid for ${int(mNow.tender_mw)} MW${mNow.bids ? ` (${mNow.bids} bids)` : ""}.` : "", ex: N("competition") }] : []),
    ...(innPremium != null && innLast ? [{ h: `Battery premium ${sign(innPremium)} ct in innovation rounds`, t: `Innovation rounds (solar + storage) award ${ct(innLast.avg_ct)} ct vs ${ct(solYearAvg)} ct for plain solar in ${innLast.bid_date.slice(0, 4)}.`, ex: N("innovation") }] : []),
    ...(econR?.project_irr_merchant ? [{ h: `Median project IRR ${pct(econR.project_irr_merchant.median, 1)} vs ${pct(econR.hurdle_merchant?.median, 1)} hurdle`, t: `EEG for 20 years, then merchant to year ${prof?.assumptions.solar.life_years ?? 40}; on the award alone ${pct(econR.project_irr.median, 1)}. Capex ~${int(econR.capex.median)} €/kW vs ${int(econR.max_capex.median)} €/kW break-even on the award alone.`, ex: N("irr") }] : []),
    ...(capLast ? [{ h: `Solar capture rate down to ${pct(capLast.rate)}`, t: `Solar earned ${int(capLast.solar)} €/MWh vs ${int(capLast.base)} baseload in ${capLast.y} (${pct(capFirst?.rate)} in ${capFirst?.y}): batteries and the EEG floor carry the case.`, ex: N("capture") }] : []),
    { h: named[0] ? `${named[0][0]} leads the round` : "Winners", t: `Developers & IPPs ${pct(catNow("developer"))}, utilities ${pct(catNow("utility"))}, Stadtwerke ${pct(catNow("municipal"))}, citizen ${pct(catNow("citizen"))}; ${pct(catNow("unattributed"))} not attributed.`, ex: N("winners") },
    ...(cross.length ? [{ h: `Wind developers move into solar`, t: `${cross.slice(0, 3).map((x) => x.group).join(", ")} win both; ${pct(pfAvg)} of solar capacity is bid as portfolios of several parks.`, ex: N("crosstech") || N("portfolios") }] : []),
    ...(run.length ? [{ h: `Parks registered ~${runMed?.toFixed(0)} months after the bid`, t: `${pct(builtOld)} of capacity from rounds over two years old is operating; ${exp[0] ? `${exp[0].company} (${exp[0].kind}) holds ${mw(exp[0].unbuilt_kw)} unbuilt.` : ""}`, ex: N("speed") || N("buildout") }] : []),
    ...(out ? [{ h: `Next bid date ${day(out.next_bid_dates[0])}`, t: `Recent rounds offered ~${int(vols.reduce((s, x) => s + x.volume_mw, 0) / (vols.length || 1))} MW each; caps fell to ${ct(vols.at(-1)?.ceiling_ct)} ct.`, ex: N("outlook") }] : []),
  ].filter((e) => e.ex > 0);

  return (
    <article className="report mx-auto max-w-5xl">
      <ReportCover kicker="Solar · Germany" title={th.coverTitle} headline={`Round of ${label}`} scene={`solar:${th.id}`} edition={edition}
        text={`${th.text.replace(/\.$/, "")}, in the context of all ${sol.length} ground-mounted rounds since ${sol[0].bid_date.slice(0, 4)} and ${inn.length} innovation rounds. ${shown.size} exhibits, each with a finding and what it means.`}
        stats={[["Awarded", mw(kwOf(r))], ["Average award", `${ct(r.avg_ct)} ct`], ["Bid vs volume", over ? `${over.toFixed(1)}×` : "–"]]}
        footer={`Bundesnetzagentur round results and award lists · Data as of ${day(version.length >= 10 ? version : so.rounds.at(-1)!.bid_date)}`}>
        <select aria-label="Round" value={r.id} onChange={(e) => { const u = new URL(window.location.href); u.searchParams.set("round", e.target.value); window.location.href = u.toString(); }} className="rounded-full bg-white/10 px-3 py-2 text-sm">
          {[...sol].reverse().map((x) => <option key={x.id} value={x.id} className="text-ink">{day(x.bid_date)}</option>)}
        </select>
      </ReportCover>

      <ReportContents chaps={chaps} dn={dn} N={N} shown={shown} kick={KICK} execCount={exec.length}
        howTo={["Context: this round is highlighted against earlier rounds.", "Estimates (yield, returns) come from the Wattlas model and are marked as such."]}
        about={<p>Bundesnetzagentur round results and award lists for ground-mounted solar and innovation rounds, linked to parks in the Marktstammdatenregister ({pct(r.linked_share)} of this round linked so far). Radiation from DWD, prices from SMARD, costs from IRENA and DEA. Rebuilt every night by Wattlas.</p>} />

      <ExecSummary title={`${exec.length} things to know about the ${label} solar round`} items={exec} asideTitle="Round in numbers"
        aside={[
          ["Awarded", mw(kwOf(r)), `${int(r.list_awards)} awards`],
          ["Average award", `${ct(r.avg_ct)} ct`, dAvg != null ? `${sign(dAvg)} ct vs prev.` : ""],
          ["Range", `${ct(r.min_ct)}–${ct(r.max_ct)}`, `cap ${ct(r.ceiling_ct)} ct`],
          ["Oversubscription", over ? `${over.toFixed(2)}×` : "–", mNow ? `${int(mNow.submitted_mw)} MW bid` : ""],
          ["Specific yield", r.specific_yield_avg ? `${int(r.specific_yield_avg)}` : "–", "kWh/kWp (est.)"],
          ["Battery on site", pct(r.co_located_share), "of linked parks"],
          ["Median project IRR", econR?.project_irr_merchant ? pct(econR.project_irr_merchant.median, 1) : "–", "EEG, then merchant"],
          ["Largest award", mw(r.max_award_kw), "cap per bid"],
        ]} />

      {needPerYear != null && target != null && (
        <Exhibit n={N("target")} chapter={chapterFor("target")} kicker={KICK.target} source="Marktstammdatenregister, EEG 2023 §4; analysis Wattlas"
          title={`Reaching ${int(target / 1000)} GW of solar by 2030 needs about ${(needPerYear / 1000).toFixed(0)} GW a year; ground-mounted parks deliver a growing share`}
          note="GW of solar commissioned per year by type (Marktstammdatenregister); the current year is incomplete because of late registrations."
          sowhat={[
            `Auctions award about ${(aw12 / 1e6).toFixed(1)} GW of ground-mounted solar a year; rooftops and parks outside the EEG must deliver the rest.`,
            "Rooftop additions are falling from their 2023 peak, so ground-mounted volumes and their auction prices matter more for the target.",
            "High tender volumes keep the market liquid for developers with permitted sites.",
          ]}>
          <PlotFigure height={0} deps={[typeRows]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 40, ...axis(), x: { type: "band", label: null }, y: { label: "GW added", grid: true }, color: { domain: ["Ground-mounted", "Rooftop", "Balcony and other"], range: [SUN_DARK, SUN, "#fcd34d"], legend: true }, marks: [Plot.barY(typeRows, { x: "y", y: "v", fill: "t" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      <Exhibit n={N("trend")} chapter={chapterFor("trend")} kicker={KICK.trend} source={SRC}
        title={`Solar awards average ${ct(r.avg_ct)} ct/kWh in the ${label} round, ${ct((peak.avg_ct ?? 0) - (r.avg_ct ?? 0))} ct below the ${peak.bid_date.slice(0, 4)} peak`}
        note="Average award value per round, ct/kWh; price cap where published; innovation rounds pay a fixed market premium on top of a battery requirement."
        sowhat={[
          yearAgo && yearAgo.id !== r.id && yearAgo.avg_ct != null && r.avg_ct != null ? `${sign(r.avg_ct - yearAgo.avg_ct)} ct in a year; prices have settled around 4.7–5.0 ct since 2024.` : "Prices have settled since 2024.",
          "Caps were cut for 2026; with bids far below, the cap no longer binds for good sites.",
          "At under 5 ct, the award is a floor; the market value above it is the real revenue question.",
        ]}>
        <PlotFigure height={0} deps={[priceRows]} render={(width) => Plot.plot({ width, height: 240, marginLeft: 40, ...axis(), x: { label: null, type: "utc" }, y: { label: "ct/kWh", grid: true, zero: false }, color: { domain: ["Solar (average)", "Innovation (average)", "Price cap"], range: [SUN, INN, GREY], legend: true }, marks: [Plot.line(priceRows.filter((x) => x.k !== "Price cap"), { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" }), Plot.line(priceRows.filter((x) => x.k === "Price cap"), { x: "d", y: "v", stroke: GREY, strokeDasharray: "4 3" }), Plot.dot([{ d: new Date(`${r.bid_date}T00:00:00`), v: r.avg_ct }], { x: "d", y: "v", r: 6, fill: ACCENT(), stroke: "white" })] })} />
      </Exhibit>

      {compRows.length > 0 && (
        <Exhibit n={N("competition")} chapter={chapterFor("competition")} kicker={KICK.competition} source="Bundesnetzagentur press releases, IWR; compiled by Wattlas"
          title={over && mNow ? `Competition stays high: ${int(mNow.submitted_mw)} MW bid for ${int(mNow.tender_mw)} MW, ${over.toFixed(1)}× oversubscribed` : "Bids against volume"}
          note="MW of tender volume and bids submitted, where published."
          sowhat={[
            "Every round is oversubscribed: a permitted site alone does not win, price does.",
            "Lower oversubscription in the latest round would be the first sign of a thinning pipeline; watch the next rounds.",
          ]}>
          <PlotFigure height={0} deps={[compRows]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 48, ...axis(), x: { type: "band", label: null, domain: ["Volume", "Bids"], axis: null }, fx: { label: null, domain: [...new Set(compRows.map((x) => x.d))] }, y: { label: "MW", grid: true }, color: { domain: ["Volume", "Bids"], range: [GREY, SUN], legend: true }, marks: [Plot.barY(compRows, { x: "k", fx: "d", y: "v", fill: "k", rx: 3 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {inn.length > 0 && innLast && (
        <Exhibit n={N("innovation")} chapter={chapterFor("innovation")} kicker={KICK.innovation} source={SRC}
          title={innPremium != null ? `Innovation rounds, which require a battery, award ${ct(innLast.avg_ct)} ct: ${sign(innPremium)} ct over plain solar in ${innLast.bid_date.slice(0, 4)}` : "Innovation rounds"}
          note="Average award per innovation round (solar plus storage in most bids), ct/kWh, with awarded MW."
          sowhat={[
            "The premium pays for the battery and for not being paid in negative-price hours; it is small against battery capex.",
            "Batteries earn mostly outside the EEG (arbitrage, balancing); the innovation award is the base, not the business case.",
            "Innovation volumes are small next to plain solar: a niche for developers with good grid nodes.",
          ]}>
          <MiniTable head={["Round", "Avg ct/kWh", "Range", "Awarded"]} right={[1, 3]} rows={inn.slice(-6).reverse().map((x) => [day(x.bid_date), ct(x.avg_ct), `${ct(x.min_ct)}–${ct(x.max_ct)}`, mw(kwOf(x))])} />
        </Exhibit>
      )}

      <Exhibit n={N("geo")} chapter={chapterFor("geo")} kicker={KICK.geo} source={SRC}
        title={`${stateRows[0]?.s} wins ${pct((stateRows[0]?.now ?? 0) / stateTot)} of solar awards in ${years[yLast]}; Bavaria's share fell from ${pct(bavShare(0))} in ${years[0]} to ${pct(bavShare(yLast))}`}
        note={`MW awarded by state in ${years[yLast]} (bars) and the yearly average of ${years[0]}–${years[yLast - 1]} (ticks). This round: ${byState.slice(0, 3).map(([s, v]) => `${s} ${pct(v / tot)}`).join(", ")}.`}
        sowhat={[
          "Solar spreads north and east: cheaper land and the agricultural 'disadvantaged areas' opening widen the site pool.",
          "Southern sites yield more per kWp, but land, grid and competition from rooftops push developers elsewhere.",
          "Where wind and solar share a region, a shared grid connection and hybrid parks become possible.",
        ]}>
        <PlotFigure height={0} deps={[stateRows]} render={(width) => Plot.plot({ width, height: 60 + stateRows.length * 20, marginLeft: 150, ...axis(), x: { label: "MW", grid: true }, y: { label: null, domain: stateRows.map((x) => x.s) }, marks: [Plot.barX(stateRows, { y: "s", x: (x: { now: number }) => x.now / 1000, fill: SUN, rx: 3 }), Plot.tickX(stateRows, { y: "s", x: (x: { before: number }) => x.before / 1000, stroke: "currentColor", strokeWidth: 2 }), Plot.ruleX([0])] })} />
      </Exhibit>

      {yieldRows.length > 2 && (
        <Exhibit n={N("yield")} chapter={chapterFor("yield")} kicker={KICK.yield} source="Bundesnetzagentur award lists, Marktstammdatenregister, DWD radiation; Wattlas model"
          title={`Awarded parks yield an estimated ${int(r.specific_yield_avg)} kWh/kWp in the ${label} round${prev?.specific_yield_avg ? `, ${sign((r.specific_yield_avg ?? 0) - prev.specific_yield_avg, 0)} vs the previous round` : ""}`}
          note="Average estimated specific yield of linked parks per round (DWD radiation × performance ratio × design factor)."
          sowhat={[
            "Yield moves with the share of southern sites and east–west designs: lower yield per kWp, but more energy in morning and evening hours.",
            "Every 100 kWh/kWp changes the break-even award by roughly 0.4–0.5 ct/kWh.",
          ]}>
          <PlotFigure height={0} deps={[yieldRows]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "kWh/kWp", grid: true, zero: false }, marks: [Plot.line(yieldRows, { x: "d", y: "v", stroke: SUN, strokeWidth: 2.5 }), Plot.dot(yieldRows, { x: "d", y: "v", r: (x: { cur: boolean }) => (x.cur ? 6 : 3.5), fill: (x: { cur: boolean }) => (x.cur ? ACCENT() : SUN) })] })} />
        </Exhibit>
      )}

      {designRows.length > 2 && (
        <Exhibit n={N("design")} chapter={chapterFor("design")} kicker={KICK.design} source="Marktstammdatenregister (storage at the same location, tracker flag); analysis Wattlas"
          title={coNow && coFirst ? `Batteries go on site: ${pct(coNow.co_located_share)} of linked parks from the ${day(coNow.bid_date)} round have storage, up from ${pct(coFirst.co_located_share)}` : "Batteries and trackers"}
          note="Share of linked awarded capacity with a battery at the same location, and with single-axis trackers, per round. Recent rounds are only partly built."
          sowhat={[
            "Co-located batteries shift midday output into the evening and avoid unpaid negative-price hours: the answer to falling capture rates.",
            "Trackers stay rare in Germany: the extra yield rarely pays for itself at today's award values.",
          ]}>
          <PlotFigure height={0} deps={[designRows]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "share of capacity", grid: true, tickFormat: "%" }, color: { domain: ["Battery on site", "Trackers"], range: [INN, GREY], legend: true }, marks: [Plot.line(designRows, { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {batState.length > 3 && (
        <Exhibit n={N("batteries")} chapter={chapterFor("batteries")} kicker={KICK.batteries} source="Bundesnetzagentur award lists, Marktstammdatenregister (storage at the same location), DWD radiation; analysis Wattlas"
          title={`Batteries follow the grid, not the sun: ${pct(batState[0].v)} of awarded capacity in ${batState[0].st} has storage on site, ${pct(batState.find((x) => x.st === "Bayern")?.v ?? batState.at(-1)!.v)} in ${batState.find((x) => x.st === "Bayern") ? "Bayern" : batState.at(-1)!.st}`}
          note={`Share of linked awarded capacity in the regular solar rounds since 2023 with a battery at the same grid location, by state (states with at least 30 linked parks) and by estimated specific yield (kWh/kWp). Average ${pct(batAll)} of ${int(known.length)} parks. Innovation-round parks all have storage by rule and are left out. Recent rounds are only partly built.`}
          sowhat={[
            "The battery share does not rise with yield: the sunniest sites add storage least often, so the driver is more likely grid congestion, curtailment and negative-price hours than sunshine.",
            "Storage at EEG parks may now also charge from the grid under the Abgrenzungsoption (§ 19 (3b) EEG), with support only for metered green power; innovation-round batteries still charge from the park only.",
          ]}>
          <PlotFigure height={0} deps={[batState]} render={(width) => Plot.plot({ width, height: 40 + batState.length * 24, marginLeft: 150, ...axis(), x: { label: "share of awarded capacity with a battery", grid: true, tickFormat: "%" }, y: { label: null, domain: batState.map((x) => x.st) }, marks: [Plot.barX(batState, { y: "st", x: "v", fill: INN, inset: 2 }), Plot.text(batState, { y: "st", x: "v", text: (x: { v: number }) => pct(x.v), dx: 4, textAnchor: "start", fontSize: 11 }), Plot.ruleX([batAll], { strokeDasharray: "4 3" }), Plot.ruleX([0])] })} />
          {batBand.length > 1 && <div className="mt-3"><MiniTable head={["Specific yield (kWh/kWp)", "Parks", "With battery"]} right={[1, 2]} rows={batBand.map((x) => [x.k, int(x.n), pct(x.v)])} /></div>}
        </Exhibit>
      )}

      <Exhibit n={N("gridlevel")} chapter={chapterFor("gridlevel")} kicker={KICK.gridlevel} source="Marktstammdatenregister (voltage level of the grid connection of awarded parks); analysis Wattlas"
        title={`${pct(mvShare)} of awarded solar connects at medium voltage or the HV/MV substation: distribution grids carry the build-out`}
        note="MW of linked awarded parks by voltage level of the grid connection."
        sowhat={[
          "Medium-voltage connections are faster and cheaper but capped in size; larger parks need their own substation to 110 kV.",
          "Distribution-grid congestion is the next bottleneck: flexible connection agreements and batteries help get connected.",
        ]}>
        <PlotFigure height={0} deps={[voltEntries]} render={(width) => Plot.plot({ width, height: 60 + voltEntries.length * 24, marginLeft: 140, ...axis(), x: { label: "MW", grid: true }, y: { label: null, domain: voltOrder.filter((v) => voltEntries.some((x) => x.k === v)) }, marks: [Plot.barX(voltEntries, { y: "k", x: "v", fill: SUN, rx: 3 }), Plot.ruleX([0])] })} />
      </Exhibit>

      {econR && irrRows.length > 0 && (
        <Exhibit n={N("irr")} chapter={chapterFor("irr")} kicker={KICK.irr} source="Wattlas profitability model (costs/profitability.json): awards, DWD radiation, IRENA/DEA capex, SMARD prices, Ariadne price path"
          title={econR.project_irr_merchant ? `A typical awarded park earns ${pct(econR.project_irr_merchant.median, 1)} before tax, ${above != null && above >= 0 ? `${(above * 100).toFixed(1)} points above` : `${Math.abs((above ?? 0) * 100).toFixed(1)} points below`} its hurdle: solar is bid close to the hurdle` : "Project returns"}
          note={`Median project IRR per round, pre-tax, nominal. EEG for 20 years, then merchant to year ${prof?.assumptions.solar.life_years ?? 40}; hurdle blends regulated ${pct(hr.regulated, 1)} and merchant ${pct(hr.merchant, 1)}. After tax: ${pct(econR.project_irr_post_tax?.median, 1)}. Estimates.`}
          sowhat={[
            "On the EEG award alone, parks do not reach a market return: the merchant tail after 20 years and PPAs carry the case.",
            "Bidding at the hurdle leaves no room for capex overruns or lower capture prices: scale and procurement decide who wins.",
            "Investors pricing operating solar should test the merchant tail hard (see capture rate).",
          ]}>
          <PlotFigure height={0} deps={[irrRows]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "project IRR", grid: true, tickFormat: "%" }, color: { domain: ["EEG, then merchant", "Hurdle (blended)", "EEG award only (20 years)"], range: [SUN, "currentColor", GREY], legend: true }, marks: [Plot.line(irrRows, { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {econR && (
        <Exhibit n={N("capex")} chapter={chapterFor("capex")} kicker={KICK.capex} source="IRENA, Danish Energy Agency; Wattlas profitability model"
          title={beMerchant != null
            ? `Capex of ~${int(econR.capex.median)} €/kW vs a break-even of ~${int(beMerchant)} €/kW over the full life: the award alone carries only ~${int(econR.max_capex.median)} €/kW`
            : `Capex of ~${int(econR.capex.median)} €/kW vs ${int(econR.max_capex.median)} €/kW break-even on the award alone`}
          note={`Median per round, €/kW. Estimated capex: Fraunhofer ISE (2018, 2021), IRENA German utility-scale average (2024), IRENA/Danish Energy Agency mean (2026), interpolated. Break-even = the highest capex at which the park still earns its hurdle: EEG award for 20 years only (regulated hurdle ${pct(prof?.assumptions.solar.hurdles?.regulated, 1)}), or EEG then merchant to year ${prof?.assumptions.solar.life_years ?? 40} (blended hurdle; capex plus median value). Estimates.`}
          sowhat={[
            "Module prices fell sharply since 2023; balance of system, grid connection and land now set the cost.",
            "Developers with framework deals for modules, inverters and EPC can bid lower at the same return.",
          ]}>
          <PlotFigure height={0} deps={[capexRows]} render={(width) => Plot.plot({ width, height: 210, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "€/kW", grid: true }, color: { domain: ["Estimated capex", "Break-even: EEG, then merchant", "Break-even: EEG award only"], range: [SUN_DARK, ACCENT(), GREY], legend: true }, marks: [Plot.line(capexRows, { x: "d", y: "v", stroke: "k", strokeWidth: 2.5, marker: "dot" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {capRows.length > 2 && capLast && (
        <Exhibit n={N("capture")} chapter={chapterFor("capture")} kicker={KICK.capture} source="SMARD (Bundesnetzagentur), CC BY 4.0; analysis Wattlas"
          title={`Solar's capture rate fell to ${pct(capLast.rate)} of baseload in ${capLast.y}: ${int(capLast.solar)} €/MWh vs an award of about ${int(awardEur)} €/MWh`}
          note="Annual market value of solar divided by the baseload price; the award value for comparison."
          sowhat={[
            "Cannibalisation is the core risk of the merchant tail: the more solar, the lower its midday price.",
            "The EEG sliding premium protects the award level, but not in negative-price hours: batteries and east–west designs mitigate.",
            "PPA buyers discount solar heavily; baseload-shaped hybrid PPAs (solar + wind + storage) fetch more.",
          ]}>
          <PlotFigure height={0} deps={[capRows]} render={(width) => Plot.plot({ width, height: 210, marginLeft: 44, ...axis(), x: { type: "band", label: null }, y: { label: "capture rate", grid: true, tickFormat: "%", domain: [0, 1.05] }, marks: [Plot.barY(capRows, { x: "y", y: "rate", fill: SUN, rx: 3 }), Plot.text(capRows, { x: "y", y: "rate", text: (x: { rate: number }) => pct(x.rate), dy: -7, fontSize: 10.5 }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {rep && prof && (
        <Exhibit n={N("sens")} chapter={chapterFor("sens")} kicker={KICK.sens} source="Wattlas profitability model"
          title="Yield, capex and the award value move solar returns most; interest rates and opex matter less"
          note="Project and equity IRR of the representative awarded park when one input changes; EEG then merchant unless switched."
          sowhat={[
            "A 10% capex saving is worth about as much as 0.5 ct more award: procurement is a bidding lever.",
            "Good radiation is worth more than any financing trick.",
          ]}>
          <IrrTornado kind="solar" rep={rep} assumptions={prof.assumptions.solar} merchant={merch} />
        </Exhibit>
      )}

      {implied.length > 1 && impLast && (
        <Exhibit n={N("implied")} chapter={chapterFor("implied")} kicker={KICK.implied} source="Wattlas profitability model, Ariadne PyPSA-DE (CC BY 4.0)"
          title={`Bidders price in about ${int(impLast.eur_mwh_2030)} €/MWh for 2030: the power price at which the median park just earns its hurdle`}
          note="Implied 2030 baseload price (€/MWh, nominal) per round: our price path scaled until the median awarded park reaches its hurdle."
          sowhat={[
            "If you expect lower prices than this, today's bids look too aggressive; if higher, solar is cheap.",
            "A falling implied price over rounds means bidders get more optimistic on cost, or more pessimistic on returns.",
          ]}>
          <PlotFigure height={0} deps={[implied]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { label: null, type: "utc" }, y: { label: "€/MWh in 2030", grid: true, zero: false }, marks: [Plot.line(implied, { x: (x: { bid_date: string }) => new Date(`${x.bid_date}T00:00:00`), y: "eur_mwh_2030", stroke: SUN, strokeWidth: 2.5, marker: "dot" })] })} />
        </Exhibit>
      )}

      {winBars.length > 0 && (
        <Exhibit n={N("winners")} chapter={chapterFor("winners")} kicker={KICK.winners} source={SRC}
          title={`${named[0][0]} leads the ${label} round with ${mw(named[0][1])}; ${pct(catNow("unattributed"))} of capacity cannot be attributed to a group`}
          note="MW won per company group in this round (named groups only). Groups by name, office address and hand-checked sources."
          sowhat={[
            "Solar winners are more fragmented than wind: many single-park developers and landowner companies.",
            "A high unattributed share means special-purpose companies without a visible parent: the register hides the real bidders.",
          ]}>
          <PlotFigure height={0} deps={[winBars]} render={(width) => Plot.plot({ width, height: 50 + winBars.length * 22, marginLeft: 150, ...axis(), x: { label: "MW", grid: true }, y: { label: null, domain: winBars.map((w) => w.g) }, marks: [Plot.barX(winBars, { y: "g", x: "mw", fill: (w: { cat: AuctionCategory }) => CATEGORY_COLOR[w.cat], rx: 3 }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      <Exhibit n={N("mix")} chapter={chapterFor("mix")} kicker={KICK.mix} source={SRC}
        title={`Developers and IPPs win most attributed solar capacity; ${pct(unattrNow)} of ${years[yLast]} awards have no visible group`}
        note="GW awarded per year by owner category."
        sowhat={[
          "Utilities and Stadtwerke win a small but steady share; citizen projects matter less than in wind.",
          "Unattributed capacity often belongs to developers who sell right after the award: the deal market starts at the award.",
        ]}>
        <PlotFigure height={0} deps={[mixRows]} render={(width) => Plot.plot({ width, height: 220, marginLeft: 40, ...axis(), x: { type: "band", label: null }, y: { label: "GW", grid: true }, color: { domain: CATEGORY_ORDER.map((c) => CAT_LABEL[c]), range: CATEGORY_ORDER.map((c) => CATEGORY_COLOR[c]), legend: true }, marks: [Plot.barY(mixRows, { x: "y", y: "v", fill: "c" }), Plot.ruleY([0])] })} />
      </Exhibit>

      {dumb.length > 0 && (
        <Exhibit n={N("momentum")} chapter={chapterFor("momentum")} kicker={KICK.momentum} source={SRC}
          title={`${risers.map((x) => x.group).join(", ")} gain the most share between ${so.dynamics!.early.join("–")} and ${so.dynamics!.late.join("–")}`}
          note="Share of awarded solar capacity per group, early vs late period."
          sowhat={[
            "Steady winners (high hit rate across rounds) run a pipeline factory: permits, grid and procurement in series.",
            "Groups that drop out may be short of permitted land or capital, or are selling projects before the bid.",
          ]}>
          <PlotFigure height={0} deps={[dumb]} render={(width) => Plot.plot({ width, height: 50 + dyn.length * 22, marginLeft: 150, ...axis(), x: { label: "share of awarded MW", tickFormat: "%", grid: true }, y: { label: null, domain: dyn.map((g) => g.group) }, color: { domain: [so.dynamics!.early.join("–"), so.dynamics!.late.join("–")], range: [GREY, SUN], legend: true }, marks: [Plot.ruleY(dyn, { y: "group", x1: "share_early", x2: "share_late", stroke: GREY }), Plot.dot(dumb, { y: "g", x: "v", fill: "k", r: 5 })] })} />
        </Exhibit>
      )}

      {pfRows.length > 0 && (
        <Exhibit n={N("portfolios")} chapter={chapterFor("portfolios")} kicker={KICK.portfolios} source={SRC}
          title={`About ${pct(pfAvg)} of awarded solar is bid as portfolios of several neighbouring parks; the largest reach ${mw(pf.largest[0]?.kw ?? 0)}`}
          note="Share of awarded capacity in portfolios (one owner, several bids in one district and round), and the largest portfolios."
          sowhat={[
            "The per-bid cap (20 MW) pushes large sites into several bids: one grid connection, one EPC contract, several awards.",
            "Portfolios lower cost per MW: shared substation, roads, permits and O&M.",
          ]}>
          <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr] [&>*]:min-w-0">
            <PlotFigure height={0} deps={[pfRows]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 40, ...axis(), x: { label: null, type: "band", domain: pfRows.map((x) => x.d), tickRotate: -30 }, y: { label: "share", grid: true, tickFormat: "%" }, marks: [Plot.barY(pfRows, { x: "d", y: "v", fill: SUN, rx: 3 }), Plot.ruleY([0])] })} />
            <MiniTable head={["Owner", "District", "Bids", "MW"]} right={[2, 3]} rows={pf.largest.slice(0, 8).map((x) => [x.owner ?? "(not attributed)", x.district, int(x.bids), int(x.kw / 1000)])} />
          </div>
        </Exhibit>
      )}

      {cross.length > 0 && (
        <Exhibit n={N("crosstech")} chapter={chapterFor("crosstech")} kicker={KICK.crosstech} source={SRC}
          title={`Groups that win in both auctions since 2023: ${cross.slice(0, 3).map((x) => x.group).join(", ")} lead in solar`}
          note="MW won since 2023 in solar and onshore wind by groups active in both."
          sowhat={[
            "Solar volume won by wind developers peaked in 2024; several (UKA, ABO Energy, Trianel) won little or no solar in the 2026 rounds so far.",
            "Expect more combined wind–solar–storage bids as innovation rounds and shared connections become standard.",
          ]}>
          <PlotFigure height={0} deps={[crossRows]} render={(width) => Plot.plot({ width, height: 50 + cross.length * 24, marginLeft: 150, ...axis(), x: { label: "MW since 2023", grid: true }, y: { label: null, domain: cross.map((x) => x.group) }, color: { domain: ["Solar", "Wind"], range: [SUN, "#2563eb"], legend: true }, marks: [Plot.barX(crossRows, { y: "g", x: "v", fill: "k", inset: 1 }), Plot.ruleX([0])] })} />
        </Exhibit>
      )}

      {deals.length > 0 && (
        <Exhibit n={N("deals")} chapter={chapterFor("deals")} kicker={KICK.deals} source="Company, fund, utility and advisor releases as linked; compiled by Wattlas"
          title={`${deals.length} announced solar and mixed deals: funds and utilities buy, developers sell${solarPts.length ? "; solar rights trade at about €0.02–0.10m per MWp" : ""}`}
          note="German solar and mixed-portfolio deals; full list in the transactions report."
          sowhat={[
            "Solar parks change hands at ready-to-build or at commissioning; the award is part of what is sold.",
            "Whole solar developers are bought too (Vattenfall–Solizer, TotalEnergies–VSB).",
          ]}>
          <DealsTable deals={deals} limit={10} />
          {solarPts.length > 0 && <div className="mt-4"><PriceRanges points={solarPts} model={modelRefs(prof).filter((x) => x.technology === "solar")} /></div>}
        </Exhibit>
      )}

      {run.length > 2 && (
        <Exhibit n={N("speed")} chapter={chapterFor("speed")} kicker={KICK.speed} source="Bundesnetzagentur award lists, Marktstammdatenregister; analysis Wattlas"
          title={`Awarded parks are registered a median ~${runMed?.toFixed(0)} months after the bid date`}
          note="Median months from the bid date to the first registration of the awarded park, per round (rounds with ≥ 10 linked parks)."
          sowhat={[
            "Solar builds in about a year: fast enough to react to price changes between rounds.",
            "Later rounds look faster because slow parks are not registered yet; read the last points as provisional.",
          ]}>
          <PlotFigure height={0} deps={[run]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 40, ...axis(), x: { label: null, type: "utc" }, y: { label: "months", grid: true }, marks: [Plot.line(run, { x: "d", y: "v", stroke: SUN, strokeWidth: 2.5, marker: "dot" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {solWeeks.length > 20 && (
        <Exhibit n={N("regwave")} chapter={chapterFor("regwave")} kicker={KICK.regwave} source="Marktstammdatenregister (large ground-mounted solar), Bundesnetzagentur (bid dates); analysis Wattlas"
          title={solPeak ? `Ground-mounted solar enters the register in waves: up to ${mw(solPeak.mw * 1000)} in one week (${day(solPeak.d.toISOString().slice(0, 10))})` : "Registration waves"}
          note="Top: large ground-mounted solar registered per week (MW) since 2023; grey lines are solar bid dates. Bottom: share of linked awarded parks already registered before their bid date, per round (rounds with ≥ 10 linked parks). The latest weeks are incomplete (late registrations)."
          sowhat={[
            "Unlike wind, solar bids need no registered permit, so most parks appear only when they are built, months after the award.",
            solBefore.length > 2 && `Only ${pct(solBefore.at(-1)!.v)} of the latest round's linked parks were registered before the bid (${pct(solBefore[0].v)} in the first round shown).`,
            "Register waves therefore show construction, not bidding: they lag the auction calendar by most of a year.",
          ]}>
          <PlotFigure height={0} deps={[solWeeks, solBids]} render={(width) => Plot.plot({ width, height: 200, marginLeft: 44, ...axis(), x: { type: "utc", label: null }, y: { label: "MW per week", grid: true }, marks: [Plot.rectY(solWeeks, { x1: "d", x2: (x: { d: Date }) => new Date(x.d.getTime() + 6 * 864e5), y: "mw", fill: SUN }), Plot.ruleX(solBids, { x: "d", stroke: GREY, strokeDasharray: "3 3" }), Plot.ruleY([0])] })} />
          {solBefore.length > 2 && <PlotFigure height={0} deps={[solBefore]} render={(width) => Plot.plot({ width, height: 140, marginLeft: 44, ...axis(), x: { type: "utc", label: null }, y: { label: "registered before bid", grid: true, tickFormat: "%", zero: true }, marks: [Plot.line(solBefore, { x: "d", y: "v", stroke: SUN_DARK, strokeWidth: 2, marker: "dot" })] })} />}
        </Exhibit>
      )}

      {buildRows.length > 0 && (
        <Exhibit n={N("buildout")} chapter={chapterFor("buildout")} kicker={KICK.buildout} source="Bundesnetzagentur award lists, Marktstammdatenregister; analysis Wattlas"
          title={`${pct(builtOld)} of capacity from rounds over two years old is operating; ${mw(rr.reduce((s, x) => s + x.unbuilt_kw, 0))} of awards is not yet built`}
          note="MW per round: operating and not yet operating (linked to the register)."
          sowhat={[
            "Solar realisation is high; unbuilt older awards point to grid delays, financing gaps or insolvencies.",
            "A large unbuilt stock from 2025–26 rounds means a construction wave and EPC demand in 2027.",
          ]}>
          <PlotFigure height={0} deps={[buildRows]} render={(width) => Plot.plot({ width, height: 230, marginLeft: 48, ...axis(), x: { type: "band", label: null, tickRotate: -30 }, y: { label: "MW", grid: true }, color: { domain: ["Operating", "Not yet operating"], range: [SUN, "#e5e7eb"], legend: true }, marks: [Plot.barY(buildRows, { x: "d", y: "v", fill: "k" }), Plot.ruleY([0])] })} />
        </Exhibit>
      )}

      {exp.length > 0 && (
        <Exhibit n={N("exposure")} chapter={chapterFor("exposure")} kicker={KICK.exposure} source="Company and court announcements, Bundesnetzagentur award lists, Marktstammdatenregister; analysis Wattlas"
          title={`${exp[0].company} (${exp[0].kind}) holds ${mw(exp[0].unbuilt_kw)} of unbuilt solar awards: build-out risk sits with a few players`}
          note="Companies with a reported insolvency or restructuring and their unbuilt solar awards."
          sowhat={[
            "Unbuilt awards of insolvent developers either get sold with the company or lapse and return to later rounds.",
            "For buyers, distressed portfolios are an entry point; check permits, grid and award deadlines unit by unit.",
          ]}>
          <MiniTable head={["Company", "Event", "Since", "Awarded", "Unbuilt"]} right={[3, 4]} rows={exp.map((x) => [x.company, x.kind, x.date, mw(x.awarded_kw), mw(x.unbuilt_kw)])} />
        </Exhibit>
      )}

      {out && (
        <Exhibit n={N("outlook")} chapter={chapterFor("outlook")} kicker={KICK.outlook} source="Bundesnetzagentur (bid dates, volumes); Wattlas"
          title={`Next solar bid date ${day(out.next_bid_dates[0])}; volumes of ~${int(vols.reduce((s, x) => s + x.volume_mw, 0) / (vols.length || 1))} MW per round and a cap of ${ct(vols.at(-1)?.ceiling_ct)} ct`}
          note="Recent rounds: volume (MW), average award and cap (ct/kWh); next bid dates."
          sowhat={[
            `Next dates: ${out.next_bid_dates.slice(0, 3).map(day).join(", ")}.`,
            "With prices stable and bids oversubscribed, expect awards to stay near 4.7–5.0 ct unless caps or volumes change.",
            "The switch to contracts for difference and new rules for negative-price hours are the main policy risks.",
          ]}>
          <MiniTable head={["Round", "Volume MW", "Avg ct", "Cap ct"]} right={[1, 2, 3]} rows={(out.recent_rounds ?? []).slice().reverse().map((x) => [day(x.bid_date), x.volume_mw ? int(x.volume_mw) : "–", ct(x.avg_ct), ct(x.ceiling_ct)])} />
        </Exhibit>
      )}

      <Implications title="What this means for developers, IPPs and investors" items={[
        ["Price", `plan bids around ${ct((r.avg_ct ?? 5) - 0.15)}–${ct((r.avg_ct ?? 5) + 0.15)} ct for an average site; the cap does not bind.`],
        ["Returns", "the award alone does not earn a market return; secure PPAs or batteries before bidding, and test the merchant tail."],
        ["Design", "co-locate batteries and consider east–west layouts: capture rates keep falling."],
        ["Sites", "the pool moves north and east; grid connection at medium voltage is the bottleneck to watch."],
        ["Competition", "fragmented and fast: scale in procurement and EPC decides who wins at the hurdle."],
        ["Deals", "awards are liquid: ready-to-build and operating solar trades; distressed portfolios offer entry points."],
      ]} />

      <Appendix title="Largest awards and method" notes={[
        "Sources: Bundesnetzagentur round results and award lists (Datenlizenz Deutschland – Namensnennung); Marktstammdatenregister, © Bundesnetzagentur, DL-DE-BY-2.0; DWD radiation (CC BY 4.0); SMARD (CC BY 4.0); IRENA and DEA cost data; Ariadne PyPSA-DE (CC BY 4.0). Data processed by Wattlas.",
        "Yield: DWD 1 km radiation × performance ratio 0.85 × design factor (fixed south 1.12, east–west 1.0, tracker 1.3).",
        `Economics: pre-tax and nominal unless marked; EEG award for 20 years, then merchant on the Ariadne-based path to year ${prof?.assumptions.solar.life_years ?? 40}; hurdles regulated ${pct(hr.regulated, 1)}, contracted ${pct(hr.contracted, 1)}, merchant ${pct(hr.merchant, 1)}. Not company figures.`,
        "Company groups: by name, office address (likely) and hand-checked sources; names only for companies. Natural persons are never shown.",
        "Recent rounds: parks may be registered late; links, batteries and yields can still change. Method: /methodology.",
      ]}>
        <div className="mt-5">
          <MiniTable head={["Bidder", "Group", "State", "MW"]} right={[3]} rows={[...ra].sort((a, b) => b.kw - a.kw).slice(0, 12).map((x) => [x.bidder ?? "(not published)", x.rank_group || x.group || "–", x.state ?? "–", (x.kw / 1000).toLocaleString("en-GB", { maximumFractionDigits: 1 })])} />
        </div>
      </Appendix>
      <BackPage />
    </article>
  );
}
