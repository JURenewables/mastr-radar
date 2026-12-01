"""France, station 1 and data check: the national register of production and
storage sites (RTE / ODRÉ). Kick-off, 2 Dec 2026; contract draft in
docs/contracts.md ("France draft").

`download` fetches the latest snapshot as CSV with retries. `report` describes
the file (columns, filled shares, rows and capacity by technology,
commissioning years) so the French contract can be written against real
columns before any website code. Nothing here reaches the website yet.
"""

from __future__ import annotations

import json
import logging
import time
from pathlib import Path

import pandas as pd
import requests
import yaml

log = logging.getLogger(__name__)

CONFIG = Path(__file__).resolve().parents[2] / "config" / "france.yaml"
CHUNK = 1 << 16


class FranceCheckError(RuntimeError):
    """The French register download or check failed."""


def load_config() -> dict:
    return yaml.safe_load(CONFIG.read_text())


def download(dest: Path, url: str | None = None, attempts: int = 5, timeout: int = 120) -> Path:
    """Stream the register export to ``dest`` (via a .part file), retrying with growing waits."""
    url = url or load_config()["register"]["export_url"]
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    for k in range(1, attempts + 1):
        try:
            with requests.get(url, stream=True, timeout=timeout) as r:
                r.raise_for_status()
                with part.open("wb") as f:
                    for chunk in r.iter_content(CHUNK):
                        f.write(chunk)
            part.replace(dest)
            log.info("Saved %s (%.1f MB)", dest, dest.stat().st_size / 1e6)
            return dest
        except requests.RequestException as exc:
            wait = min(300, 10 * 2 ** (k - 1))
            log.warning("Download attempt %d/%d failed: %s; retry in %ds", k, attempts, exc, wait)
            if k == attempts:
                raise FranceCheckError(f"Download failed after {attempts} attempts: {exc}") from exc
            time.sleep(wait)
    raise FranceCheckError("unreachable")


# Column guesses from the RTE glossary; the report says which exist.
CAPACITY_COLS = ("puisMaxInstallee", "puissMaxInstal", "puissMaxInstallee", "puisMaxRac")
TECH_COLS = ("filiere", "technologie", "codeFiliere", "codeTechnologie")
DATE_COLS = ("dateMiseEnservice", "dateRaccordement", "dateDeraccordement")
PLACE_COLS = (
    "region",
    "departement",
    "codeINSEECommune",
    "commune",
    "codeIRIS",
    "codeEPCI",
    "posteSource",
)


def _first(cols: list[str], options: tuple[str, ...]) -> str | None:
    low = {c.lower(): c for c in cols}
    return next((low[o.lower()] for o in options if o.lower() in low), None)


def report(path: Path, sep: str | None = None, min_rows: int | None = None) -> dict:
    """Describe the downloaded register: columns, filled shares, totals by technology."""
    cfg = load_config()["register"]
    sep = sep or cfg["separator"]
    min_rows = cfg["min_rows"] if min_rows is None else min_rows
    df = pd.read_csv(path, sep=sep, low_memory=False)
    if len(df) < min_rows:
        raise FranceCheckError(f"Only {len(df)} rows; expected at least {min_rows}.")
    cols = list(df.columns)
    cap = _first(cols, CAPACITY_COLS)
    out: dict = {
        "rows": int(len(df)),
        "columns": [
            {
                "name": c,
                "filled": round(float(df[c].notna().mean()), 3),
                "example": None if df[c].dropna().empty else str(df[c].dropna().iloc[0])[:60],
            }
            for c in cols
        ],
        "capacity_column": cap,
        "technology_columns": [c for c in (_first(cols, (t,)) for t in TECH_COLS) if c],
        "date_columns": [c for c in (_first(cols, (t,)) for t in DATE_COLS) if c],
        "place_columns": [c for c in (_first(cols, (t,)) for t in PLACE_COLS) if c],
    }
    tech = _first(cols, ("filiere", "codeFiliere"))
    techno = _first(cols, ("technologie",))
    if tech and techno and cap:
        g2 = df.groupby([tech, techno], dropna=False)[cap].agg(["size", "sum"])
        out["by_technology_detail"] = [
            {
                "technology": f"{a} / {b}",
                "rows": int(r["size"]),
                "capacity_sum": round(float(r["sum"]), 1),
            }
            for (a, b), r in g2.sort_values("sum", ascending=False).head(25).iterrows()
        ]
    if tech and cap:
        g = (
            df.groupby(tech, dropna=False)[cap]
            .agg(["size", "sum"])
            .sort_values("sum", ascending=False)
        )
        out["by_technology"] = [
            {
                "technology": str(k),
                "rows": int(r["size"]),
                "capacity_sum": round(float(r["sum"]), 1),
            }
            for k, r in g.iterrows()
        ]
    dcol = _first(cols, ("dateMiseEnservice", "dateMiseEnService"))
    if dcol:
        years = pd.to_datetime(df[dcol], errors="coerce", dayfirst=True).dt.year
        out["commissioning_years"] = {
            "min": None if years.dropna().empty else int(years.min()),
            "max": None if years.dropna().empty else int(years.max()),
            "filled": round(float(years.notna().mean()), 3),
        }
    return out


def report_markdown(r: dict) -> str:
    lines = [
        "## France register data check\n\n"
        f"Rows: **{r['rows']:,}**  \nCapacity column: `{r['capacity_column']}`\n"
    ]
    if r.get("commissioning_years"):
        y = r["commissioning_years"]
        lines.append(f"Commissioning years: {y['min']}–{y['max']} (filled {y['filled']:.0%})\n")
    if r.get("by_technology"):
        lines.append("| Technology | Rows | Capacity (sum, file unit) |\n|---|---:|---:|")
        lines += [
            f"| {t['technology']} | {t['rows']:,} | {t['capacity_sum']:,.0f} |"
            for t in r["by_technology"][:20]
        ]
    if r.get("by_technology_detail"):
        lines.append(
            "\n| Technology (detail) | Rows | Capacity (sum, file unit) |\n|---|---:|---:|"
        )
        lines += [
            f"| {t['technology']} | {t['rows']:,} | {t['capacity_sum']:,.0f} |"
            for t in r["by_technology_detail"]
        ]
    lines.append("\n| Column | Filled | Example |\n|---|---:|---|")
    lines += [f"| `{c['name']}` | {c['filled']:.0%} | {c['example'] or ''} |" for c in r["columns"]]
    return "\n".join(lines) + "\n"


def write_report(path: Path, out_dir: Path) -> tuple[Path, Path]:
    r = report(path)
    out_dir.mkdir(parents=True, exist_ok=True)
    j = out_dir / "fr_register_report.json"
    m = out_dir / "fr_register_report.md"
    j.write_text(json.dumps(r, ensure_ascii=False, indent=1))
    m.write_text(report_markdown(r))
    return j, m
