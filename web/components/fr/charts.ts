"use client";

// France charts and the figures their headlines state. Shared by the /fr pages
// and the France report, so both always say the same thing.
import * as Plot from "@observablehq/plot";

import { FR_LABEL, type FrData, type FrFocus, type FrTech, frColor, gw, sum } from "@/lib/fr";
import { cssVar } from "@/lib/theme";

const axis = () => ({ fontFamily: "var(--font-sans)", fontSize: "11px", color: cssVar("--ink-muted") });
const L = (t: string) => FR_LABEL[t as FrTech];
const EC_NAME: Partial<Record<FrTech, string[]>> = { solar: ["Solar", "Solar AC", "Solar DC"], wind_onshore: ["Wind onshore"], wind_offshore: ["Wind offshore"] };
type R = (width: number) => SVGSVGElement | HTMLElement;
const colour = (techs: FrTech[], legend = true) => ({ domain: techs.map((t) => FR_LABEL[t]), range: techs.map(frColor), legend });

// ---------- build-out ----------
export function buildout(d: FrData, techs: FrTech[], from = 2010) {
  const o = d.overview;
  const year = Number(o.as_of.slice(0, 4));
  const rows = o.by_year.filter((r) => techs.includes(r.technology) && r.year >= from);
  const lead = techs[0];
  const own = rows.filter((r) => r.technology === lead);
  const last = own.find((r) => r.year === year - 1);
  const best = own.filter((r) => r.year < year).sort((a, b) => b.mw - a.mw)[0];
  const record = !!last && !!best && last.mw >= best.mw;
  const title = last ? `${FR_LABEL[lead]} added ${gw(last.mw)} in ${year - 1}${record ? ", a record" : best ? `; the record is ${gw(best.mw)} (${best.year})` : ""}` : `${FR_LABEL[lead]} build-out by year`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 300,
      style: axis(),
      marginLeft: 46,
      x: { label: null, tickFormat: (y: number) => (width < 520 && y % 2 ? "" : String(y)) },
      y: { label: "GW", grid: true, tickFormat: (v: number) => (v / 1000).toLocaleString("en-GB") },
      color: colour(techs),
      marks: [Plot.barY(rows, { x: "year", y: "mw", fill: (r) => L(r.technology), tip: true, title: (r) => `${L(r.technology)} ${r.year}: ${gw(r.mw)} (${r.sites.toLocaleString("en-GB")} sites)` }), Plot.ruleY([0])],
    });
  return { rows, last, best, record, title, render };
}

/** Additions in the first months of the snapshot year vs the same months a year before. */
export function ytd(d: FrData, t: FrTech) {
  const o = d.overview;
  const year = Number(o.as_of.slice(0, 4));
  const m = Number(o.as_of.slice(5, 7));
  const f = (y: number) => sum(o.by_month.filter((r) => r.technology === t && r.month.startsWith(`${y}-`) && Number(r.month.slice(5)) <= m).map((r) => r.mw));
  return { now: f(year), before: f(year - 1), year, monthName: new Date(`${o.as_of}T00:00:00`).toLocaleDateString("en-GB", { month: "short" }) };
}

