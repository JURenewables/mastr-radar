"""France: wind farm permits (ICPE, Géorisques) and project-company owners
(Annuaire des entreprises), cached in data/fr/. Contract fr-0.4.

- `fetch_icpe`: every ICPE installation flagged as a wind farm (rubrique 2980),
  per department from the Géorisques API: operator (project company), SIRET,
  commune, coordinates, activity state, regime, authorisation date.
- `fetch_owners`: for each SIREN, the legal-entity directors (dirigeants
  personnes morales) from recherche-entreprises.api.gouv.fr, followed up to
  three levels to the top parent. Natural persons are never stored.
- `probe`: lists ODRÉ datasets for grid hosting capacity (Caparéseau) and
  checks the company API, for development.
"""

from __future__ import annotations

import json
import logging
import re
import time
from pathlib import Path

import requests

log = logging.getLogger(__name__)


def _iso_date(v) -> str | None:
    """Permit dates come as DD/MM/YYYY; 01/01/1960 is a placeholder for 'unknown'."""
    if not isinstance(v, str) or not v.strip():
        return None
    v = v.strip()
    if len(v) >= 10 and v[2] == "/" and v[5] == "/":
        v = f"{v[6:10]}-{v[3:5]}-{v[0:2]}"
    return None if v[:4] < "1980" else v[:10]


GEORISQUES = "https://georisques.gouv.fr/api/v1/installations_classees"
ENTREPRISES = "https://recherche-entreprises.api.gouv.fr/search"
ODRE = "https://odre.opendatasoft.com/api/explore/v2.1"
DEPARTMENTS = [f"{i:02d}" for i in range(1, 96) if i != 20] + [
    "2A",
    "2B",
    "971",
    "972",
    "973",
    "974",
    "976",
]
UA = {"User-Agent": "wattlas-open-data-pipeline"}


def _get(url: str, params: dict | None = None, tries: int = 5, timeout: int = 60) -> dict:
    for k in range(tries):
        try:
            r = requests.get(url, params=params, timeout=timeout, headers=UA)
            if r.status_code == 429:
                time.sleep(2 + 2 * k)
                continue
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as exc:
            if k == tries - 1:
                raise
            log.warning("retry %s: %s", url, exc)
            time.sleep(2 + 3 * k)
    return {}


def fetch_icpe(cache: Path, departments: list[str] | None = None) -> Path:
    rows = []
    for dep in departments or DEPARTMENTS:
        page, pages = 1, 1
        while page <= pages:
            d = _get(GEORISQUES, {"departement": dep, "page": page, "page_size": 200})
            pages = d.get("total_pages") or 1
            for x in d.get("data", []):
                rub = [
                    r for r in x.get("rubriques") or [] if str(r.get("numeroRubrique")) == "2980"
                ]
                if not (x.get("eolienne") or rub):
                    continue
                rows.append(
                    {
                        "aiot": x.get("codeAIOT"),
                        "name": x.get("raisonSociale"),
                        "siret": x.get("siret"),
                        "insee": x.get("codeInsee"),
                        "commune": x.get("commune"),
                        "department": dep,
                        "lat": x.get("latitude"),
                        "lon": x.get("longitude"),
                        "state": x.get("etatActivite"),
                        "regime": x.get("regime"),
                        "authorised": (rub[0].get("dateMotif") if rub else None),
                        "service": x.get("serviceAIOT"),
                        "updated": x.get("date_maj"),
                    }
                )
            page += 1
            time.sleep(0.15)
        log.info("ICPE %s: %d wind farms so far", dep, len(rows))
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(
        json.dumps({"fetched": time.strftime("%Y-%m-%d"), "farms": rows}, ensure_ascii=False)
    )
    return cache


