from mastr_radar import strategy


def test_norm_award():
    assert strategy.norm_award(" wa 2024 / 0012 ") == "WA-2024-0012"
    assert strategy.norm_award(None) is None


def test_check_data_rejects_inconsistent():
    good = {
        "parks": {
            "summary": {"parks": 300, "multi_award_parks": 20, "mw_multi": 10, "mw_total": 100}
        },
        "strategies": {
            "groups": [{"group": "G", "held_share": 0.5, "sold_share": 0.25, "unclear_share": 0.25}]
        },
        "public_deals": {
            "deals": [{"id": "x", "date": "2025-01", "source_url": "https://example.org"}]
        },
    }
    strategy.check_data(good)
    bad = {**good, "public_deals": {"deals": [{"id": "x", "date": "2025-01"}]}}
    try:
        strategy.check_data(bad)
    except strategy.StrategyCheckError:
        pass
    else:
        raise AssertionError("missing source not caught")


def test_public_deals_file_is_valid():
    d = strategy.public_deals()
    assert len(d["deals"]) >= 10
    assert all(x["source_url"].startswith("http") and x["date"] for x in d["deals"])
