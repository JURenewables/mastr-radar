import json
from datetime import date

import pytest

from mastr_radar import fr_pipeline

HEAD = (
    "nominstallation;codeeicresourceobject;codeinseecommune;commune;codedepartement;departement;"
    "coderegion;region;dateraccordement;datemiseenservice;datedebutversion;postesource;"
    "tensionraccordement;filiere;technologie;puismaxinstallee;nbinstallations;gestionnaire;"
    "energieannuelleglissanteinjectee\n"
)
ROWS = [
    "Confidentiel;17W1;01001;Ain-A;01;Ain;84.0;Auvergne-Rhône-Alpes;01/03/2019;15/03/2019;29/09/2026;P1;HTA;Eolien;Terrestre;12000;1;Enedis;26280000",  # noqa: E501
    "Confidentiel;17W2;01002;Ain-B;01;Ain;84.0;Auvergne-Rhône-Alpes;01/07/2025;01/07/2025;29/09/2026;P1;HTA;Solaire;Photovoltaïque;5000;1;Enedis;0",  # noqa: E501
    "Agrégation;;01002;Ain-B;01;Ain;84.0;Auvergne-Rhône-Alpes;01/07/2025;01/07/2025;29/09/2026;;BT;Solaire;Photovoltaïque;300;40;Enedis;0",  # noqa: E501
    "Confidentiel;17W3;44001;Mer;44;Loire-Atlantique;52.0;Pays de la Loire;01/11/2022;01/11/2022;29/09/2026;;HTB;Eolien;En mer posé;480000;1;RTE;0",  # noqa: E501
    "Confidentiel;;29001;Brest;29;Finistère;53.0;Bretagne;01/02/2026;01/02/2026;29/09/2026;;HTA;Stockage non hydraulique;Batterie;20000;1;Enedis;0",  # noqa: E501
]


@pytest.fixture
def built(tmp_path):
    csv = tmp_path / "register.csv"
    csv.write_text(HEAD + "\n".join(ROWS) + "\n")
    units = fr_pipeline.extract(csv, tmp_path / "units.parquet")
    out = tmp_path / "web"
    m = fr_pipeline.build(tmp_path / "units.parquet", out, today=date(2026, 12, 1))
    return units, out, m


def test_extract_maps_technology_and_keys(built):
    units, _, _ = built
    assert list(units["technology"]) == [
        "wind_onshore",
        "solar",
        "solar",
        "wind_offshore",
        "storage",
    ]
    assert units["is_small_aggregate"].tolist() == [False, False, True, False, False]
    assert units["unit_id"].iloc[0] == "17W1" and units["unit_id"].iloc[4].startswith("FR-")


def test_build_outputs(built):
    _, out, m = built
    assert m["as_of"] == "2026-09-29" and m["contract_version"] == "fr-0.4"
    o = json.loads((out / "overview.json").read_text())
    solar = next(t for t in o["totals"] if t["technology"] == "solar")
    assert solar == {
        "technology": "solar",
        "mw": 5.3,
        "sites": 1,
        "small_sites": 40,
        "small_mw": 0.3,
    }
    # small totals never enter the year series
    assert {"year": 2025, "technology": "solar", "mw": 5.0, "sites": 1} in o["by_year"]
    cf = next(
        c
        for c in o["capacity_factors"]
        if c["technology"] == "wind_onshore" and c["region"] is None
    )
    assert cf["cf"] == 0.25
    s = json.loads((out / "sites.json").read_text())
    assert {x["technology"] for x in s["sites"]} == {"solar", "wind_offshore", "storage"}
    ain = next(d for d in o["departments"] if d["code"] == "01")
    assert ain["area_km2"] > 5000


def test_check_rejects_small_site_in_list(built):
    _, out, _ = built
    s = json.loads((out / "sites.json").read_text())
    s["sites"][0]["mw"] = 0.2
    (out / "sites.json").write_text(json.dumps(s))
    with pytest.raises(fr_pipeline.FranceError):
        fr_pipeline.check(out)


def test_check_rejects_nan_in_web_file(built):
    _, out, _ = built
    p = out / "overview.json"
    p.write_text(p.read_text().replace('"as_of"', '"x": NaN, "as_of"', 1))
    with pytest.raises(fr_pipeline.FranceError, match="NaN"):
        fr_pipeline.check(out)


def test_dumps_writes_strict_json():
    import numpy as np

    s = fr_pipeline._dumps({"a": float("nan"), "b": [np.float64("inf"), np.int64(3)]})
    assert json.loads(s) == {"a": None, "b": [None, 3]}


def test_tenders_config_is_valid_and_built(tmp_path, built):
    _, out, _ = built
    cfg = fr_pipeline.load_tenders()
    assert cfg and len(cfg["periods"]) >= 30
    block = fr_pipeline.tenders_block(cfg)
    fr_pipeline.check_tenders(block)
    wind12 = next(r for r in block["periods"] if r["family"] == "wind" and r["period"] == 12)
    assert wind12["award_price"] == 78.57 and wind12["awards"] == 63


def test_check_tenders_rejects_bad_price():
    bad = {
        "periods": [
            {
                "family": "wind",
                "period": 1,
                "award_price": 5,
                "awarded_mw": 1,
                "volume_mw": 1,
                "bids_mw": 2,
                "result_date": "2022-01-06",
                "source": "https://www.cre.fr/x.pdf",
            }
        ]
    }  # noqa: E501
    with pytest.raises(fr_pipeline.FranceError):
        fr_pipeline.check_tenders(bad)
