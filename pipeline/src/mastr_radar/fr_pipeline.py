"""France, stations 2 and 3 (contract v1.23, "France v0.1").

Station 2 (`extract`): the national register CSV (RTE / ODRÉ, downloaded by
`fr_register.download`) → `data/fr/units.parquet` with English column names.
French source column names exist only in this module and `fr_register`.

Station 3 (`build`): `units.parquet` (+ optional Energy-Charts market series)
→ `web/public/data/fr/`: `overview.json`, `sites.json`, `departments.geojson`
and `manifest.json`. `check` validates them against the contract and fails
loudly.

Privacy: the register gives no operator and no coordinates. Sites under 36 kW
come as totals per area; they only enter totals, never lists. Lists show sites
of 1 MW and more, by commune, without names.
"""

from __future__ import annotations

import json
import logging
import math
import unicodedata
from datetime import UTC, date, datetime
from pathlib import Path

import numpy as np
import pandas as pd
import requests

log = logging.getLogger(__name__)


def _clean(o):
    """NaN/inf → None, numpy scalars → Python, so the web files are strict JSON."""
    if isinstance(o, dict):
        return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, list | tuple):
        return [_clean(v) for v in o]
    if isinstance(o, np.generic):
        o = o.item()
    if isinstance(o, float) and not math.isfinite(o):
        return None
    return o


def _dumps(o, **kw) -> str:
    """Strict JSON for the website: refuses NaN instead of writing invalid files."""
    return json.dumps(_clean(o), ensure_ascii=False, allow_nan=False, **kw)


CONTRACT = "fr-0.4"
PIPELINE_ROOT = Path(__file__).resolve().parents[2]
DEPARTMENTS = PIPELINE_ROOT / "assets" / "boundaries" / "fr_departments.geojson"
SMALL_KW = 36.0
LIST_MIN_KW = 1000.0
TECHS = (
    "solar",
    "wind_onshore",
    "wind_offshore",
    "storage",
    "hydro",
    "biomass",
    "nuclear",
    "fossil",
    "other",
)
RENEWABLE = ("solar", "wind_onshore", "wind_offshore", "hydro", "biomass")
UNITS_COLUMNS = (
    "unit_id",
    "technology",
    "technology_detail",
    "capacity_kw",
    "commissioning_date",
    "connection_date",
    "is_small_aggregate",
    "site_count",
    "region",
    "region_code",
    "department",
    "department_code",
    "municipality",
    "municipality_key",
    "substation",
    "voltage",
    "grid_operator",
    "energy_injected_kwh",
    "version_date",
)


class FranceError(RuntimeError):
    """A French station produced output that breaks its contract."""


def _norm(s: object) -> str:
    if not isinstance(s, str):
        return ""
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return s.strip().lower()


def technology(filiere: object, technologie: object) -> str:
    f, t = _norm(filiere), _norm(technologie)
    if f.startswith("solaire"):
        return "solar"
    if f.startswith("eolien"):
        return "wind_offshore" if "mer" in t else "wind_onshore"
    if f.startswith("stockage"):
        return "storage"
    if f.startswith("hydraulique"):
        return "hydro"
    if f.startswith("bioenergie"):
        return "biomass"
    if f.startswith("nucleaire"):
        return "nuclear"
    if f.startswith("thermique"):
        return "fossil"
    return "other"


def _date(s: pd.Series) -> pd.Series:
    return pd.to_datetime(s, errors="coerce", dayfirst=True).dt.date


def _col(df: pd.DataFrame, name: str) -> pd.Series:
    low = {c.lower(): c for c in df.columns}
    c = low.get(name.lower())
    return df[c] if c else pd.Series([None] * len(df), index=df.index)


