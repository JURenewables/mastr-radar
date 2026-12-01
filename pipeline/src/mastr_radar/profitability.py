"""Profitability of awarded projects (contract v1.12, WP95; merchant path v1.20).

auctions/awards.json, auctions/solar_awards.json, auctions/solar.json and
costs/costs.json + config/profitability.yaml → costs/profitability.json.

Part of station 3. For every award with the needed inputs: estimated
investment, revenue, project and equity IRR (nominal, pre-tax) and NPV per kW
("value"). An illustration with stated assumptions, not a valuation.
"""

from __future__ import annotations

import json
import math
import statistics
from pathlib import Path

import yaml

from mastr_radar.config import PIPELINE_ROOT

CONFIG_PATH = PIPELINE_ROOT / "config" / "profitability.yaml"
FILE = "costs/profitability.json"
WIND_FIELDS = [
    "round", "bid_date", "group", "state", "lat", "lon", "model", "mw_turbine", "turbines",
    "hub_m", "rotor_m", "flh", "quality_pct", "ct", "capex", "opex", "revenue",
    "project_irr", "equity_irr", "npv", "project_irr_full", "max_capex",
    "project_irr_merchant", "equity_irr_merchant", "npv_merchant", "hurdle_merchant",
    "project_irr_ppa", "equity_irr_ppa", "npv_ppa", "hurdle_ppa", "project_irr_post_tax",
]  # fmt: skip
SOLAR_FIELDS = [
    "round", "bid_date", "group", "state", "lat", "lon", "mw", "yield", "ct", "capex",
    "revenue", "project_irr", "equity_irr", "npv", "project_irr_low_capex",
    "project_irr_full", "max_capex",
    "project_irr_merchant", "equity_irr_merchant", "npv_merchant", "hurdle_merchant",
    "project_irr_ppa", "equity_irr_ppa", "npv_ppa", "hurdle_ppa", "project_irr_post_tax",
]  # fmt: skip
TECH_KEY = {"wind": "wind_onshore", "solar": "solar"}


class ProfitabilityCheckError(Exception):
    """Raised when the profitability file breaks the contract."""


# ---------- finance helpers ----------


def npv(rate: float, cfs: list[float]) -> float:
    return sum(cf / (1 + rate) ** t for t, cf in enumerate(cfs))


def irr(cfs: list[float]) -> float | None:
    """Internal rate of return by bisection; None if there is no sign change."""
    lo, hi = -0.5, 1.0
    f_lo, f_hi = npv(lo, cfs), npv(hi, cfs)
    if f_lo * f_hi > 0:
        return None
    for _ in range(100):
        mid = (lo + hi) / 2
        f = npv(mid, cfs)
        if abs(f) < 1e-7:
            break
        if f_lo * f < 0:
            hi = mid
        else:
            lo, f_lo = mid, f
    return round((lo + hi) / 2, 4)


def annuity(principal: float, rate: float, years: int) -> float:
    return principal * rate / (1 - (1 + rate) ** -years) if rate else principal / years


def cashflows(capex: float, net: list[float], a: dict) -> dict:
    """Project and equity cash flows for a per-kW project."""
    project = [-capex, *net]
    debt = a["debt_share"] * capex
    service = annuity(debt, a["debt_rate"], a["debt_years"])
    equity = [-(capex - debt)] + [
        cf - (service if t < a["debt_years"] else 0) for t, cf in enumerate(net)
    ]
    return {
        "project_irr": irr(project),
        "equity_irr": irr(equity),
        "npv": round(npv(a["wacc_nominal"], project)),
        # Highest investment that still earns the WACC over the EEG years.
        "max_capex": round(npv(a["wacc_nominal"], [0.0, *net])),
    }


def _interp(points: dict[int, float], year: int) -> float:
    ys = sorted(points)
    if year <= ys[0]:
        return points[ys[0]]
    if year >= ys[-1]:
        return points[ys[-1]]
    for y0, y1 in zip(ys, ys[1:], strict=False):
        if y0 <= year <= y1:
            return points[y0] + (points[y1] - points[y0]) * (year - y0) / (y1 - y0)
    return points[ys[-1]]


