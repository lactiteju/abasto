#!/usr/bin/env bash
# Builds the OSRM (car profile, MLD) data for Estado de México + Guerrero.
# Needs only docker + curl. Idempotent: finished steps are skipped; set FORCE=1
# to rebuild everything. Output goes to abasto-web/osrm-data (git-ignored).
# Extraction of the merged map needs a few GB of RAM (~7 GB free is enough).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${OSRM_DATA_DIR:-$ROOT/osrm-data}"
BASE_URL="${OSRM_PBF_BASE_URL:-https://download.openstreetmap.fr/extracts/north-america/mexico}"
REGIONS=(state_of_mexico guerrero)
OSRM_IMAGE="${OSRM_IMAGE:-ghcr.io/project-osrm/osrm-backend:latest}"
OSMIUM_IMAGE="${OSMIUM_IMAGE:-iboates/osmium:latest}"
MAP=mexico-center
FORCE="${FORCE:-0}"

mkdir -p "$DATA_DIR"
DATA_DIR="$(cd "$DATA_DIR" && pwd)"

step() { printf '\n==> %s\n' "$*"; }
run() { docker run --rm --user "$(id -u):$(id -g)" -v "$DATA_DIR:/data" "$@"; }

[[ "$FORCE" == 1 ]] && rm -f "$DATA_DIR/$MAP.osrm"* "$DATA_DIR/$MAP.osm.pbf"

if [[ -f "$DATA_DIR/$MAP.osrm.mldgr" && -f "$DATA_DIR/$MAP.osrm.cell_metrics" ]]; then
  echo "OSRM data already prepared in $DATA_DIR (FORCE=1 to rebuild)."
  exit 0
fi

step "Downloading extracts"
for region in "${REGIONS[@]}"; do
  if [[ -s "$DATA_DIR/$region.osm.pbf" && "$FORCE" != 1 ]]; then
    echo "$region.osm.pbf present, skipping"
  else
    curl -fL --retry 3 -o "$DATA_DIR/$region.osm.pbf.part" "$BASE_URL/$region.osm.pbf"
    mv "$DATA_DIR/$region.osm.pbf.part" "$DATA_DIR/$region.osm.pbf"
  fi
done

step "Merging extracts"
if [[ ! -s "$DATA_DIR/$MAP.osm.pbf" ]]; then
  inputs=()
  for region in "${REGIONS[@]}"; do inputs+=("/data/$region.osm.pbf"); done
  run "$OSMIUM_IMAGE" merge "${inputs[@]}" -o "/data/$MAP.osm.pbf.part" -f pbf
  mv "$DATA_DIR/$MAP.osm.pbf.part" "$DATA_DIR/$MAP.osm.pbf"
fi

step "osrm-extract"
[[ -f "$DATA_DIR/$MAP.osrm.ebg" ]] || run "$OSRM_IMAGE" osrm-extract -p /opt/car.lua "/data/$MAP.osm.pbf"
step "osrm-partition"
[[ -f "$DATA_DIR/$MAP.osrm.partition" ]] || run "$OSRM_IMAGE" osrm-partition "/data/$MAP.osrm"
step "osrm-customize"
run "$OSRM_IMAGE" osrm-customize "/data/$MAP.osrm"

echo
echo "Done. Start the router with: docker compose --profile routing up -d osrm"
