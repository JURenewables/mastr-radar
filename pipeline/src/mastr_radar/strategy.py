"""Parks, player strategies and project changes of hands (contract v1.21).

auctions/awards.json + data/extract (units, unit_details, operators) +
config/auction_groups.yaml, config/transactions.yaml → auctions/strategy.json.

Part of station 3.

- **Parks:** onshore wind awards grouped by the grid connection point
  ("Lokation") their turbines share. Several awards on one Lokation = one park
  built from several bids (split per turbine or permit, or across rounds).
- **Strategies:** per company group, volume, standardisation (share of the main
  turbine maker and model) and whether the group still operates what it won.
- **Changes of hands:** operating awarded parks whose operator belongs to
  another group than the bidder (visible asset deals or sales of the project
  company to a buyer that re-registers it). Share deals that keep the project
  company and its address are not visible; they count as "unclear".
- **Public deals:** hand-checked list of German onshore wind and solar
  transactions from company and press releases (config/transactions.yaml).
"""

from __future__ import annotations

import json
import re
import statistics
from collections import Counter
from datetime import date
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq
import yaml

from mastr_radar.auctions import address_key, attribute
from mastr_radar.config import PIPELINE_ROOT

FILE = "auctions/strategy.json"
GROUPS_PATH = PIPELINE_ROOT / "config" / "auction_groups.yaml"
DEALS_PATH = PIPELINE_ROOT / "config" / "transactions.yaml"
NAMED = ("name", "reviewed")  # bidder attributed by its own name, not via the register


class StrategyCheckError(Exception):
    """Raised when strategy.json breaks the contract."""


def norm_award(s) -> str | None:
    if not isinstance(s, str) or not s.strip():
        return None
    return re.sub(r"[\s/_]+", "-", s.strip().upper())


LARGEST = ["park", "state", "district", "group", "awards", "rounds", "bidders", "turbines", "mw",
           "first_bid", "last_bid", "ct_min", "ct_max"]  # fmt: skip


def _top_share(c: Counter) -> float | None:
    return round(c.most_common(1)[0][1] / sum(c.values()), 3) if c else None


def _med(xs):
    xs = [x for x in xs if x is not None and x == x]
    return round(statistics.median(xs), 2) if xs else None


def _address_groups(ops: pd.DataFrame, cfg: dict) -> dict[str, str]:
    """Office address → group, by the office rule used for auction bidders:
    every named company there belongs to the group, or at least 2 and 60 %."""
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}
    out = {}
    for addr, names in ops.groupby("addr")["name"]:
        groups = [g for n in names if (g := attribute(n, cfg)[0]) and g not in buckets]
        if not groups:
            continue
        top = max(set(groups), key=groups.count)
        n = groups.count(top)
        if n == len(groups) or (n >= 2 and n / len(groups) >= 0.6):
            out[addr] = top
    return out


def _op_grouper(ops: pd.DataFrame, cfg: dict):
    """Operator → group: by its name, then by its office address."""
    addr_group = _address_groups(ops, cfg)
    op_addr = dict(zip(ops["operator_id"], ops["addr"], strict=True))
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}

    def op_group(oid, name) -> str | None:
        g = attribute(name, cfg)[0] if isinstance(name, str) else None
        if g and g not in buckets:
            return g
        return addr_group.get(op_addr.get(oid))

    return op_group


