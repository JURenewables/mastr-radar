"use client";

// French CRE tender charts, built on what CRE discloses per period: volume,
// bids and awards, award price and its spread, land type (ground solar), small
// projects (reserved volume), park and turbine size, makers, community
// financing and shared governance, parent companies, and the CfD position at
// today's market prices. Shared by /fr/tenders and the French tender reports.
import * as Plot from "@observablehq/plot";

import { type FrTenderFamily, type FrTenderRound, type FrTendersFile, LAND_LABEL, TENDER_COLOR, TENDER_LABEL, sum } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

type R = (width: number) => SVGSVGElement | HTMLElement;
const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const n1 = (v: number) => v.toLocaleString("en-GB", { maximumFractionDigits: 1 });
const pct = (v: number) => `${Math.round(v * 100)}%`;
const lab = (r: FrTenderRound) => `${r.family === "wind" ? "W" : r.family === "solar_ground" ? "G" : r.family === "solar_roof" ? "R" : "N"}${r.period}`;

export function roundsOf(t: FrTendersFile, fams: FrTenderFamily[]) {
  return t.periods.filter((r) => fams.includes(r.family));
}

/** Volume called, bids and awards per round. */
export function competition(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams);
  const short = rs.filter((r) => r.awarded_mw < 0.95 * r.volume_mw);
  const f0 = fams[0];
  const last = rs.filter((r) => r.family === f0).at(-1)!;
  const cover = last.bids_mw ? last.bids_mw / last.volume_mw : null;
  const title = cover ? `${TENDER_LABEL[f0]} round ${last.period} drew ${cover.toFixed(1)}× the volume in bids; ${short.length} of ${rs.length} rounds fell short of the volume` : "Bids and awards per round";
  const long = rs.flatMap((r) => [
    { round: lab(r), fam: TENDER_LABEL[r.family], what: "Bids", mw: r.bids_mw ?? 0 },
    { round: lab(r), fam: TENDER_LABEL[r.family], what: "Awarded", mw: r.awarded_mw },
  ]);
  const vol = rs.map((r) => ({ round: lab(r), fam: TENDER_LABEL[r.family], mw: r.volume_mw }));
  const famsShown = fams.filter((f) => rs.some((r) => r.family === f));
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 140 * famsShown.length + 60,
      style: axis(),
      marginLeft: 50,
      fy: famsShown.length > 1 ? { label: null } : undefined,
      x: { label: null, tickRotate: width < 600 ? -60 : 0, domain: rs.map(lab) },
      y: { label: "MW", grid: true },
      color: { domain: ["Bids", "Awarded"], range: ["#cbd5e1", cssVar("--accent")], legend: true },
      marks: [
        Plot.barY(long.filter((d) => d.what === "Bids"), { x: "round", y: "mw", fill: "what", fy: famsShown.length > 1 ? "fam" : undefined, title: (d) => `${d.fam} ${d.round}: bids ${Math.round(d.mw)} MW`, tip: true }),
        Plot.barY(long.filter((d) => d.what === "Awarded"), { x: "round", y: "mw", fill: "what", fy: famsShown.length > 1 ? "fam" : undefined, insetLeft: 5, insetRight: 5, title: (d) => `${d.fam} ${d.round}: awarded ${Math.round(d.mw)} MW`, tip: true }),
        Plot.tickY(vol, { x: "round", y: "mw", fy: famsShown.length > 1 ? "fam" : undefined, stroke: "currentColor", strokeWidth: 2 }),
        Plot.ruleY([0]),
      ],
    });
  return { rs, short, last, cover, title, render };
}

