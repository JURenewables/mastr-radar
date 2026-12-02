"""Command-line entry point: `uv run mastr-radar <command>`."""

import logging
from pathlib import Path

import typer

from mastr_radar import __version__
from mastr_radar import download as dl
from mastr_radar.config import load_settings

app = typer.Typer(help="Wattlas data pipeline.", no_args_is_help=True)


@app.callback()
def _setup() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


@app.command()
def version() -> None:
    """Print the pipeline version."""
    typer.echo(__version__)


@app.command()
def config() -> None:
    """Show the active settings."""
    s = load_settings()
    typer.echo(f"data_dir:        {s.data_dir}")
    typer.echo(f"output_dir:      {s.output_dir}")
    typer.echo(f"min_capacity_mw: {s.min_capacity_mw}")
    typer.echo(f"technologies:    {', '.join(s.technologies)}")


@app.command()
def download(
    url: str = typer.Option(None, help="Export URL. Default: newest link on the MaStR page."),
    skip_crc: bool = typer.Option(False, help="Skip the slow integrity check (local use only)."),
) -> None:
    """Station 1: download the MaStR bulk export (resumable) and check it."""
    s = load_settings()
    if url:
        source_url = url
        export_date = dl.export_date_from_name(Path(url))
    else:
        source_url, export_date = dl.fetch_export_url(
            s.download.page_url, s.download.timeout_seconds
        )
    dest = s.raw_dir / f"Gesamtdatenexport_{export_date:%Y%m%d}.zip"
    typer.echo(f"Export {export_date}: {source_url}")

    result = None
    if dest.exists():
        typer.echo(f"Already downloaded: {dest}")
    else:
        try:
            result = dl.download_file(
                source_url,
                dest,
                max_attempts=s.download.max_attempts,
                backoff_seconds=s.download.backoff_seconds,
                timeout_seconds=s.download.timeout_seconds,
            )
        except dl.DownloadError as exc:
            typer.echo(f"FAILED: {exc}", err=True)
            raise typer.Exit(code=1) from exc
        typer.echo(
            f"Downloaded {result.size_bytes:,} bytes in {result.duration_seconds:.0f} s "
            f"({result.attempts} attempt(s))."
        )
    _check_and_write_meta(dest, source_url, result, verify_crc=not skip_crc)


@app.command("check-download")
def check_download(
    path: Path = typer.Argument(..., exists=True, dir_okay=False),
    skip_crc: bool = typer.Option(False, help="Skip the slow integrity check."),
) -> None:
    """Station 1 check only, on an existing export zip."""
    _check_and_write_meta(path, None, None, verify_crc=not skip_crc)


def _check_and_write_meta(path: Path, source_url, result, *, verify_crc: bool) -> None:
    s = load_settings()
    try:
        check = dl.check_export(path, s.download, verify_crc=verify_crc)
    except dl.ExportCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    meta = dl.write_meta(
        path.parent / "download_meta.json", path, source_url=source_url, check=check, result=result
    )
    typer.echo(
        f"Check passed: {meta['files_checked']} files checked, export date {meta['export_date']}."
    )