def deal_matches(extract_dir: Path, deals: list[dict], awards: list[dict], ops, cfg) -> list[dict]:
    """Register units that may belong to a public deal, for review.

    Candidates: units of the deal's technology of 1 MW or more, owned by
    companies, in the stated state, whose municipality or park name contains
    the park name. Name matches are only an indication (CLAUDE.md: never match
    on names alone); confirmed matches go into auction_reviewed.yaml with
    their MaStR IDs. Flags awards that our attribution could not allocate.
    """
    tech_of = {"wind": "wind_onshore", "solar": "solar"}
    wanted = [d for d in deals if d.get("parks") and d.get("technology") in tech_of]
    if not wanted:
        return []
    u = pq.read_table(
        extract_dir / "units.parquet",
        columns=["unit_id", "technology", "status", "capacity_kw", "operator_id", "operator_name",
                 "operator_is_person", "municipality", "wind_park", "state", "commissioning_date"],
    ).to_pandas()  # fmt: skip
    u = u[u["technology"].isin(tech_of.values()) & (u["capacity_kw"] >= 1000)]
    u = u[~u["operator_is_person"].fillna(False).astype(bool)]
    det = pq.read_table(
        extract_dir / "unit_details.parquet", columns=["unit_id", "park_name", "award_no"]
    ).to_pandas()
    u = u.merge(det, on="unit_id", how="left")
    text = (
        u["municipality"].fillna("") + " | " + u["wind_park"].fillna("") + " | "
        + u["park_name"].fillna("")
    ).str.lower()  # fmt: skip
    aw = {norm_award(a["award_no"]): a for a in awards}
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}
    op_group = _op_grouper(ops, cfg)
    out = []
    for d in wanted:
        for park in d["parks"]:
            mask = (u["technology"] == tech_of[d["technology"]]) & text.str.contains(
                park["name"].lower(), regex=False
            )
            if park.get("state"):
                mask &= u["state"] == park["state"]
            g = u[mask]
            if g.empty:
                out.append({"deal": d["id"], "park": park["name"], "units": 0})
                continue
            keys = {k for k in g["award_no"].map(norm_award) if k}
            linked = [aw[k] for k in keys if k in aw]
            unalloc = [a for a in linked if not a.get("group") or a["group"] in buckets]
            ops_ = g.groupby(["operator_id", "operator_name"], dropna=False)["capacity_kw"].sum()
            top = ops_.sort_values().index[-1] if len(ops_) else (None, None)
            out.append({
                "deal": d["id"], "park": park["name"], "state": park.get("state"),
                "units": int(len(g)), "mw": round(float(g["capacity_kw"].sum()) / 1000, 1),
                "operating": int((g["status"] == "operating").sum()),
                "operator": top[1], "operator_group": op_group(*top),
                "awards": len(linked), "awards_unallocated": len(unalloc),
                "award_groups": sorted({a["group"] for a in linked if a.get("group")}),
                "seller": d.get("seller"), "buyer": d.get("buyer"), "mw_reported": d.get("mw"),
            })  # fmt: skip
    # Match quality per deal: matched MW (all its parks) against the reported MW.
    tot: dict[str, float] = {}
    for r in out:
        tot[r["deal"]] = tot.get(r["deal"], 0.0) + (r.get("mw") or 0.0)
    rep = {d["id"]: d.get("mw") for d in wanted}
    for r in out:
        mw_rep, mw = rep.get(r["deal"]), tot[r["deal"]]
        r["mw_match"] = bool(mw_rep and mw and abs(mw / mw_rep - 1) <= 0.2)
    return out


def linked_turbines(extract_dir: Path, awards: list[dict]) -> pd.DataFrame:
    """Onshore wind units with an award number, joined to their award."""
    aw = pd.DataFrame(awards)
    aw["key"] = aw["award_no"].map(norm_award)
    det = pq.read_table(
        extract_dir / "unit_details.parquet",
        columns=["unit_id", "location_id", "award_no", "park_name"],
    ).to_pandas()
    det = det[det["award_no"].notna()].copy()
    det["key"] = det["award_no"].map(norm_award)
    u = pq.read_table(
        extract_dir / "units.parquet",
        columns=["unit_id", "technology", "status", "capacity_kw", "operator_id", "operator_name",
                 "operator_is_person", "wind_park", "state", "district"],
    ).to_pandas()  # fmt: skip
    m = det.merge(u, on="unit_id")
    m = m[m["technology"] == "wind_onshore"]
    cols = ["key", "round", "bid_date", "bidder", "group", "attribution", "category", "kw",
            "received_ct_est", "maker", "model"]  # fmt: skip
    return m.merge(aw[cols].drop_duplicates("key"), on="key")