def extract(register_csv: Path, out: Path, sep: str = ";") -> pd.DataFrame:
    """Station 2: register CSV → units.parquet (one row per site or small-site total)."""
    raw = pd.read_csv(register_csv, sep=sep, low_memory=False, dtype=str)
    if raw.empty:
        raise FranceError("Register is empty.")
    cap = pd.to_numeric(_col(raw, "puisMaxInstallee"), errors="coerce")
    n = pd.to_numeric(_col(raw, "nbInstallations"), errors="coerce").fillna(1).astype(int)
    eic = _col(raw, "codeEICResourceObject")
    commune_key = _col(raw, "codeINSEECommune").fillna("")
    df = pd.DataFrame(
        {
            "technology": [
                technology(a, b)
                for a, b in zip(_col(raw, "filiere"), _col(raw, "technologie"), strict=True)
            ],
            "technology_detail": _col(raw, "technologie"),
            "capacity_kw": cap.astype(float),
            "commissioning_date": _date(_col(raw, "dateMiseEnservice")),
            "connection_date": _date(_col(raw, "dateRaccordement")),
            "site_count": n,
            "region": _col(raw, "region"),
            "region_code": _col(raw, "codeRegion").str.replace(r"\.0$", "", regex=True),
            "department": _col(raw, "departement"),
            "department_code": _col(raw, "codeDepartement").str.strip(),
            "municipality": _col(raw, "commune"),
            "municipality_key": commune_key,
            "substation": _col(raw, "posteSource"),
            "voltage": _col(raw, "tensionRaccordement"),
            "grid_operator": _col(raw, "gestionnaire"),
            "energy_injected_kwh": pd.to_numeric(
                _col(raw, "energieAnnuelleGlissanteInjectee"), errors="coerce"
            ),
            "version_date": _date(_col(raw, "dateDebutVersion")),
        }
    )
    df["is_small_aggregate"] = (n > 1) | (cap < SMALL_KW)
    # Unit key: the EIC code where present, else a stable hash (contract v1.23).
    fallback = pd.util.hash_pandas_object(
        pd.DataFrame(
            {
                "c": commune_key,
                "t": df["technology_detail"].fillna(""),
                "p": cap.round(1).astype(str),
                "d": df["commissioning_date"].astype(str),
            }
        ),
        index=False,
    ).map(lambda h: f"FR-{h:016x}")
    df["unit_id"] = eic.where(eic.notna() & (eic.str.len() > 0), fallback)
    df = df[list(UNITS_COLUMNS)]
    df = df[df["capacity_kw"].notna()]
    out.parent.mkdir(parents=True, exist_ok=True)
    df.to_parquet(out, index=False)
    log.info("France units: %d rows, %.1f GW", len(df), df["capacity_kw"].sum() / 1e6)
    return df


# --- Energy-Charts market series (France bidding zone), optional -----------------

EC = "https://api.energy-charts.info"


def _ec(path: str, timeout: int = 90, tries: int = 5) -> dict:
    """Energy-Charts with a pause between calls and backoff on 429 (rate limit)."""
    import time

    for k in range(tries):
        time.sleep(1.2)
        r = requests.get(f"{EC}/{path}", timeout=timeout)
        if r.status_code == 429 and k < tries - 1:
            time.sleep(10 * (k + 1))
            continue
        r.raise_for_status()
        return r.json()
    return {}


