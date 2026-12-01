// The Wattlas profitability model for one representative project, in the
// browser. Mirrors pipeline/src/mastr_radar/profitability.py (cashflows,
// _merchant) so the tornado can move more inputs than the published cases,
// using only the assumptions and the merchant path in costs/profitability.json.

export interface Merchant {
  years: number[];
  baseload: number[];
  wind_onshore: number[];
  solar: number[];
  low?: number[];
  high?: number[];
  capture_rate: Record<string, number>;
  start_year?: number;
  actual_until?: number | null;
  source: string;
  method: string;
}

export type Case = "award" | "merchant" | "ppa";

export interface ModelInputs {
  kind: "wind" | "solar";
  capex: number; // €/kW(p)
  ct: number; // received award value, ct/kWh
  energy: number; // full-load hours (wind) or kWh/kWp (solar)
  opex: number[]; // €/kW(p)/yr per EEG year
  opexInflation: number;
  degradation: number;
  years: number;
  lifeYears: number;
  market: (year: number) => number | null; // ct/kWh the technology earns in a calendar year
  marketScale: number;
  start: number; // first calendar year of operation
  merchant: boolean; // full life: EEG years at max(award, market), then a tail
  tail: "merchant" | "ppa"; // after the EEG years
  ppaDiscount: number;
  debtShare: number;
  debtRate: number;
  debtYears: number;
  wacc: number;
  hurdles: { regulated: number; contracted: number; merchant: number };
  marketingCt: number; // direct marketing and balancing, ct/kWh
  leaseShare: number; // lease as share of revenue above the award level
}

const npv = (r: number, cfs: number[]) => cfs.reduce((s, cf, t) => s + cf / (1 + r) ** t, 0);

export function irr(cfs: number[]): number | null {
  let lo = -0.5;
  let hi = 1.0;
  let fLo = npv(lo, cfs);
  if (fLo * npv(hi, cfs) > 0) return null;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const f = npv(mid, cfs);
    if (Math.abs(f) < 1e-7) break;
    if (fLo * f < 0) hi = mid;
    else { lo = mid; fLo = f; }
  }
  return (lo + hi) / 2;
}

/** ct/kWh per calendar year from the published merchant path (clamped to its years). */
export function marketFn(m: Merchant | null | undefined, kind: "wind" | "solar"): (y: number) => number | null {
  if (!m) return () => null;
  const s = kind === "wind" ? m.wind_onshore : m.solar;
  return (y) => {
    const i = Math.min(Math.max(y - m.years[0], 0), m.years.length - 1);
    return s[i] != null ? s[i] / 10 : null;
  };
}

export function run(m: ModelInputs): { project: number | null; equity: number | null; hurdle: number | null } {
  const mk = (t: number) => {
    const v = m.market(m.start + t);
    return v == null ? null : v * m.marketScale;
  };
  const floorRev: number[] = [];
  const rev: number[] = [];
  const upRev: number[] = [];
  const tailRev: number[] = [];
  const net = m.opex.map((o, t) => {
    const p = m.merchant ? Math.max(m.ct, mk(t) ?? 0) : m.ct;
    const e = m.energy * (1 - m.degradation) ** t;
    floorRev.push(e * m.ct / 100);
    upRev.push(e * (p - m.ct) / 100);
    tailRev.push(0);
    rev.push(e * p / 100);
    return e * p / 100 - o - e * m.marketingCt / 100 - m.leaseShare * e * (p - m.ct) / 100;
  });
  if (m.merchant) {
    const last = m.opex.at(-1)!;
    for (let i = 0; i < m.lifeYears - m.years; i++) {
      const p = mk(m.years + i);
      if (p == null) break;
      const r = m.energy * (1 - m.degradation) ** (m.years + i) * p * (m.tail === "ppa" ? 1 - m.ppaDiscount : 1) / 100;
      floorRev.push(0);
      upRev.push(0);
      tailRev.push(r);
      rev.push(r);
      const eT = m.energy * (1 - m.degradation) ** (m.years + i);
      net.push(r - last * (1 + m.opexInflation) ** (i + 1) - eT * m.marketingCt / 100 - m.leaseShare * Math.max(0, r - eT * m.ct / 100));
    }
  }
  const debt = m.debtShare * m.capex;
  const service = m.debtRate ? (debt * m.debtRate) / (1 - (1 + m.debtRate) ** -m.debtYears) : debt / m.debtYears;
  // hurdle IRR: each stream's hurdle weighted by its share of revenue (PV at the regulated hurdle)
  const h = m.hurdles;
  const pv = (xs: number[]) => xs.reduce((s, x, t) => s + x / (1 + h.regulated) ** (t + 1), 0);
  const pvAll = pv(rev);
  const tailH = m.tail === "ppa" ? h.contracted : h.merchant;
  const hurdle = !m.merchant ? h.regulated : pvAll > 0 ? (h.regulated * pv(floorRev) + h.merchant * pv(upRev) + tailH * pv(tailRev)) / pvAll : null;
  return {
    hurdle,
    project: irr([-m.capex, ...net]),
    equity: irr([-(m.capex - debt), ...net.map((cf, t) => cf - (t < m.debtYears ? service : 0))]),
  };
}

const START = 2026; // the pipeline's sensitivity indexes opex from 2026

