"""France: tender economics per CRE round (contract fr-0.4).

A representative 1 MW project per round: the round's award price for the CfD
years, then a merchant tail; capacity factor from the register (recent sites,
real fed-in energy). Returns project IRR (pre-tax, nominal, unlevered), NPV at
the hurdle, break-even capex and sensitivities for the latest round.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd
import yaml

CONFIG = Path(__file__).resolve().parents[2] / "config" / "fr_economics.yaml"


def load_config(path: Path = CONFIG) -> dict | None:
    return yaml.safe_load(path.read_text()) if path.exists() else None


def irr(cash: list[float]) -> float | None:
    lo, hi = -0.5, 1.0

    def npv(r: float) -> float:
        return sum(c / (1 + r) ** t for t, c in enumerate(cash))

    if npv(lo) * npv(hi) > 0:
        return None
    for _ in range(200):
        mid = (lo + hi) / 2
        if npv(lo) * npv(mid) <= 0:
            hi = mid
        else:
            lo = mid
    return round((lo + hi) / 2, 4)


def cashflows(
    p: dict,
    price: float,
    cf: float,
    infl: float,
    capex: float | None = None,
    tail: float | None = None,
) -> list[float]:
    """Per kW. Year 0 = award; capex spread over the build years; operation after."""
    capex = p["capex_eur_kw"] if capex is None else capex
    tail = p["tail_price_eur_mwh"] if tail is None else tail
    b = p["build_years"]
    cash = [0.0] * (b + p["life_years"] + 1)
    for t in range(b):
        cash[t + 1] -= capex / b
    for k in range(p["life_years"]):
        t = b + 1 + k
        mwh = cf * 8.76 * (1 - p["degradation"]) ** k  # MWh per kW per year
        pr = price if k < p["cfd_years"] else tail * (1 + infl) ** (t - 1)
        cost = (p["opex_eur_kw_yr"] + p["tax_eur_kw_yr"]) * (1 + infl) ** (t - 1)
        op = mwh * pr - cost
        if k >= p["cfd_years"] and op < 0:
            op = 0.0  # after the CfD a plant closes rather than run at a loss
        cash[t] += op
    return cash


def npv_at(cash: list[float], r: float) -> float:
    return sum(c / (1 + r) ** t for t, c in enumerate(cash))


def breakeven_capex(p: dict, price: float, cf: float, infl: float) -> float:
    lo, hi = 100.0, 5000.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if npv_at(cashflows(p, price, cf, infl, capex=mid), p["hurdle"]) > 0:
            lo = mid
        else:
            hi = mid
    return round(lo)


def capacity_factors(units: pd.DataFrame | None, as_of) -> dict[str, float | None]:
    out: dict[str, float | None] = {"wind": None, "solar_ground": None, "solar_roof": None}
    if units is None or units.empty:
        return out
    u = units[~units["is_small_aggregate"]].copy()
    d = pd.to_datetime(u["commissioning_date"], errors="coerce")
    ts = pd.Timestamp(as_of)
    u = u[(d < ts - pd.DateOffset(months=18)) & (d >= ts - pd.DateOffset(years=7))]
    u = u[u["energy_injected_kwh"] > 0]
    u["cf"] = u["energy_injected_kwh"] / (u["capacity_kw"] * 8760)
    if u["cf"].median() > 5:
        u["cf"] /= 1000
    u = u[(u["cf"] > 0.03) & (u["cf"] < 0.6)]

    def w(x: pd.DataFrame) -> float | None:
        return (
            round(float(np.average(x["cf"], weights=x["capacity_kw"])), 4) if len(x) >= 10 else None
        )

    out["wind"] = w(u[u["technology"] == "wind_onshore"])
    sol = u[u["technology"] == "solar"]
    out["solar_ground"] = w(sol[sol["capacity_kw"] >= 5000])
    out["solar_roof"] = w(sol[(sol["capacity_kw"] >= 500) & (sol["capacity_kw"] < 5000)])
    return out


FALLBACK_CF = {"wind": 0.24, "solar_ground": 0.145, "solar_roof": 0.13}


def build(cfg: dict, rounds: list[dict], units: pd.DataFrame | None, as_of) -> dict:
    infl = cfg["inflation"]
    cfs = capacity_factors(units, as_of)
    fams = []
    for fam, p in cfg["families"].items():
        cf = cfs.get(fam) or FALLBACK_CF[fam]
        rs = sorted((r for r in rounds if r["family"] == fam), key=lambda r: r["period"])
        rows = []
        for r in rs:
            cash = cashflows(p, r["award_price"], cf, infl)
            rows.append(
                {
                    "period": r["period"],
                    "result_date": str(r["result_date"]),
                    "award_price": r["award_price"],
                    "irr": irr(cash),
                    "npv_eur_kw": round(npv_at(cash, p["hurdle"])),
                    "breakeven_capex": breakeven_capex(p, r["award_price"], cf, infl),
                }
            )
        sens = []
        if rs:
            last = rs[-1]["award_price"]
            base = irr(cashflows(p, last, cf, infl))
            for name, kw in (
                ("Capex −10%", {"capex": p["capex_eur_kw"] * 0.9}),
                ("Capex +10%", {"capex": p["capex_eur_kw"] * 1.1}),
                ("Yield −10%", {"cf_mult": 0.9}),
                ("Yield +10%", {"cf_mult": 1.1}),
                ("Tail price −20 €/MWh", {"tail": max(0, p["tail_price_eur_mwh"] - 20)}),
                ("Tail price +20 €/MWh", {"tail": p["tail_price_eur_mwh"] + 20}),
                ("Award −5 €/MWh", {"price": last - 5}),
            ):
                c2 = cf * kw.get("cf_mult", 1)
                v = irr(
                    cashflows(
                        p,
                        kw.get("price", last),
                        c2,
                        infl,
                        capex=kw.get("capex"),
                        tail=kw.get("tail"),
                    )
                )
                sens.append(
                    {
                        "case": name,
                        "irr": v,
                        "delta": None if v is None or base is None else round(v - base, 4),
                    }
                )
        fams.append(
            {
                "family": fam,
                "label": p["label"],
                "assumptions": {k: v for k, v in p.items() if k != "label"},
                "capacity_factor": cf,
                "cf_from_register": cfs.get(fam) is not None,
                "rounds": rows,
                "sensitivities": sens,
            }
        )
    return {"inflation": infl, "hurdle_source": cfg.get("hurdle_source"), "families": fams}
