#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# STEP 1: Download Geofabrik Southern Italy OSM PBF + Official ISTAT Boundaries
# Filter strictly to Città Metropolitana di Napoli (COD_PROV=63, 92 comuni)
# and Provincia di Caserta (COD_PROV=61, 104 comuni) — 196 comuni total.
# Dependencies: curl, unzip, ogr2ogr (GDAL >=3.6), osmium-tool (>=1.14)
# ==============================================================================

DATA_DIR="${DATA_DIR:-./pipeline/data}"
RAW_DIR="$DATA_DIR/raw"
OUT_DIR="$DATA_DIR/processed"
mkdir -p "$RAW_DIR" "$OUT_DIR"

OSM_PBF_URL="https://download.geofabrik.de/europe/italy/sud-latest.osm.pbf"
# Official ISTAT Generalized Administrative Boundaries (WGS84 / UTM32N, CC BY 4.0)
ISTAT_ZIP_URL="https://www.istat.it/storage/cartografia/confini_amministrativi/non_generalizzati/2024/Limiti01012024.zip"

echo "[1/5] Downloading Geofabrik Sud Italia OSM PBF (ODbL)..."
if [ ! -f "$RAW_DIR/sud-latest.osm.pbf" ]; then
  curl -fL --retry 3 "$OSM_PBF_URL" -o "$RAW_DIR/sud-latest.osm.pbf"
fi

echo "[2/5] Downloading Official ISTAT 2024 Administrative Boundaries (CC BY 4.0)..."
if [ ! -f "$RAW_DIR/Limiti01012024.zip" ]; then
  curl -fL --retry 3 "$ISTAT_ZIP_URL" -o "$RAW_DIR/Limiti01012024.zip"
  unzip -o "$RAW_DIR/Limiti01012024.zip" -d "$RAW_DIR/istat"
fi

COMUNI_SHP=$(find "$RAW_DIR/istat" -name "Com01012024*.shp" | head -n 1)
if [ -z "$COMUNI_SHP" ]; then
  echo "ERROR: ISTAT Comuni shapefile not found under $RAW_DIR/istat" >&2
  exit 1
fi

echo "[3/5] Extracting exact ISTAT polygons for Napoli (COD_PROV=63) + Caserta (COD_PROV=61)..."
ogr2ogr -f GeoJSON -t_srs EPSG:4326 \
  -where "COD_PROV IN (61, 63)" \
  "$OUT_DIR/istat_na_ce_comuni.geojson" "$COMUNI_SHP"

# Dissolved outer boundary polygon (including Capri, Ischia, Procida, Nisida) for osmium clip
ogr2ogr -f GeoJSON -t_srs EPSG:4326 \
  -dialect SQLite \
  -sql "SELECT ST_Union(geometry) AS geom FROM istat_na_ce_comuni" \
  "$OUT_DIR/istat_na_ce_boundary.geojson" "$OUT_DIR/istat_na_ce_comuni.geojson"

echo "[4/5] Clipping OSM PBF to exact ISTAT NA + CE boundary via osmium..."
osmium extract -p "$OUT_DIR/istat_na_ce_boundary.geojson" \
  --strategy=complete_ways \
  "$RAW_DIR/sud-latest.osm.pbf" \
  -o "$OUT_DIR/campania_na_ce.osm.pbf" --overwrite

echo "[5/5] Exporting thematic OSM GeoJSON layers (roads, buildings, landuse, water, railways, POIs)..."
osmium tags-filter "$OUT_DIR/campania_na_ce.osm.pbf" \
  w/building w/building:part \
  -o "$OUT_DIR/osm_buildings.osm.pbf" --overwrite

osmium tags-filter "$OUT_DIR/campania_na_ce.osm.pbf" \
  w/highway w/railway w/bridge w/tunnel w/footway \
  -o "$OUT_DIR/osm_transport.osm.pbf" --overwrite

osmium tags-filter "$OUT_DIR/campania_na_ce.osm.pbf" \
  n/amenity n/shop n/tourism n/historic w/place=square w/leisure=park w/natural=water w/natural=coastline \
  -o "$OUT_DIR/osm_context.osm.pbf" --overwrite

osmium export "$OUT_DIR/osm_buildings.osm.pbf" -o "$OUT_DIR/osm_buildings.geojsonseq" --overwrite
osmium export "$OUT_DIR/osm_transport.osm.pbf" -o "$OUT_DIR/osm_transport.geojsonseq" --overwrite
osmium export "$OUT_DIR/osm_context.osm.pbf"   -o "$OUT_DIR/osm_context.geojsonseq"   --overwrite

echo "DONE: ISTAT NA+CE (196 comuni) + OSM PBF layers ready under $OUT_DIR."
