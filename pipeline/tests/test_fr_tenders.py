from datetime import date

import pandas as pd
import pytest

from mastr_radar import fr_tenders


def _inputs():
    return {
        "rounds": {
            "families": {"wind": {"label": "Onshore wind"}},
            "periods": [
                {
                    "family": "wind",
                    "period": 1,
                    "bid_deadline": "2021-11-26",
                    "result_date": "2022-01-06",
                    "volume_mw": 30,
                    "bids": 3,
                    "bids_mw": 40,
                    "bids_price": 70,
                    "awards": 2,
                    "awarded_mw": 30.0,
                    "award_price": 65.0,
                    "note": None,
                    "source": "https://www.cre.fr/x.pdf",
                },
            ],
        },
        "details": {"wind|1": {"avg_turbines": 4.5}},
        "groups": [{"group": "Engie", "pattern": "ENGIE"}],
        "winners": [
            {
                "family": "wind",
                "period": 1,
                "rank": 1,
                "mw": 18.0,
                "technology": "wind",
                "project": "Parc éolien de Bellevue",
                "candidate": "ENGIE GREEN BELLEVUE",
            },
            {
                "family": "wind",
                "period": 1,
                "rank": 2,
                "mw": 12.0,
                "technology": "wind",
                "project": "PE2",
                "candidate": "SPV 2",
            },
        ],
    }


def _units():
    return pd.DataFrame(
        [
            {
                "unit_id": "A",
                "technology": "wind_onshore",
                "capacity_kw": 18000.0,
                "commissioning_date": "2024-05-01",
                "municipality": "Bellevue",
                "department_code": "44",
                "region": "Pays de la Loire",
                "is_small_aggregate": False,
            },
            {
                "unit_id": "B",
                "technology": "wind_onshore",
                "capacity_kw": 12000.0,
                "commissioning_date": "2021-05-01",
                "municipality": "X",
                "department_code": "01",
                "region": "R",
                "is_small_aggregate": False,
            },
        ]
    )


def test_build_attributes_matches_and_checks():
    t = fr_tenders.build(
        _inputs(), _units(), {"monthly": [{"wind": 80.0, "solar": 60.0}]}, date(2026, 9, 30)
    )
    fr_tenders.check(t)
    p = t["periods"][0]
    assert p["list_mw"] == 30.0 and p["attributed_share"] == 0.6 and p["matched_mw"] == 18.0
    proj = {x["rank"]: x for x in t["projects"]}
    assert proj[1]["group"] == "Engie" and proj[1]["match"]["method"] == "commune_and_size"
    assert proj[2]["match"] is None  # site B was commissioned before the award
    assert t["support"][0]["top_up"] == -15.0


def test_check_rejects_list_that_does_not_add_up():
    inp = _inputs()
    inp["winners"] = inp["winners"][:1]
    t = fr_tenders.build(inp, None, None, date(2026, 9, 30))
    with pytest.raises(fr_tenders.TenderError):
        fr_tenders.check(t)


def test_real_config_lists_add_up():
    inp = fr_tenders.load_inputs()
    t = fr_tenders.build(inp, None, None, date(2026, 9, 30))
    fr_tenders.check(t)
    assert len(t["periods"]) >= 37 and t["small_projects"]["count"] > 0