// ---------- targets ----------
export function targets(d: FrData, techs: FrTech[]) {
  const ip = d.overview.market?.installed_gw;
  const tg = d.overview.targets;
  if (!ip) return null;
  const rows = techs.flatMap((t) => {
    const s = ip.series.find((x) => (EC_NAME[t] ?? []).includes(x.name));
    return s ? ip.years.map((y, i) => ({ t, year: Number(y), gw: s.data[i] as number })).filter((r) => r.gw != null && r.year >= 2014) : [];
  });
  const bands = techs.flatMap((t) => {
    const v = tg?.[t]?.["2028"];
    return Array.isArray(v) ? [{ t, lo: v[0], hi: v[1] }] : [];
  });
  if (!rows.length || !bands.length) return null;
  const per = bands.map((b) => {
    const last = rows.filter((r) => r.t === b.t).at(-1);
    return last ? { t: b.t, last, need: (b.lo - last.gw) / Math.max(1, 2028 - last.year), lo: b.lo, hi: b.hi } : null;
  }).filter((x) => x !== null);
  if (!per.length) return null;
  const p0 = per[0];
  const title = `${FR_LABEL[p0.t]} stood at ${p0.last.gw.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW in ${p0.last.year}; the PPE2 floor for 2028 needs ${p0.need.toLocaleString("en-GB", { maximumFractionDigits: 1 })} GW a year`;
  const source = `Source: Energy-Charts (Fraunhofer ISE), installed capacity France at year end (solar in AC), CC BY 4.0; targets: ${tg.source ?? "PPE2"}.`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 300,
      style: axis(),
      marginRight: 96,
      x: { label: null, domain: [2014, 2029], tickFormat: (y: number) => String(y) },
      y: { label: "GW", grid: true },
      marks: [
        Plot.rect(bands, { x1: 2027.6, x2: 2028.4, y1: "lo", y2: "hi", fill: (b) => frColor(b.t), fillOpacity: 0.3 }),
        Plot.text(bands, { x: 2028.4, y: "hi", text: (b) => `2028: ${b.lo}–${b.hi}`, textAnchor: "start", dx: 4, fontSize: 11 }),
        Plot.line(rows, { x: "year", y: "gw", z: "t", stroke: (r) => frColor(r.t), strokeWidth: 2.5 }),
        Plot.text(rows.filter((r, _i, a) => a.findLast((x) => x.t === r.t) === r), { x: "year", y: "gw", text: (r) => L(r.t), dx: 6, dy: -8, textAnchor: "start", fontWeight: 700, fontSize: 11 }),
        Plot.ruleY([0]),
      ],
    });
  return { per, title, source, render };
}

// ---------- months ----------
export function months(d: FrData, techs: FrTech[]) {
  const rows = d.overview.by_month.filter((r) => techs.includes(r.technology));
  const domain = [...new Set(rows.map((r) => r.month))].sort();
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 260,
      style: axis(),
      marginLeft: 46,
      x: { label: null, domain, tickFormat: (m: string) => (m.endsWith("-01") ? m.slice(0, 4) : "") },
      y: { label: "MW", grid: true },
      color: colour(techs),
      marks: [Plot.barY(rows, { x: "month", y: "mw", fill: (r) => L(r.technology), tip: true, title: (r) => `${L(r.technology)} ${r.month}: ${gw(r.mw)}` }), Plot.ruleY([0])],
    });
  return { rows, years: Math.round(domain.length / 12), render };
}

// ---------- map ----------
export function depMap(d: FrData, t: FrTech) {
  const deps = d.overview.departments.filter((x) => x.area_km2);
  const val = new Map(deps.map((x) => [x.code, ((x.mw[t] ?? 0) / (x.area_km2 as number)) * 1000]));
  const top = [...deps].sort((a, b) => (b.mw[t] ?? 0) - (a.mw[t] ?? 0)).slice(0, 8);
  const share = sum(top.map((x) => x.mw[t] ?? 0)) / Math.max(1, sum(deps.map((x) => x.mw[t] ?? 0)));
  const title = `${FR_LABEL[t]} is ${share >= 0.4 ? "concentrated" : "spread out"}: the top 8 departments hold ${Math.round(share * 100)}% of mainland capacity`;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: Math.min(520, width * 0.95),
      style: axis(),
      projection: { type: "conic-conformal", parallels: [44, 49], rotate: [-3, 0], domain: d.geo },
      color: { type: "sqrt", range: ["#eef3f1", frColor(t)], legend: true, label: "MW per 1,000 km²" },
      marks: [
        Plot.geo(d.geo.features, {
          fill: (f: GeoJSON.Feature) => val.get(String(f.properties?.code)) ?? 0,
          stroke: "white",
          strokeWidth: 0.5,
          title: (f: GeoJSON.Feature) => `${f.properties?.name} (${f.properties?.code}): ${gw(deps.find((y) => y.code === String(f.properties?.code))?.mw[t] ?? 0)}`,
          tip: true,
        }),
      ],
    });
  return { top, share, title, render };
}