/** Award price per round with the disclosed spread (quartiles) and the bid average. */
export function prices(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams).map((r) => ({ ...r, date: new Date(`${r.result_date}T00:00:00`), label: TENDER_LABEL[r.family] }));
  const f0 = fams[0];
  const own = rs.filter((r) => r.family === f0);
  const last = own.at(-1)!;
  const peak = own.reduce((a, b) => (b.award_price > a.award_price ? b : a));
  const sp = last.details.price_spread;
  const title = `${TENDER_LABEL[f0]} round ${last.period} cleared at ${n1(last.award_price)} €/MWh${peak.period !== last.period ? `, ${n1(peak.award_price - last.award_price)} €/MWh below the peak in round ${peak.period}` : ""}${sp ? `; winners bid between ${n1(sp.awards.q1)} and ${n1(sp.awards.q3)} (middle half)` : ""}`;
  const spread = rs.filter((r) => r.details.price_spread);
  const famsShown = fams.filter((f) => rs.some((r) => r.family === f));
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 300,
      style: axis(),
      y: { label: "€/MWh", grid: true },
      x: { label: null },
      color: { domain: famsShown.map((f) => TENDER_LABEL[f]), range: famsShown.map(TENDER_COLOR), legend: famsShown.length > 1 },
      marks: [
        Plot.ruleX(spread, { x: "date", y1: (r) => r.details.price_spread!.awards.q1, y2: (r) => r.details.price_spread!.awards.q3, stroke: "label", strokeWidth: 6, strokeOpacity: 0.35 }),
        Plot.line(rs, { x: "date", y: "award_price", z: "label", stroke: "label", strokeWidth: 2 }),
        Plot.dot(rs, { x: "date", y: "award_price", fill: "label", r: 3.5, tip: true, title: (r) => `${r.label} round ${r.period} (${r.result_date})\nAward ${r.award_price} €/MWh · bids ${r.bids_price ?? "–"} €/MWh${r.details.price_spread ? `\nWinners Q1–Q3 ${r.details.price_spread.awards.q1}–${r.details.price_spread.awards.q3}` : ""}` }),
        Plot.dot(rs.filter((r) => r.bids_price), { x: "date", y: "bids_price", stroke: "label", r: 3, symbol: "times" }),
      ],
    });
  return { last, peak, title, render };
}

/** Ground solar: what land wins and at what price (cas 1/2/2 bis/3). */
export function landType(t: FrTendersFile) {
  const rs = roundsOf(t, ["solar_ground", "neutral"]);
  const counts = rs.filter((r) => r.details.land_type_counts).flatMap((r) =>
    Object.entries(r.details.land_type_counts!).map(([k, v]) => ({ round: lab(r), land: LAND_LABEL[k], awards: v[1], bids: v[0], win: v[0] ? v[1] / v[0] : 0 })),
  );
  const price = rs.filter((r) => r.details.land_type_price).flatMap((r) =>
    Object.entries(r.details.land_type_price!.awards).filter(([k]) => ["urban", "natural", "agricultural", "degraded"].includes(k)).map(([k, v]) => ({ round: lab(r), date: new Date(`${r.result_date}T00:00:00`), land: LAND_LABEL[k], price: v })),
  );
  if (!counts.length && !price.length) return null;
  const lastP = rs.filter((r) => r.details.land_type_price).at(-1);
  const lp = lastP?.details.land_type_price?.awards;
  const title = lp ? `Agricultural land wins cheapest: ${n1(lp.agricultural)} €/MWh in ${lab(lastP!)} vs ${n1(lp.degraded)} on degraded land` : "Awards by land type";
  const order = ["Degraded land (cas 3)", "Urban zone (cas 1)", "Natural zone (cas 2)", "Agricultural zone (cas 2 bis)"];
  const colours = ["#64748b", "#0ea5e9", "#22c55e", "#ca8a04"];
  const countRender: R = (width) =>
    Plot.plot({
      width,
      height: 260,
      style: axis(),
      x: { label: null, domain: [...new Set(counts.map((c) => c.round))] },
      y: { label: "awards", grid: true },
      color: { domain: order, range: colours, legend: true },
      marks: [Plot.barY(counts, { x: "round", y: "awards", fill: "land", order, tip: true, title: (d) => `${d.round} ${d.land}: ${d.awards} of ${d.bids} bids won (${pct(d.win)})` }), Plot.ruleY([0])],
    });
  const priceRender: R = (width) =>
    Plot.plot({
      width,
      height: 260,
      style: axis(),
      y: { label: "€/MWh (award, weighted)", grid: true },
      x: { label: null, domain: [...new Set(price.map((p) => p.round))] },
      color: { domain: order, range: colours, legend: true },
      marks: [Plot.line(price, { x: "round", y: "price", z: "land", stroke: "land", strokeWidth: 2 }), Plot.dot(price, { x: "round", y: "price", fill: "land", r: 4, tip: true })],
    });
  const totalByLand = order.map((o) => ({ land: o, awards: sum(counts.filter((c) => c.land === o).map((c) => c.awards)) }));
  const degradedShare = totalByLand[0].awards / Math.max(1, sum(totalByLand.map((x) => x.awards)));
  return { title, countRender, priceRender, degradedShare, hasCounts: counts.length > 0, hasPrice: price.length > 0 };
}