# ---------- wind ----------


def merchant_path(m: dict, market: dict | None, last_year: int = 2075) -> dict | None:
    """€/MWh per calendar year (nominal) for baseload, wind_onshore and solar.

    Past complete years: what SMARD shows. From the next year: the anchor (the
    average of the last ``anchor_years`` complete years, so one unusual year
    does not set the level), linear to the first Ariadne year after it, then
    the Ariadne path (real 2020 → nominal), real flat after the last scenario
    year. Technologies earn baseload × their capture rate, which starts at the
    anchor years' rate and falls linearly to ``capture_target`` (cannibalisation
    as wind and solar grow), flat after.
    """
    annual_all = {int(k): v for k, v in ((market or {}).get("annual") or {}).items()}
    m12 = (market or {}).get("last_12m") or {}
    if annual_all:
        y_last = max(annual_all)
        ys = [y for y in sorted(annual_all) if y > y_last - m["anchor_years"]]
        anchor = {
            k: sum(annual_all[y][k] for y in ys) / len(ys)
            for k in ("baseload", "wind_onshore", "solar")
        }
        y0 = y_last + 1
    elif m12.get("baseload") and (market or {}).get("period"):
        anchor, ys = m12, []
        y0 = int(market["period"][1][:4])
    else:
        return None
    pts = {int(k): v for k, v in m["real_eur2020_mwh"].items()}

    def nominal(y: int, series: dict[int, float]) -> float:
        return _interp(series, y) * m["cpi_2025_vs_2020"] * (1 + m["inflation"]) ** (y - 2025)

    nxt = min((y for y in pts if y > y0), default=None)
    annual = {y: v for y, v in annual_all.items() if y < y0}
    base = {y: v["baseload"] for y, v in annual.items()}
    for y in range(y0, last_year + 1):
        if nxt is None or y >= nxt:
            base[y] = nominal(y, pts)
        else:
            w = (y - y0) / (nxt - y0)
            base[y] = anchor["baseload"] * (1 - w) + nominal(nxt, pts) * w
    ct = m["capture_target"]
    rate0 = {k: anchor[k] / anchor["baseload"] for k in ("wind_onshore", "solar") if anchor.get(k)}

    def rate(k: str, y: int) -> float:
        w = min(1.0, max(0.0, (y - y0) / max(1, ct["year"] - y0)))
        return rate0[k] + (ct[k] - rate0[k]) * w

    tech = {
        k: {y: (annual[y][k] if y in annual else v * rate(k, y)) for y, v in base.items()}
        for k in rate0
    }
    lo = {int(k): v for k, v in m["low_eur2020_mwh"].items()}
    hi = {int(k): v for k, v in m["high_eur2020_mwh"].items()}
    return {
        "start_year": y0,
        "actual_until": max(annual) if annual else None,
        "anchor_years": ys,
        "anchor_baseload": round(anchor["baseload"], 1),
        "capture_rate": {k: round(v, 3) for k, v in rate0.items()},
        "capture_target": {k: ct[k] for k in rate0} | {"year": ct["year"]},
        "baseload": base,
        **tech,
        "low": {y: nominal(y, lo) for y in base if y >= y0},
        "high": {y: nominal(y, hi) for y in base if y >= y0},
    }


def _price(path: dict | None, tech: str, year: int, scale: float = 1.0) -> float | None:
    """ct/kWh the technology earns on the market in a calendar year.

    ``scale`` multiplies future years only (from the path's start year); past
    years stay as SMARD shows them.
    """
    if not path or tech not in path:
        return None
    s = path[tech]
    y = min(max(year, min(s)), max(s))
    return s[y] / 10 * (scale if year >= path["start_year"] else 1.0)


# Revenue cap (Strompreisbremsegesetz, Dec 2022 to Jun 2023): 90 % of market
# revenue above the award + 3 ct/kWh was skimmed. Share of the year it applied.
CAP_SHARE = {2022: 1 / 12, 2023: 6 / 12}