def fetch_market(cache: Path, months: int = 24, today: date | None = None) -> Path:
    """Monthly day-ahead base and capture prices for solar and wind, plus yearly capacity."""
    today = today or date.today()
    rows: list[dict] = []
    y, m = today.year, today.month
    for _ in range(months):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        start = date(y, m, 1)
        end = date(y + (m == 12), m % 12 + 1, 1)
        try:
            p = _ec(f"price?bzn=FR&start={start}&end={end}")
            g = _ec(f"public_power?country=fr&start={start}&end={end}")
        except requests.RequestException as exc:
            log.warning("Energy-Charts %s failed: %s", start, exc)
            continue
        price = pd.Series(p.get("price"), index=p.get("unix_seconds"), dtype=float)
        price = price.groupby(price.index // 3600 * 3600).mean()
        price = price.dropna()
        gen = {}
        for t in g.get("production_types", []):
            s = pd.Series(t["data"], index=g["unix_seconds"], dtype=float)
            gen[t["name"]] = s.groupby(s.index // 3600 * 3600).mean()

        def capture(names: tuple[str, ...], gen=gen, price=price) -> float | None:
            parts = [gen[n] for n in names if n in gen]
            if not parts:
                return None
            v = pd.concat(parts, axis=1).sum(axis=1).reindex(price.index).fillna(0)
            return None if v.sum() <= 0 else round(float((v * price).sum() / v.sum()), 2)

        rows.append(
            {
                "month": f"{y}-{m:02d}",
                "base": round(float(price.mean()), 2) if len(price) else None,
                "solar": capture(("Solar",)),
                "wind": capture(("Wind onshore", "Wind offshore")),
                "negative_hours": int((price < 0).sum()),
            }
        )
    out = {"monthly": sorted(rows, key=lambda r: r["month"]), "fetched": str(today)}
    try:
        ip = _ec("installed_power?country=fr&time_step=yearly")
        out["installed_gw"] = {
            "years": ip["time"],
            "series": [{"name": t["name"], "data": t["data"]} for t in ip["production_types"]],
        }
    except requests.RequestException as exc:
        log.warning("Energy-Charts installed power failed: %s", exc)
    if not rows:
        raise FranceError("No market month could be fetched.")
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out))
    return cache


# --- Station 3 --------------------------------------------------------------------


def _area_km2(geom: dict) -> float:
    from pyproj import Geod

    geod = Geod(ellps="WGS84")
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    total = 0.0
    for poly in polys:
        for k, ring in enumerate(poly):
            lon, lat = zip(*ring, strict=True)
            a, _ = geod.polygon_area_perimeter(lon, lat)
            total += abs(a) if k == 0 else -abs(a)
    return total / 1e6


def _mw(x: float) -> float:
    return round(float(x) / 1000, 1)


def _as_of(df: pd.DataFrame, today: date) -> date:
    for col in ("version_date", "commissioning_date"):
        s = pd.to_datetime(df[col], errors="coerce").dropna()
        s = s[s.dt.date <= today]
        if not s.empty:
            return s.max().date()
    return today