/** Park size, small-project share (reserved volume), and wind turbine size. */
export function sizes(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams).filter((r) => r.median_mw != null);
  const f0 = fams[0];
  const own = rs.filter((r) => r.family === f0);
  const last = own.at(-1)!;
  const first = own[0];
  const title = f0 === "wind" ? `Wind parks: median ${n1(last.median_mw!)} MW in round ${last.period}${last.details.avg_turbines ? `, ${n1(last.details.avg_turbines)} turbines of ${n1(last.details.turbine_mw ?? 0)} MW on average` : ""}` : `${TENDER_LABEL[f0]}: median award ${n1(last.median_mw!)} MW in round ${last.period} (round ${first.period}: ${n1(first.median_mw!)} MW)`;
  const smallRows = rs.map((r) => ({ round: lab(r), fam: TENDER_LABEL[r.family], v: r.small_share ?? 0 }));
  const famsShown = fams.filter((f) => rs.some((r) => r.family === f));
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 240,
      style: axis(),
      x: { label: null, domain: rs.map(lab), tickRotate: width < 600 ? -60 : 0 },
      y: { label: "median award (MW)", grid: true },
      color: { domain: famsShown.map((f) => TENDER_LABEL[f]), range: famsShown.map(TENDER_COLOR), legend: famsShown.length > 1 },
      marks: [Plot.barY(rs, { x: lab, y: "median_mw", fill: (r: FrTenderRound) => TENDER_LABEL[r.family], tip: true, title: (r: FrTenderRound) => `${TENDER_LABEL[r.family]} round ${r.period}: median ${r.median_mw} MW, ${r.list_rows} awards` }), Plot.ruleY([0])],
    });
  const smallRender: R = (width) =>
    Plot.plot({
      width,
      height: 220,
      style: axis(),
      x: { label: null, domain: rs.map(lab), tickRotate: width < 600 ? -60 : 0 },
      y: { label: "share of awarded MW", tickFormat: "%", grid: true },
      color: { domain: famsShown.map((f) => TENDER_LABEL[f]), range: famsShown.map(TENDER_COLOR), legend: false },
      marks: [Plot.barY(smallRows, { x: "round", y: "v", fill: "fam", tip: true, title: (d) => `${d.fam} ${d.round}: ${pct(d.v)}` }), Plot.ruleY([0])],
    });
  const turb = roundsOf(t, ["wind"]).filter((r) => r.details.turbine_mw).map((r) => ({ round: lab(r), mw: r.details.turbine_mw!, n: r.details.avg_turbines ?? null }));
  const turbRender: R = (width) =>
    Plot.plot({
      width,
      height: 220,
      style: axis(),
      x: { label: null, domain: turb.map((d) => d.round) },
      y: { label: "average turbine (MW)", grid: true, domain: [3, Math.max(4.5, ...turb.map((d) => d.mw)) + 0.2] },
      marks: [Plot.line(turb, { x: "round", y: "mw", stroke: TENDER_COLOR("wind"), strokeWidth: 2 }), Plot.dot(turb, { x: "round", y: "mw", fill: TENDER_COLOR("wind"), r: 4, tip: true, title: (d) => `${d.round}: ${d.mw} MW per turbine${d.n ? `, ${d.n} turbines per park` : ""}` })],
    });
  return { title, render, smallRender, turbRender, last, hasTurb: turb.length > 2 };
}

