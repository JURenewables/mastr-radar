"""Energy outlook (contract v1.16) on a tiny build-out series and the real config."""

import json

import pytest

from mastr_radar import energy_outlook as eo


def _buildout(tmp_path):
    years = list(range(2018, 2027))
    inst = {
        "solar": [45, 49, 54, 59, 67, 82, 100, 118, 130],
        "wind_onshore": [52, 53, 54, 56, 58, 61, 64, 68, 70],
    }
    nat = {t: {"installed": [v * 1000 for v in s]} for t, s in inst.items()}
    (tmp_path / "monitor").mkdir()
    (tmp_path / "monitor" / "buildout.json").write_text(
        json.dumps({"years": years, "national": nat})
    )


def test_build_and_on_track(tmp_path):
    _buildout(tmp_path)
    files = eo.build(tmp_path, "2026-11-29")
    assert {f["name"] for f in files} == {eo.SUPPLY_FILE, eo.DEMAND_FILE}
    s = json.loads((tmp_path / eo.SUPPLY_FILE).read_text())
    solar = next(r for r in s["on_track"] if r["technology"] == "solar")
    assert solar["installed_gw"] == 118 and solar["trend_gw_per_year"] == pytest.approx(17.0)
    assert solar["needed_gw_per_year"] == pytest.approx(19.4) and solar["on_track"] is False
    eo.check(tmp_path)


def test_sector_sum_must_match_published(tmp_path):
    _buildout(tmp_path)
    eo.build(tmp_path, "2026-11-29")
    d = json.loads((tmp_path / eo.DEMAND_FILE).read_text())
    d["scenario_totals"][0]["net_twh"] = 500
    with pytest.raises(eo.OutlookCheckError):
        eo._validate_demand(d)
