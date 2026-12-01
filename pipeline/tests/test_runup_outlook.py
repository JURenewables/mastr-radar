from datetime import date

import pandas as pd
import pytest

from mastr_radar import outlook, runup
from mastr_radar.auctions import parse_round_page


def test_permit_deadline_parsed():
    html = (
        "<p>Gebotstermin ist der 1. August 2026 .</p><p>Teilnahmeberechtigt sind Projekte mit "
        "Genehmigungen nach dem BImSchG , die bis zum 6. Juli 2026 erteilt und dem "
        "Marktstammdatenregister gemeldet wurden.</p>"
    )
    p = parse_round_page(html)
    assert p["bid_date"] == "2026-08-01" and p["permit_deadline"] == "2026-07-06"


def test_weekly_and_summary():
    d = pd.Series(pd.to_datetime(["2019-01-08", "2019-01-09", "2019-01-20"]))
    w = runup._weekly(d, pd.Series([1000.0, 2000.0, 500.0]), date(2019, 2, 1))
    assert w["weeks"][0] == "2019-01-07" and w["units"][:2] == [2, 1] and w["mw"][0] == 3.0
    s = runup._summary([-60, -10, -3, 5])
    assert s["n"] == 4 and s["share_before_bid"] == 0.75 and s["share_last_8_weeks"] == 0.5


def test_outlook_check_rejects_broken_dates():
    good = {
        "repowering": {
            "old": {"units": 2000},
            "points": [1, 2, 3, 4],
            "districts": {str(i): [1, 1, 1] for i in range(150)},
        },
        "auction_outlook": {
            "wind": {
                "next_bid_dates": ["2027-02-01", "2027-05-01", "2027-08-01", "2027-11-01"],
                "permitted_pool_mw": 1,
            }
        },
    }
    outlook.check_data(good)
    good["auction_outlook"]["wind"]["next_bid_dates"] = [
        "2027-05-01",
        "2027-02-01",
        "2027-08-01",
        "2027-11-01",
    ]
    with pytest.raises(outlook.OutlookCheckError):
        outlook.check_data(good)


def test_repowering_targets():
    """Old company parks become rows with seller signals; private and small units do not."""
    import yaml

    from mastr_radar import auctions as wa
    from mastr_radar import targets

    def unit(
        i, op, name, kw=2000, year=2003, status="operating", dk="03452", lat=53.4, person=False
    ):
        return {
            "unit_id": f"SEE{i}", "status": status, "capacity_kw": kw,
            "commissioning_date": f"{year}-06-01", "state": "Niedersachsen", "district": "Aurich",
            "district_key": dk, "lat": lat, "lon": 7.4, "operator_id": op, "operator_name": name,
            "operator_is_person": person, "manufacturer": "Enercon GmbH", "turbine_model": "E-66",
            "hub_height_m": 85.0, "rotor_diameter_m": 70.0, "wind_park": "WP Test",
        }  # fmt: skip

    units = pd.DataFrame(
        [
            unit(1, "A", "Windpark Test GmbH & Co. KG"),
            unit(2, "A", "Windpark Test GmbH & Co. KG"),
            unit(3, "B", "wpd windpark Nr. 1 GmbH & Co. KG", year=2010, lat=50.0),
            unit(4, "B", "wpd windpark Nr. 1 GmbH & Co. KG", year=2015, dk="09999", lat=50.0),
            unit(5, "C", "Max Mustermann", person=True),
            unit(6, "D", "Klein GmbH", kw=600),
            unit(7, "E", "Neu GmbH", status="planned", year=2027, lat=50.001),
        ]
    )
    cfg = yaml.safe_load(outlook.CONFIG.read_text())["repowering"]
    gcfg = yaml.safe_load(wa.GROUPS_CONFIG.read_text())
    d = targets.targets(units, None, date(2026, 11, 30), cfg, gcfg)
    rows = [dict(zip(d["fields"], r, strict=True)) for r in d["rows"]]
    assert [r["owner"] for r in rows] == [
        "Windpark Test GmbH & Co. KG",
        "wpd windpark Nr. 1 GmbH & Co. KG",
    ]
    a, b = rows
    assert (
        a["status"] == "past"
        and a["turbines"] == 2
        and a["single_site"]
        and a["owner_type"] == "other"
    )
    assert a["eeg_end"] == 2023 and a["planned_mw_nearby"] == 0
    assert b["status"] == "next" and b["group"] == "wpd" and not b["single_site"]
    assert b["planned_mw_nearby"] == 2.0  # planned turbine ~100 m away
    assert d["screen"]["holdings"] == 1 and d["totals"]["not_listed"]["units"] == 2
    targets.check_data(d, min_rows=2)
