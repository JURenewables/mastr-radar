from mastr_radar import fr_register


def test_report_on_tiny_register(tmp_path):
    p = tmp_path / "r.csv"
    p.write_text(
        "codeINSEECommune;commune;region;filiere;technologie;puissMaxInstal;dateMiseEnservice\n"
        "01001;A;Auvergne-Rhône-Alpes;Eolien;Eolien terrestre;12000;15/03/2019\n"
        "01002;B;Auvergne-Rhône-Alpes;Solaire;Photovoltaïque;5000;01/07/2023\n"
        "01003;C;Bretagne;Eolien;Eolien terrestre;8000;\n"
    )
    r = fr_register.report(p, sep=";", min_rows=1)
    assert r["rows"] == 3 and r["capacity_column"] == "puissMaxInstal"
    wind = next(t for t in r["by_technology"] if t["technology"] == "Eolien")
    assert wind["rows"] == 2 and wind["capacity_sum"] == 20000.0
    assert r["commissioning_years"] == {"min": 2019, "max": 2023, "filled": 0.667}
    assert "| `filiere` |" in fr_register.report_markdown(r)


def test_report_rejects_tiny_file(tmp_path):
    import pytest

    p = tmp_path / "r.csv"
    p.write_text("filiere;puissMaxInstal\nEolien;1\n")
    with pytest.raises(fr_register.FranceCheckError):
        fr_register.report(p, sep=";", min_rows=10)
