#!/usr/bin/env bash
# Freeze a report edition: copy the data files all reports read (wind, solar,
# grid and data centres, transactions) into
# web/public/reports/<edition>/data and record the as-of date. A frozen
# edition no longer changes when the daily data updates.
# Usage: scripts/freeze_report_edition.sh 2026-q4 "Q4 2026"
set -euo pipefail
id="${1:?edition id, e.g. 2026-q4}"
label="${2:?label, e.g. Q4 2026}"
src="web/public/data"
dst="web/public/reports/$id/data"
files=(
  auctions/onshore.json auctions/awards.json auctions/market_risk.json auctions/colocation.json
  auctions/runup.json auctions/strategy.json costs/profitability.json outlook/outlook.json
  boundaries/states.geojson monitor/stats.json
  auctions/solar.json auctions/solar_awards.json
  grid/grid.json grid/redispatch.json grid/flows.json
  datacentres/sites.json datacentres/economics.json datacentres/siting.json
)
# France (optional until the first French run): copied when present.
for f in fr/overview.json fr/sites.json fr/departments.geojson fr/manifest.json fr/tenders.json; do
  [ -f "$src/$f" ] && files+=("$f")
done
for f in "${files[@]}"; do
  [ -f "$src/$f" ] || { echo "missing $src/$f" >&2; exit 1; }
  mkdir -p "$dst/$(dirname "$f")"
  cp "$src/$f" "$dst/$f"
done
as_of=$(python3 -c "import json;print(json.load(open('$src/manifest.json'))['as_of'])")
printf '{"id":"%s","label":"%s","as_of":"%s","frozen_on":"%s","files":%d}\n' "$id" "$label" "$as_of" "$(date -u +%F)" "${#files[@]}" > "web/public/reports/$id/edition.json"
du -sh "web/public/reports/$id"
echo "Frozen $label with data as of $as_of"