/** Community financing and shared governance: CRE's bonus criteria. */
export function commitments(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams);
  const rows = rs.flatMap((r) => [
    r.details.community_financing && { round: lab(r), what: "Community financing", v: r.details.community_financing.awards_share },
    r.details.shared_governance && { round: lab(r), what: "Shared governance", v: r.details.shared_governance.awards_share },
  ]).filter((x): x is { round: string; what: string; v: number } => !!x);
  if (!rows.length) return null;
  const cf = rows.filter((r) => r.what === "Community financing");
  const lastCf = cf.at(-1);
  const firstCf = cf[0];
  const title = lastCf ? `Community financing: ${pct(lastCf.v)} of winners committed in ${lastCf.round} (${pct(firstCf.v)} in ${firstCf.round})` : "Community commitments";
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 240,
      style: axis(),
      x: { label: null, domain: rs.map(lab), tickRotate: width < 600 ? -60 : 0 },
      y: { label: "share of winning files", tickFormat: "%", grid: true },
      color: { domain: ["Community financing", "Shared governance"], range: [cssVar("--accent"), "#a855f7"], legend: true },
      marks: [Plot.line(rows, { x: "round", y: "v", z: "what", stroke: "what", strokeWidth: 2 }), Plot.dot(rows, { x: "round", y: "v", fill: "what", r: 3.5, tip: true })],
    });
  return { title, render };
}

/** CRE's parent-company shares per round (text and vector charts in the reports). */
export function parents(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams).filter((r) => r.details.parents?.awards?.length);
  if (!rs.length) return null;
  const last = rs.at(-1)!;
  const rows = last.details.parents!.awards!.map(([name, share]) => ({ name, share: share / 100 }));
  const top3 = rows.slice(0, 3).reduce((a, b) => a + b.share, 0);
  const title = `${TENDER_LABEL[last.family]} round ${last.period}: ${rows[0].name}, ${rows[1]?.name ?? ""}${rows[2] ? ` and ${rows[2].name}` : ""} won ${pct(top3)} of the capacity`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 26 * rows.length + 40,
      style: axis(),
      marginLeft: width < 520 ? 140 : 220,
      x: { label: "share of awarded capacity", tickFormat: "%", grid: true },
      y: { label: null, domain: rows.map((r) => r.name) },
      marks: [Plot.barX(rows, { y: "name", x: "share", fill: TENDER_COLOR(last.family), tip: true }), Plot.ruleX([0])],
    });
  const history = rs.map((r) => ({ round: `${TENDER_LABEL[r.family]} ${r.period}`, date: r.result_date, top: r.details.parents!.awards!.slice(0, 4) }));
  return { title, render, last, history };
}

/** Groups recognisable from project-company names, across rounds. */
export function groups(t: FrTendersFile, fams: FrTenderFamily[]) {
  const gs = t.groups.filter((g) => fams.includes(g.family));
  if (!gs.length) return null;
  const agg = new Map<string, { group: string; mw: number; awards: number }>();
  for (const g of gs) {
    const a = agg.get(g.group) ?? { group: g.group, mw: 0, awards: 0 };
    a.mw += g.mw;
    a.awards += g.awards;
    agg.set(g.group, a);
  }
  const rows = [...agg.values()].sort((a, b) => b.mw - a.mw).slice(0, 12);
  const total = sum(roundsOf(t, fams).map((r) => r.list_mw));
  const covered = sum([...agg.values()].map((a) => a.mw)) / Math.max(1, total);
  const title = `${rows[0].group} leads the groups we can name (${n1(rows[0].mw)} MW); names identify only ${pct(covered)} of the awarded capacity`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 26 * rows.length + 40,
      style: axis(),
      marginLeft: width < 520 ? 120 : 170,
      x: { label: "awarded MW since 2021", grid: true },
      y: { label: null, domain: rows.map((r) => r.group) },
      marks: [Plot.barX(rows, { y: "group", x: "mw", fill: cssVar("--accent"), tip: true, title: (r) => `${r.group}: ${Math.round(r.mw)} MW, ${r.awards} awards` }), Plot.ruleX([0])],
    });
  return { title, render, covered };
}

/** Technology-neutral rounds: how much went to wind vs solar. */
export function neutralMix(t: FrTendersFile) {
  const rs = roundsOf(t, ["neutral"]).filter((r) => r.wind_share != null);
  if (!rs.length) return null;
  const rows = rs.flatMap((r) => [
    { round: lab(r), tech: "Wind", v: r.wind_share! },
    { round: lab(r), tech: "Solar", v: 1 - r.wind_share! },
  ]);
  const last = rs.at(-1)!;
  const title = `Solar wins the neutral tenders: ${pct(1 - last.wind_share!)} of round ${last.period} (wind ${pct(rs[0].wind_share!)} in round 1)`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 200,
      style: axis(),
      x: { label: null, domain: rs.map(lab) },
      y: { label: "share of awarded MW", tickFormat: "%", grid: true },
      color: { domain: ["Wind", "Solar"], range: [TENDER_COLOR("wind"), TENDER_COLOR("solar_ground")], legend: true },
      marks: [Plot.barY(rows, { x: "round", y: "v", fill: "tech", tip: true }), Plot.ruleY([0])],
    });
  return { title, render };
}

