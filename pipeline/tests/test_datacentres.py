"""Data centres (contract v1.16) with the real config and assets, tiny siting input."""

import json

import pytest

from mastr_radar import datacentres as dc


def _hubs_siting(tmp_path, n=3):
    rows = [
        {"key": k, "name": nm, "lon": lon, "lat": lat, "substation_km": km, "renewables_mw_km2": r}
        for k, nm, lon, lat, km, r in [
            ("06412", "Frankfurt am Main", 8.68, 50.11, 4.0, 0.01),
            ("03157", "Peine", 10.25, 52.31, 2.2, 0.6),
            ("09780", "Oberallgäu", 10.3, 47.5, 30.0, 0.05),
        ][:n]
    ]
    (tmp_path / "hubs").mkdir()
    (tmp_path / "hubs" / "siting.json").write_text(json.dumps({"districts": rows}))


def test_build(tmp_path, monkeypatch):
    _hubs_siting(tmp_path)
    real = dc._validate
    monkeypatch.setattr(dc, "_validate", lambda n, d: None if n == dc.SITING_FILE else real(n, d))
    files = dc.build(tmp_path, "2026-11-29")
    assert len(files) == 3
    s = json.loads((tmp_path / dc.SITING_FILE).read_text())["districts"]
    assert s[0]["name"] == "Frankfurt am Main" and s[0]["dc_sites_30km"] > 10
    assert s[-1]["name"] == "Oberallgäu"
    e = json.loads((tmp_path / dc.ECON_FILE).read_text())
    assert e["opex"]["electricity_eur_m_per_mw"] == [0.62, 0.94]
    sites = json.loads((tmp_path / dc.SITES_FILE).read_text())
    assert sites["totals"]["state_mw_2026"] > 3000


def test_bad_status_fails(tmp_path):
    _hubs_siting(tmp_path)
    d = {"sources": [{"id": "x"}], "sites": [{"id": "a", "status": "rumour", "source": "x",
         "lat": 50, "lon": 8}], "by_state": [{}] * 16, "national": []}  # fmt: skip
    with pytest.raises(dc.DataCentresCheckError):
        dc._validate(dc.SITES_FILE, d)
