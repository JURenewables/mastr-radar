"""France: CRE tender analyses built around what CRE discloses (contract fr-0.3).

Inputs (all hand-checked or parsed from the CRE synthesis reports):
- `config/fr_tenders.yaml`: one row per PPE2 period (volume, bids, awards, prices).
- `config/fr_tender_details.yaml`: per-period details CRE reports in text or
  vector charts (price spread, land type, community financing, shared
  governance, park and turbine size, makers, parent-company shares).
- `config/fr_tender_winners.csv`: the winner list of each period (rank,
  project, project company, MW).
- `config/fr_tender_groups.yaml`: group attribution from project-company names.

Plus the register units (`data/fr/units.parquet`) to see which awarded projects
are built, and the market block (capture prices) to estimate the CfD top-up.

Output: `web/public/data/fr/tenders.json`. Names only for projects of 1 MW and
more (all project companies are legal entities; CRE publishes them).
"""

from __future__ import annotations

import csv
import re
import unicodedata
from datetime import date
from pathlib import Path

import pandas as pd
import yaml

CONFIG = Path(__file__).resolve().parents[2] / "config"
NAME_MIN_MW = 1.0
FAMILY_TECH = {"wind": "wind_onshore", "solar_ground": "solar", "solar_roof": "solar"}
SMALL_MW = {"solar_ground": 5.0, "solar_roof": 1.0, "neutral": 5.0, "wind": 12.0}


class TenderError(RuntimeError):
    """tenders.json breaks contract fr-0.3."""


def _norm(s: object) -> str:
    if not isinstance(s, str):
        return ""
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def load_inputs(config: Path = CONFIG) -> dict | None:
    p = config / "fr_tenders.yaml"
    if not p.exists():
        return None
    out = {"rounds": yaml.safe_load(p.read_text())}
    d = config / "fr_tender_details.yaml"
    out["details"] = yaml.safe_load(d.read_text())["periods"] if d.exists() else {}
    g = config / "fr_tender_groups.yaml"
    out["groups"] = yaml.safe_load(g.read_text())["groups"] if g.exists() else []
    w = config / "fr_tender_winners.csv"
    rows = []
    if w.exists():
        with w.open() as f:
            for r in csv.DictReader(line for line in f if not line.startswith("#")):
                r["period"] = int(r["period"])
                r["rank"] = int(r["rank"])
                r["mw"] = float(r["mw"])
                rows.append(r)
    out["winners"] = rows
    return out


def attribute(rows: list[dict], groups: list[dict]) -> None:
    pats = [(g["group"], re.compile(g["pattern"], re.I)) for g in groups]
    for r in rows:
        text = f"{r['candidate']} {r['project']}"
        r["group"] = next((name for name, p in pats if p.search(text)), None)


def match_sites(rows: list[dict], units: pd.DataFrame | None, results: dict, as_of: date) -> None:
    """Link awarded projects to register sites: commune name + size, else a unique size."""
    for r in rows:
        r["match"] = None
    if units is None or units.empty:
        return
    u = units[~units["is_small_aggregate"]].copy()
    u["mw"] = u["capacity_kw"] / 1000
    u["cdate"] = pd.to_datetime(u["commissioning_date"], errors="coerce")
    u["town"] = u["municipality"].map(_norm)
    used: set[str] = set()
    order = sorted(rows, key=lambda r: (results[(r["family"], r["period"])], -r["mw"]))
    for r in order:
        tech = "wind_onshore" if r["technology"] == "wind" else "solar"
        start = pd.Timestamp(results[(r["family"], r["period"])]) - pd.Timedelta(days=90)
        c = u[
            (u["technology"] == tech) & (u["cdate"] >= start) & (u["cdate"] <= pd.Timestamp(as_of))
        ]
        c = c[~c["unit_id"].isin(used)]
        if c.empty:
            continue
        text = f" {_norm(r['project'])} {_norm(r['candidate'])} "
        near = c[(c["mw"] - r["mw"]).abs() <= max(0.15 * r["mw"], 0.05)]
        named = near[[len(t) >= 4 and f" {t} " in text for t in near["town"]]]
        hit, method = None, None
        if len(named) >= 1:
            hit, method = named.iloc[(named["mw"] - r["mw"]).abs().argmin()], "commune_and_size"
        else:
            exact = c[(c["mw"] - r["mw"]).abs() <= max(0.005 * r["mw"], 0.011)]
            if len(exact) == 1:
                hit, method = exact.iloc[0], "unique_size"
        if hit is not None:
            used.add(hit["unit_id"])
            r["match"] = {
                "method": method,
                "unit_id": hit["unit_id"],
                "commissioned": str(hit["commissioning_date"]),
                "municipality": hit["municipality"],
                "department_code": hit["department_code"],
                "region": hit["region"],
            }


def _capture_12m(market: dict | None, key: str) -> float | None:
    if not market:
        return None
    xs = [m[key] for m in market.get("monthly", [])[-12:] if m.get(key) is not None]
    return round(sum(xs) / len(xs), 2) if xs else None