def build(
    units_path: Path,
    out_dir: Path,
    market_path: Path | None = None,
    departments: Path = DEPARTMENTS,
    targets: dict | None = None,
    tenders: dict | None = None,
    tender_inputs: dict | None = None,
    players_inputs: dict | None = None,
    economics_cfg: dict | None = None,
    grid_dir: Path | None = None,
    today: date | None = None,
) -> dict:
    today = today or date.today()
    u = pd.read_parquet(units_path)
    if u.empty:
        raise FranceError("units.parquet is empty")
    as_of = _as_of(u, today)
    out_dir.mkdir(parents=True, exist_ok=True)
    u["year"] = pd.to_datetime(u["commissioning_date"], errors="coerce").dt.year
    u["month"] = pd.to_datetime(u["commissioning_date"], errors="coerce").dt.strftime("%Y-%m")
    single = u[~u["is_small_aggregate"]]

    totals = []
    for t in TECHS:
        x = u[u["technology"] == t]
        if x.empty:
            continue
        small = x[x["is_small_aggregate"]]
        totals.append(
            {
                "technology": t,
                "mw": _mw(x["capacity_kw"].sum()),
                "sites": int(x.loc[~x["is_small_aggregate"]].shape[0]),
                "small_sites": int(small["site_count"].sum()),
                "small_mw": _mw(small["capacity_kw"].sum()),
            }
        )

    yr = single[(single["year"] >= 2000) & (single["year"] <= as_of.year)]
    by_year = [
        {"year": int(y), "technology": t, "mw": _mw(g["capacity_kw"].sum()), "sites": len(g)}
        for (y, t), g in yr.groupby(["year", "technology"])
    ]
    first_month = f"{as_of.year - 3}-01"
    mo = single[(single["month"] >= first_month) & (single["month"] <= as_of.strftime("%Y-%m"))]
    by_month = [
        {"month": m, "technology": t, "mw": _mw(g["capacity_kw"].sum()), "sites": len(g)}
        for (m, t), g in mo.groupby(["month", "technology"])
    ]

    geo = json.loads(departments.read_text())
    areas = {f["properties"]["code"]: _area_km2(f["geometry"]) for f in geo["features"]}
    dep_rows = []
    for (code, name, region), g in u.groupby(
        ["department_code", "department", "region"], dropna=True
    ):
        mw = {t: _mw(g.loc[g["technology"] == t, "capacity_kw"].sum()) for t in RENEWABLE}
        mw["storage"] = _mw(g.loc[g["technology"] == "storage", "capacity_kw"].sum())
        recent = g[(g["year"] >= as_of.year - 2) & ~g["is_small_aggregate"]]
        area = areas.get(str(code))
        dep_rows.append(
            {
                "code": str(code),
                "name": name,
                "region": region,
                "area_km2": round(area, 1) if area else None,
                "mw": mw,
                "added_3y_mw": {
                    t: _mw(recent.loc[recent["technology"] == t, "capacity_kw"].sum())
                    for t in ("solar", "wind_onshore", "storage")
                },
            }
        )
    reg_rows = []
    for region, g in u.groupby("region", dropna=True):
        reg_rows.append(
            {
                "region": region,
                "mw": {t: _mw(g.loc[g["technology"] == t, "capacity_kw"].sum()) for t in TECHS},
            }
        )

    bins = [0, 100, 1000, 5000, 10000, 50000, math.inf]
    labels = ["< 0.1 MW", "0.1–1 MW", "1–5 MW", "5–10 MW", "10–50 MW", "≥ 50 MW"]
    size = []
    for t in ("solar", "wind_onshore", "storage"):
        x = single[single["technology"] == t]
        cut = pd.cut(x["capacity_kw"], bins=bins, labels=labels, right=False)
        for lab, g in x.groupby(cut, observed=False):
            size.append(
                {
                    "technology": t,
                    "band": str(lab),
                    "mw": _mw(g["capacity_kw"].sum()),
                    "sites": len(g),
                }
            )
    volt = [
        {"technology": t, "voltage": v, "mw": _mw(g["capacity_kw"].sum()), "sites": len(g)}
        for (t, v), g in single[single["technology"].isin(RENEWABLE + ("storage",))].groupby(
            ["technology", "voltage"]
        )
    ]

    # Capacity factors from rolling annual energy fed in (sites older than 18 months).
    cf_rows = []
    old = single[
        (
            pd.to_datetime(single["commissioning_date"], errors="coerce")
            < pd.Timestamp(as_of) - pd.DateOffset(months=18)
        )
        & (single["energy_injected_kwh"] > 0)
        & single["technology"].isin(("solar", "wind_onshore", "wind_offshore"))
    ].copy()
    if not old.empty:
        old["cf"] = old["energy_injected_kwh"] / (old["capacity_kw"] * 8760)
        scale = 1000.0 if old.loc[old["technology"] == "wind_onshore", "cf"].median() > 5 else 1.0
        old["cf"] = old["cf"] / scale
        old = old[(old["cf"] > 0.02) & (old["cf"] < 0.7)]
        for (t, reg), g in old.groupby(["technology", "region"]):
            if len(g) >= 5:
                w = np.average(g["cf"], weights=g["capacity_kw"])
                cf_rows.append(
                    {"technology": t, "region": reg, "cf": round(float(w), 3), "sites": len(g)}
                )
        for t, g in old.groupby("technology"):
            cf_rows.append(
                {
                    "technology": t,
                    "region": None,
                    "cf": round(float(np.average(g["cf"], weights=g["capacity_kw"])), 3),
                    "sites": len(g),
                }
            )

    market = json.loads(market_path.read_text()) if market_path and market_path.exists() else None

    overview = {
        "as_of": str(as_of),
        "totals": totals,
        "by_year": by_year,
        "by_month": by_month,
        "departments": sorted(dep_rows, key=lambda r: r["code"]),
        "regions": sorted(reg_rows, key=lambda r: r["region"]),
        "size_bands": size,
        "voltage": volt,
        "capacity_factors": cf_rows,
        "targets": targets or {},
        "tenders": tenders_block(tenders),
        "market": market,
    }
    (out_dir / "overview.json").write_text(_dumps(overview))

    big = single[
        (single["capacity_kw"] >= LIST_MIN_KW)
        & single["technology"].isin(RENEWABLE + ("storage",))
        & (single["year"] >= as_of.year - 5)
    ].sort_values("commissioning_date", ascending=False)
    sites = [
        {
            "id": r.unit_id,
            "technology": r.technology,
            "mw": round(r.capacity_kw / 1000, 2),
            "commissioned": str(r.commissioning_date),
            "municipality": r.municipality,
            "department": r.department,
            "department_code": r.department_code,
            "region": r.region,
            "substation": r.substation if isinstance(r.substation, str) else None,
            "voltage": r.voltage if isinstance(r.voltage, str) else None,
        }
        for r in big.itertuples()
    ]
    (out_dir / "sites.json").write_text(
        _dumps({"as_of": str(as_of), "min_mw": LIST_MIN_KW / 1000, "sites": sites})
    )
    (out_dir / "departments.geojson").write_text(departments.read_text())

    tender_rows = None
    if tender_inputs:
        from mastr_radar import fr_tenders

        t = fr_tenders.build(tender_inputs, u, market, as_of)
        fr_tenders.check(t)
        (out_dir / "tenders.json").write_text(_dumps(t))
        tender_rows = len(t["projects"])
    extra: list[tuple[str, int]] = []
    if players_inputs is not None:
        from mastr_radar import fr_players

        pl = fr_players.build(
            players_inputs.get("icpe"),
            players_inputs.get("owners"),
            u,
            tender_inputs,
            players_inputs.get("deals"),
            as_of,
        )
        (out_dir / "players.json").write_text(_dumps(pl, default=str))
        extra.append(("players.json", len((pl.get("wind_farms") or {}).get("groups", []))))
    if economics_cfg and tender_inputs:
        from mastr_radar import fr_economics

        ec = fr_economics.build(economics_cfg, tender_inputs["rounds"]["periods"], u, as_of)
        (out_dir / "economics.json").write_text(_dumps(ec))
        extra.append(("economics.json", sum(len(f["rounds"]) for f in ec["families"])))
    if grid_dir is not None:
        from mastr_radar import fr_grid

        gr = fr_grid.build(grid_dir, u)
        if gr:
            (out_dir / "grid.json").write_text(_dumps(gr))
            extra.append(("grid.json", len((gr.get("constraints") or {}).get("rows", []))))
    files = []
    for name, rows in (
        (
            ("overview.json", len(dep_rows)),
            ("sites.json", len(sites)),
            ("departments.geojson", len(geo["features"])),
        )
        + ((("tenders.json", tender_rows),) if tender_rows is not None else ())
        + tuple(extra)
    ):
        files.append({"name": name, "rows": rows, "bytes": (out_dir / name).stat().st_size})
    manifest = {
        "country": "fr",
        "contract_version": CONTRACT,
        "as_of": str(as_of),
        "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "units": int(len(u)),
        "sites": int(len(single)),
        "small_area_rows": int(u["is_small_aggregate"].sum()),
        "total_mw": _mw(u["capacity_kw"].sum()),
        "files": files,
        "sources": [
            {
                "name": "Registre national des installations de production et de stockage "
                "d'électricité (RTE, Enedis, EDF SEI and local grid operators, via ODRÉ)",
                "licence": "Licence Ouverte / Open Licence 2.0",
                "url": "https://www.data.gouv.fr/datasets/5bfcc5a006e3e744e304ccf0",
            },
            {
                "name": "Energy-Charts (Fraunhofer ISE): day-ahead prices and generation, "
                "France bidding zone",
                "licence": "CC BY 4.0",
                "url": "https://www.energy-charts.info",
            },
            {
                "name": "Department boundaries: IGN Admin Express COG 2018 (via france-geojson)",
                "licence": "Licence Ouverte / Open Licence 2.0",
                "url": "https://github.com/gregoiredavid/france-geojson",
            },
        ],
    }
    (out_dir / "manifest.json").write_text(_dumps(manifest, indent=1))
    check(out_dir)
    return manifest


