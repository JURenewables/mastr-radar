"""Profitability model and co-location (contract v1.12) on tiny fixtures."""

import datetime
import json

import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from mastr_radar import colocation, profitability
from mastr_radar.extract import UNITS_SCHEMA


def test_irr_and_npv():
    cfs = [-100, 10, 10, 10, 10, 10, 10, 10, 10, 10, 110]
    assert profitability.irr(cfs) == pytest.approx(0.10, abs=1e-3)
    assert profitability.npv(0.10, cfs) == pytest.approx(0, abs=1e-6)
    assert profitability.irr([-100, -10]) is None


def test_annuity():
    assert profitability.annuity(1000, 0.05, 20) == pytest.approx(80.24, abs=0.01)


def _wind_award(**kw):
    a = {
        "round": "R1", "bid_date": "2024-05-01", "group": "G", "state": "Niedersachsen",
        "lat": 52.5, "lon": 9.1, "model": "X", "kw": 6000.0, "turbines": 1,
        "hub_height_m": 160, "rotor_diameter_m": 160, "full_load_hours": 3000,
        "received_ct_est": 7.0, "quality_pct": 80.0,
    }  # fmt: skip
    a.update(kw)
    return a


@pytest.fixture
def cfg():
    import yaml

    return yaml.safe_load(profitability.CONFIG_PATH.read_text())


def test_wind_project_capex_from_formula(cfg):
    trend = {2024: 1235.0}
    path = _path(cfg)
    p = profitability.wind_project(_wind_award(), cfg["wind"], trend, path)
    sfl = 6e6 / (3.141592653589793 * 80**2)
    hik = 1743.95 - 81.21 * 6 - 1.66 * sfl + 2.91 * 160
    assert p["capex"] == round(hik + 506)
    assert p["revenue"] == 210
    assert p["project_irr"] is not None and p["project_irr_full"] > p["project_irr"]
    # the award is a floor: the merchant case can only add to the full-life case
    assert p["project_irr_merchant"] >= p["project_irr_full"]
    # the hurdle sits between the WACC and WACC + premium
    h = cfg["wind"]["hurdles"]
    assert h["regulated"] < p["hurdle_merchant"] < h["merchant"]
    # a PPA earns less than merchant but faces a lower hurdle
    assert p["project_irr_ppa"] < p["project_irr_merchant"]
    assert p["hurdle_ppa"] < p["hurdle_merchant"]
    # a higher price can only raise the return and the affordable investment
    q = profitability.wind_project(_wind_award(received_ct_est=8.0), cfg["wind"], trend)
    assert q["project_irr"] > p["project_irr"] and q["max_capex"] > p["max_capex"]


def _path(cfg):
    market = {
        "period": ["2025-11", "2026-10"],
        "last_12m": {"baseload": 120.0, "wind_onshore": 100.0, "solar": 60.0},
    }
    return profitability.merchant_path(cfg["merchant"], market)


def test_merchant_path(cfg):
    p = _path(cfg)
    assert p["start_year"] == 2026 and p["baseload"][2026] == 120.0
    m = cfg["merchant"]
    nominal_2030 = m["real_eur2020_mwh"][2030] * m["cpi_2025_vs_2020"] * 1.02**5
    assert p["baseload"][2030] == pytest.approx(nominal_2030)
    assert p["baseload"][2028] == pytest.approx(120 + (nominal_2030 - 120) / 2)
    # capture rate falls from today's to the target, then stays
    target = m["capture_target"]
    assert p["wind_onshore"][2026] == pytest.approx(100.0)
    assert p["wind_onshore"][2040] == pytest.approx(p["baseload"][2040] * target["wind_onshore"])
    # real price flat after the last scenario year
    assert p["baseload"][2051] == pytest.approx(p["baseload"][2050] * 1.02)
    assert profitability.merchant_path(m, None) is None
    # with yearly values: past years as SMARD shows them, anchor = average of
    # the last complete years
    market = {
        "period": ["2025-11", "2026-10"],
        "last_12m": {"baseload": 120.0, "wind_onshore": 100.0, "solar": 60.0},
        "annual": {
            "2023": {"baseload": 95.0, "wind_onshore": 79.0, "solar": 72.0},
            "2024": {"baseload": 79.0, "wind_onshore": 66.0, "solar": 46.0},
            "2025": {"baseload": 89.0, "wind_onshore": 77.0, "solar": 46.0},
        },
    }
    q = profitability.merchant_path(m, market)
    assert q["actual_until"] == 2025 and q["wind_onshore"][2024] == 66.0
    assert q["start_year"] == 2026 and q["baseload"][2026] == pytest.approx((95 + 79 + 89) / 3)
    assert q["capture_rate"]["wind_onshore"] == pytest.approx(
        (79 + 66 + 77) / (95 + 79 + 89), abs=1e-3
    )


