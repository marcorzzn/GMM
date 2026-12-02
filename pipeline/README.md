# GMM — Campania 1:1 Open-Data Geospatial Pipeline

Pipeline riproducibile per generare tile 3D (OGC 3D Tiles 1.1 / glTF Draco+KTX2), vettori PMTiles e grafi di routing OSRM per l'intero territorio di:
- **Città Metropolitana di Napoli** (ISTAT `COD_PROV = 063`, 92 comuni incluse Capri, Ischia, Procida, Area Vesuviana, Campi Flegrei, Penisola Sorrentina)
- **Provincia di Caserta** (ISTAT `COD_PROV = 061`, 104 comuni inclusi Reggia e Parco Reale, Acquedotto Carolino, Casertavecchia, Litorale Domizio)

## Licenze (100% Open / CC0)
- **OpenStreetMap** (`download.geofabrik.de`): ODbL 1.0
- **Overture Maps Foundation**: ODbL 1.0 / CDLA-Permissive-2.0
- **ISTAT Confini Amministrativi**: CC BY 4.0
- **Copernicus DEM GLO-30** (ESA/EU via AWS Open Data `s3://copernicus-dem-30m`): Copernicus Open License

## Prerequisiti
```bash
sudo apt-get update && sudo apt-get install -y osmium-tool gdal-bin curl unzip jq
pip install -r pipeline/requirements.txt
npm install -g @gltf-transform/cli
# Opzionale per PMTiles / OSRM:
# - tippecanoe (https://github.com/felt/tippecanoe)
# - docker (ghcr.io/project-osrm/osrm-backend)
```

## Esecuzione Completa (M0 -> M5)
```bash
# Step 1: Confini ISTAT 063+061 e ritaglio esatto OSM Sud Italia
bash pipeline/01_download_osm_istat.sh

# Step 2: Edifici/Altezze Overture Maps + Quota terreno Copernicus DEM GLO-30
python3 pipeline/02_fetch_overture_copernicus.py

# Step 3: Generazione OGC 3D Tiles 1.1 (LOD 0..3), PMTiles e compressione Draco/KTX2
python3 pipeline/03_build_3dtiles_lod.py

# Step 4: Grafi di routing stradale e pedonale OSRM (MLD)
bash pipeline/04_build_routing_osrm.sh

# Step 5: QA automatica (92 NA + 104 CE comuni, copertura campioni, altezze anomale)
python3 pipeline/05_validate_qa.py
```

## Pubblicazione CDN (S3 / Cloudflare R2)
Caricare `pipeline/dist/3dtiles/` e `pipeline/dist/pmtiles/` nel bucket configurato e impostare `VITE_TILES_CDN_URL` su Vercel (vedere `.env.example`).