TENDER_FAMILIES = ("wind", "solar_ground", "solar_roof", "neutral")
TENDER_FIELDS = (
    "family",
    "period",
    "bid_deadline",
    "result_date",
    "volume_mw",
    "bids",
    "bids_mw",
    "bids_price",
    "awards",
    "awarded_mw",
    "award_price",
    "note",
    "source",
)


TENDERS_CONFIG = PIPELINE_ROOT / "config" / "fr_tenders.yaml"


def load_tenders(path: Path = TENDERS_CONFIG) -> dict | None:
    import yaml

    return yaml.safe_load(path.read_text()) if path.exists() else None


def tenders_block(cfg: dict | None) -> dict | None:
    """CRE PPE2 tender periods from the hand-checked config (contract fr-0.2)."""
    if not cfg:
        return None
    rows = []
    for r in cfg.get("periods", []):
        row = {k: r.get(k) for k in TENDER_FIELDS}
        for k in ("bid_deadline", "result_date"):
            row[k] = str(row[k]) if row[k] is not None else None
        rows.append(row)
    rows.sort(key=lambda r: (r["family"], r["period"]))
    return {"families": cfg.get("families", {}), "periods": rows}


def check_tenders(t: dict | None) -> None:
    if t is None:
        return
    for r in t["periods"]:
        where = f"tenders {r['family']} P{r['period']}"
        if r["family"] not in TENDER_FAMILIES:
            raise FranceError(f"{where}: unknown family")
        if not (20 <= (r["award_price"] or 0) <= 250):
            raise FranceError(f"{where}: award price out of range")
        if not (r["awarded_mw"] or 0) > 0 or not (r["volume_mw"] or 0) > 0:
            raise FranceError(f"{where}: capacity missing")
        if r["bids_mw"] is not None and r["bids_mw"] < r["awarded_mw"]:
            raise FranceError(f"{where}: awarded more than bid")
        date.fromisoformat(r["result_date"])
        if not str(r.get("source", "")).startswith("https://www.cre.fr/"):
            raise FranceError(f"{where}: source must be a CRE document")