// ---------- regions ----------
export function regions(d: FrData, techs: FrTech[]) {
  const rows = d.overview.regions.flatMap((r) => techs.map((t) => ({ region: r.region, t, mw: r.mw[t] ?? 0 }))).filter((r) => r.mw > 0);
  const tot = (reg: string) => sum(rows.filter((r) => r.region === reg).map((r) => r.mw));
  const order = [...new Set(rows.map((r) => r.region))].sort((a, b) => tot(b) - tot(a));
  const title = order.length ? `${order[0]} leads with ${gw(tot(order[0]))}${order[1] ? `, ahead of ${order[1]} (${gw(tot(order[1]))})` : ""}` : "Capacity by region";
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 26 * order.length + 40,
      style: axis(),
      marginLeft: width < 520 ? 150 : 190,
      x: { label: "GW", grid: true, tickFormat: (v: number) => (v / 1000).toLocaleString("en-GB") },
      y: { label: null, domain: order },
      color: colour(techs),
      marks: [Plot.barX(rows, { y: "region", x: "mw", fill: (r) => L(r.t), tip: true, title: (r) => `${r.region} · ${L(r.t)}: ${gw(r.mw)}` }), Plot.ruleX([0])],
    });
  return { order, title, render };
}

// ---------- sizes ----------
const BIG = ["1–5 MW", "5–10 MW", "10–50 MW", "≥ 50 MW"];
export function sizes(d: FrData, techs: FrTech[]) {
  const sb = d.overview.size_bands;
  const ts = techs.filter((t) => sb.some((r) => r.technology === t && r.mw > 0));
  const rows = sb.filter((r) => ts.includes(r.technology)).map((r) => ({ ...r, share: r.mw / Math.max(1, sum(sb.filter((x) => x.technology === r.technology).map((x) => x.mw))) }));
  const bands = [...new Set(sb.map((r) => r.band))];
  const bigShare = (t: FrTech) => sum(rows.filter((r) => r.technology === t && BIG.includes(r.band)).map((r) => r.share));
  const t0 = ts[0];
  const title = t0 ? `Sites of 1 MW and more hold ${Math.round(bigShare(t0) * 100)}% of dated ${FR_LABEL[t0].toLowerCase()} capacity` : "Capacity by site size";
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 70 * ts.length + 50,
      style: axis(),
      marginLeft: 100,
      x: { label: "share of capacity", tickFormat: "%", grid: true },
      y: { label: null, domain: ts.map((t) => FR_LABEL[t]) },
      color: { domain: bands, scheme: "greens", legend: true },
      marks: [Plot.barX(rows, Plot.stackX({ y: (r) => L(r.technology), x: "share", fill: "band", order: bands, tip: true, title: (r) => `${L(r.technology)} ${r.band}: ${gw(r.mw)}, ${r.sites.toLocaleString("en-GB")} sites` }))],
    });
  return { ts, bigShare, title, render };
}

// ---------- grid level ----------
export function voltage(d: FrData, techs: FrTech[]) {
  const level = (v: string) => (/^BT/i.test(v) ? "Low voltage (BT)" : /^HTA/i.test(v) ? "Medium voltage (HTA)" : "High voltage (HTB, ≥ 63 kV)");
  const order = ["Low voltage (BT)", "Medium voltage (HTA)", "High voltage (HTB, ≥ 63 kV)"];
  const m = new Map<string, { t: FrTech; level: string; mw: number }>();
  for (const r of d.overview.voltage.filter((x) => techs.includes(x.technology))) {
    const k = `${r.technology}|${level(r.voltage)}`;
    const e = m.get(k) ?? { t: r.technology, level: level(r.voltage), mw: 0 };
    e.mw += r.mw;
    m.set(k, e);
  }
  const rows = [...m.values()].map((r) => ({ ...r, share: r.mw / Math.max(1, sum([...m.values()].filter((x) => x.t === r.t).map((x) => x.mw))) }));
  const ts = techs.filter((t) => rows.some((r) => r.t === t));
  const mvShare = (t: FrTech) => rows.find((r) => r.t === t && r.level === order[1])?.share ?? 0;
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 60 * ts.length + 50,
      style: axis(),
      marginLeft: 100,
      x: { label: "share of capacity", tickFormat: "%", grid: true },
      y: { label: null, domain: ts.map((t) => FR_LABEL[t]) },
      color: { domain: order, range: ["#a7f3d0", "#10b981", "#065f46"], legend: true },
      marks: [Plot.barX(rows, Plot.stackX({ y: (r) => L(r.t), x: "share", fill: "level", order, tip: true, title: (r) => `${L(r.t)} · ${r.level}: ${gw(r.mw)}` }))],
    });
  return { ts, mvShare, render };
}

