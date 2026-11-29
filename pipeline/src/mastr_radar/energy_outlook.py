"""Energy outlook (contract v1.16, WP106-108).

config/energy_outlook.yaml + monitor/buildout.json → outlook/supply.json and
outlook/demand.json. Part of station 3. Targets and scenarios come from cited
laws and studies; the trend comes from our register build-out series.
"""

from __future__ import annotations

import json
from pathlib import Path

import yaml

from mastr_radar.config import PIPELINE_ROOT

CONFIG = PIPELINE_ROOT / "config" / "energy_outlook.yaml"
SUPPLY_FILE = "outlook/supply.json"
DEMAND_FILE = "outlook/demand.json"
TECHS = ("solar", "wind_onshore", "wind_offshore", "biomass", "storage")
SCEN_TECHS = set(TECHS) | {"wind", "renewables"}
SECTORS = (
    "households", "commerce", "industry", "transport", "electrolysis", "district_heat",
    "energy_sector", "data_centres",
)  # fmt: skip
PJ_PER_TWH = 3.6
TREND_YEARS = 3  # net additions averaged over the last full years


class OutlookCheckError(Exception):
    """Raised when the outlook files break the contract."""


def _src(cfg: dict, key: str) -> dict:
    s = cfg["sources"][key]
    return {"id": key, "name": s["name"], "url": s["url"]}


def _trend(buildout: dict, as_of: str) -> tuple[list[dict], list[dict], int]:
    """Register history per technology plus a linear extrapolation of the last
    full years' net additions; on-track check against the 2030 targets."""
    years = buildout["years"]
    last_full = int(as_of[:4]) - 1
    i_last = years.index(last_full)
    trend, rates = [], {}
    for t in ("solar", "wind_onshore", "wind_offshore", "biomass", "storage"):
        s = buildout["national"].get(t)
        if not s:
            continue
        inst = s["installed"]
        for y, mw in zip(years[: i_last + 1], inst[: i_last + 1], strict=False):
            if y >= 2000:
                trend.append(
                    {"technology": t, "year": y, "gw": round(mw / 1000, 2), "kind": "actual"}
                )
        rate = (inst[i_last] - inst[i_last - TREND_YEARS]) / TREND_YEARS / 1000
        rates[t] = (inst[i_last] / 1000, rate)
        for y in (2030, 2035, 2040, 2045):
            trend.append({
                "technology": t, "year": y, "kind": "trend",
                "gw": round(inst[i_last] / 1000 + rate * (y - last_full), 1),
            })  # fmt: skip
    return trend, rates, last_full


def _on_track(targets: list[dict], rates: dict, last_full: int) -> list[dict]:
    out = []
    for t, (now, rate) in rates.items():
        tg = next((x for x in targets if x["technology"] == t and x["year"] == 2030), None)
        if not tg:
            continue
        need = (tg["gw"] - now) / (2030 - last_full)
        out.append({
            "technology": t, "target_year": 2030, "target_gw": tg["gw"],
            "installed_gw": round(now, 1), "as_of_year": last_full,
            "needed_gw_per_year": round(need, 1), "trend_gw_per_year": round(rate, 1),
            "on_track": rate >= need,
            "trend_2030_gw": round(now + rate * (2030 - last_full), 1),
        })  # fmt: skip
    return out