def parks(m: pd.DataFrame, as_of: date) -> dict:
    """One park = one Lokation. Several awards on it = bids split up."""
    m = m[m["location_id"].notna()]
    rows = []
    for _loc, g in m.groupby("location_id"):
        per_award = g.drop_duplicates("key")
        ct = [c for c in per_award["received_ct_est"] if c == c and c is not None]
        dates = sorted(per_award["bid_date"])
        groups = {x for x in per_award["group"] if isinstance(x, str)}
        rows.append({
            "awards": int(per_award["key"].nunique()),
            "rounds": int(per_award["round"].nunique()),
            "bidders": int(per_award["bidder"].nunique()),
            "groups": len(groups),
            "turbines": int(g["unit_id"].nunique()),
            "mw": round(g.drop_duplicates("unit_id")["capacity_kw"].sum() / 1000, 1),
            "first_bid": dates[0],
            "last_bid": dates[-1],
            "ct_min": round(min(ct), 2) if ct else None,
            "ct_max": round(max(ct), 2) if ct else None,
            "state": g["state"].mode().iat[0] if g["state"].notna().any() else None,
            "district": g["district"].mode().iat[0] if g["district"].notna().any() else None,
            "park": next((p for p in g["wind_park"] if isinstance(p, str) and p.strip()), None)
            or next((p for p in g["park_name"] if isinstance(p, str) and p.strip()), None),
            "group": max(groups, key=list(per_award["group"]).count) if groups else None,
        })  # fmt: skip
    df = pd.DataFrame(rows)
    multi = df[df["awards"] > 1]
    single = df[df["awards"] == 1]
    split_rounds = multi[multi["rounds"] > 1]

    def months(a, b):
        return (int(b[:4]) - int(a[:4])) * 12 + int(b[5:7]) - int(a[5:7])

    spread = [r.ct_max - r.ct_min for r in split_rounds.itertuples() if r.ct_min is not None]
    top = multi.sort_values(["awards", "mw"], ascending=False).head(15)
    return {
        "summary": {
            "parks": int(len(df)),
            "multi_award_parks": int(len(multi)),
            "multi_round_parks": int(len(split_rounds)),
            "multi_bidder_parks": int((multi["bidders"] > 1).sum()),
            "mw_total": round(float(df["mw"].sum()), 1),
            "mw_multi": round(float(multi["mw"].sum()), 1),
            "awards_in_multi": int(multi["awards"].sum()),
            "median_mw_multi": _med(list(multi["mw"])),
            "median_mw_single": _med(list(single["mw"])),
            "median_turbines_multi": _med(list(multi["turbines"])),
            "median_turbines_single": _med(list(single["turbines"])),
            "median_months_first_last_bid": _med(
                [months(r.first_bid, r.last_bid) for r in split_rounds.itertuples()]
            ),
            "median_ct_spread_split_rounds": _med(spread),
            "same_group_share": (
                round(float((multi["groups"] <= 1).mean()), 3) if len(multi) else None
            ),
        },
        "awards_per_park": {
            str(k): int(v)
            for k, v in df["awards"].clip(upper=10).value_counts().sort_index().items()
        },
        "largest": top[LARGEST].to_dict("records"),
    }