def check(out_dir: Path) -> None:
    """Fail loudly when the French explorer files break contract fr-0.1."""
    m = json.loads((out_dir / "manifest.json").read_text())
    if m.get("contract_version") != CONTRACT or m.get("country") != "fr":
        raise FranceError("manifest: wrong contract or country")
    date.fromisoformat(m["as_of"])

    def _no_nan(c: str):
        raise FranceError(f"{c} in a French web file: browsers cannot read it")

    for f in m["files"]:
        p = out_dir / f["name"]
        if p.suffix in (".json", ".geojson") and p.exists():
            json.loads(p.read_text(), parse_constant=_no_nan)
    o = json.loads((out_dir / "overview.json").read_text())
    for key in ("totals", "by_year", "by_month", "departments", "regions", "size_bands"):
        if not isinstance(o.get(key), list):
            raise FranceError(f"overview.{key} missing")
    techs = {t["technology"] for t in o["totals"]}
    if not techs <= set(TECHS):
        raise FranceError(f"unknown technologies {techs - set(TECHS)}")
    if any(t["mw"] < 0 for t in o["totals"]):
        raise FranceError("negative capacity")
    check_tenders(o.get("tenders"))
    s = json.loads((out_dir / "sites.json").read_text())
    if any(x["mw"] < s["min_mw"] for x in s["sites"]):
        raise FranceError("sites.json lists a site below the minimum size")
    total = sum(f["bytes"] for f in m["files"])
    if total > 8e6:
        raise FranceError(f"French files too large: {total / 1e6:.1f} MB")