def _capped(p: float, ct: float, year: int, a: dict) -> float:
    """ct/kWh after the 2022–23 revenue cap (annual approximation)."""
    share = CAP_SHARE.get(year, 0.0)
    return p - share * 0.9 * max(0.0, p - (ct + 3.0))


def _after_tax(net: list[float], capex: float, a: dict) -> list[float]:
    """Project cash flows after trade and corporate tax.

    Taxable profit = cash flow − straight-line depreciation over
    ``depreciation_years``; losses are carried forward. No interest shield
    (project level, unlevered).
    """
    dep = capex / a["depreciation_years"]
    carry, out = 0.0, []
    for t, cf in enumerate(net):
        profit = cf - (dep if t < a["depreciation_years"] else 0.0) - carry
        carry = max(0.0, -profit)
        out.append(cf - a["tax_rate"] * max(0.0, profit))
    return out


def _value(parts: list[tuple[list[float], float]], cost: list[float], capex: float, a: dict):
    """Risk-adjusted value and hurdle IRR.

    Each revenue stream is discounted at its own hurdle; opex at the regulated
    hurdle. The hurdle IRR weights each hurdle by the stream's share of revenue
    (present value at the regulated hurdle).
    """
    reg = a["hurdles"]["regulated"]

    def pv(xs: list[float], r: float) -> float:
        return sum(x / (1 + r) ** (t + 1) for t, x in enumerate(xs))

    value = sum(pv(xs, r) for xs, r in parts) - pv(cost, reg) - capex
    w = [pv(xs, reg) for xs, _ in parts]
    total = sum(w)
    hurdle = sum(r * x for (_, r), x in zip(parts, w, strict=True)) / total if total > 0 else reg
    return round(value), round(hurdle, 4)


def _merchant(
    energy: list[float],
    ct: float,
    opex: list[float],
    start: int,
    path: dict | None,
    tech: str,
    a: dict,
    capex: float,
    scale: float = 1.0,
) -> dict:
    """Full-life cases. Projects stay in the EEG for all 20 years: the award is a
    floor and market value above it is kept. Then either merchant (main case,
    ``*_merchant``) or a PPA at the market path less a discount (``*_ppa``).
    ``project_irr_full``: award only in the EEG years, then merchant.

    Hurdles: the award floor at the regulated hurdle, market value above the
    award and merchant revenue at the merchant hurdle, PPA revenue at the
    contracted hurdle.
    """
    keys = ("project_irr", "equity_irr", "npv", "hurdle")
    none = {"project_irr_full": None, "project_irr_post_tax": None} | {
        f"{k}_{c}": None for c in ("merchant", "ppa") for k in keys
    }
    if not path or tech not in path:
        return none
    h = a["hurdles"]
    life, years, infl = a.get("life_years", a["years"]), a["years"], a["opex_inflation"]
    n_tail = life - years
    mk, ls = a["marketing_ct"] / 100, a["lease_share"]
    market = [
        energy[years + i] * _price(path, tech, start + years + i, scale) / 100
        for i in range(n_tail)
    ]
    ppa = [m * (1 - a["ppa_discount"]) for m in market]
    tail_cost = [opex[-1] * (1 + infl) ** (i + 1) for i in range(n_tail)]
    floor = [energy[t] * ct / 100 for t in range(years)]
    eeg = [
        energy[t] * _capped(max(ct, _price(path, tech, start + t, scale)), ct, start + t, a) / 100
        for t in range(years)
    ]
    upside = [eeg[t] - floor[t] for t in range(years)]
    zeros = [0.0] * n_tail
    # Revenue-linked costs: direct marketing on every kWh; leases as a share of
    # revenue above the award level (fixed opex already holds a lease at the
    # award level).
    eeg_cost = [opex[t] + energy[t] * mk + ls * upside[t] for t in range(years)]

    def tail_costs(rev: list[float]) -> list[float]:
        return [
            tail_cost[i] + energy[years + i] * mk
            + ls * max(0.0, rev[i] - energy[years + i] * ct / 100)
            for i in range(n_tail)
        ]  # fmt: skip

    out: dict = {
        "project_irr_full": irr(
            [
                -capex,
                *(floor[t] - opex[t] - energy[t] * mk for t in range(years)),
                *(m - c for m, c in zip(market, tail_costs(market), strict=True)),
            ]
        )  # fmt: skip
    }
    for case, tail_rev, tail_hurdle in (
        ("merchant", market, h["merchant"]),
        ("ppa", ppa, h["contracted"]),
    ):
        cost = eeg_cost + tail_costs(tail_rev)
        net = [r - c for r, c in zip(eeg + tail_rev, cost, strict=True)]
        res = cashflows(capex, net, a)
        if case == "merchant":
            out["project_irr_post_tax"] = irr([-capex, *_after_tax(net, capex, a)])
        value, hurdle = _value(
            [(floor + zeros, h["regulated"]), (upside + zeros, h["merchant"]),
             ([0.0] * years + tail_rev, tail_hurdle)],
            cost, capex, a,
        )  # fmt: skip
        out |= {
            f"project_irr_{case}": res["project_irr"],
            f"equity_irr_{case}": res["equity_irr"],
            f"npv_{case}": value,
            f"hurdle_{case}": hurdle,
        }
    return out