def strategies(
    m: pd.DataFrame, awards: list[dict], ops: pd.DataFrame, cfg: dict, deals: list[dict] = ()
) -> dict:
    """Per group: volume, standardisation, hold vs sell, and who buys."""
    op_group = _op_grouper(ops, cfg)
    buckets = {g["group"] for g in cfg["groups"] if g.get("bucket")}

    aw = pd.DataFrame(awards)
    named = aw[aw["attribution"].isin(NAMED) & aw["group"].notna() & ~aw["group"].isin(buckets)]
    # operator per operating award: the most common operator of its operating turbines
    op = m[m["status"] == "operating"]
    owner = {}
    for key, g in op.groupby("key"):
        cnt = g.groupby(["operator_id", "operator_name"], dropna=False).size().sort_values()
        if len(cnt) == 0 or g["operator_is_person"].fillna(False).all():
            continue
        owner[key] = op_group(*cnt.index[-1])
    in_multi = set()
    loc_awards = m.dropna(subset=["location_id"]).groupby("location_id")["key"].nunique()
    multi_locs = set(loc_awards[loc_awards > 1].index)
    in_multi = set(m[m["location_id"].isin(multi_locs)]["key"])

    rows, transfers = [], []
    named = named.assign(key=named["award_no"].map(norm_award))
    for grp, g in named.groupby("group"):
        if len(g) < 5:
            continue
        makers = Counter(x for x in g["maker"] if isinstance(x, str))
        models = Counter(x for x in g["model"] if isinstance(x, str))
        ops_keys = [k for k in g["key"] if k in owner]
        held = sum(owner[k] == grp for k in ops_keys)
        sold = sum(owner[k] is not None and owner[k] != grp for k in ops_keys)
        n_ops = len(ops_keys)
        rows.append({
            "group": grp,
            "category": g["category"].iat[0],
            "awards": int(len(g)),
            "mw": round(float(g["kw"].sum()) / 1000, 1),
            "rounds": int(g["round"].nunique()),
            "median_award_mw": _med(list(g["kw"] / 1000)),
            "top_maker": makers.most_common(1)[0][0] if makers else None,
            "top_maker_share": _top_share(makers),
            "top_model": models.most_common(1)[0][0] if models else None,
            "top_model_share": _top_share(models),
            "models": len(models),
            "multi_park_share": round(sum(k in in_multi for k in g["key"]) / len(g), 3),
            "operating_awards": n_ops,
            "held_share": round(held / n_ops, 3) if n_ops else None,
            "sold_share": round(sold / n_ops, 3) if n_ops else None,
            "unclear_share": round((n_ops - held - sold) / n_ops, 3) if n_ops else None,
        })  # fmt: skip
        for k in ops_keys:
            if owner[k] is not None and owner[k] != grp:
                a = g[g["key"] == k].iloc[0]
                transfers.append({
                    "bid_date": a["bid_date"], "seller": grp, "seller_category": a["category"],
                    "buyer": owner[k], "mw": round(float(a["kw"]) / 1000, 1), "state": a["state"],
                })  # fmt: skip
    # Public deals: how often a group appears as seller or buyer.
    sold_pub, bought_pub = Counter(), Counter()
    for d in deals:
        for side, ctr in (("seller", sold_pub), ("buyer", bought_pub)):
            name = d.get(side)
            g = attribute(name, cfg)[0] if isinstance(name, str) else None
            ctr[g or name] += 1
    for r in rows:
        held, sold = r["held_share"], r["sold_share"]
        r["public_sales"] = sold_pub.get(r["group"], 0)
        r["public_buys"] = bought_pub.get(r["group"], 0)
        if r["public_sales"] > 0 or (
            sold is not None and r["operating_awards"] >= 3 and sold >= 0.4
        ):
            r["model"] = "sells projects"
        elif r["operating_awards"] < 3 or held is None:
            r["model"] = "too few operating"
        elif held >= 0.6:
            r["model"] = "keeps (as far as visible)"
        else:
            r["model"] = "mixed or unclear"
    buyers = Counter()
    buyer_mw, buyer_from = Counter(), {}
    for t in transfers:
        buyers[t["buyer"]] += 1
        buyer_mw[t["buyer"]] += t["mw"]
        buyer_from.setdefault(t["buyer"], Counter())[t["seller"]] += t["mw"]
    return {
        "groups": sorted(rows, key=lambda r: -r["mw"]),
        "buyers": [
            {
                "group": b,
                "awards": n,
                "mw": round(buyer_mw[b], 1),
                "from": [s for s, _ in buyer_from[b].most_common(3)],
            }
            for b, n in buyers.most_common(20)
        ],  # fmt: skip
        "transfers": sorted(transfers, key=lambda t: t["bid_date"]),
        "coverage": {
            "named_awards": int(len(named)),
            "operating_named": int(sum(k in owner for k in named["key"])),
        },
    }