@app.command()
def extract(
    zip_path: Path = typer.Argument(None, help="Export zip. Default: newest in data/raw."),
    source: list[str] = typer.Option(None, help="Source types to extract. Default: all."),
) -> None:
    """Station 2: read the export zip into units.parquet and check it."""
    import pyarrow.parquet as pq

    from mastr_radar import extract as ex

    s = load_settings()
    if zip_path is None:
        zips = sorted(s.raw_dir.glob("Gesamtdatenexport_*.zip"))
        if not zips:
            typer.echo("No export zip in data/raw. Run `mastr-radar download` first.", err=True)
            raise typer.Exit(code=1)
        zip_path = zips[-1]
    export_date = dl.export_date_from_name(zip_path)
    out = s.data_dir / "extract" / "units.parquet"
    report_path = out.with_name("extract_report.json")
    previous = ex.read_previous_rows(report_path)

    cfg = ex.load_columns_config()
    source = source or list(cfg["sources"])
    report = ex.extract(zip_path, out, export_date=export_date, sources=tuple(source), cfg=cfg)
    min_rows = {src: cfg["sources"][src]["min_rows"] for src in source}
    try:
        warnings = ex.check_units(
            pq.read_table(out),
            export_date=export_date,
            min_rows=min_rows,
            report=report,
            previous_rows=previous,
        )
    except ex.UnitsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        out.unlink(missing_ok=True)  # a broken station must not feed the next one
        raise typer.Exit(code=1) from exc
    ex.write_report(report_path, report)
    for w in warnings:
        typer.echo(f"WARNING: {w}")
    typer.echo(f"Check passed: {dict(report.rows)} → {out}")
    _operator_register(zip_path, cfg)
    _unit_details(zip_path, cfg)
    _grid_register(zip_path, cfg)
    _other_assets(zip_path, cfg)