def wind_project(
    aw: dict, a: dict, trend: dict[int, float], path: dict | None = None, scale: float = 1.0
) -> dict | None:
    b = a["bounds"]
    need = (
        "kw",
        "turbines",
        "hub_height_m",
        "rotor_diameter_m",
        "full_load_hours",
        "received_ct_est",
    )
    if any(aw.get(k) in (None, 0) for k in need):
        return None
    mw = aw["kw"] / aw["turbines"] / 1000
    flh, ct = aw["full_load_hours"], aw["received_ct_est"]
    if not (
        b["mw"][0] <= mw <= b["mw"][1]
        and b["flh"][0] <= flh <= b["flh"][1]
        and b["ct"][0] <= ct <= b["ct"][1]
    ):
        return None
    f = a["hik_formula"]
    sfl = mw * 1e6 / (math.pi * (aw["rotor_diameter_m"] / 2) ** 2)
    hik = f["a"] + f["b"] * mw + f["c"] * sfl + f["d"] * aw["hub_height_m"]
    hik = min(max(hik, a["hik_bounds"][0]), a["hik_bounds"][1])
    year = int(aw["bid_date"][:4])
    hik *= _interp(trend, year) / trend[f["year"]]
    capex = hik + a["ancillary_eur_kw"]
    start = year + 2  # typical start of operation after the award
    rev = flh * ct / 100
    o = a["opex_eur_kw"]
    opex = [
        (o["years_1_10"] if t < 10 else o["years_11_20"])
        * (1 + a["opex_inflation"]) ** (start + t - o["year"])
        for t in range(a["years"])
    ]
    net = [rev - x - flh * a["marketing_ct"] / 100 for x in opex]
    res = cashflows(capex, net, a)
    life = a.get("life_years", a["years"])
    mer = _merchant([flh] * life, ct, opex, start, path, "wind_onshore", a, capex, scale)
    return {
        "round": aw["round"],
        "bid_date": aw["bid_date"],
        "group": aw.get("group"),
        "state": aw.get("state"),
        "lat": aw.get("lat"),
        "lon": aw.get("lon"),
        "model": aw.get("model"),
        "mw_turbine": round(mw, 2),
        "turbines": aw["turbines"],
        "hub_m": aw["hub_height_m"],
        "rotor_m": aw["rotor_diameter_m"],
        "flh": flh,
        "quality_pct": aw.get("quality_pct"),
        "ct": ct,
        "capex": round(capex),
        "opex": round(opex[0], 1),
        "revenue": round(rev),
        **res,
        **mer,
    }


# ---------- solar ----------


