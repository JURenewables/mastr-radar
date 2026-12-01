"""Repowering targets (contract v1.18) → outlook/targets.json (station 3).

One row per owner company and district: its onshore wind turbines of 1 MW or
more that are 15 years or older, with signals an IPP uses to screen for
repowering and acquisition targets (owner type, single-site company, wind at
the site, new turbines already planned next to it). Reads units.parquet and
operators.parquet (addresses stay internal) and, when cached, the DWD wind grid.
"""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import yaml

from mastr_radar import auctions as wa
from mastr_radar import monitor
from mastr_radar.outlook import CONFIG as OUTLOOK_CONFIG

FILE = "outlook/targets.json"
FIELDS = [
    "owner",
    "group",
    "owner_type",
    "single_site",
    "small_office",
    "status",
    "turbines",
    "mw",
    "year_first",
    "year_last",
    "eeg_end",
    "model",
    "hub_m",
    "rotor_m",
    "wind_ms",
    "planned_mw_nearby",
    "potential_mw",
    "park",
    "state",
    "district",
    "lat",
    "lon",
]
OWNER_TYPES = ("group", "citizen", "municipal", "other")


class TargetsCheckError(Exception):
    """Raised when targets.json breaks the contract."""


def _mw(kw: float) -> float:
    return round(float(kw) / 1000, 1)


def owner_type(name: str, cfg: dict) -> tuple[str | None, str]:
    """Known group (or None) and owner type from the company name."""
    group, cat = wa.attribute(name, cfg)
    bucket = {g["group"] for g in cfg["groups"] if g.get("bucket")}
    if group and group not in bucket:
        return group, "group"
    if cat == "citizen":
        return None, "citizen"
    if cat == "municipal":
        return None, "municipal"
    return None, "other"


def planned_nearby(
    lat: np.ndarray, lon: np.ndarray, plat: np.ndarray, plon: np.ndarray, pkw: np.ndarray, km: float
) -> np.ndarray:
    """kW of planned turbines within ``km`` of each point."""
    out = np.zeros(len(lat))
    if not len(plat):
        return out
    for i, (y, x) in enumerate(zip(lat, lon, strict=True)):
        # cheap box first, then the exact distance
        box = (np.abs(plat - y) < km / 100) & (np.abs(plon - x) < km / 60)
        if box.any():
            d = wa._km(y, x, plat[box], plon[box])
            out[i] = pkw[box][d <= km].sum()
    return out