def _company(siren: str) -> dict | None:
    d = _get(ENTREPRISES, {"q": siren, "page": 1, "per_page": 1})
    res = [r for r in d.get("results", []) if r.get("siren") == siren]
    if not res:
        return None
    r = res[0]
    parents = [
        {"siren": x.get("siren"), "name": x.get("denomination"), "role": x.get("qualite")}
        for x in r.get("dirigeants") or []
        if x.get("type_dirigeant") == "personne morale"
        and x.get("siren")
        and not re.search(r"(?i)commissaire|audit", x.get("qualite") or "")
    ]
    return {"siren": siren, "name": r.get("nom_complet"), "parents": parents}


def fetch_owners(icpe: Path, cache: Path, depth: int = 3) -> Path:
    known: dict[str, dict | None] = (
        json.loads(cache.read_text())["companies"] if cache.exists() else {}
    )
    farms = json.loads(icpe.read_text())["farms"]
    todo = {str(f["siret"])[:9] for f in farms if f.get("siret")}
    for level in range(depth + 1):
        new = sorted(s for s in todo if s and s not in known)
        log.info("owners level %d: %d companies to look up", level, len(new))
        for s in new:
            try:
                known[s] = _company(s)
            except requests.RequestException as exc:
                log.warning("company %s: %s", s, exc)
                known[s] = None
            time.sleep(0.16)  # API limit about 7 requests per second
        todo = {p["siren"] for s in todo if known.get(s) for p in known[s]["parents"]}
        if not todo:
            break
    cache.write_text(
        json.dumps({"fetched": time.strftime("%Y-%m-%d"), "companies": known}, ensure_ascii=False)
    )
    return cache


def probe() -> str:
    lines = ["## France probe"]
    for q in (
        "capacité d'accueil",
        "caparéseau",
        "capareseau",
        "file d'attente",
        "postes sources",
        "poste source",
        "S3REnR",
        "capacité réservée",
        "raccordement",
    ):
        try:
            d = _get(f"{ODRE}/catalog/datasets", {"where": f'search("{q}")', "limit": 10})
            for ds in d.get("results", []):
                fields = ", ".join(f["name"] for f in ds.get("fields", [])[:40])
                meta = ds["metas"]["default"]
                title, n = meta.get("title"), meta.get("records_count")
                lines.append(f"- [{q}] `{ds['dataset_id']}` — {title} ({n} rows): {fields}")
        except Exception as exc:  # noqa: BLE001 - probe only
            lines.append(f"- [{q}] failed: {exc}")
    try:
        c = _company("803313766")
        lines.append(f"- company API ok: {json.dumps(c, ensure_ascii=False)}")
    except Exception as exc:  # noqa: BLE001
        lines.append(f"- company API failed: {exc}")
    return "\n".join(lines)


# --- analysis (station 3) ---------------------------------------------------------

import pandas as pd  # noqa: E402
import yaml  # noqa: E402

CONFIG = Path(__file__).resolve().parents[2] / "config"
OPERATING = re.compile(r"(?i)exploitation|fonctionnement")
BUILDING = re.compile(r"(?i)construction")


def farm_stage(state: str | None) -> str:
    s = (state or "").lower()
    if "fin d" in s or "cess" in s or "arr" in s:
        return "ending"
    if BUILDING.search(s):
        return "construction"
    if OPERATING.search(s):
        return "operating"
    return "permitting" if s else "unknown"


def resolve_groups(owners: dict | None, patterns: list[dict]) -> dict[str, str]:
    """SIREN → group name: follow legal-entity directors up to three levels."""
    if not owners:
        return {}
    comp = owners.get("companies", {})
    pats = [(g["group"], re.compile(g["pattern"], re.I)) for g in patterns]

    def label(name: str) -> str:
        for g, p in pats:
            if p.search(name):
                return g
        name = re.sub(r"\s*\([^)]*\)\s*$", "", name).strip()
        return name.title() if name.isupper() else name

    out = {}
    for siren in comp:
        cur, seen, names = siren, set(), []
        for _ in range(4):
            c = comp.get(cur)
            if not c or cur in seen:
                break
            seen.add(cur)
            names.append(c.get("name") or "")
            ps = [
                p
                for p in c.get("parents") or []
                if not re.search(r"(?i)commissaire|audit", p.get("role") or "")
            ]
            pres = [
                p for p in ps if re.search(r"(?i)pr[eé]sident|g[eé]rant", p.get("role") or "")
            ] or ps
            if not pres:
                break
            cur = pres[0]["siren"]
            if cur not in comp:
                names.append(pres[0].get("name") or "")
                break
        chain = [n for n in names if n]
        if len(chain) < 2:
            continue
        # first chain member (above the SPV itself) that matches a known group, else the top
        hit = next((g for n in chain[1:] for g, p in pats if p.search(n)), None)
        out[siren] = hit or label(chain[-1])
    return out


