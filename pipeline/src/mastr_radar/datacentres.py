"""Data centres (contract v1.16, WP110-112).

config/datacentres.yaml + assets (OpenStreetMap sites, rivers, population) +
hubs/siting.json → datacentres/sites.json, datacentres/siting.json and
datacentres/economics.json. Part of station 3. A screening aid, not site advice.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import pandas as pd
import yaml

from mastr_radar.config import PIPELINE_ROOT

CONFIG = PIPELINE_ROOT / "config" / "datacentres.yaml"
ASSETS = PIPELINE_ROOT / "assets"
SITES_FILE = "datacentres/sites.json"
SITING_FILE = "datacentres/siting.json"
ECON_FILE = "datacentres/economics.json"
STATUSES = {"operating", "construction", "planned"}
LABELS = {
    "grid": "Extra-high-voltage substation nearby",
    "fibre": "Internet exchange point nearby",
    "water": "Large river nearby",
    "green": "Wind and solar parks per km²",
    "heat": "People per km² (waste-heat use)",
    "cluster": "Existing data centres within 30 km",
}
USD_PER_EUR = 1.13  # only for the € view of the KPMG ranges; stated in the file


class DataCentresCheckError(Exception):
    """Raised when the data-centre files break the contract."""


def _km(a, b) -> float:
    return math.hypot((a[0] - b[0]) * 111.2 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 111.2)


def _write(out_dir: Path, name: str, d: dict, rows: int) -> dict:
    p = out_dir / name
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    return {"name": name, "rows": rows, "bytes": p.stat().st_size}


def _sites(cfg: dict, osm: dict) -> list[dict]:
    rows = []
    for p in cfg["projects"]:
        rows.append({
            "id": p["id"], "name": p["name"], "operator": p["operator"], "town": p["town"],
            "state": p["state"], "lat": p["lat"], "lon": p["lon"], "status": p["status"],
            "it_mw": p["it_mw"], "invest_eur_bn": p["invest_eur_bn"], "year": p["year"],
            "source": p["source"], "confidence": "announced", "note": p["note"],
        })  # fmt: skip
    for s in osm["sites"]:
        rows.append({
            "id": s["osm"], "name": s["name"], "operator": s["operator"], "town": s["city"],
            "state": None, "lat": s["lat"], "lon": s["lon"], "status": "operating",
            "it_mw": None, "invest_eur_bn": None, "year": None, "source": "osm",
            "confidence": "osm", "note": None,
        })  # fmt: skip
    return rows


def _siting(cfg: dict, hubs_siting: dict, sites: list[dict]) -> dict:
    pop = json.loads((ASSETS / "population.json").read_text())["districts"]
    rivers = json.loads((ASSETS / "rivers_de.json").read_text())["rivers"]
    big = [tuple(p) for pts in rivers["big"].values() for p in pts]
    mid = [tuple(p) for pts in rivers["mid"].values() for p in pts]
    ixps = [((x["lon"], x["lat"]), x["name"]) for x in cfg["ixps"]]
    fra = next(c for c, n in ixps if "Frankfurt" in n)
    existing = [(s["lon"], s["lat"]) for s in sites if s["confidence"] == "osm"]
    rows = []
    for d in hubs_siting["districts"]:
        c = (d["lon"], d["lat"])
        ix_km, ix_name = min(((_km(c, p), n) for p, n in ixps), key=lambda t: t[0])
        area = d.get("area_km2")
        rows.append({
            "key": d["key"], "name": d["name"], "lon": d["lon"], "lat": d["lat"],
            "substation_km": d["substation_km"], "ixp_km": round(ix_km, 1), "ixp": ix_name,
            "frankfurt_km": round(_km(c, fra)), "river_km": round(min(_km(c, p) for p in big), 1),
            "mid_river_km": round(min(_km(c, p) for p in mid), 1),
            "renewables_mw_km2": d["renewables_mw_km2"], "population": pop.get(d["key"]),
            "area_km2": area, "dc_sites_30km": sum(1 for p in existing if _km(c, p) <= 30),
        })  # fmt: skip
    df = pd.DataFrame(rows)
    geo = json.loads((ASSETS / "boundaries" / "districts.geojson").read_text())
    areas = {f["properties"]["key"]: f["properties"].get("area_km2") for f in geo["features"]}
    df["area_km2"] = df["key"].map(areas)
    df["people_km2"] = (df["population"] / df["area_km2"]).round(0)

    def pct(s: pd.Series, higher_better=True) -> pd.Series:
        r = s.rank(pct=True, ascending=higher_better, method="average")
        return (r * 100).round(0)

    water = df[["river_km"]].assign(m=df["mid_river_km"] * 1.5).min(axis=1)
    df["s_grid"] = pct(df["substation_km"], higher_better=False)
    df["s_fibre"] = pct(df["ixp_km"], higher_better=False)
    df["s_water"] = pct(water, higher_better=False)
    df["s_green"] = pct(df["renewables_mw_km2"])
    df["s_heat"] = pct(df["people_km2"].fillna(0))
    df["s_cluster"] = pct(df["dc_sites_30km"])
    w = cfg["siting_weights"]
    df["score"] = (sum(df[f"s_{k}"] * v for k, v in w.items()) / sum(w.values())).round(0)
    df = df.sort_values("score", ascending=False)
    df = df.drop(columns=["population"]).astype(object).where(df.notna(), None)
    return {
        "weights": w,
        "labels": LABELS,
        "method": (
            "Per district (centre point): distance to a ≥ 220 kV substation, to the nearest"
            " internet"
            " exchange point, to a large river (mid-size rivers count at 1.5× distance), wind and"
            " solar parks per km², people per km² and mapped data centres within 30 km; each as a"
            " percentile (100 = best), weighted. A first screen: free grid capacity, land, water"
            " permits and fibre routes decide in the end."
        ),
        "districts": df.to_dict(orient="records"),
    }


def _economics(cfg: dict, sources: dict) -> dict:
    proj = {p["id"]: p for p in cfg["projects"]}
    announced = [
        {"project": proj[a["project"]]["name"], "operator": proj[a["project"]]["operator"],
         "eur_bn": a["eur_bn"], "mw": a["mw"],
         "eur_m_per_mw": round(a["eur_bn"] * 1000 / a["mw"], 1),
         "source": proj[a["project"]]["source"]}
        for a in cfg["capex"]["announced"]
    ]  # fmt: skip
    energy = next(n for n in cfg["needs_per_mw"] if n["item"] == "energy_mwh")["mid"]
    lo, hi = cfg["opex"]["electricity_eur_mwh"]
    return {
        "needs_per_mw": cfg["needs_per_mw"],
        "capex": {**cfg["capex"], "announced": announced, "usd_per_eur": USD_PER_EUR},
        "opex": {
            **cfg["opex"],
            "electricity_eur_m_per_mw": [round(energy * lo / 1e6, 2), round(energy * hi / 1e6, 2)],
        },
        "permits": cfg["permits"],
        "workforce": cfg["workforce"],
    }


def build(out_dir: Path, as_of: str, config: Path = CONFIG) -> list[dict]:
    cfg = yaml.safe_load(config.read_text())
    osm = json.loads((ASSETS / "datacentres_osm.json").read_text())
    sources = {k: {"id": k, **v} for k, v in cfg["sources"].items()}
    sources["osm"] = {
        "id": "osm",
        "name": osm["source"],
        "url": "https://www.openstreetmap.org/copyright",
    }
    src_list = list(sources.values())
    sites = _sites(cfg, osm)
    states = cfg["by_state"]["rows"]
    sites_d = {
        "as_of": as_of,
        "sources": src_list,
        "osm_note": f"{osm['licence']}; data as of {osm['osm_base'][:10]}",
        "sites": sites,
        "by_state": states,
        "by_state_source": cfg["by_state"]["source"],
        "national": cfg["national"],
        "totals": {
            "announced_mw": sum(s["it_mw"] or 0 for s in sites if s["confidence"] == "announced"),
            "osm_sites": sum(1 for s in sites if s["confidence"] == "osm"),
            "state_mw_2026": sum(r["mw_2026"] for r in states),
            "state_construction_mw": sum(r["construction_mw"] for r in states),
        },
    }
    hubs_siting = json.loads((out_dir / "hubs" / "siting.json").read_text())
    siting = {"as_of": as_of, "sources": src_list, **_siting(cfg, hubs_siting, sites)}
    econ = {"as_of": as_of, "sources": src_list, **_economics(cfg, sources)}
    for name, d in ((SITES_FILE, sites_d), (SITING_FILE, siting), (ECON_FILE, econ)):
        _validate(name, d)
    return [
        _write(out_dir, SITES_FILE, sites_d, len(sites)),
        _write(out_dir, SITING_FILE, siting, len(siting["districts"])),
        _write(out_dir, ECON_FILE, econ, len(econ["permits"]) + len(econ["needs_per_mw"])),
    ]


def check(out_dir: Path) -> None:
    for name in (SITES_FILE, SITING_FILE, ECON_FILE):
        _validate(name, json.loads((out_dir / name).read_text()))


def _validate(name: str, d: dict) -> None:
    ids = {s["id"] for s in d["sources"]}
    p = []
    if name == SITES_FILE:
        for s in d["sites"]:
            if s["status"] not in STATUSES or s["source"] not in ids:
                p.append(f"site {s['id']}")
            if not (47 < s["lat"] < 55.2 and 5.5 < s["lon"] < 15.5):
                p.append(f"site {s['id']} outside Germany")
        if len(d["by_state"]) != 16:
            p.append("by_state needs 16 states")
        for r in d["national"]:
            if r["source"] not in ids:
                p.append(f"national {r['metric']}")
    elif name == SITING_FILE:
        if len(d["districts"]) < 300:
            p.append("too few districts")
        for r in d["districts"][:50]:
            if not 0 <= r["score"] <= 100:
                p.append(f"score {r['key']}")
    else:
        for r in d["needs_per_mw"] + d["capex"]["rows"] + d["opex"]["rows"]:
            if r["source"] not in ids:
                p.append(f"source {r['source']}")
        for r in d["needs_per_mw"]:
            if not r["low"] <= r["mid"] <= r["high"]:
                p.append(f"range {r['item']}")
        if not d["permits"]:
            p.append("permits empty")
    if p:
        raise DataCentresCheckError(f"{name}: " + "; ".join(p[:5]))