def solar_project(
    aw: dict, ct: float | None, a: dict, path: dict | None = None, scale: float = 1.0
) -> dict | None:
    b = a["bounds"]
    y = aw.get("specific_yield_kwh_kwp")
    if aw.get("programme") != "solar" or not y or not ct or not aw.get("kw"):
        return None
    if not (b["yield"][0] <= y <= b["yield"][1] and b["ct"][0] <= ct <= b["ct"][1]):
        return None
    year = int(aw["bid_date"][:4])
    mids = {int(k): v for k, v in a["capex_mid_by_year"].items()}
    capex = _interp(mids, year)
    start = year + 1
    net = []
    for t in range(a["years"]):
        energy = y * (1 - a["degradation"]) ** t
        net.append(
            energy * (ct - a["marketing_ct"]) / 100
            - a["opex_eur_kwp"] * (1 + a["opex_inflation"]) ** (start + t - 2024)
        )
    res = cashflows(capex, net, a)
    low = cashflows(a["capex_low"], net, a)
    low.pop("max_capex")
    life = a.get("life_years", a["years"])
    energy = [y * (1 - a["degradation"]) ** t for t in range(life)]
    opex = [
        a["opex_eur_kwp"] * (1 + a["opex_inflation"]) ** (start + t - 2024)
        for t in range(a["years"])
    ]
    mer = _merchant(energy, ct, opex, start, path, "solar", a, capex, scale)
    return {
        "round": aw["round"],
        "bid_date": aw["bid_date"],
        "group": aw.get("group"),
        "state": aw.get("state"),
        "lat": aw.get("lat"),
        "lon": aw.get("lon"),
        "mw": round(aw["kw"] / 1000, 2),
        "yield": y,
        "ct": ct,
        "capex": round(capex),
        "revenue": round(y * ct / 100),
        **res,
        "project_irr_low_capex": low["project_irr"],
        **mer,
    }


# ---------- summaries ----------


def _q(vals: list[float]) -> dict | None:
    v = sorted(x for x in vals if x is not None)
    if not v:
        return None
    qs = statistics.quantiles(v, n=4) if len(v) >= 4 else [v[0], statistics.median(v), v[-1]]
    return {
        "p25": round(qs[0], 4),
        "median": round(statistics.median(v), 4),
        "p75": round(qs[2], 4),
        "n": len(v),
    }


def summarise(rows: list[dict], key: str, metrics: list[str]) -> list[dict]:
    groups: dict[str, list[dict]] = {}
    for r in rows:
        if r.get(key):
            groups.setdefault(r[key], []).append(r)
    out = []
    for k, rs in groups.items():
        e = {key: k, "projects": len(rs)}
        if key == "round":
            e["bid_date"] = rs[0]["bid_date"]
        for m in metrics:
            e[m] = _q([r[m] for r in rs])
        out.append(e)
    return sorted(out, key=lambda e: e.get("bid_date") or e[key])


def _compact(rows: list[dict], fields: list[str]) -> dict:
    def val(r, f):
        v = r.get(f)
        return round(v, 2) if f in ("lat", "lon") and v is not None else v

    return {"fields": fields, "rows": [[val(r, f) for f in fields] for r in rows]}


def _sensitivity(rep: dict, a: dict, s: dict, kind: str) -> dict:
    """IRR change for a representative project when one input moves."""

    def run(capex_f=1.0, ct_d=0.0, rate_d=0.0):
        aa = {**a, "debt_rate": a["debt_rate"] + rate_d / 100}
        capex = rep["capex"] * capex_f
        ct = rep["ct"] + ct_d
        if kind == "wind":
            net = []
            o = a["opex_eur_kw"]
            for t in range(a["years"]):
                ox = (o["years_1_10"] if t < 10 else o["years_11_20"]) * (
                    1 + a["opex_inflation"]
                ) ** (2026 + t - o["year"])
                net.append(rep["flh"] * ct / 100 - ox)
        else:
            net = [
                rep["yield"] * (1 - a["degradation"]) ** t * ct / 100
                - a["opex_eur_kwp"] * (1 + a["opex_inflation"]) ** (2026 + t - 2024)
                for t in range(a["years"])
            ]
        return cashflows(capex, net, aa)

    base = run()
    cases = {
        "capex_minus": run(capex_f=1 - s["capex_pct"] / 100),
        "capex_plus": run(capex_f=1 + s["capex_pct"] / 100),
        "price_minus": run(ct_d=-s["price_ct"]),
        "price_plus": run(ct_d=s["price_ct"]),
        "rate_minus": run(rate_d=-s["rate_points"]),
        "rate_plus": run(rate_d=s["rate_points"]),
    }
    return {"representative": rep, "base": base, "cases": cases, "steps": s}


