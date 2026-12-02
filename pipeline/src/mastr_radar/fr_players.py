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
import time
from pathlib import Path

import requests

log = logging.getLogger(__name__)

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
        if x.get("type_dirigeant") == "personne morale" and x.get("siren")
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
    for q in ("capacité d'accueil", "caparéseau", "file d'attente", "postes sources"):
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