def build(out_dir: Path, as_of: str, config: Path = CONFIG) -> list[dict]:
    cfg = yaml.safe_load(config.read_text())
    buildout = json.loads((out_dir / "monitor" / "buildout.json").read_text())
    trend, rates, last_full = _trend(buildout, as_of)
    sources = [_src(cfg, k) for k in cfg["sources"]]
    supply = {
        "as_of": as_of,
        "sources": sources,
        "targets": cfg["targets"],
        "scenarios": [{"twh": None, "note": None, **s} for s in cfg["scenarios"]],
        "shares": cfg["shares"],
        "trend": trend,
        "trend_rule": (
            f"average net additions of {last_full - TREND_YEARS + 1}–{last_full},"
            " extended in a straight line"
        ),
        "on_track": _on_track(cfg["targets"], rates, last_full),
    }  # fmt: skip

    h = cfg["history"]
    history = [
        {"year": y, "sector": sec, "twh": vals[i], "source": h["source"]}
        for sec, vals in h["sectors"].items()
        for i, y in enumerate(h["years"])
    ]
    totals = [
        {"year": y, "net_twh": h["net_total"][i], "gross_twh": h["gross_total"][i]}
        for i, y in enumerate(h["years"])
    ]
    ss = cfg["sector_scenarios"]
    scen = []
    for i, col in enumerate(ss["columns"]):
        name, year = col.rsplit(" ", 1)
        for sec, vals in ss["sectors"].items():
            scen.append(
                {
                    "scenario": name,
                    "year": int(year),
                    "sector": sec,
                    "subsector": None,
                    "twh": vals[i],
                }
            )
        for key, vals in ss["subsectors"].items():
            sec, sub = key.split("/")
            scen.append(
                {
                    "scenario": name,
                    "year": int(year),
                    "sector": sec,
                    "subsector": sub,
                    "twh": vals[i],
                }
            )
    published = [
        {"scenario": c.rsplit(" ", 1)[0], "year": int(c.rsplit(" ", 1)[1]),
         "net_twh": ss["net_total"][i], "gross_twh": ss["gross_total"][i]}
        for i, c in enumerate(ss["columns"])
    ]  # fmt: skip
    dr = ss["drivers"]
    drivers = [
        {"column": c, "indicator": k, "value": vals[i]}
        for k, vals in dr.items()
        if k != "columns"
        for i, c in enumerate(dr["columns"])
    ]
    bu = cfg["by_use_2024_pj"]
    by_use = [
        {"sector": sec, "use": use, "twh": round(pj / PJ_PER_TWH, 1)}
        for sec in ("industry", "commerce", "households")
        for use, pj in bu[sec].items()
    ]
    adoption = [
        {"indicator": a["indicator"], "unit": a["unit"], "key": str(k), "value": v,
         "source": a["source"], "note": a.get("note")}
        for a in cfg["adoption"]
        for k, v in a["values"].items()
    ]  # fmt: skip
    demand = {
        "as_of": as_of,
        "sources": sources,
        "history": history,
        "history_totals": totals,
        "totals": cfg["demand_total"],
        "scenarios": scen,
        "scenario_source": ss["source"],
        "scenario_totals": published,
        "drivers": drivers,
        "by_use_2024": by_use,
        "by_use_source": bu["source"],
        "adoption": adoption,
        "goals": cfg["goals"],
        "industry_notes": cfg["industry_notes"],
    }
    _validate_supply(supply)
    _validate_demand(demand)
    out = []
    for name, d, rows in (
        (SUPPLY_FILE, supply, len(supply["scenarios"]) + len(supply["trend"])),
        (DEMAND_FILE, demand, len(scen) + len(history)),
    ):
        p = out_dir / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
        out.append({"name": name, "rows": rows, "bytes": p.stat().st_size})
    return out


def check(out_dir: Path) -> None:
    _validate_supply(json.loads((out_dir / SUPPLY_FILE).read_text()))
    _validate_demand(json.loads((out_dir / DEMAND_FILE).read_text()))


def _validate_supply(d: dict) -> None:
    ids = {s["id"] for s in d["sources"]}
    p = []
    for r in d["targets"] + d["scenarios"] + d["shares"]:
        if r["source"] not in ids:
            p.append(f"unknown source {r['source']}")
        if not 2020 <= r["year"] <= 2050:
            p.append(f"year {r['year']}")
    for r in d["targets"] + d["scenarios"]:
        if r["technology"] not in SCEN_TECHS or not 0 < r["gw"] < 2000:
            p.append(f"bad row {r}")
    if not d["trend"] or not d["on_track"]:
        p.append("trend or on_track empty")
    if p:
        raise OutlookCheckError(f"{SUPPLY_FILE}: " + "; ".join(p[:5]))


def _validate_demand(d: dict) -> None:
    ids = {s["id"] for s in d["sources"]}
    p = []
    for r in d["history"]:
        if r["sector"] not in SECTORS or not 0 <= r["twh"] < 1000:
            p.append(f"history {r}")
    for t in d["scenario_totals"]:
        rows = [
            r for r in d["scenarios"]
            if r["scenario"] == t["scenario"] and r["year"] == t["year"] and r["subsector"] is None
        ]  # fmt: skip
        s = sum(r["twh"] for r in rows)
        if abs(s - t["net_twh"]) > 0.02 * t["net_twh"]:
            p.append(f"{t['scenario']} {t['year']}: sectors {s:.1f} vs published {t['net_twh']}")
        for sec in {r["sector"] for r in rows}:
            subs = [
                r["twh"] for r in d["scenarios"]
                if r["scenario"] == t["scenario"] and r["year"] == t["year"]
                and r["sector"] == sec and r["subsector"]
            ]  # fmt: skip
            whole = next(r["twh"] for r in rows if r["sector"] == sec)
            if subs and sec != "commerce" and abs(sum(subs) - whole) > 0.02 * whole:
                p.append(
                    f"{t['scenario']} {t['year']} {sec}: subsectors {sum(subs):.1f} vs {whole}"
                )
    for r in d["totals"]:
        if r["source"] not in ids or not 300 < r["twh"] < 2000:
            p.append(f"total {r}")
    for r in d["adoption"]:
        if r["source"] not in ids or r["value"] < 0:
            p.append(f"adoption {r}")
    if p:
        raise OutlookCheckError(f"{DEMAND_FILE}: " + "; ".join(p[:5]))
