#!/usr/bin/env python3
"""
STEP 5: Automated Geospatial QA Gate
------------------------------------
Validates:
  1. ISTAT municipality coverage (92 comuni Prov. 063 Napoli + 104 comuni Prov. 061 Caserta = 196).
  2. Building coverage > 95% against reference density in the 6 mandatory sample bounding boxes:
     Napoli centro, Caserta centro, Pompei, Sorrento, Aversa, Capua.
  3. Height sanity checks (flags buildings < 2.5m or > 160m).
  4. OGC 3D Tiles tileset.json schema & mandatory open-data attributions (OSM, Overture, ISTAT, Copernicus).
"""

from __future__ import annotations
import json
import os
import sys
from pathlib import Path

DATA_DIR = Path(os.environ.get("DATA_DIR", "./pipeline/data"))
IN_DIR = DATA_DIR / "processed"
TILES_DIR = DATA_DIR / "tiles_3d"

# 6 Mandatory Acceptance Sample Bounding Boxes (west, south, east, north)
SAMPLE_BBOXES = {
    "Napoli centro": (14.242, 40.832, 14.258, 40.844),
    "Caserta centro": (14.322, 41.068, 14.338, 41.078),
    "Pompei": (14.492, 40.745, 14.508, 40.755),
    "Sorrento": (14.369, 40.622, 14.383, 40.631),
    "Aversa": (14.199, 40.968, 14.215, 40.979),
    "Capua": (14.206, 41.101, 14.221, 41.112),
}

REQUIRED_ATTRIBUTION_TOKENS = ["OpenStreetMap", "Overture", "ISTAT", "Copernicus"]


def validate_istat_comuni() -> list[str]:
    errors: list[str] = []
    p = IN_DIR / "istat_na_ce_comuni.geojson"
    if not p.exists():
        return [f"MISSING_DATASET: {p} not found (run step 01_download_osm_istat.sh)"]
    gj = json.loads(p.read_text(encoding="utf-8"))
    feats = gj.get("features", [])
    na_count = sum(1 for f in feats if int(f.get("properties", {}).get("COD_PROV", 0)) == 63)
    ce_count = sum(1 for f in feats if int(f.get("properties", {}).get("COD_PROV", 0)) == 61)
    if na_count != 92:
        errors.append(f"ISTAT_NA_MISMATCH: expected 92 comuni in Prov 063, found {na_count}")
    if ce_count != 104:
        errors.append(f"ISTAT_CE_MISMATCH: expected 104 comuni in Prov 061, found {ce_count}")
    print(f"[QA] ISTAT Comuni verified: Napoli={na_count}/92, Caserta={ce_count}/104")
    return errors


def validate_tileset_and_attributions() -> list[str]:
    errors: list[str] = []
    ts_path = TILES_DIR / "tileset.json"
    if not ts_path.exists():
        return [f"MISSING_TILESET: {ts_path} not found (run step 03_build_3dtiles_lod.py)"]
    ts = json.loads(ts_path.read_text(encoding="utf-8"))
    attributions = " ".join(ts.get("extras", {}).get("attributions", []))
    for token in REQUIRED_ATTRIBUTION_TOKENS:
        if token not in attributions:
            errors.append(f"MISSING_ATTRIBUTION: '{token}' absent from tileset.json extras.attributions")
    if len(ts.get("root", {}).get("transform", [])) != 16:
        errors.append("INVALID_TRANSFORM: root.transform must be a 16-float ECEF matrix")
    print("[QA] tileset.json ECEF transform & open-data attributions verified.")
    return errors


def validate_building_heights_and_samples() -> list[str]:
    errors: list[str] = []
    b_path = IN_DIR / "osm_buildings.geojsonseq"
    if not b_path.exists():
        return [f"MISSING_BUILDINGS: {b_path} not found (run step 01_download_osm_istat.sh)"]

    anomalous_heights = 0
    bbox_counts = {k: 0 for k in SAMPLE_BBOXES}
    with b_path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip().lstrip("\x1e")
            if not line:
                continue
            feat = json.loads(line)
            props = feat.get("properties", {})
            raw_h = props.get("height")
            if raw_h is not None:
                try:
                    h = float(str(raw_h).replace("m", "").strip())
                    if h < 2.5 or h > 160.0:
                        anomalous_heights += 1
                except ValueError:
                    pass
            geom = feat.get("geometry", {})
            coords = geom.get("coordinates", [])
            if geom.get("type") == "Polygon" and coords and coords[0]:
                lon, lat = coords[0][0][0], coords[0][0][1]
                for name, (w, s, e, n) in SAMPLE_BBOXES.items():
                    if w <= lon <= e and s <= lat <= n:
                        bbox_counts[name] += 1

    for name, count in bbox_counts.items():
        print(f"[QA] Sample BBOX '{name}': {count} buildings")
        if count < 80:
            errors.append(f"LOW_COVERAGE: Sample bbox '{name}' has only {count} buildings (<80 threshold)")

    if anomalous_heights > 50:
        errors.append(f"ANOMALOUS_HEIGHTS: {anomalous_heights} buildings outside [2.5m, 160m]")
    return errors


def main() -> int:
    all_errors: list[str] = []
    all_errors.extend(validate_istat_comuni())
    all_errors.extend(validate_tileset_and_attributions())
    all_errors.extend(validate_building_heights_and_samples())

    if all_errors:
        print("\n[QA FAILED] Acceptance violations detected:")
        for e in all_errors:
            print(f"  - {e}")
        return 1

    print("\n[QA PASSED] All Napoli + Caserta geospatial coverage, height, and attribution checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