// ---------- yield ----------
export function yields(d: FrData, techs: FrTech[]) {
  const ts: FrTech[] = techs.filter((t) => t === "solar" || t === "wind_onshore");
  const cf = d.overview.capacity_factors;
  const rows = cf.filter((r) => ts.includes(r.technology) && r.region);
  if (!rows.length) return null;
  const nat = (t: FrTech) => cf.find((r) => r.technology === t && !r.region)?.cf ?? 0;
  const t0 = ts[0];
  const own = rows.filter((r) => r.technology === t0).sort((a, b) => b.cf - a.cf);
  const best = own[0];
  const worst = own.at(-1)!;
  const title = `${FR_LABEL[t0]} runs at ${Math.round(nat(t0) * 100)}% of capacity on average; best region ${best.region} at ${Math.round(best.cf * 100)}%`;
  const domain = own.map((r) => r.region as string);
  const render: R = (width) =>
    Plot.plot({
      width,
      height: 26 * new Set(rows.map((r) => r.region)).size + 50,
      style: axis(),
      marginLeft: width < 520 ? 150 : 190,
      x: { label: "capacity factor", tickFormat: "%", grid: true },
      y: { label: null, domain: [...domain, ...[...new Set(rows.map((r) => r.region as string))].filter((x) => !domain.includes(x))] },
      color: colour(ts, ts.length > 1),
      marks: [Plot.dot(rows, { y: "region", x: "cf", fill: (r) => L(r.technology), r: 6, tip: true, title: (r) => `${r.region} · ${L(r.technology)}: ${Math.round(r.cf * 1000) / 10}% (${r.sites} sites)` })],
    });
  return { nat, best, worst, title, render, t0 };
}

// ---------- market ----------
export function market(d: FrData, focus: FrFocus) {
  const m = d.overview.market?.monthly ?? [];
  if (!m.length) return null;
  const keys: ("base" | "solar" | "wind")[] = focus === "solar" ? ["base", "solar"] : focus === "wind" ? ["base", "wind"] : ["base", "solar", "wind"];
  const label = { base: "Baseload", solar: "Solar capture", wind: "Wind capture" };
  const rows = m.flatMap((r) => keys.map((k) => ({ month: new Date(`${r.month}-01T00:00:00`), k: label[k], v: r[k] }))).filter((r) => r.v != null);
  const last12 = m.slice(-12);
  const avg = (k: "base" | "solar" | "wind") => {
    const xs = last12.map((r) => r[k]).filter((v): v is number => v != null);
    return xs.length ? sum(xs) / xs.length : NaN;
  };
  const rate = (k: "solar" | "wind") => avg(k) / avg("base");
  const negative = sum(last12.map((r) => r.negative_hours));
  const k0 = focus === "wind" ? "wind" : "solar";
  const title = `${k0 === "wind" ? "Wind" : "Solar"} earned ${Math.round(rate(k0) * 100)}% of the baseload price over the last 12 months`;
  const render: R = (width) => {
    const color = { base: cssVar("--ink"), solar: frColor("solar"), wind: frColor("wind_onshore") };
    return Plot.plot({
      width,
      height: 280,
      style: axis(),
      marginRight: width < 520 ? 10 : 96,
      y: { label: "€/MWh", grid: true },
      x: { label: null },
      color: { domain: keys.map((k) => label[k]), range: keys.map((k) => color[k]), legend: width < 520 },
      marks: [
        Plot.line(rows, { x: "month", y: "v", stroke: "k", strokeWidth: 2.2, tip: true }),
        width >= 520 ? Plot.text(rows, Plot.selectLast({ x: "month", y: "v", z: "k", text: "k", fill: "k", dx: 6, textAnchor: "start", fontWeight: 700, fontSize: 11 })) : null,
        Plot.ruleY([0]),
      ],
    });
  };
  return { avg, rate, negative, title, render, months: m.length };
}