def implied_prices(projects, sources, model, path, tech) -> list[dict]:
    """Market-implied price per round: the factor on our market price path at
    which the round's median project (EEG, then merchant) earns exactly its
    hurdle. Bidders who bid at their hurdle expect roughly this market."""
    if not path:
        return []
    by_round: dict[str, list[tuple[dict, dict]]] = {}
    for p, aw in zip(projects, sources, strict=True):
        if p.get("project_irr_merchant") is not None:
            by_round.setdefault(p["round"], []).append((p, aw))
    years = [y for y in range(2030, 2046) if y in path[tech]]
    out = []
    for rnd, rows in by_round.items():
        rows.sort(key=lambda r: r[0]["project_irr_merchant"])
        p, aw = rows[len(rows) // 2]

        def gap(sc: float, aw: dict = aw) -> float | None:
            q = model(aw, sc)
            if not q or q["hurdle_merchant"] is None:
                return None
            if q["project_irr_merchant"] is None:  # no IRR in range: far above or below
                return 1.0 if sc > 1 else -1.0
            return q["project_irr_merchant"] - q["hurdle_merchant"]

        e = {"round": rnd, "bid_date": p["bid_date"], "projects": len(rows)}
        g0, g3 = gap(0.0), gap(2.0)
        if g0 is None or g3 is None:
            continue
        if g0 >= 0:
            e |= {"scale": 0.0, "status": "award_clears"}
        elif g3 < 0:
            e |= {"scale": None, "status": "above_range"}
        else:
            lo, hi = 0.0, 2.0
            for _ in range(30):
                mid = (lo + hi) / 2
                gm = gap(mid)
                if gm is None:
                    break
                lo, hi = (lo, mid) if gm >= 0 else (mid, hi)
            sc = (lo + hi) / 2
            e |= {"scale": round(sc, 3), "status": "solved"}
        sc = e["scale"]
        if sc is not None:
            e["eur_mwh_2030"] = round(path[tech][2030] * sc, 1) if 2030 in path[tech] else None
            e["eur_mwh_2030_45"] = round(sum(path[tech][y] for y in years) / len(years) * sc, 1)
        out.append(e)
    return sorted(out, key=lambda e: e["bid_date"])


def _merchant_out(m: dict, path: dict | None) -> dict | None:
    """Published merchant path: yearly €/MWh (nominal) to 2060."""
    if not path:
        return None
    ys = [y for y in sorted(path["baseload"]) if y <= 2060]
    return {
        "source": m["source"],
        "url": m["url"],
        "doi": m["doi"],
        "method": (
            "Past complete years: actual SMARD yearly capture prices. From the next year:"
            " the average of the last three complete years as anchor, linear to the next"
            " Ariadne year, then Ariadne PyPSA-DE KN2045_Mix (real 2020 → nominal with"
            " Destatis CPI and 2 %/yr), real flat after 2045. Wind and solar: baseload ×"
            " capture rate, starting at the anchor years' rate and falling linearly to"
            " the 2035 target (cannibalisation), flat after."
        ),
        "capture_rate": path["capture_rate"],
        "capture_target": path["capture_target"],
        "anchor_years": path["anchor_years"],
        "anchor_baseload": path["anchor_baseload"],
        "start_year": path["start_year"],
        "actual_until": path["actual_until"],
        "years": ys,
        **{
            k: [round(path[k][y], 1) if y in path[k] else None for y in ys]
            for k in ("baseload", "wind_onshore", "solar", "low", "high")
            if k in path
        },
    }


def build(
    out_dir: Path, data_dir: Path | None = None, config_path: Path = CONFIG_PATH
) -> list[dict]:
    cfg = yaml.safe_load(config_path.read_text())
    market = None
    if data_dir and (data_dir / cfg["market_file"]).exists():
        market = json.loads((data_dir / cfg["market_file"]).read_text())
    elif (out_dir / FILE).exists():  # keep the last published market values
        market = json.loads((out_dir / FILE).read_text()).get("market")
    path = merchant_path(cfg["merchant"], market)
    costs = json.loads((out_dir / "costs" / "costs.json").read_text())
    wg = next(s for s in costs["wind_onshore"]["capex_trend"] if s["source"] == "windguard")
    trend = {int(y): v for y, v in wg["points"]}
    trend = {y: _interp(trend, y) for y in range(min(trend), max(trend) + 1)}

    awards = json.loads((out_dir / "auctions" / "awards.json").read_text())["awards"]
    wa = cfg["wind"]
    wind, wind_skipped, wind_src = [], 0, []
    for aw in awards:
        p = wind_project(aw, wa, trend, path)
        if p:
            wind.append(p)
            wind_src.append(aw)
        else:
            wind_skipped += 1

    rounds = json.loads((out_dir / "auctions" / "solar.json").read_text())["rounds"]
    price = {r["id"]: r.get("avg_ct") for r in rounds}
    sa = cfg["solar"]
    solar, solar_skipped, solar_src = [], 0, []
    for aw in json.loads((out_dir / "auctions" / "solar_awards.json").read_text())["awards"]:
        p = solar_project(aw, price.get(aw["round"]), sa, path)
        if p:
            solar.append(p)
            solar_src.append(aw)
        else:
            solar_skipped += int(aw.get("programme") == "solar")

    mm = [
        f"{k}_{c}"
        for c in ("merchant", "ppa")
        for k in ("project_irr", "equity_irr", "npv", "hurdle")
    ] + ["project_irr_post_tax"]
    implied_w = implied_prices(
        wind, wind_src, lambda aw, sc: wind_project(aw, wa, trend, path, sc), path, "wind_onshore"
    )
    implied_s = implied_prices(
        solar, solar_src,
        lambda aw, sc: solar_project(aw, price.get(aw["round"]), sa, path, sc), path, "solar",
    )  # fmt: skip
    wm = [
        "project_irr",
        "equity_irr",
        "npv",
        "capex",
        "ct",
        "flh",
        "project_irr_full",
        "max_capex",
        *mm,
    ]
    sm = [
        "project_irr",
        "equity_irr",
        "npv",
        "capex",
        "ct",
        "yield",
        "project_irr_full",
        "project_irr_low_capex",
        "max_capex",
        *mm,
    ]
    recent_w = [p for p in wind if p["bid_date"] >= "2025"] or wind
    recent_s = [p for p in solar if p["bid_date"] >= "2025"] or solar
    rep_w = {k: statistics.median(p[k] for p in recent_w) for k in ("capex", "ct", "flh")}
    rep_s = {k: statistics.median(p[k] for p in recent_s) for k in ("capex", "ct", "yield")}
    out = {
        "as_of": costs["as_of"],
        "assumptions": {
            "wind": wa,
            "solar": sa,
            "notes": cfg["notes"],
            "hurdle_benchmarks": cfg["hurdle_benchmarks"],
            "sources": costs["sources"],
        },
        "market": market,
        "merchant": _merchant_out(cfg["merchant"], path),
        "wind": {
            "projects": _compact(wind, WIND_FIELDS),
            "skipped": wind_skipped,
            "overall": {m: _q([p[m] for p in wind]) for m in wm},
            "by_round": summarise(wind, "round", wm),
            "by_state": sorted(
                summarise(wind, "state", wm), key=lambda e: -(e["npv"] or {}).get("median", 0)
            ),
            "sensitivity": _sensitivity(rep_w, wa, cfg["sensitivity"], "wind"),
            "implied_price": implied_w,
        },
        "solar": {
            "projects": _compact(solar, SOLAR_FIELDS),
            "skipped": solar_skipped,
            "overall": {m: _q([p[m] for p in solar]) for m in sm},
            "by_round": summarise(solar, "round", sm),
            "by_state": sorted(
                summarise(solar, "state", sm), key=lambda e: -(e["npv"] or {}).get("median", 0)
            ),
            "sensitivity": _sensitivity(rep_s, sa, cfg["sensitivity"], "solar"),
            "implied_price": implied_s,
        },
    }
    _validate(out)
    path = out_dir / FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    return [{"name": FILE, "rows": len(wind) + len(solar), "bytes": path.stat().st_size}]


def check(out_dir: Path) -> None:
    _validate(json.loads((out_dir / FILE).read_text()))


def _validate(d: dict) -> None:
    problems: list[str] = []
    for tech, need, fields in (("wind", 1000, WIND_FIELDS), ("solar", 500, SOLAR_FIELDS)):
        t = d.get(tech) or {}
        pr = t.get("projects", {})
        if pr.get("fields") != fields:
            problems.append(f"{tech}: project fields differ from the contract.")
            continue
        rows = [dict(zip(fields, r, strict=True)) for r in pr.get("rows", [])]
        if len(rows) < need:
            problems.append(f"{tech}: only {len(rows)} projects (need ≥ {need}).")
        if not rows:
            continue
        unsolved = sum(r["project_irr"] is None for r in rows)
        if unsolved > 0.1 * len(rows):
            problems.append(f"{tech}: project IRR unsolved for {unsolved} of {len(rows)} projects.")
        for r in rows:
            if not 0 < r["capex"] < 3000:
                problems.append(f"{tech} {r['round']}: capex {r['capex']} out of bounds.")
                break
            if r["project_irr"] is not None and not -0.3 < r["project_irr"] < 0.5:
                problems.append(f"{tech} {r['round']}: IRR {r['project_irr']} implausible.")
                break
        med = statistics.median(r["project_irr"] for r in rows if r["project_irr"] is not None)
        if abs(med - t["overall"]["project_irr"]["median"]) > 1e-3:
            problems.append(f"{tech}: overall median IRR does not match the projects.")
        if sum(e["projects"] for e in t["by_round"]) != len(rows):
            problems.append(f"{tech}: by_round does not add up to the projects.")
        bad = [
            r for r in rows
            if None not in (r["project_irr_merchant"], r["project_irr_full"])
            and r["project_irr_merchant"] < r["project_irr_full"] - 1e-3
        ]  # fmt: skip
        if bad:
            problems.append(f"{tech}: merchant IRR below full-life IRR for {len(bad)} projects.")
    hb = (d.get("assumptions") or {}).get("hurdle_benchmarks") or {}
    for b in hb.get("levels", []):
        for tech in ("wind", "solar"):
            r = b.get(tech)
            if r is not None and not (0 <= r[0] <= r[1] <= 20):
                problems.append(f"hurdle benchmark {b['id']}: {tech} range {r} invalid.")
        if not b.get("source") or not b.get("url"):
            problems.append(f"hurdle benchmark {b.get('id')}: source or url missing.")
    m = d.get("merchant")
    if m:
        ys = m.get("years", [])
        if ys != sorted(ys) or not ys:
            problems.append("merchant: years missing or out of order.")
        for k in ("baseload", "wind_onshore", "solar"):
            v = m.get(k, [])
            if len(v) != len(ys) or not all(10 <= x <= 600 for x in v):
                problems.append(f"merchant: {k} missing or out of 10–600 €/MWh.")
    if problems:
        raise ProfitabilityCheckError("Profitability check failed:\n- " + "\n- ".join(problems))