def build(
    icpe: dict | None,
    owners: dict | None,
    units: pd.DataFrame | None,
    tender_inputs: dict | None,
    deals: dict | None,
    as_of,
    repower_years: int = 20,
) -> dict:
    patterns = yaml.safe_load((CONFIG / "fr_tender_groups.yaml").read_text())["groups"]
    patterns += (
        yaml.safe_load((CONFIG / "fr_operator_groups.yaml").read_text())["groups"]
        if (CONFIG / "fr_operator_groups.yaml").exists()
        else []
    )
    groups = resolve_groups(owners, patterns)
    farms = pd.DataFrame((icpe or {}).get("farms", []))
    out: dict = {"as_of": str(as_of), "repower_years": repower_years}
    u = None
    if units is not None and not units.empty:
        u = units[~units["is_small_aggregate"]].copy()
        u["year"] = pd.to_datetime(u["commissioning_date"], errors="coerce").dt.year
    dep_region = {}
    if u is not None:
        dep_region = (
            u.dropna(subset=["department_code"])
            .groupby("department_code")["region"]
            .first()
            .to_dict()
        )

    if not farms.empty:
        # one ICPE entry per establishment: a farm can appear several times
        farms["key"] = (
            farms["name"]
            .fillna("")
            .str.lower()
            .str.replace(r"[^a-z0-9]+", " ", regex=True)
            .str.strip()
        )
        farms = farms.drop_duplicates(subset=["key", "insee"]).reset_index(drop=True)
        farms["stage"] = farms["state"].map(farm_stage)
        farms["siren"] = farms["siret"].astype(str).str[:9]
        farms["group"] = farms["siren"].map(groups)
        farms["region"] = farms["department"].map(dep_region)
        # capacity estimate: register onshore wind MW per commune, shared by operating farms there
        farms["mw_est"] = None
        if u is not None:
            w = (
                u[u["technology"] == "wind_onshore"]
                .groupby("municipality_key")["capacity_kw"]
                .sum()
                / 1000
            )
            op = farms[farms["stage"] == "operating"]
            n_per = op.groupby("insee").size()
            farms.loc[op.index, "mw_est"] = op["insee"].map(lambda k: w.get(k, 0) / n_per.get(k, 1))
        stages = farms["stage"].value_counts().to_dict()
        grp = []
        for g, x in farms[farms["group"].notna()].groupby("group"):
            grp.append(
                {
                    "group": g,
                    "operating": int((x["stage"] == "operating").sum()),
                    "construction": int((x["stage"] == "construction").sum()),
                    "permitting": int((x["stage"] == "permitting").sum()),
                    "ending": int((x["stage"] == "ending").sum()),
                    "mw_est": round(
                        float(pd.to_numeric(x["mw_est"], errors="coerce").fillna(0).sum()), 1
                    ),
                    "regions": x["region"].dropna().value_counts().head(3).index.tolist(),
                }
            )
        grp.sort(key=lambda r: (-r["mw_est"], -r["operating"]))
        reg = []
        for r, x in farms.groupby("region"):
            reg.append(
                {
                    "region": r,
                    **{
                        s: int((x["stage"] == s).sum())
                        for s in ("operating", "construction", "permitting", "ending")
                    },
                }
            )
        out["wind_farms"] = {
            "count": int(len(farms)),
            "stages": {k: int(v) for k, v in stages.items()},
            "with_group": round(float(farms["group"].notna().mean()), 3),
            "groups": grp[:60],
            "regions": sorted(reg, key=lambda r: -r["operating"]),
            "pipeline": [
                {
                    "name": f["name"],
                    "group": f["group"],
                    "commune": f["commune"],
                    "department": f["department"],
                    "region": f["region"],
                    "stage": f["stage"],
                    "state": f["state"],
                    "authorised": _iso_date(f["authorised"]),
                }
                for f in farms[farms["stage"].isin(["construction", "permitting", "ending"])]
                .assign(_d=lambda d: d["authorised"].map(_iso_date))
                .sort_values("_d", na_position="last")
                .to_dict("records")
            ][:800],
        }

    if u is not None:
        old = u[
            (u["technology"] == "wind_onshore")
            & (u["year"] <= pd.Timestamp(as_of).year - repower_years)
        ]
        reg = old.groupby("region")["capacity_kw"].agg(["sum", "size"]).reset_index()
        dep = (
            old.groupby(["department_code", "department"])["capacity_kw"]
            .agg(["sum", "size"])
            .reset_index()
        )
        byyear = old.groupby("year")["capacity_kw"].sum()
        sites = old.sort_values("capacity_kw", ascending=False)
        # operator via ICPE: the only operating farm in the commune
        op_by_commune = {}
        if not farms.empty:
            ops = farms[farms["stage"] == "operating"]
            single = ops.groupby("insee").filter(lambda x: len(x) == 1)
            op_by_commune = dict(zip(single["insee"], single["group"], strict=False))
        out["repowering"] = {
            "mw": round(float(old["capacity_kw"].sum()) / 1000, 1),
            "sites": int(len(old)),
            "fleet_share": round(
                float(
                    old["capacity_kw"].sum()
                    / max(1, u.loc[u["technology"] == "wind_onshore", "capacity_kw"].sum())
                ),
                3,
            ),
            "by_region": [
                {"region": r["region"], "mw": round(r["sum"] / 1000, 1), "sites": int(r["size"])}
                for _, r in reg.sort_values("sum", ascending=False).iterrows()
            ],
            "by_department": [
                {
                    "code": r["department_code"],
                    "name": r["department"],
                    "mw": round(r["sum"] / 1000, 1),
                    "sites": int(r["size"]),
                }
                for _, r in dep.sort_values("sum", ascending=False).head(25).iterrows()
            ],
            "by_year": [
                {"year": int(y), "mw": round(float(v) / 1000, 1)} for y, v in byyear.items()
            ],
            "sites_list": [
                {
                    "mw": round(r.capacity_kw / 1000, 2),
                    "year": int(r.year),
                    "municipality": r.municipality,
                    "department_code": r.department_code,
                    "region": r.region,
                    "group": (
                        op_by_commune.get(r.municipality_key)
                        if isinstance(op_by_commune.get(r.municipality_key), str)
                        else None
                    ),
                }
                for r in sites.itertuples()
                if r.capacity_kw >= 1000
            ][:600],
        }

    if tender_inputs:
        conv = []
        for k, d in tender_inputs["details"].items():
            par = d.get("parents") or {}
            bids = dict(par.get("bids") or [])
            for name, aw in par.get("awards") or []:
                b = bids.get(name)
                fam, p = k.split("|")
                conv.append(
                    {
                        "family": fam,
                        "period": int(p),
                        "parent": name,
                        "award_share": aw / 100,
                        "bid_share": None if b is None else b / 100,
                        "ratio": None if not b else round(aw / b, 2),
                    }
                )
        out["conversion"] = sorted(
            conv, key=lambda r: (r["family"], r["period"], -r["award_share"])
        )

    if deals:
        ds = sorted(deals.get("deals", []), key=lambda d: str(d["date"]))
        out["deals"] = {"notes": deals.get("notes", []), "deals": ds}
    return out