def _grid_register(zip_path: Path, cfg: dict) -> None:
    from mastr_radar import extract as ex

    folder = load_settings().data_dir / "extract"
    counts = ex.write_grid_register(zip_path, folder / "unit_details.parquet", folder, cfg)
    try:
        ex.check_grid_register(folder, cfg)
    except ex.UnitsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        for name in counts:
            (folder / name).unlink(missing_ok=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: {counts} → {folder}")


@app.command("extract-grid")
def extract_grid(
    zip_path: Path = typer.Argument(None, help="Export zip. Default: newest in data/raw."),
) -> None:
    """Station 2 (part): grid operator, control area and voltage per large unit,
    grid operator roles, large electricity consumers (needs unit_details.parquet)."""
    from mastr_radar import extract as ex

    s = load_settings()
    zip_path = zip_path or sorted(s.raw_dir.glob("Gesamtdatenexport_*.zip"))[-1]
    _grid_register(zip_path, ex.load_columns_config())


def _unit_details(zip_path: Path, cfg: dict) -> None:
    from mastr_radar import extract as ex

    out = load_settings().data_dir / "extract" / "unit_details.parquet"
    n = ex.write_unit_details(zip_path, out, cfg)
    try:
        ex.check_unit_details(out, cfg["unit_details"]["min_rows"])
    except ex.UnitsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        out.unlink(missing_ok=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: {n:,} unit details → {out}")


def _other_assets(zip_path: Path, cfg: dict) -> None:
    from mastr_radar import assets_extract as ae
    from mastr_radar import extract as ex

    out = load_settings().data_dir / "extract" / "assets_other.parquet"
    counts = ae.write_other_assets(zip_path, out, cfg)
    try:
        ae.check_other_assets(out)
    except ex.UnitsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        out.unlink(missing_ok=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: other assets {counts} → {out}")


@app.command("extract-assets")
def extract_assets(
    zip_path: Path = typer.Argument(None, help="Export zip. Default: newest in data/raw."),
) -> None:
    """Station 2 (v1.13): gas plants, electrolysers, gas consumers and storage,
    large electricity consumers → data/extract/assets_other.parquet (internal)."""
    from mastr_radar import extract as ex

    s = load_settings()
    zip_path = zip_path or sorted(s.raw_dir.glob("Gesamtdatenexport_*.zip"))[-1]
    _other_assets(zip_path, ex.load_columns_config())


@app.command("extract-details")
def extract_details(
    zip_path: Path = typer.Argument(None, help="Export zip. Default: newest in data/raw."),
) -> None:
    """Station 2 (part): only unit_details.parquet (grid, award, permit, solar details)."""
    from mastr_radar import extract as ex

    s = load_settings()
    zip_path = zip_path or sorted(s.raw_dir.glob("Gesamtdatenexport_*.zip"))[-1]
    _unit_details(zip_path, ex.load_columns_config())


def _operator_register(zip_path: Path, cfg: dict) -> None:
    from mastr_radar import extract as ex

    out = load_settings().data_dir / "extract" / "operators.parquet"
    n = ex.write_operator_register(zip_path, out, cfg)
    try:
        ex.check_operator_register(out, cfg["operators"]["register_min_rows"])
    except ex.UnitsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        out.unlink(missing_ok=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: {n:,} organisations → {out}")


@app.command("extract-operators")
def extract_operators(
    zip_path: Path = typer.Argument(None, help="Export zip. Default: newest in data/raw."),
) -> None:
    """Station 2 (part): only the company register (organisations with office address)."""
    from mastr_radar import extract as ex

    s = load_settings()
    zip_path = zip_path or sorted(s.raw_dir.glob("Gesamtdatenexport_*.zip"))[-1]
    _operator_register(zip_path, ex.load_columns_config())


@app.command()
def aggregate() -> None:
    """Station 3: build the files the website reads, then check them."""
    from mastr_radar import aggregate as ag

    s = load_settings()
    units = s.data_dir / "extract" / "units.parquet"
    if not units.exists():
        typer.echo("No units.parquet. Run `mastr-radar extract` first.", err=True)
        raise typer.Exit(code=1)
    missing = [
        r["id"]
        for r in s.auction_rounds
        if not (s.data_dir / "auctions" / f"{r['id']}.xlsx").exists()
    ]
    if missing:
        typer.echo(
            f"Auction rounds not fetched: {missing}. Run `mastr-radar auctions-fetch`.", err=True
        )
        raise typer.Exit(code=1)
    manifest = ag.build(
        units,
        s.output_dir,
        operator_name_min_kw=s.min_capacity_mw * 1000,
        monitor_settings=s.monitor,
        auction_rounds=s.auction_rounds,
        auctions_dir=s.data_dir / "auctions",
        solar_rounds=s.solar_rounds,
        innovation_rounds=s.innovation_rounds,
    )
    try:
        ag.check_explorer_files(
            s.output_dir, units, s.auction_rounds, s.solar_rounds, s.innovation_rounds
        )
    except ag.ExplorerCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: as of {manifest['as_of']} → {s.output_dir}")

    # Outside cross-check: warns only, never fails the run.
    from datetime import date

    from mastr_radar import crosscheck

    result = crosscheck.run(
        s.output_dir / "kpis.json",
        date.fromisoformat(manifest["as_of"]),
        s.crosscheck,
        s.data_dir / "reports" / "crosscheck.json",
    )
    for row in result["rows"]:
        typer.echo(
            f"Energy-Charts {row['technology']}: ours {row['ours_gw']} GW, "
            f"theirs {row['energy_charts_gw']} GW ({row['diff_pct']:+}%)"
        )
    for w in result["warnings"]:
        typer.echo(f"WARNING: {w}")


@app.command("auctions-fetch")
def auctions_fetch() -> None:
    """Auctions A1: download BNetzA onshore round pages and award lists (cached)."""
    from mastr_radar import auctions

    s = load_settings()
    from mastr_radar import solar_auctions

    n = auctions.fetch(list(s.auction_rounds), s.data_dir / "auctions")
    n += auctions.fetch(
        list(s.solar_rounds) + list(s.innovation_rounds),
        s.data_dir / "auctions" / "solar",
        grids=False,
    )
    n += solar_auctions.fetch_radiation(s.data_dir / "auctions" / "dwd")
    typer.echo(
        f"{len(s.auction_rounds)} rounds ready in {s.data_dir / 'auctions'} ({n} new files)."
    )


@app.command("hub-fetch")
def hub_fetch() -> None:
    """Hub H1: download SMARD series (cached) and DWD weather stations."""
    from datetime import date

    from mastr_radar import hub

    s = load_settings()
    n = hub.fetch_smard(s.hub, s.data_dir / "hub" / "smard", date.today())
    typer.echo(f"SMARD: {n} files downloaded.")
    m = hub.fetch_dwd(s.hub, s.data_dir / "hub" / "dwd")
    typer.echo(f"DWD: {m} files downloaded.")


@app.command("grid-fetch")
def grid_fetch(
    probe: bool = typer.Option(False, help="Only test access and print summaries."),
) -> None:
    """Grid G1 (v1.8): Netztransparenz redispatch and ENTSO-E flows into data/grid/.
    Needs NETZTRANSPARENZ_CLIENT_ID/_SECRET and ENTSOE_TOKEN in the environment."""
    from datetime import date

    from mastr_radar import gridapis as ga

    s = load_settings()
    if probe:
        for line in ga.probe(date.today()):
            typer.echo(line)
        return
    folder = s.data_dir / "grid"
    try:
        typer.echo(
            f"Redispatch: {ga.fetch_redispatch(folder / 'nt', date.today())} months downloaded."
        )
        typer.echo(f"Flows: {ga.fetch_flows(folder / 'entsoe', date.today())} files downloaded.")
    except ga.ApiError as exc:
        typer.echo(f"FETCH FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc


@app.command("grid-extract")
def grid_extract() -> None:
    """Grid G2 (v1.8): cached API data → data/extract/redispatch.parquet, flows.parquet."""
    from mastr_radar import gridextract as gx

    s = load_settings()
    src, out = s.data_dir / "grid", s.data_dir / "extract"
    n = gx.extract_redispatch(src / "nt", out / "redispatch.parquet")
    m = (
        gx.extract_flows(src / "entsoe", out / "flows.parquet")
        if any((src / "entsoe").glob("*.json"))
        else 0
    )
    try:
        gx.check(out / "redispatch.parquet", out / "flows.parquet" if m else None)
    except gx.GridExtractError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: {n:,} redispatch measures, {m:,} hourly flow rows.")


@app.command("grid-build")
def grid_build() -> None:
    """Grid G3 (v1.8): build grid/redispatch.json and grid/flows.json, check them,
    and update their entries in manifest.json."""
    import json

    from mastr_radar import redispatch as rdp
    from mastr_radar.aggregate import export_date_of

    s = load_settings()
    ex = s.data_dir / "extract"
    files = rdp.build(
        ex,
        s.output_dir,
        export_date_of(ex / "units.parquet")
        if (ex / "units.parquet").exists()
        else __import__("datetime").date.today(),
    )
    try:
        rdp.check(s.output_dir)
    except rdp.RedispatchCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    mpath = s.output_dir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    names = {f["name"] for f in files}
    manifest["files"] = [f for f in manifest["files"] if f["name"] not in names] + files
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    typer.echo(f"Check passed: {', '.join(sorted(names))}")


@app.command("costs-build")
def costs_build() -> None:
    """Costs (v1.11): build costs/costs.json from config/costs.yaml, check it, and
    update its entry and the data dictionary in manifest.json."""
    import json

    from mastr_radar import costs, dictionary

    s = load_settings()
    try:
        files = costs.build(s.output_dir)
        costs.check(s.output_dir)
    except costs.CostsCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    mpath = s.output_dir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    names = {f["name"] for f in files}
    kept = [f for f in manifest["files"] if f["name"] not in names | {dictionary.FILE}]
    files += dictionary.build(s.output_dir, [f["name"] for f in kept + files])
    manifest["files"] = kept + files
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    typer.echo(f"Check passed: {', '.join(sorted(names))}")


@app.command("outlook-build")
def outlook_build() -> None:
    """Energy outlook (v1.16): build outlook/supply.json and outlook/demand.json from
    config/energy_outlook.yaml and the build-out series, check them, update the manifest."""
    import json

    from mastr_radar import energy_outlook

    s = load_settings()
    as_of = json.loads((s.output_dir / "manifest.json").read_text())["as_of"]
    try:
        files = energy_outlook.build(s.output_dir, as_of)
    except energy_outlook.OutlookCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    _update_manifest(files)
    typer.echo(f"Check passed: {', '.join(f['name'] for f in files)}")


@app.command("dc-build")
def dc_build() -> None:
    """Data centres (v1.16): build datacentres/sites.json, siting.json and economics.json
    from config/datacentres.yaml, the assets and hubs/siting.json; check; update the manifest."""
    import json

    from mastr_radar import datacentres

    s = load_settings()
    as_of = json.loads((s.output_dir / "manifest.json").read_text())["as_of"]
    try:
        files = datacentres.build(s.output_dir, as_of)
    except datacentres.DataCentresCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    _update_manifest(files)
    typer.echo(f"Check passed: {', '.join(f['name'] for f in files)}")


@app.command("market-fetch")
def market_fetch() -> None:
    """Market values (v1.12): SMARD day-ahead prices and wind/solar generation →
    capture prices of the last 12 months, cached in data/market/."""
    from mastr_radar import market

    s = load_settings()
    try:
        path = market.fetch(s.data_dir / "market", s.output_dir / "costs" / "profitability.json")
    except market.MarketCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Saved {path}")


@app.command("profit-build")
def profit_build() -> None:
    """Profitability and co-location (v1.12): build costs/profitability.json and
    auctions/colocation.json, check them, and update the manifest and dictionary."""
    import json

    from mastr_radar import colocation, dictionary, profitability
    from mastr_radar.aggregate import export_date_of

    s = load_settings()
    ex = s.data_dir / "extract"
    files = []
    try:
        files += profitability.build(s.output_dir, s.data_dir)
        if (ex / "unit_details.parquet").exists():
            files += colocation.build(ex, s.output_dir, export_date_of(ex / "units.parquet"))
    except (profitability.ProfitabilityCheckError, colocation.ColocationCheckError) as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    mpath = s.output_dir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    names = {f["name"] for f in files}
    kept = [f for f in manifest["files"] if f["name"] not in names | {dictionary.FILE}]
    files += dictionary.build(s.output_dir, [f["name"] for f in kept + files])
    manifest["files"] = kept + files
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    typer.echo(f"Check passed: {', '.join(sorted(names))}")


@app.command("snapshots-index")
def snapshots_index(
    releases: Path = typer.Argument(
        ..., help="JSON from: gh release list --json tagName,name,publishedAt"
    ),
    repo: str = typer.Option(..., help="owner/repo"),
) -> None:
    """Snapshots (v1.10): write snapshots.json from the list of data-YYYY-MM-DD
    releases, check it, and update its entry and the data dictionary."""
    import json

    from mastr_radar import dictionary, snapshots

    s = load_settings()
    try:
        files = snapshots.build(s.output_dir, json.loads(releases.read_text()), repo)
    except snapshots.SnapshotCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    mpath = s.output_dir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    names = {f["name"] for f in files}
    kept = [f for f in manifest["files"] if f["name"] not in names | {dictionary.FILE}]
    files += dictionary.build(s.output_dir, [f["name"] for f in kept + files])
    manifest["files"] = kept + files
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    typer.echo(f"Check passed: {', '.join(sorted(names))}")


def _update_manifest(files: list[dict]) -> None:
    import json

    from mastr_radar import dictionary

    s = load_settings()
    mpath = s.output_dir / "manifest.json"
    manifest = json.loads(mpath.read_text())
    names = {f["name"] for f in files}
    kept = [f for f in manifest["files"] if f["name"] not in names | {dictionary.FILE}]
    files = files + dictionary.build(s.output_dir, [f["name"] for f in kept + files])
    manifest["files"] = kept + files
    mpath.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")


@app.command("infra-fetch")
def infra_fetch() -> None:
    """Infrastructure (v1.13): download the power grid (OSM via PyPSA-Eur), gas
    pipelines (SciGRID_gas) and hydrogen core network annexes (BNetzA) into
    data/infra/, and geocode places our register cannot match (Nominatim)."""
    from mastr_radar import infra

    s = load_settings()
    paths = infra.fetch(s.data_dir / "infra")
    n = infra.geocode_missing(s.data_dir / "infra", s.data_dir / "extract")
    typer.echo(f"Saved {len(paths)} files; geocoded {n} new places.")


@app.command("infra-build")
def infra_build() -> None:
    """Infrastructure (v1.13): build hubs/infrastructure.json from data/infra/,
    check it, and update the manifest and dictionary."""
    from mastr_radar import infra

    s = load_settings()
    try:
        files = infra.build(s.data_dir / "infra", s.data_dir / "extract", s.output_dir)
    except infra.InfraCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    _update_manifest(files)
    typer.echo(f"Check passed: {files[0]['name']}")


@app.command("hubs-build")
def hubs_build() -> None:
    """Hubs (v1.13): build hubs/hubs.json, hubs/siting.json and the refined
    auctions/colocation.json from data/extract, check them, update the manifest."""
    from mastr_radar import colocation, hubs, siting
    from mastr_radar.aggregate import export_date_of

    s = load_settings()
    ex = s.data_dir / "extract"
    as_of = export_date_of(ex / "units.parquet")
    try:
        files = colocation.build(ex, s.output_dir, as_of)
        files += hubs.build(ex, s.output_dir, as_of)
        files += siting.build(ex, s.output_dir, as_of)
    except (colocation.ColocationCheckError, hubs.HubsCheckError, siting.SitingCheckError) as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    _update_manifest(files)
    typer.echo(f"Check passed: {', '.join(f['name'] for f in files)}")


@app.command("notify")
def notify(
    previous: Path = typer.Option(None, help="kpis.json of the previous update, for the changes."),
    message: str = typer.Option(None, help="Send this text instead of the daily summary."),
    dry_run: bool = typer.Option(False, help="Print the message instead of sending it."),
) -> None:
    """Send the daily summary (or a given message) to Telegram, if configured."""
    import json

    from mastr_radar import notify as nt

    s = load_settings()
    prev = json.loads(previous.read_text()) if previous and previous.exists() else None
    text = message or nt.daily_text(s.output_dir, prev)
    typer.echo(text if dry_run else nt.send(text))


@app.command("hub-build")
def hub_build() -> None:
    """Hub H2: build day files in web/public/data/days/, then check them."""
    from datetime import date

    from mastr_radar import hub

    s = load_settings()
    result = hub.build_days(s.hub, s.data_dir / "hub" / "smard", s.output_dir, date.today())
    try:
        hub.check_days(s.output_dir, s.hub)
    except hub.HubCheckError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Check passed: {result['written']} days ({result['first']} – {result['last']}).")
    if result["skipped"]:
        typer.echo(f"WARNING: skipped incomplete days: {', '.join(result['skipped'][-5:])}")


@app.command()
def summary() -> None:
    """Print a Markdown run summary (headline numbers, cross-check) for GitHub."""
    from mastr_radar import report

    s = load_settings()
    typer.echo(report.markdown_summary(s.output_dir, s.data_dir / "reports" / "crosscheck.json"))


if __name__ == "__main__":
    app()


@app.command("fr-download")
def fr_download() -> None:
    """France (kick-off): download the national register snapshot (RTE / ODRÉ) into data/fr/."""
    from mastr_radar import fr_register

    s = load_settings()
    try:
        p = fr_register.download(s.data_dir / "fr" / "register.csv")
    except fr_register.FranceCheckError as exc:
        typer.echo(f"DOWNLOAD FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(f"Saved {p}")


@app.command("fr-report")
def fr_report() -> None:
    """France (kick-off): describe the downloaded register as JSON and Markdown."""
    from mastr_radar import fr_register

    s = load_settings()
    try:
        j, m = fr_register.write_report(s.data_dir / "fr" / "register.csv", s.data_dir / "reports")
    except (fr_register.FranceCheckError, FileNotFoundError) as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(m.read_text())


@app.command("fr-extract")
def fr_extract() -> None:
    """France station 2: register CSV → data/fr/units.parquet."""
    from mastr_radar import fr_pipeline

    s = load_settings()
    df = fr_pipeline.extract(
        s.data_dir / "fr" / "register.csv", s.data_dir / "fr" / "units.parquet"
    )
    typer.echo(f"France units: {len(df):,} rows, {df['capacity_kw'].sum() / 1e6:.1f} GW")


@app.command("fr-market")
def fr_market() -> None:
    """France: monthly base and capture prices from Energy-Charts → data/fr/market.json."""
    from mastr_radar import fr_pipeline

    s = load_settings()
    p = fr_pipeline.fetch_market(s.data_dir / "fr" / "market.json")
    typer.echo(f"Saved {p}")


@app.command("fr-build")
def fr_build() -> None:
    """France station 3: units.parquet → web/public/data/fr/, then checked."""
    from mastr_radar import fr_economics, fr_pipeline, fr_register, fr_tenders

    s = load_settings()
    cfg = fr_register.load_config()
    import json

    targets = json.loads(json.dumps(cfg.get("targets") or {}, default=str))
    try:
        m = fr_pipeline.build(
            s.data_dir / "fr" / "units.parquet",
            s.output_dir / "fr",
            market_path=s.data_dir / "fr" / "market.json",
            targets=targets,
            tenders=fr_pipeline.load_tenders(),
            tender_inputs=fr_tenders.load_inputs(),
            players_inputs=_fr_players_inputs(s.data_dir / "fr"),
            economics_cfg=fr_economics.load_config(),
            grid_dir=s.data_dir / "fr",
        )
    except fr_pipeline.FranceError as exc:
        typer.echo(f"CHECK FAILED: {exc}", err=True)
        raise typer.Exit(code=1) from exc
    typer.echo(
        f"France files as of {m['as_of']}: {m['units']:,} rows, {m['total_mw'] / 1000:.1f} GW"
    )


@app.command("fr-players-fetch")
def fr_players_fetch() -> None:
    """France: ICPE wind farm permits and project-company owners → data/fr/ (cached)."""
    from mastr_radar import fr_players

    s = load_settings()
    icpe = fr_players.fetch_icpe(s.data_dir / "fr" / "icpe_wind.json")
    fr_players.fetch_owners(icpe, s.data_dir / "fr" / "owners.json")
    typer.echo(f"Saved {icpe}")


@app.command("fr-probe")
def fr_probe() -> None:
    """France: list candidate grid datasets and check the company API (development)."""
    from mastr_radar import fr_players

    typer.echo(fr_players.probe())


def _fr_players_inputs(d: Path) -> dict:
    """Cached ICPE wind farms and owners (optional) plus the hand-checked deal list."""
    import json

    import yaml

    def load(p: Path):
        return json.loads(p.read_text()) if p.exists() else None

    deals = Path(__file__).resolve().parents[2] / "config" / "fr_transactions.yaml"
    return {
        "icpe": load(d / "icpe_wind.json"),
        "owners": load(d / "owners.json"),
        "deals": yaml.safe_load(deals.read_text()) if deals.exists() else None,
    }


@app.command("fr-grid-fetch")
def fr_grid_fetch() -> None:
    """France: RTE/ODRÉ grid constraints, curtailment and projects in development → data/fr/."""
    from mastr_radar import fr_grid

    s = load_settings()
    got = fr_grid.fetch(s.data_dir / "fr")
    typer.echo(f"Saved {', '.join(str(p) for p in got.values()) or 'nothing'}")