/** Awarded projects found in the register (lower bound: names are rarely given). */
export function built(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rs = roundsOf(t, fams);
  const rows = rs.map((r) => ({ round: lab(r), fam: TENDER_LABEL[r.family], share: r.matched_mw / Math.max(1, r.awarded_mw), mw: r.matched_mw }));
  const m = t.projects.filter((p) => fams.includes(p.family) && p.match);
  const mw = sum(m.map((p) => p.mw));
  const title = `${m.length} awarded projects (${n1(mw / 1000)} GW) found in the register so far`;
  const famsShown = fams.filter((f) => rs.some((r) => r.family === f));
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 220,
      style: axis(),
      x: { label: null, domain: rs.map(lab), tickRotate: width < 600 ? -60 : 0 },
      y: { label: "awarded MW found in the register", tickFormat: "%", grid: true },
      color: { domain: famsShown.map((f) => TENDER_LABEL[f]), range: famsShown.map(TENDER_COLOR), legend: famsShown.length > 1 },
      marks: [Plot.barY(rows, { x: "round", y: "share", fill: "fam", tip: true, title: (d) => `${d.fam} ${d.round}: ${Math.round(d.mw)} MW found (${pct(d.share)})` }), Plot.ruleY([0])],
    });
  return { title, render, matched: m };
}

/** Contract for difference at the last 12 months' market prices. */
export function cfd(t: FrTendersFile, fams: FrTenderFamily[]) {
  const rows = t.support.filter((s) => fams.includes(s.family) && s.top_up != null);
  if (!rows.length) return null;
  const r0 = rows[0];
  const title = r0.top_up! < 0 ? `At last year's prices, ${TENDER_LABEL[r0.family].toLowerCase()} round ${r0.period} would pay back ${n1(-r0.top_up!)} €/MWh to the state` : `At last year's prices, ${TENDER_LABEL[r0.family].toLowerCase()} round ${r0.period} needs a top-up of ${n1(r0.top_up!)} €/MWh`;
  const data = rows.map((s) => ({ fam: TENDER_LABEL[s.family], v: s.top_up!, award: s.award_price, cap: s.capture_12m }));
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 46 * data.length + 50,
      style: axis(),
      marginLeft: 150,
      x: { label: "€/MWh: award minus capture price (positive = state pays)", grid: true },
      y: { label: null, domain: data.map((d) => d.fam) },
      marks: [Plot.barX(data, { y: "fam", x: "v", fill: (d) => (d.v >= 0 ? "#ef4444" : cssVar("--accent")), tip: true, title: (d) => `${d.fam}: award ${d.award} − capture ${d.cap} = ${n1(d.v)} €/MWh` }), Plot.ruleX([0])],
    });
  return { title, render, rows };
}

export function makers(t: FrTendersFile) {
  const r = roundsOf(t, ["wind"]).filter((x) => x.details.makers?.length).at(-1);
  if (!r) return null;
  const rows = r.details.makers!.map(([name, s]) => ({ name, s }));
  const title = `${rows[0].name} and ${rows[1].name} supply ${pct(rows[0].s + rows[1].s)} of round ${r.period}'s winners`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 26 * rows.length + 40,
      style: axis(),
      marginLeft: 120,
      x: { label: "share of awarded capacity", tickFormat: "%", grid: true },
      y: { label: null, domain: rows.map((d) => d.name) },
      marks: [Plot.barX(rows, { y: "name", x: "s", fill: TENDER_COLOR("wind"), tip: true }), Plot.ruleX([0])],
    });
  const tops = roundsOf(t, ["wind"]).filter((x) => x.details.top_maker).map((x) => `round ${x.period}: ${x.details.top_maker![0]} ${pct(x.details.top_maker![1])}`);
  return { title, render, tops };
}