def targets(
    units: pd.DataFrame,
    ops: pd.DataFrame | None,
    as_of: date,
    cfg: dict,
    groups_cfg: dict,
    wind_ms=None,
) -> dict:
    """Build the targets table from onshore wind units (all statuses).

    units: unit_id, status, capacity_kw, commissioning_date, state, district,
    district_key, lat, lon, operator_id, operator_name, operator_is_person,
    manufacturer, turbine_model, hub_height_m, rotor_diameter_m, wind_park.
    ops: operator_id, street, house_number, postcode (internal) or None.
    wind_ms: callable (lon, lat arrays) → mean speed at 100 m, or None.
    """
    eeg, nxt, min_kw = cfg["eeg_years"], cfg["next_wave_years"], cfg["owner_min_kw"]
    t = cfg["targets"]
    u = units.drop_duplicates("unit_id").copy()
    u["year"] = pd.to_datetime(u["commissioning_date"]).dt.year
    live = u[(u["status"] == "operating") & u["year"].notna()].copy()
    live["age"] = as_of.year - live["year"]
    old = live[live["age"] >= nxt].copy()
    old["past"] = old["age"] > eeg
    named = (
        old["operator_id"].notna()
        & old["operator_name"].notna()
        & ~old["operator_is_person"].fillna(False).astype(bool)
        & old["operator_name"].map(lambda n: wa.is_legal_entity(str(n), groups_cfg))
    )
    listed = old[named & (old["capacity_kw"] >= min_kw)].copy()

    # Seller signals per operator company.
    sites = live.groupby("operator_id")["district_key"].nunique()
    if ops is not None and len(ops):
        o = ops.drop_duplicates("operator_id").copy()
        o["addr"] = [
            wa.address_key(*v)
            for v in zip(o["street"], o["house_number"], o["postcode"], strict=True)
        ]
        per_addr = o.groupby("addr")["operator_id"].transform("size")
        office_n = pd.Series(per_addr.to_numpy(), index=o["operator_id"].to_numpy())
    else:
        office_n = pd.Series(dtype=float)

    bcfg = yaml.safe_load(monitor.BRANDS_CONFIG.read_text())
    listed["brand"] = listed["manufacturer"].map(lambda m: monitor.brand_of(m, bcfg))
    listed["model"] = [
        f"{b} {monitor.model_family(b, m, bcfg) or (m or '')}".strip()
        for b, m in zip(listed["brand"], listed["turbine_model"], strict=True)
    ]
    planned = u[(u["status"] == "planned")].dropna(subset=["lat", "lon"])
    rows = []
    for (op, _dk), g in listed.groupby(["operator_id", "district_key"], sort=False):
        name = str(g["operator_name"].iloc[0])
        group, kind = owner_type(name, groups_cfg)
        xy = g.dropna(subset=["lat", "lon"])
        lat = float(xy["lat"].mean()) if len(xy) else None
        lon = float(xy["lon"].mean()) if len(xy) else None
        parks = g["wind_park"].dropna().astype(str).str.strip()
        parks = parks[parks != ""]
        rows.append(
            {
                "owner": name,
                "group": group,
                "owner_type": kind,
                "single_site": bool(sites.get(op, 0) == 1),
                "small_office": bool(
                    op in office_n.index and office_n[op] <= t["small_office_max"]
                ),
                "status": "past" if g["past"].any() else "next",
                "turbines": int(len(g)),
                "mw": _mw(g["capacity_kw"].sum()),
                "year_first": int(g["year"].min()),
                "year_last": int(g["year"].max()),
                "eeg_end": int(g["year"].min()) + eeg,
                "model": g["model"].mode().iloc[0] if len(g) else None,
                "hub_m": None
                if g["hub_height_m"].isna().all()
                else int(g["hub_height_m"].median()),
                "rotor_m": None
                if g["rotor_diameter_m"].isna().all()
                else int(g["rotor_diameter_m"].median()),
                "wind_ms": None,
                "planned_mw_nearby": 0.0,
                "potential_mw": None,
                "park": parks.mode().iloc[0] if len(parks) else None,
                "state": g["state"].iloc[0],
                "district": g["district"].iloc[0],
                "lat": None if lat is None else round(lat, 3),
                "lon": None if lon is None else round(lon, 3),
            }
        )
    df = pd.DataFrame(rows, columns=FIELDS)
    recent = live[live["year"] == as_of.year - 1]
    new_mw = float(recent["capacity_kw"].mean() / 1000) if len(recent) else 5.0
    if len(df):
        has = df["lat"].notna()
        near = planned_nearby(
            df.loc[has, "lat"].to_numpy(float),
            df.loc[has, "lon"].to_numpy(float),
            planned["lat"].to_numpy(float),
            planned["lon"].to_numpy(float),
            planned["capacity_kw"].to_numpy(float),
            t["planned_km"],
        )
        df.loc[has, "planned_mw_nearby"] = np.round(near / 1000, 1)
        if wind_ms is not None and has.any():
            v = wind_ms(df.loc[has, "lon"].to_numpy(float), df.loc[has, "lat"].to_numpy(float))
            df.loc[has, "wind_ms"] = [None if not np.isfinite(x) else round(float(x), 1) for x in v]
        df["potential_mw"] = [
            round(max(1, round(n * cfg["replacement_ratio"])) * new_mw, 1) for n in df["turbines"]
        ]
        # "past" before "next", larger holdings first
        df = df.sort_values(["status", "mw"], ascending=[False, False]).reset_index(drop=True)

    def tot(frame: pd.DataFrame) -> dict:
        return {"units": int(len(frame)), "mw": _mw(frame["capacity_kw"].sum())}

    free = (
        (df["owner_type"] != "group") & (df["planned_mw_nearby"] == 0)
        if len(df)
        else pd.Series(dtype=bool)
    )
    by_type = {}
    for k in OWNER_TYPES:
        s = df[df["owner_type"] == k] if len(df) else df
        by_type[k] = {
            "holdings": int(len(s)),
            "mw": round(float(s["mw"].sum()), 1),
            "past_mw": round(float(s.loc[s["status"] == "past", "mw"].sum()), 1),
            "no_plan_mw": round(float(s.loc[s["planned_mw_nearby"] == 0, "mw"].sum()), 1),
        }
    screen = df[free & (df["status"] == "past")] if len(df) else df
    return {
        "as_of": as_of.isoformat(),
        "assumptions": {
            "eeg_years": eeg,
            "next_wave_years": nxt,
            "owner_min_kw": min_kw,
            "planned_km": t["planned_km"],
            "small_office_max": t["small_office_max"],
            "replacement_ratio": cfg["replacement_ratio"],
            "new_turbine_mw": round(new_mw, 2),
        },
        "totals": {
            "past": tot(old[old["past"]]),
            "next": tot(old[~old["past"]]),
            "listed": {"holdings": int(len(df)), "mw": round(float(df["mw"].sum()), 1)},
            "not_listed": tot(old[~old.index.isin(listed.index)]),
        },
        "by_owner_type": by_type,
        "screen": {
            "rule": "past EEG support, owner outside the known groups, no planned turbines nearby",
            "holdings": int(len(screen)),
            "mw": round(float(screen["mw"].sum()), 1),
            "single_site_mw": round(float(screen.loc[screen["single_site"], "mw"].sum()), 1),
            "potential_mw": round(float(screen["potential_mw"].sum()), 1) if len(screen) else 0.0,
            "by_state_mw": {
                k: round(float(v), 1)
                for k, v in screen.groupby("state")["mw"].sum().sort_values(ascending=False).items()
            }
            if len(screen)
            else {},
        },
        "fields": FIELDS,
        "rows": [
            [None if (isinstance(v, float) and not np.isfinite(v)) else v for v in r]
            for r in df[FIELDS].astype(object).where(df[FIELDS].notna(), None).values.tolist()
        ],
    }


