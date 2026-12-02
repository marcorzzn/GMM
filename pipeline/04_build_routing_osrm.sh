#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# STEP 4: Build OSRM Multi-Level Dijkstra (MLD) Routing Graphs (Car + Foot)
# Runs strictly on the ISTAT-clipped Napoli + Caserta OSM PBF from Step 1.
# Dependencies: docker (ghcr.io/project-osrm/osrm-backend) OR native osrm-* binaries
# ==============================================================================

DATA_DIR="$(cd "${DATA_DIR:-./pipeline/data}" && pwd)"
PBF_FILE="$DATA_DIR/processed/campania_na_ce.osm.pbf"
OSRM_DIR="$DATA_DIR/osrm"
mkdir -p "$OSRM_DIR/car" "$OSRM_DIR/foot"

if [ ! -f "$PBF_FILE" ]; then
  echo "ERROR: Missing $PBF_FILE. Run pipeline/01_download_osm_istat.sh first." >&2
  exit 1
fi

for PROFILE in car foot; do
  echo "[OSRM] Building $PROFILE routing graph for Napoli + Caserta..."
  cp "$PBF_FILE" "$OSRM_DIR/$PROFILE/campania_na_ce.osm.pbf"
  docker run --rm -t -v "$OSRM_DIR/$PROFILE:/data" ghcr.io/project-osrm/osrm-backend \
    osrm-extract -p "/opt/${PROFILE}.lua" /data/campania_na_ce.osm.pbf
  docker run --rm -t -v "$OSRM_DIR/$PROFILE:/data" ghcr.io/project-osrm/osrm-backend \
    osrm-partition /data/campania_na_ce.osrm
  docker run --rm -t -v "$OSRM_DIR/$PROFILE:/data" ghcr.io/project-osrm/osrm-backend \
    osrm-customize /data/campania_na_ce.osrm
done

echo "DONE: OSRM car & foot graphs ready under $OSRM_DIR."
echo "Start car server with: docker run -p 5000:5000 -v $OSRM_DIR/car:/data ghcr.io/project-osrm/osrm-backend osrm-routed --algorithm mld /data/campania_na_ce.osrm"