def build(inputs: dict, units: pd.DataFrame | None, market: dict | None, as_of: date) -> dict:
    rounds = inputs["rounds"]
    periods = sorted(rounds["periods"], key=lambda r: (r["family"], r["period"]))
    results = {
        (r["family"], r["period"]): date.fromisoformat(str(r["result_date"])) for r in periods
    }
    winners = [dict(w) for w in inputs["winners"]]
    attribute(winners, inputs["groups"])
    match_sites(winners, units, results, as_of)
    details = inputs["details"]

    out_periods = []
    for r in periods:
        fam, p = r["family"], r["period"]
        ws = [w for w in winners if w["family"] == fam and w["period"] == p]
        mws = sorted(w["mw"] for w in ws)
        d = details.get(f"{fam}|{p}", {})
        attributed = sum(w["mw"] for w in ws if w["group"])
        built = [w for w in ws if w["match"]]
        row = {k: (str(v) if k in ("bid_deadline", "result_date") else v) for k, v in r.items()}
        row.update(
            {
                "list_rows": len(ws),
                "list_mw": round(sum(mws), 3),
                "median_mw": round(mws[len(mws) // 2], 2) if mws else None,
                "small_share": round(sum(m for m in mws if m < SMALL_MW[fam]) / sum(mws), 3)
                if mws
                else None,
                "attributed_share": round(attributed / sum(mws), 3) if mws else None,
                "wind_share": round(
                    sum(w["mw"] for w in ws if w["technology"] == "wind") / sum(mws), 3
                )
                if mws and fam == "neutral"
                else None,
                "matched_mw": round(sum(w["mw"] for w in built), 2),
                "matched_awards": len(built),
                "details": d,
            }
        )
        out_periods.append(row)

    groups = []
    for fam in ("wind", "solar_ground", "solar_roof", "neutral"):
        fw = [w for w in winners if w["family"] == fam]
        tot = sum(w["mw"] for w in fw) or 1
        agg: dict[str, dict] = {}
        for w in fw:
            if not w["group"]:
                continue
            a = agg.setdefault(
                w["group"], {"group": w["group"], "mw": 0.0, "awards": 0, "periods": set()}
            )
            a["mw"] += w["mw"]
            a["awards"] += 1
            a["periods"].add(w["period"])
        for a in sorted(agg.values(), key=lambda a: -a["mw"]):
            groups.append(
                {
                    "family": fam,
                    "group": a["group"],
                    "mw": round(a["mw"], 2),
                    "share": round(a["mw"] / tot, 4),
                    "awards": a["awards"],
                    "periods": sorted(a["periods"]),
                }
            )

    projects = [
        {
            "family": w["family"],
            "period": w["period"],
            "result_date": str(results[(w["family"], w["period"])]),
            "rank": w["rank"],
            "mw": w["mw"],
            "technology": w["technology"],
            "project": w["project"],
            "company": w["candidate"],
            "group": w["group"],
            "match": w["match"],
        }
        for w in winners
        if w["mw"] >= NAME_MIN_MW
    ]
    small = [w for w in winners if w["mw"] < NAME_MIN_MW]

    support = []
    cap = {"wind": _capture_12m(market, "wind"), "solar": _capture_12m(market, "solar")}
    for fam in ("wind", "solar_ground", "solar_roof", "neutral"):
        ps = [r for r in periods if r["family"] == fam]
        if not ps:
            continue
        last = ps[-1]
        c = cap["wind" if fam == "wind" else "solar"]
        support.append(
            {
                "family": fam,
                "award_price": last["award_price"],
                "period": last["period"],
                "capture_12m": c,
                "top_up": round(last["award_price"] - c, 2) if c is not None else None,
                "awarded_mw": round(sum(r["awarded_mw"] for r in ps), 1),
            }
        )

    return {
        "as_of": str(max(results.values())),
        "register_as_of": str(as_of),
        "families": rounds.get("families", {}),
        "periods": out_periods,
        "groups": groups,
        "projects": projects,
        "small_projects": {"count": len(small), "mw": round(sum(w["mw"] for w in small), 2)},
        "support": support,
        "name_min_mw": NAME_MIN_MW,
    }


def check(t: dict) -> None:
    for r in t["periods"]:
        where = f"{r['family']} P{r['period']}"
        if r["list_rows"] and abs(r["list_mw"] - r["awarded_mw"]) > max(
            1.0, 0.01 * r["awarded_mw"]
        ):
            raise TenderError(
                f"{where}: winner list MW {r['list_mw']} vs awarded {r['awarded_mw']}"
            )
    if any(p["mw"] < t["name_min_mw"] for p in t["projects"]):
        raise TenderError("a project under the name threshold is listed")
    if any(g["share"] > 1 for g in t["groups"]):
        raise TenderError("group share above 100%")
    date.fromisoformat(t["as_of"])