UNIT_COLS = [
    "unit_id",
    "technology",
    "status",
    "capacity_kw",
    "commissioning_date",
    "state",
    "district",
    "district_key",
    "lat",
    "lon",
    "operator_id",
    "operator_name",
    "operator_is_person",
    "manufacturer",
    "turbine_model",
    "hub_height_m",
    "rotor_diameter_m",
    "wind_park",
]


def build(extract_dir: Path, out_dir: Path, as_of: date, dwd_dir: Path | None = None) -> list[dict]:
    cfg = yaml.safe_load(OUTLOOK_CONFIG.read_text())["repowering"]
    groups_cfg = yaml.safe_load(wa.GROUPS_CONFIG.read_text())
    units = pq.read_table(extract_dir / "units.parquet", columns=UNIT_COLS).to_pandas()
    units = units[units["technology"] == "wind_onshore"]
    ops_path = extract_dir / "operators.parquet"
    ops = pq.read_table(ops_path).to_pandas() if ops_path.exists() else None
    wind_ms = None
    if dwd_dir is not None and (
        (dwd_dir / "dwd_wind_grids.npz").exists() or any(dwd_dir.glob("*.zip"))
    ):
        from mastr_radar import wind

        grid = wind.WindGrid.load(dwd_dir)

        def wind_ms(lon, lat):
            return grid.sample(lon, lat)["v100"]

    data = targets(units, ops, as_of, cfg, groups_cfg, wind_ms)
    check_data(data)
    path = out_dir / FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    return [{"name": FILE, "rows": len(data["rows"]), "bytes": path.stat().st_size}]


def check(out_dir: Path) -> None:
    check_data(json.loads((out_dir / FILE).read_text()))


def check_data(d: dict, min_rows: int = 500) -> None:
    problems = []
    if d.get("fields") != FIELDS:
        problems.append("targets: fields differ from the contract.")
    rows = d.get("rows", [])
    if len(rows) < min_rows:
        problems.append(f"targets: only {len(rows)} rows.")
    i = {k: n for n, k in enumerate(FIELDS)}
    for r in rows:
        if len(r) != len(FIELDS):
            problems.append("targets: row length differs from fields.")
            break
        if r[i["owner_type"]] not in OWNER_TYPES or r[i["status"]] not in ("past", "next"):
            problems.append(f"targets: bad owner_type or status in {r[i['owner']]!r}.")
            break
        if not r[i["mw"]] or r[i["mw"]] < 1:
            problems.append(f"targets: {r[i['owner']]!r} below 1 MW.")
            break
    if problems:
        raise TargetsCheckError("Targets check failed:\n- " + "\n- ".join(problems))