def public_deals(path: Path = DEALS_PATH) -> dict:
    if not path.exists():
        return {"deals": [], "notes": []}
    d = yaml.safe_load(path.read_text()) or {}
    return {
        "deals": d.get("deals", []),
        "notes": d.get("notes", []),
        "price_points": d.get("price_points", []),
    }


def _clean(x):
    """NaN → None, so the file is valid JSON for browsers."""
    if isinstance(x, float) and x != x:
        return None
    if isinstance(x, dict):
        return {k: _clean(v) for k, v in x.items()}
    if isinstance(x, list | tuple):
        return [_clean(v) for v in x]
    if hasattr(x, "item"):  # numpy scalars
        return _clean(x.item())
    return x


def build(extract_dir: Path, out_dir: Path, as_of: date) -> list[dict]:
    awards = json.loads((out_dir / "auctions" / "awards.json").read_text())["awards"]
    cfg = yaml.safe_load(GROUPS_PATH.read_text())
    ops = pq.read_table(extract_dir / "operators.parquet").to_pandas()
    ops["addr"] = [
        address_key(*v)
        for v in zip(ops["street"], ops["house_number"], ops["postcode"], strict=True)
    ]
    m = linked_turbines(extract_dir, awards)
    pub = public_deals()
    out = {
        "as_of": as_of.isoformat(),
        "parks": parks(m, as_of),
        "strategies": strategies(m, awards, ops, cfg, pub["deals"]),
        "public_deals": pub,
        "deal_matches": (dm := deal_matches(extract_dir, pub["deals"], awards, ops, cfg)),
    }
    good = [r for r in dm if r.get("mw_match")]
    out["deal_match_summary"] = {
        "deals_with_parks": len({r["deal"] for r in dm}),
        "deals_matched": len({r["deal"] for r in good}),
        "mw_matched": round(sum(r.get("mw") or 0 for r in good), 1),
        "still_seller_or_unknown": len({
            r["deal"] for r in good
            if r.get("operator_group") is None
            or (r.get("seller") and attribute(r["seller"], cfg)[0] == r["operator_group"])
        }),
        "awards_unallocated": sum(r.get("awards_unallocated") or 0 for r in good),
    }  # fmt: skip
    check_data(out)
    path = out_dir / FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(
            _clean(out), ensure_ascii=False, separators=(",", ":"), default=str, allow_nan=False
        )
    )
    return [{"name": FILE, "rows": len(out["strategies"]["groups"]), "bytes": path.stat().st_size}]


def check(out_dir: Path) -> None:
    check_data(json.loads((out_dir / FILE).read_text()))


def check_data(d: dict) -> None:
    problems = []
    s = d["parks"]["summary"]
    if s["parks"] < 200:
        problems.append(f"only {s['parks']} parks linked.")
    if s["multi_award_parks"] > s["parks"] or s["mw_multi"] > s["mw_total"] + 0.1:
        problems.append("park summary inconsistent.")
    for r in d["strategies"]["groups"]:
        shares = [r[k] for k in ("held_share", "sold_share", "unclear_share") if r[k] is not None]
        if shares and abs(sum(shares) - 1) > 0.01:
            problems.append(f"{r['group']}: hold/sell shares do not add up.")
    for deal in d["public_deals"]["deals"]:
        if not deal.get("source_url") or not deal.get("date"):
            problems.append(f"deal {deal.get('id')}: date or source missing.")
    for pp in d["public_deals"].get("price_points", []):
        v = [x for x in (pp.get("value"), pp.get("low"), pp.get("high")) if x is not None]
        if not v or not all(0 < x < 10 for x in v) or not pp.get("source_url"):
            problems.append(
                f"price point {pp.get('id')}: value out of 0–10 €m/MW or source missing."
            )
    if problems:
        raise StrategyCheckError("Strategy check failed:\n- " + "\n- ".join(problems))
