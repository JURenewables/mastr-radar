"""France: grid analyses from RTE / ODRÉ open data (Licence Ouverte 2.0) and the
national register (contract fr-0.4).

- `contraintes-region`: residual transmission constraints expected in 3–5 years
  (RTE, vision December 2024): grid element, region, max power, the substations
  that cause it with their share, occurrence and duration, geometry.
- `energies-et-puissances-regionales-liees-au-contraintes`: per region,
  installed renewables, power to compensate and energy that cannot be evacuated
  by season.
- `suivi-projet-raccordement-enr`: renewable projects in development (MW) by
  region, technology and grid (transmission / distribution).
Plus, from the register: renewable capacity by grid substation (poste source).
"""

from __future__ import annotations

import json
import logging
import time
from pathlib import Path

import pandas as pd
import requests

log = logging.getLogger(__name__)
ODRE = "https://odre.opendatasoft.com/api/explore/v2.1/catalog/datasets"
DATASETS = {
    "constraints": "contraintes-region",
    "regional": "energies-et-puissances-regionales-liees-au-contraintes",
    "projects": "suivi-projet-raccordement-enr",
}


def fetch(cache_dir: Path) -> dict[str, Path]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    out = {}
    for key, ds in DATASETS.items():
        for k in range(4):
            try:
                r = requests.get(f"{ODRE}/{ds}/exports/json", timeout=120)
                r.raise_for_status()
                p = cache_dir / f"grid_{key}.json"
                p.write_text(json.dumps(r.json(), ensure_ascii=False))
                out[key] = p
                break
            except (requests.RequestException, ValueError) as exc:
                log.warning("ODRÉ %s: %s", ds, exc)
                time.sleep(5 * (k + 1))
    return out


def _num(v) -> float | None:
    try:
        return None if v is None or v == "" else float(str(v).replace(",", "."))
    except ValueError:
        return None


def _point(row: dict) -> tuple[float | None, float | None]:
    c = row.get("centroid") or row.get("geo_point_2d")
    if isinstance(c, dict):
        return _num(c.get("lat")), _num(c.get("lon"))
    if isinstance(c, list | tuple) and len(c) == 2:
        return _num(c[0]), _num(c[1])
    # Lines come as GeoJSON (geo_shape / geom): use the middle vertex.
    for k in ("geo_shape", "geom", "geometry", "shape"):
        g = row.get(k)
        if isinstance(g, dict):
            g = g.get("geometry", g)
            xy = g.get("coordinates") if isinstance(g, dict) else None
            while isinstance(xy, list) and xy and isinstance(xy[0], list):
                xy = xy[len(xy) // 2] if not isinstance(xy[0][0], list) else xy[0]
            if isinstance(xy, list) and len(xy) >= 2:
                return _num(xy[1]), _num(xy[0])
    return None, None


def build(cache_dir: Path, units: pd.DataFrame | None) -> dict | None:
    def load(key: str) -> list[dict]:
        p = cache_dir / f"grid_{key}.json"
        return json.loads(p.read_text()) if p.exists() else []

    cons, reg, proj = load("constraints"), load("regional"), load("projects")
    out: dict = {"sources": DATASETS}
    if cons:
        rows = []
        for r in cons:
            lat, lon = _point(r)
            posts = [
                {"name": r.get(f"poste_{i}"), "share": _num(r.get(f"pourcentage_{i}"))}
                for i in (1, 2, 3)
                if r.get(f"poste_{i}")
            ]
            rows.append(
                {
                    "region": r.get("region"),
                    "element": r.get("nom_de_l_ouvrage") or r.get("ouvrage"),
                    "max_mw": _num(r.get("puissance_max_de_l_ouvrage")),
                    "substations": posts,
                    "specificity": r.get("specificite"),
                    "occurrence": r.get("occurrence"),
                    "duration": r.get("duree"),
                    "lasting": r.get("perennite"),
                    "lat": lat,
                    "lon": lon,
                }
            )
        by_region = pd.DataFrame(rows).groupby("region").size().sort_values(ascending=False)
        out["constraints"] = {
            "count": len(rows),
            "by_region": [{"region": k, "n": int(v)} for k, v in by_region.items()],
            "rows": rows,
        }
    if reg:
        out["regional"] = [
            {
                "region": r.get("region"),
                "re_installed_mw": _num(r.get("puissance_enr_installee")),
                "to_compensate_mw": _num(r.get("puissance_totale_a_compenser")),
                "not_evacuated_mwh": {
                    s: _num(r.get(f"energie_non_evacuee_moyenne_{s}"))
                    for s in ("printemps", "ete", "automne", "hiver")
                },
            }
            for r in reg
        ]
    if proj:
        col = next((k for k in proj[0] if k.startswith("projets_en_developpement")), None)
        out["projects"] = {
            "as_of_label": col.replace("projets_en_developpement_au_", "").replace("_mw", "")
            if col
            else None,
            "rows": [
                {
                    "region": r.get("region"),
                    "technology": r.get("filiere"),
                    "grid": r.get("reseau"),
                    "mw": _num(r.get(col)),
                }
                for r in proj
                if col
            ],
        }
    if units is not None and not units.empty:
        u = units[
            (~units["is_small_aggregate"])
            & units["technology"].isin(["solar", "wind_onshore", "storage"])
        ]
        u = u[u["substation"].notna() & (u["substation"].astype(str).str.len() > 0)]
        g = (
            u.groupby(["substation", "technology"])["capacity_kw"].sum().unstack(fill_value=0)
            / 1000
        )
        g["total"] = g.sum(axis=1)
        dep = u.groupby("substation")["department_code"].agg(
            lambda x: x.mode().iat[0] if len(x.mode()) else None
        )
        regn = u.groupby("substation")["region"].agg(
            lambda x: x.mode().iat[0] if len(x.mode()) else None
        )
        top = g.sort_values("total", ascending=False).head(40)
        out["substations"] = {
            "count": int(len(g)),
            "top": [
                {
                    "name": k,
                    "department_code": dep.get(k),
                    "region": regn.get(k),
                    **{
                        t: round(float(top.loc[k].get(t, 0)), 1)
                        for t in ("solar", "wind_onshore", "storage", "total")
                    },
                }
                for k in top.index
            ],
            "share_top20": round(
                float(
                    g["total"].sort_values(ascending=False).head(20).sum()
                    / max(1, g["total"].sum())
                ),
                3,
            ),
        }
    return out if len(out) > 1 else None
