"""Market values from SMARD (contract v1.12, WP95): what solar and onshore wind
earned on the day-ahead market per MWh ("capture price"), by month and over
the last 12 complete months.

Station 1 (fetch, cached in data/market/) and the input to the full-life case
of the profitability model. Source: Bundesnetzagentur | SMARD.de, CC BY 4.0.
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

BASE = "https://www.smard.de/app/chart_data"
SERIES = {"price": 4169, "solar": 4068, "wind_onshore": 4067}
FILE = "market_values.json"
BERLIN = ZoneInfo("Europe/Berlin")


class MarketCheckError(Exception):
    """Raised when the market values look wrong."""


def _get(url: str, attempts: int = 4) -> dict:
    for i in range(attempts):
        try:
            r = requests.get(url, timeout=30)
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError):
            if i == attempts - 1:
                raise
    raise RuntimeError("unreachable")


def fetch_hourly(weeks: int = 58) -> dict[str, dict[int, float]]:
    """Hourly values of the last `weeks` weeks per series: {name: {ts_ms: value}}."""
    out: dict[str, dict[int, float]] = {}
    for name, fid in SERIES.items():
        index = _get(f"{BASE}/{fid}/DE/index_hour.json")["timestamps"][-weeks:]
        vals: dict[int, float] = {}
        for ts in index:
            for t, v in _get(f"{BASE}/{fid}/DE/{fid}_DE_hour_{ts}.json")["series"]:
                if v is not None:
                    vals[int(t)] = float(v)
        out[name] = vals
    return out


def capture_prices(hourly: dict[str, dict[int, float]]) -> dict:
    """Monthly and 12-month capture prices (€/MWh) and the baseload average."""
    price = hourly["price"]
    acc: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0]))
    for t, p in price.items():
        month = datetime.fromtimestamp(t / 1000, UTC).astimezone(BERLIN).strftime("%Y-%m")
        base = acc[month]["baseload"]
        base[0] += p
        base[1] += 1
        for tech in ("solar", "wind_onshore"):
            g = hourly[tech].get(t)
            if g:
                a = acc[month][tech]
                a[0] += g * p
                a[1] += g
    months = sorted(acc)
    now = datetime.now(UTC).astimezone(BERLIN).strftime("%Y-%m")
    complete = [m for m in months if m < now and acc[m]["baseload"][1] >= 24 * 27][-12:]
    monthly = [
        {
            "month": m,
            **{
                k: round(acc[m][k][0] / acc[m][k][1], 2)
                for k in ("baseload", "solar", "wind_onshore")
                if acc[m][k][1]
            },
        }
        for m in complete
    ]

    def total(k: str) -> float:
        s = sum(acc[m][k][0] for m in complete)
        n = sum(acc[m][k][1] for m in complete)
        return round(s / n, 2)

    return {
        "source": "Bundesnetzagentur | SMARD.de (CC BY 4.0), day-ahead price DE-LU and generation",
        "unit": "€/MWh",
        "period": [complete[0], complete[-1]] if complete else None,
        "last_12m": {k: total(k) for k in ("baseload", "solar", "wind_onshore")}
        if complete
        else None,
        "monthly": monthly,
    }


def check(d: dict) -> None:
    problems = []
    for y, v in (d.get("annual") or {}).items():
        if not all(-50 < x < 500 for x in v.values()):
            problems.append(f"{y}: implausible yearly value.")
    if not d.get("last_12m") or len(d.get("monthly", [])) < 12:
        problems.append("need 12 complete months.")
    else:
        for k, v in d["last_12m"].items():
            if not -50 < v < 500:
                problems.append(f"{k}: implausible {v} €/MWh.")
    if problems:
        raise MarketCheckError("Market values check failed: " + " ".join(problems))


FIRST_YEAR = 2019  # first year of the awards we model


def _weeks_of_year(fid: int, year: int) -> list[int]:
    lo = int(datetime(year - 1, 12, 20, tzinfo=UTC).timestamp() * 1000)
    hi = int(datetime(year + 1, 1, 1, tzinfo=UTC).timestamp() * 1000)
    return [t for t in _get(f"{BASE}/{fid}/DE/index_hour.json")["timestamps"] if lo <= t < hi]


def annual_capture(hourly: dict[str, dict[int, float]], year: int) -> dict:
    """Capture prices (€/MWh) of one calendar year (Berlin time) and the baseload."""
    acc = {k: [0.0, 0.0] for k in ("baseload", "solar", "wind_onshore")}
    for t, p in hourly["price"].items():
        if datetime.fromtimestamp(t / 1000, UTC).astimezone(BERLIN).year != year:
            continue
        acc["baseload"][0] += p
        acc["baseload"][1] += 1
        for tech in ("solar", "wind_onshore"):
            g = hourly[tech].get(t)
            if g:
                acc[tech][0] += g * p
                acc[tech][1] += g
    if acc["baseload"][1] < 24 * 360:
        raise MarketCheckError(f"{year}: only {acc['baseload'][1]} hourly prices.")
    return {k: round(a[0] / a[1], 2) for k, a in acc.items()}


def fetch_annual(years: list[int]) -> dict[str, dict]:
    """Yearly capture prices for complete past years (one pass per year)."""
    out = {}
    for y in years:
        hourly: dict[str, dict[int, float]] = {}
        for name, fid in SERIES.items():
            vals: dict[int, float] = {}
            for ts in _weeks_of_year(fid, y):
                for t, v in _get(f"{BASE}/{fid}/DE/{fid}_DE_hour_{ts}.json")["series"]:
                    if v is not None:
                        vals[int(t)] = float(v)
            hourly[name] = vals
        out[str(y)] = annual_capture(hourly, y)
    return out


def fetch(cache_dir: Path, published: Path | None = None) -> Path:
    """Last 12 months (always) and yearly values since 2019.

    Complete years are fetched once: values already in the published
    profitability file (``market.annual``) or the cache are kept.
    """
    d = capture_prices(fetch_hourly())
    d["fetched"] = datetime.now(UTC).date().isoformat()
    check(d)
    known: dict[str, dict] = {}
    for src in (published, cache_dir / FILE):
        if src and src.exists():
            m = json.loads(src.read_text())
            known.update((m.get("market") or m).get("annual") or {})
    last = datetime.now(UTC).astimezone(BERLIN).year - 1
    missing = [y for y in range(FIRST_YEAR, last + 1) if str(y) not in known]
    for y in missing:  # one year failing must not cost the 12-month values
        try:
            known.update(fetch_annual([y]))
        except (requests.RequestException, ValueError, MarketCheckError) as exc:
            print(f"SMARD {y}: skipped ({exc})")
    d["annual"] = {k: known[k] for k in sorted(known)}
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / FILE
    path.write_text(json.dumps(d, indent=1))
    return path