def test_after_tax_and_scale(cfg):
    a = cfg["wind"]
    net = [200.0] * 20
    post = profitability._after_tax(net, 1600.0, a)
    assert post[0] == pytest.approx(200 - a["tax_rate"] * (200 - 100))  # 16-year depreciation
    assert post[-1] == pytest.approx(200 * (1 - a["tax_rate"]))
    trend = {2024: 1235.0}
    lo = profitability.wind_project(_wind_award(), a, trend, _path(cfg), 0.5)
    hi = profitability.wind_project(_wind_award(), a, trend, _path(cfg), 1.5)
    assert lo["project_irr_merchant"] < hi["project_irr_merchant"]
    assert lo["project_irr_post_tax"] < lo["project_irr_merchant"]


def test_revenue_cap():
    # half of 2023 under the cap: 90 % of the excess over award + 3 ct skimmed
    assert profitability._capped(20.0, 7.0, 2023, {}) == pytest.approx(20 - 0.5 * 0.9 * 10)
    assert profitability._capped(20.0, 7.0, 2025, {}) == 20.0
    assert profitability._capped(9.0, 7.0, 2023, {}) == 9.0


def test_wind_project_skips_bad_inputs(cfg):
    assert (
        profitability.wind_project(_wind_award(full_load_hours=None), cfg["wind"], {2024: 1})
        is None
    )
    assert (
        profitability.wind_project(_wind_award(received_ct_est=30), cfg["wind"], {2024: 1}) is None
    )


def test_solar_project(cfg):
    aw = {
        "programme": "solar",
        "round": "S1",
        "bid_date": "2025-03-01",
        "kw": 10000,
        "specific_yield_kwh_kwp": 1100,
    }
    p = profitability.solar_project(aw, 5.0, cfg["solar"], _path(cfg))
    assert p["capex"] == 510 and p["revenue"] == 55  # 2025: between IRENA 2024 (527) and 2026 (492)
    assert p["project_irr_low_capex"] > p["project_irr"]
    assert profitability.solar_project({**aw, "programme": "innovation"}, 5.0, cfg["solar"]) is None


def _unit(uid, tech, lat, lon, kw=3000.0, status="operating", person=False, solar_type=None):
    row = dict.fromkeys(UNITS_SCHEMA.names)
    row.update(
        unit_id=uid, technology=tech, status=status, capacity_kw=kw, lat=lat, lon=lon,
        state="Niedersachsen", district="X", operator_is_person=person, operator_name="Co GmbH",
        solar_type=solar_type, commissioning_date=datetime.date(2024, 1, 1),
    )  # fmt: skip
    return row


def test_colocation(tmp_path):
    ex = tmp_path / "extract"
    ex.mkdir()
    rows = [
        _unit("W1", "wind_onshore", 52.0, 9.0),
        _unit("W2", "wind_onshore", 52.0, 9.01),
        _unit("B1", "storage", 52.002, 9.0, kw=5000, status="planned"),  # ~220 m: nearby
        _unit("B2", "storage", 52.05, 9.0, kw=5000),  # 5.5 km: not
        _unit(
            "S1", "solar", 52.0, 9.011, kw=200, solar_type="ground_mounted"
        ),  # same location, small ok
        _unit("S2", "solar", 52.001, 9.0, kw=2000, solar_type="rooftop"),  # rooftop: not
    ]
    pq.write_table(pa.Table.from_pylist(rows, UNITS_SCHEMA), ex / "units.parquet")
    det = [
        {"unit_id": "W2", "location_id": "L1", "award_no": "A1"},
        {"unit_id": "S1", "location_id": "L1", "award_no": None},
    ]
    pq.write_table(pa.Table.from_pylist(det), ex / "unit_details.parquet")
    out = tmp_path / "data"
    (out / "auctions").mkdir(parents=True)
    (out / "auctions" / "awards.json").write_text(
        json.dumps({"awards": [{"award_no": "A1", "bid_date": "2024-05-01"}]})
    )
    colocation.build(ex, out, datetime.date(2026, 11, 25))
    d = json.loads((out / colocation.FILE).read_text())
    kinds = {(s["tier"], s["kind"]) for s in d["sites"]}
    assert kinds == {("same_location", "solar"), ("nearby", "storage")}
    same = next(s for s in d["sites"] if s["tier"] == "same_location")
    assert same["award_rounds"] == ["2024-05-01"] and same["wind_units"] == 1
    near = next(s for s in d["sites"] if s["tier"] == "nearby")
    assert (
        near["distance_km"] < 0.5
        and near["wind_units"] == 2
        and near["partner_status"] == "planned"
    )
    colocation.check(out)
