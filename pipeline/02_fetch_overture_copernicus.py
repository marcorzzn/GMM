#!/usr/bin/env python3
"""
STEP 2: Integrate Overture Maps (Buildings & Places) + Copernicus DEM GLO-30
----------------------------------------------------------------------------
1. Queries Overture Maps public GeoParquet release on AWS Open Data using DuckDB
   strictly within the Napoli + Caserta bounding box (13.70..14.68 E, 40.50..41.52 N)
   to enrich building footprints/heights and POIs where OSM has gaps.
2. Downloads Copernicus DEM GLO-30 (30m resolution, ESA/EU Open License) GeoTIFF tiles
   covering Napoli, Caserta, Vesuvio, Campi Flegrei, Capri, Ischia, and Procida,
   and merges them into a single EPSG:4326 Cloud-Optimized GeoTIFF (COG).

Dependencies: duckdb>=1.1, gdal (gdalbuildvrt, gdalwarp, gdal_translate), requests
"""

from __future__ import annotations
import os
import subprocess
from pathlib import Path
import urllib.request

DATA_DIR = Path(os.environ.get("DATA_DIR", "./pipeline/data"))
OUT_DIR = DATA_DIR / "processed"
DEM_DIR = DATA_DIR / "dem"
OUT_DIR.mkdir(parents=True, exist_ok=True)
DEM_DIR.mkdir(parents=True, exist_ok=True)

# Exact bounding box encompassing all 92 NA comuni (incl. Capri/Ischia/Procida) + 104 CE comuni
BBOX = {
    "xmin": 13.70,
    "xmax": 14.68,
    "ymin": 40.50,
    "ymax": 41.52,
}

# Latest public Overture Maps release path (update release tag as needed; no API key required)
OVERTURE_RELEASE = os.environ.get("OVERTURE_RELEASE", "2024-11-13.0")


def fetch_overture_layers() -> None:
    import duckdb  # type: ignore

    con = duckdb.connect()
    con.execute("INSTALL spatial; LOAD spatial;")
    con.execute("INSTALL httpfs; LOAD httpfs;")
    con.execute("SET s3_region='us-west-2';")

    buildings_s3 = f"s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=buildings/type=building/*"
    places_s3 = f"s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}/theme=places/type=place/*"

    print(f"[Overture] Extracting Buildings ({OVERTURE_RELEASE}) for NA + CE bbox...")
    con.execute(
        f"""
        COPY (
            SELECT
                id,
                COALESCE(height, num_floors * 3.3, 10.5) AS height_m,
                num_floors,
                class,
                sources[1].dataset AS primary_source,
                ST_AsGeoJSON(geometry) AS geom_geojson
            FROM read_parquet('{buildings_s3}', filename=true, hive_partitioning=1)
            WHERE bbox.xmin <= {BBOX['xmax']} AND bbox.xmax >= {BBOX['xmin']}
              AND bbox.ymin <= {BBOX['ymax']} AND bbox.ymax >= {BBOX['ymin']}
        ) TO '{OUT_DIR / 'overture_buildings_na_ce.parquet'}' (FORMAT PARQUET);
        """
    )

    print(f"[Overture] Extracting Places/POIs ({OVERTURE_RELEASE}) for NA + CE bbox...")
    con.execute(
        f"""
        COPY (
            SELECT
                id,
                names.primary AS name,
                categories.primary AS category,
                confidence,
                ST_X(geometry) AS lon,
                ST_Y(geometry) AS lat
            FROM read_parquet('{places_s3}', filename=true, hive_partitioning=1)
            WHERE bbox.xmin <= {BBOX['xmax']} AND bbox.xmax >= {BBOX['xmin']}
              AND bbox.ymin <= {BBOX['ymax']} AND bbox.ymax >= {BBOX['ymin']}
              AND confidence >= 0.55
        ) TO '{OUT_DIR / 'overture_places_na_ce.parquet'}' (FORMAT PARQUET);
        """
    )
    con.close()
    print("[Overture] Extraction completed.")


def fetch_copernicus_dem_glo30() -> None:
    """
    Copernicus DEM GLO-30 public AWS Open Data tiles (1x1 deg) covering NA + CE:
    N40_E013 (Ischia/Procida/Litorale Domizio), N40_E014 (Napoli/Vesuvio/Capri/Sorrento/Aversa),
    N41_E013 (Mondragone/Sessa Aurunca), N41_E014 (Caserta/Capua/Matese).
    """
    tile_ids = [
        ("N40", "E013"),
        ("N40", "E014"),
        ("N41", "E013"),
        ("N41", "E014"),
    ]
    downloaded: list[str] = []
    base = "https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com"

    for lat_tag, lon_tag in tile_ids:
        stem = f"Copernicus_DSM_COG_10_{lat_tag}_00_{lon_tag}_00_DEM"
        url = f"{base}/{stem}/{stem}.tif"
        dst = DEM_DIR / f"{stem}.tif"
        if not dst.exists():
            print(f"[Copernicus DEM] Downloading {url}...")
            urllib.request.urlretrieve(url, dst)
        downloaded.append(str(dst))

    vrt_path = DEM_DIR / "campania_dem.vrt"
    cog_path = OUT_DIR / "campania_na_ce_dem_30m.cog.tif"

    subprocess.run(["gdalbuildvrt", str(vrt_path), *downloaded], check=True)
    subprocess.run(
        [
            "gdalwarp",
            "-te",
            str(BBOX["xmin"]),
            str(BBOX["ymin"]),
            str(BBOX["xmax"]),
            str(BBOX["ymax"]),
            "-t_srs",
            "EPSG:4326",
            "-r",
            "bilinear",
            "-of",
            "COG",
            "-co",
            "COMPRESS=DEFLATE",
            "-co",
            "OVERVIEWS=IGNORE_EXISTING",
            str(vrt_path),
            str(cog_path),
        ],
        check=True,
    )
    print(f"[Copernicus DEM] Seamless COG ready: {cog_path}")


if __name__ == "__main__":
    fetch_overture_layers()
    fetch_copernicus_dem_glo30()
