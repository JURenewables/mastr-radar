// The Wattlas profitability model for one representative project, in the
// browser. Mirrors pipeline/src/mastr_radar/profitability.py (cashflows,
// _sensitivity) so the tornado can move more inputs than the published
// cases, using only the assumptions in costs/profitability.json.

export interface ModelInputs {
  kind: "wind" | "solar";
  capex: number; // €/kW(p)
  ct: number; // received value, ct/kWh
  energy: number; // full-load hours (wind) or kWh/kWp (solar)
  opex: number[]; // €/kW(p)/yr per EEG year, before inflation step
  opexInflation: number;
  degradation: number;
  years: number;
  lifeYears: number;
  marketCt: number | null; // ct/kWh after the EEG years (full-life case)
  extraLife: boolean;
  debtShare: number;
  debtRate: number;
  debtYears: number;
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

export function run(m: ModelInputs): { project: number | null; equity: number | null } {
  const net = m.opex.map((o, t) => m.energy * (1 - m.degradation) ** t * m.ct / 100 - o);
  if (m.extraLife && m.marketCt != null) {
    const last = m.opex.at(-1)!;
    for (let i = 0; i < m.lifeYears - m.years; i++) {
      net.push(m.energy * (1 - m.degradation) ** (m.years + i) * m.marketCt / 100 - last * (1 + m.opexInflation) ** (i + 1));
    }
  }
  const debt = m.debtShare * m.capex;
  const service = m.debtRate ? (debt * m.debtRate) / (1 - (1 + m.debtRate) ** -m.debtYears) : debt / m.debtYears;
  return {
    project: irr([-m.capex, ...net]),
    equity: irr([-(m.capex - debt), ...net.map((cf, t) => cf - (t < m.debtYears ? service : 0))]),
  };
}

/** Base inputs for the representative project, as the pipeline builds them. */
export function baseInputs(
  kind: "wind" | "solar",
  rep: Record<string, number>,
  a: Record<string, unknown>,
  marketCt: number | null,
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
          return (t < 10 ? o.years_1_10 : o.years_11_20) * opexScale * (1 + infl) ** (2026 + t - o.year);
        })
      : Array.from({ length: years }, (_, t) => n("opex_eur_kwp") * opexScale * (1 + infl) ** (2026 + t - 2024));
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
    marketCt,
    extraLife: false,
    debtShare: n("debt_share"),
    debtRate: n("debt_rate"),
    debtYears: n("debt_years"),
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
  marketCt: number | null,
): { base: { project: number | null; equity: number | null }; rows: TornadoRow[] } {
  const b = baseInputs(kind, rep, a, marketCt);
  const infl = b.opexInflation;
  const both = (lo: Partial<ModelInputs> | ModelInputs, hi: Partial<ModelInputs> | ModelInputs) => {
    const l = run({ ...b, ...lo });
    const h = run({ ...b, ...hi });
    return { project: [l.project, h.project] as [number | null, number | null], equity: [l.equity, h.equity] as [number | null, number | null] };
  };
  const pctTxt = (v: number) => `${Math.round(v)}`;
  const rows: TornadoRow[] = [
    { driver: kind === "wind" ? "Wind yield ±10 %" : "Solar yield ±10 %", low: `${pctTxt(b.energy * 0.9)} ${kind === "wind" ? "h" : "kWh/kWp"}`, high: `${pctTxt(b.energy * 1.1)}`, ...both({ energy: b.energy * 0.9 }, { energy: b.energy * 1.1 }) },
    { driver: "Award value ±0.5 ct", low: `${(b.ct - 0.5).toFixed(2)} ct`, high: `${(b.ct + 0.5).toFixed(2)} ct`, ...both({ ct: b.ct - 0.5 }, { ct: b.ct + 0.5 }) },
    { driver: "Capex ±10 %", low: `${pctTxt(b.capex * 0.9)} €`, high: `${pctTxt(b.capex * 1.1)} €`, ...both({ capex: b.capex * 0.9 }, { capex: b.capex * 1.1 }) },
    { driver: "Opex ±20 %", low: "−20 %", high: "+20 %", ...both(baseInputs(kind, rep, a, marketCt, 0.8), baseInputs(kind, rep, a, marketCt, 1.2)) },
    { driver: "Interest ±1 pt", low: `${((b.debtRate - 0.01) * 100).toFixed(1)} %`, high: `${((b.debtRate + 0.01) * 100).toFixed(1)} %`, ...both({ debtRate: b.debtRate - 0.01 }, { debtRate: b.debtRate + 0.01 }) },
    { driver: "Debt share ±10 pt", low: `${Math.round((b.debtShare - 0.1) * 100)} %`, high: `${Math.round(Math.min(0.9, b.debtShare + 0.1) * 100)} %`, ...both({ debtShare: b.debtShare - 0.1 }, { debtShare: Math.min(0.9, b.debtShare + 0.1) }) },
    { driver: "Opex inflation 1–3 %", low: `${((infl - 0.01) * 100).toFixed(0)} %`, high: `${((infl + 0.01) * 100).toFixed(0)} %`, ...both(baseInputs(kind, rep, a, marketCt, 1, infl - 0.01), baseInputs(kind, rep, a, marketCt, 1, infl + 0.01)) },
  ];
  if (marketCt != null && b.lifeYears > b.years) {
    const ext = run({ ...b, extraLife: true });
    rows.push({ driver: `Life ${b.years} → ${b.lifeYears} y (lease)`, low: `${b.years} y`, high: `${b.lifeYears} y at ${marketCt.toFixed(1)} ct`, project: [run(b).project, ext.project], equity: [run(b).equity, ext.equity] });
  }
  return { base: run(b), rows };
}
