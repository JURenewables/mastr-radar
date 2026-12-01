"""Competitor pipeline tracker (contract v1.19) → auctions/pipeline.json (station 3).

Follows onshore wind and large solar (≥ 1 MW) through the register stages
(registered without permit, permitted, awarded, built in the last 12 months)
and assigns each unit to a company group: first by its award (auctions files
written earlier in station 3), then by the operator's company name, then by
the office address (internal operators.parquet; addresses never published).
Also lists new permits registered in the last 90 days (companies only).
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq
import yaml

from mastr_radar import auctions as wa

FILE = "auctions/pipeline.json"
TECHS = ("wind_onshore", "solar")
STAGES = ("early", "permitted", "awarded", "built")
PIPE = ("early", "permitted", "awarded")
RULES = {"solar_min_kw": 1000, "recent_days": 90, "built_months": 12, "top_groups": 40}
RECENT_FIELDS = [
    "permit_registered",
    "technology",
    "group",
    "owner",
    "park",
    "district",
    "state",
    "units",
    "mw",
    "stage",
    "planned_year",
]
UNIT_COLS = [
    "unit_id",
    "technology",
    "status",
    "capacity_kw",
    "commissioning_date",
    "planned_commissioning_date",
    "state",
    "district",
    "operator_id",
    "operator_name",
    "operator_is_person",
    "wind_park",
]
DETAIL_COLS = ["unit_id", "award_no", "permit_date", "permit_registered", "park_name"]


class PipelineCheckError(Exception):
    """Raised when pipeline.json breaks the contract."""


def norm_award(s) -> str | None:
    if s is None or (isinstance(s, float) and pd.isna(s)):
        return None
    return re.sub(r"[\s/_]+", "-", str(s).strip().upper())


def _mw(kw: float) -> float:
    return round(float(kw) / 1000, 1)


def stage_of(df: pd.DataFrame, as_of: date, months: int) -> pd.Series:
    """Register stage per unit, or None when the unit is outside the tracker."""
    built_from = pd.Timestamp(as_of) - pd.DateOffset(months=months)
    com = pd.to_datetime(df["commissioning_date"], errors="coerce")
    planned = df["status"] == "planned"
    out = pd.Series([None] * len(df), index=df.index, dtype=object)
    out[planned] = "early"
    out[planned & df["permit_date"].notna()] = "permitted"
    out[planned & df["award_no"].notna()] = "awarded"
    out[(df["status"] == "operating") & (com > built_from) & (com <= pd.Timestamp(as_of))] = "built"
    return out


def address_labels(ops: pd.DataFrame, addrs: set[str], cfg: dict, reviewed: dict) -> dict:
    """Address key → group, by the same rule as auctions.office_groups."""
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}
    labels: dict[str, str] = {}
    for addr, names in ops[ops["addr"].isin(addrs)].groupby("addr")["name"]:
        groups = [g for n in names if (g := wa.attribute(str(n), cfg)[0]) and g not in buckets]
        if not groups:
            continue
        top = max(set(groups), key=groups.count)
        n = groups.count(top)
        if n == len(groups) or (n >= 2 and n / len(groups) >= 0.6):
            labels[addr] = top
    for e in reviewed.get("addresses", []):
        labels[wa.address_key(e["street"], e["house_number"], e["postcode"])] = e["group"]
    return labels


def assign(
    df: pd.DataFrame,
    award_group: dict[str, tuple[str | None, str]],
    ops: pd.DataFrame | None,
    cfg: dict,
    reviewed: dict,
) -> pd.DataFrame:
    """Add group, category and how (award / name / office / none) per unit."""
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}
    names = df["operator_name"].fillna("").astype(str)
    by_name = {n: wa.attribute(n, cfg) for n in names.unique()}
    addr_group: dict[str, str] = {}
    if ops is not None and len(ops):
        o = ops[ops["operator_id"].isin(set(df["operator_id"].dropna()))]
        addrs = set(o["addr"])
        labels = address_labels(ops, addrs, cfg, reviewed)
        addr_group = {
            op: labels[a] for op, a in zip(o["operator_id"], o["addr"], strict=True) if a in labels
        }
    groups, cats, how = [], [], []
    for aw, op, n in zip(df["award_key"], df["operator_id"], names, strict=True):
        g, c, h = None, "unattributed", "none"
        if aw in award_group and award_group[aw][0]:
            g, c, h = award_group[aw][0], award_group[aw][1], "award"
        elif by_name[n][0]:
            g, c, h = by_name[n][0], by_name[n][1], "name"
        elif op in addr_group:
            g, h = addr_group[op], "office"
            c = wa.category_of(g, cfg)
        groups.append(None if g in buckets else g)
        cats.append(c)
        how.append(h)
    return df.assign(group=groups, category=cats, how=how)


def tracker(units: pd.DataFrame, as_of: date, recent_from: date) -> dict:
    """Aggregate assigned units (with stage, group, category, how) into the file."""
    u = units[units["stage"].notna()].copy()
    u["kw"] = u["capacity_kw"].astype(float)
    totals = {
        t: {
            s: {
                "units": int(((u["technology"] == t) & (u["stage"] == s)).sum()),
                "mw": _mw(u.loc[(u["technology"] == t) & (u["stage"] == s), "kw"].sum()),
                "attributed_mw": _mw(
                    u.loc[
                        (u["technology"] == t) & (u["stage"] == s) & u["group"].notna(), "kw"
                    ].sum()
                ),
            }
            for s in STAGES
        }
        for t in TECHS
    }
    by_category = {
        t: {
            c: {s: _mw(g.loc[g["stage"] == s, "kw"].sum()) for s in STAGES}
            for c, g in u[u["technology"] == t].groupby("category")
        }
        for t in TECHS
    }
    by_state = {
        t: {
            st: {s: _mw(g.loc[g["stage"] == s, "kw"].sum()) for s in STAGES}
            for st, g in u[u["technology"] == t].groupby("state")
        }
        for t in TECHS
    }
    pyear = pd.to_datetime(u["planned_commissioning_date"], errors="coerce").dt.year
    u["pyear"] = pyear
    named = u[u["group"].notna()]
    pipe_kw = named[named["stage"].isin(PIPE)].groupby("group")["kw"].sum()
    built_kw = named[named["stage"] == "built"].groupby("group")["kw"].sum()
    rank = (pipe_kw.add(built_kw, fill_value=0)).sort_values(ascending=False)
    rank = rank.head(RULES["top_groups"]).index
    recent_mask = pd.to_datetime(u["permit_registered"], errors="coerce") >= pd.Timestamp(
        recent_from
    )
    years = [str(as_of.year + i) for i in range(5)]
    groups = []
    for g in rank:
        x = named[named["group"] == g]
        pipe = x[x["stage"].isin(PIPE)]
        groups.append(
            {
                "group": g,
                "category": x["category"].mode().iloc[0],
                "mw": {
                    t: {
                        s: _mw(x.loc[(x["technology"] == t) & (x["stage"] == s), "kw"].sum())
                        for s in STAGES
                    }
                    for t in TECHS
                },
                "units": {
                    t: {s: int(((x["technology"] == t) & (x["stage"] == s)).sum()) for s in STAGES}
                    for t in TECHS
                },
                "planned_year_mw": {
                    y: _mw(pipe.loc[pipe["pyear"] == int(y), "kw"].sum()) for y in years
                },
                "recent_permits_mw": _mw(
                    x.loc[recent_mask.reindex(x.index, fill_value=False), "kw"].sum()
                ),
                "top_states": {
                    k: _mw(v)
                    for k, v in pipe.groupby("state")["kw"]
                    .sum()
                    .sort_values(ascending=False)
                    .head(3)
                    .items()
                },
                "how_mw": {
                    h: _mw(x.loc[x["how"] == h, "kw"].sum()) for h in ("award", "name", "office")
                },
            }
        )
    # New permits: companies only, grouped per operator and park.
    rec = u[recent_mask & u["stage"].isin(PIPE)].copy()
    rec = rec[rec["owner_ok"]]
    rec["park"] = rec["park_name"].fillna(rec["wind_park"]).fillna("").astype(str).str.strip()
    rows = []
    for (_, t, park, dist), x in rec.groupby(
        ["operator_id", "technology", "park", "district"], dropna=False, sort=False
    ):
        rows.append(
            [
                str(pd.to_datetime(x["permit_registered"]).max().date()),
                t,
                x["group"].iloc[0],
                str(x["operator_name"].iloc[0]),
                park or None,
                None if pd.isna(dist) else dist,
                x["state"].iloc[0],
                int(len(x)),
                _mw(x["kw"].sum()),
                "awarded" if (x["stage"] == "awarded").any() else x["stage"].mode().iloc[0],
                None if x["pyear"].isna().all() else int(x["pyear"].min()),
            ]
        )
    rows = [[None if isinstance(v, float) and pd.isna(v) else v for v in r] for r in rows]
    rows.sort(key=lambda r: (r[0], r[8]), reverse=True)
    return {
        "as_of": as_of.isoformat(),
        "rules": {**RULES, "recent_from": recent_from.isoformat()},
        "techs": list(TECHS),
        "stages": list(STAGES),
        "totals": totals,
        "by_category": by_category,
        "by_state": by_state,
        "groups": groups,
        "recent": {"fields": RECENT_FIELDS, "rows": rows},
    }


def build(
    extract_dir: Path,
    out_dir: Path,
    as_of: date,
    rounds: list[dict] = (),
    cache_dir: Path | None = None,
) -> list[dict]:
    cfg = yaml.safe_load(wa.GROUPS_CONFIG.read_text())
    reviewed = yaml.safe_load(wa.REVIEWED_CONFIG.read_text()) if wa.REVIEWED_CONFIG.exists() else {}
    u = pq.read_table(extract_dir / "units.parquet", columns=UNIT_COLS).to_pandas()
    u = u[u["technology"].isin(TECHS)]
    u = u[(u["technology"] != "solar") | (u["capacity_kw"] >= RULES["solar_min_kw"])]
    u = u.drop_duplicates("unit_id")
    det = pq.read_table(extract_dir / "unit_details.parquet", columns=DETAIL_COLS).to_pandas()
    u = u.merge(det.drop_duplicates("unit_id"), on="unit_id", how="left")
    # Turbines on a BNetzA award list count as awarded even without an award
    # number in MaStR (as in outlook.json); their award gives the group.
    on_list: dict[str, str] = {}
    if cache_dir is not None:
        eeg = pq.read_table(extract_dir / "units.parquet", columns=["unit_id", "eeg_id"])
        key = dict(zip(*(eeg.column(c).to_pylist() for c in ("eeg_id", "unit_id")), strict=True))
        for rnd in rounds:
            xlsx = cache_dir / f"{rnd['id']}.xlsx"
            if xlsx.exists():
                for a in wa.parse_award_list(xlsx):
                    for t in a["turbines"]:
                        on_list.setdefault(key.get(t, t), a["award_no"])
    listed = u["unit_id"].map(on_list)
    u["award_no"] = u["award_no"].where(u["award_no"].notna(), listed)
    u["stage"] = stage_of(u, as_of, RULES["built_months"])
    u = u[u["stage"].notna()].copy()
    u["award_key"] = u["award_no"].map(norm_award)
    award_group: dict[str, tuple[str | None, str]] = {}
    for f in ("awards.json", "solar_awards.json"):
        p = out_dir / "auctions" / f
        if p.exists():
            for a in json.loads(p.read_text())["awards"]:
                award_group.setdefault(
                    norm_award(a["award_no"]), (a.get("group"), a.get("category"))
                )
    ops_path = extract_dir / "operators.parquet"
    ops = None
    if ops_path.exists():
        ops = pq.read_table(ops_path).to_pandas()
        ops["addr"] = [
            wa.address_key(*v)
            for v in zip(ops["street"], ops["house_number"], ops["postcode"], strict=True)
        ]
    u = assign(u, award_group, ops, cfg, reviewed)
    u["owner_ok"] = (
        u["operator_name"].notna()
        & ~u["operator_is_person"].fillna(False).astype(bool)
        & u["operator_name"].fillna("").map(lambda n: wa.is_legal_entity(str(n), cfg))
        & (u["capacity_kw"] >= 1000)
    )
    data = tracker(u, as_of, as_of - timedelta(days=RULES["recent_days"]))
    check_data(data)
    path = out_dir / FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
    return [{"name": FILE, "rows": len(data["recent"]["rows"]), "bytes": path.stat().st_size}]


def check(out_dir: Path) -> None:
    check_data(json.loads((out_dir / FILE).read_text()))


def check_data(d: dict, min_groups: int = 10) -> None:
    problems = []
    if d.get("stages") != list(STAGES) or d.get("techs") != list(TECHS):
        problems.append("pipeline: stages or techs differ from the contract.")
    if len(d.get("groups", [])) < min_groups:
        problems.append(f"pipeline: only {len(d.get('groups', []))} groups.")
    for t in TECHS:
        for s in STAGES:
            v = d["totals"][t][s]
            if v["attributed_mw"] > v["mw"] + 0.1:
                problems.append(f"pipeline: {t} {s} attributed above total.")
    if d["recent"]["fields"] != RECENT_FIELDS:
        problems.append("pipeline: recent fields differ from the contract.")
    if any(len(r) != len(RECENT_FIELDS) or not r[3] for r in d["recent"]["rows"]):
        problems.append("pipeline: recent row without owner or with wrong length.")
    seen = defaultdict(int)
    for g in d["groups"]:
        seen[g["group"]] += 1
    if any(n > 1 for n in seen.values()):
        problems.append("pipeline: duplicate group.")
    if problems:
        raise PipelineCheckError("Pipeline check failed:\n- " + "\n- ".join(problems))