/** Base inputs for the representative project, as the pipeline builds them. */
export function baseInputs(
  kind: "wind" | "solar",
  rep: Record<string, number>,
  a: Record<string, unknown>,
  merchant: Merchant | null,
  mode: Case,
  opexScale = 1,
  inflation?: number,
): ModelInputs {
  const n = (k: string) => a[k] as number;
  const infl = inflation ?? n("opex_inflation");
  const years = n("years");
  const opex =
    kind === "wind"
      ? Array.from({ length: years }, (_, t) => {
          const o = a.opex_eur_kw as { years_1_10: number; years_11_20: number; year: number };
          return (t < 10 ? o.years_1_10 : o.years_11_20) * opexScale * (1 + infl) ** (START + t - o.year);
        })
      : Array.from({ length: years }, (_, t) => n("opex_eur_kwp") * opexScale * (1 + infl) ** (START + t - 2024));
  return {
    kind,
    capex: rep.capex,
    ct: rep.ct,
    energy: kind === "wind" ? rep.flh : rep.yield,
    opex,
    opexInflation: infl,
    degradation: kind === "wind" ? 0 : n("degradation"),
    years,
    lifeYears: n("life_years") ?? years,
    market: marketFn(merchant, kind),
    marketScale: 1,
    start: START,
    merchant: mode !== "award" && !!merchant,
    tail: mode === "ppa" ? "ppa" : "merchant",
    ppaDiscount: n("ppa_discount") ?? 0.1,
    debtShare: n("debt_share"),
    debtRate: n("debt_rate"),
    debtYears: n("debt_years"),
    wacc: n("wacc_nominal"),
    marketingCt: n("marketing_ct") ?? 0,
    leaseShare: n("lease_share") ?? 0,
    hurdles: (a.hurdles as ModelInputs["hurdles"]) ?? { regulated: n("wacc_nominal"), contracted: n("wacc_nominal") + 0.01, merchant: n("wacc_nominal") + 0.025 },
  };
}

export interface TornadoRow {
  driver: string;
  low: string; // label of the low input
  high: string;
  project: [number | null, number | null]; // IRR at low input, at high input
  equity: [number | null, number | null];
}

/** One row per input: IRR with that input at its low and its high value. */
export function tornado(
  kind: "wind" | "solar",
  rep: Record<string, number>,
  a: Record<string, unknown>,
  merchant: Merchant | null,
  mode: Case = "merchant",
): { base: { project: number | null; equity: number | null; hurdle: number | null }; rows: TornadoRow[] } {
  const b = baseInputs(kind, rep, a, merchant, mode);
  const infl = b.opexInflation;
  const both = (lo: Partial<ModelInputs>, hi: Partial<ModelInputs>) => {
    const l = run({ ...b, ...lo });
    const h = run({ ...b, ...hi });
    return { project: [l.project, h.project] as [number | null, number | null], equity: [l.equity, h.equity] as [number | null, number | null] };
  };
  const r0 = (v: number) => `${Math.round(v)}`;
  const rows: TornadoRow[] = [
    { driver: kind === "wind" ? "Wind yield ±10 %" : "Solar yield ±10 %", low: `${r0(b.energy * 0.9)}`, high: `${r0(b.energy * 1.1)}`, ...both({ energy: b.energy * 0.9 }, { energy: b.energy * 1.1 }) },
    { driver: "Award value ±0.5 ct", low: `${(b.ct - 0.5).toFixed(2)} ct`, high: `${(b.ct + 0.5).toFixed(2)} ct`, ...both({ ct: b.ct - 0.5 }, { ct: b.ct + 0.5 }) },
    { driver: "Capex ±10 %", low: `${r0(b.capex * 0.9)} €`, high: `${r0(b.capex * 1.1)} €`, ...both({ capex: b.capex * 0.9 }, { capex: b.capex * 1.1 }) },
    { driver: "Opex ±20 %", low: "−20 %", high: "+20 %", ...both(baseInputs(kind, rep, a, merchant, mode, 0.8), baseInputs(kind, rep, a, merchant, mode, 1.2)) },
    { driver: "Interest ±1 pt", low: `${((b.debtRate - 0.01) * 100).toFixed(1)} %`, high: `${((b.debtRate + 0.01) * 100).toFixed(1)} %`, ...both({ debtRate: b.debtRate - 0.01 }, { debtRate: b.debtRate + 0.01 }) },
    { driver: "Debt share ±10 pt", low: `${Math.round((b.debtShare - 0.1) * 100)} %`, high: `${Math.round(Math.min(0.9, b.debtShare + 0.1) * 100)} %`, ...both({ debtShare: b.debtShare - 0.1 }, { debtShare: Math.min(0.9, b.debtShare + 0.1) }) },
    { driver: "Opex inflation 1–3 %", low: `${((infl - 0.01) * 100).toFixed(0)} %`, high: `${((infl + 0.01) * 100).toFixed(0)} %`, ...both(baseInputs(kind, rep, a, merchant, mode, 1, infl - 0.01), baseInputs(kind, rep, a, merchant, mode, 1, infl + 0.01)) },
  ];
  if (b.merchant) {
    rows.push({ driver: "Market price ±20 %", low: "−20 %", high: "+20 %", ...both({ marketScale: 0.8 }, { marketScale: 1.2 }) });
    rows.push({ driver: "Lease share 4–12 %", low: "4 %", high: "12 %", ...both({ leaseShare: 0.04 }, { leaseShare: 0.12 }) });
    rows.push({ driver: "Marketing 0.1–0.5 ct", low: "0.1 ct", high: "0.5 ct", ...both({ marketingCt: 0.1 }, { marketingCt: 0.5 }) });
    if (b.tail === "ppa") rows.push({ driver: "PPA discount 0–20 %", low: "0 %", high: "20 %", ...both({ ppaDiscount: 0 }, { ppaDiscount: 0.2 }) });
    rows.push({ driver: `Life ${b.lifeYears} ±5 y (lease)`, low: `${b.lifeYears - 5} y`, high: `${b.lifeYears + 5} y`, ...both({ lifeYears: b.lifeYears - 5 }, { lifeYears: b.lifeYears + 5 }) });
  }
  return { base: run(b), rows };
}
