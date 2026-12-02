import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CAMPANIA_SEARCH_CANDIDATES,
  CAMPANIA_OSM_ZONES,
  OSM_ZONE_LIST,
  bboxAroundPoint,
  buildOverpassQuery,
  createCustomZoneMeta,
  fetchOsmZoneTile,
  filterLocalCampaniaLocations,
  findNearestStreetName,
  generateCuratedOsmTile,
  getOsmTileUrl,
  latLonToTile,
  parseOverpassJson,
  projectLatLonToLocal,
  tileToBbox,
  type OverpassResponse,
} from './osmService';

test('OSM slippy map tile projection covers full Napoli, Caserta, provinces, and Campania islands catalog', () => {
  const napoliTile = latLonToTile(40.8359, 14.2488, 15);
  assert.equal(napoliTile.z, 15);
  assert.ok(napoliTile.x > 17000 && napoliTile.x < 18000);
  assert.ok(napoliTile.y > 12000 && napoliTile.y < 12600);

  const bbox = tileToBbox(napoliTile.z, napoliTile.x, napoliTile.y);
  assert.ok(bbox.south <= 40.8359 && 40.8359 <= bbox.north);
  assert.ok(bbox.west <= 14.2488 && 14.2488 <= bbox.east);

  assert.equal(
    getOsmTileUrl(napoliTile),
    `https://tile.openstreetmap.org/15/${napoliTile.x}/${napoliTile.y}.png`,
  );

  // Full 47-city Campania preset catalog + 68 extra comuni = 115 local searchable municipalities/areas
  assert.equal(OSM_ZONE_LIST.length, 47);
  assert.ok(ALL_CAMPANIA_SEARCH_CANDIDATES.length >= 105);
  assert.equal(CAMPANIA_OSM_ZONES.capri.isIsland, true);
  assert.equal(CAMPANIA_OSM_ZONES.anacapri.isIsland, true);
  assert.equal(CAMPANIA_OSM_ZONES.ischia.isIsland, true);
  assert.equal(CAMPANIA_OSM_ZONES.procida.isIsland, true);
  assert.equal(CAMPANIA_OSM_ZONES.caserta_reggia.coastMode, 'inland');
  assert.equal(CAMPANIA_OSM_ZONES.provincia_caserta.province, 'Caserta');
  assert.equal(CAMPANIA_OSM_ZONES.sorrento.province, 'Napoli');
  assert.equal(CAMPANIA_OSM_ZONES.aversa.province, 'Caserta');
  assert.ok(CAMPANIA_OSM_ZONES.duomo_napoli);
  assert.ok(CAMPANIA_OSM_ZONES.capodimonte);
  assert.ok(CAMPANIA_OSM_ZONES.campi_flegrei);
  assert.ok(CAMPANIA_OSM_ZONES.acquedotto_carolino);
  assert.ok(CAMPANIA_OSM_ZONES.litorale_domizio);
});

test('Local tangent-plane projection maps East to +X and North to -Z in meters', () => {
  const originLat = 40.8359;
  const originLon = 14.2488;
  const atOrigin = projectLatLonToLocal(originLat, originLon, originLat, originLon);
  assert.equal(Math.round(atOrigin.x), 0);
  assert.equal(Math.round(atOrigin.z), 0);

  const northPt = projectLatLonToLocal(originLat + 0.001, originLon, originLat, originLon);
  assert.ok(northPt.z < -100 && northPt.z > -120);

  const eastPt = projectLatLonToLocal(originLat, originLon + 0.001, originLat, originLon);
  assert.ok(eastPt.x > 75 && eastPt.x < 95);
});

test('Overpass JSON parser extracts 1:1 polygon building footprints, piazze, roads, parks, and POIs', () => {
  const zone = CAMPANIA_OSM_ZONES.caserta_reggia;
  const lat = zone.centerLat;
  const lon = zone.centerLon;

  const mockOverpass: OverpassResponse = {
    elements: [
      { type: 'node', id: 1, lat: lat, lon: lon },
      { type: 'node', id: 2, lat: lat + 0.0008, lon: lon },
      { type: 'node', id: 3, lat: lat + 0.0002, lon: lon + 0.0002 },
      { type: 'node', id: 4, lat: lat + 0.0002, lon: lon + 0.00045 },
      { type: 'node', id: 5, lat: lat + 0.00045, lon: lon + 0.00045 },
      { type: 'node', id: 6, lat: lat + 0.00045, lon: lon + 0.0002 },
      { type: 'node', id: 7, lat: lat - 0.0002, lon: lon + 0.0002, tags: { amenity: 'cafe', name: 'Caffè Vanvitelli' } },
      { type: 'node', id: 8, lat: lat - 0.0003, lon: lon - 0.0003, tags: { amenity: 'police', name: 'Questura di Caserta' } },
      { type: 'node', id: 9, lat: lat - 0.0001, lon: lon - 0.0001 },
      { type: 'node', id: 10, lat: lat - 0.0001, lon: lon + 0.0001 },
      { type: 'node', id: 11, lat: lat + 0.0001, lon: lon + 0.0001 },
      { type: 'node', id: 12, lat: lat + 0.0001, lon: lon - 0.0001 },
      { type: 'way', id: 100, nodes: [1, 2], tags: { highway: 'primary', name: 'Viale Carlo III' } },
      {
        type: 'way',
        id: 200,
        nodes: [3, 4, 5, 6, 3],
        tags: { building: 'palace', 'building:levels': '6', name: 'Reggia di Caserta' },
      },
      {
        type: 'way',
        id: 300,
        nodes: [3, 4, 5, 6, 3],
        tags: { leisure: 'park', name: 'Parco Reale' },
      },
      {
        type: 'way',
        id: 400,
        nodes: [9, 10, 11, 12, 9],
        tags: { place: 'square', name: 'Piazza Carlo di Borbone' },
      },
    ],
  };

  const parsed = parseOverpassJson(mockOverpass, zone, 'osm-live');
  assert.equal(parsed.source, 'osm-live');
  assert.equal(parsed.roads.length, 1);
  assert.equal(parsed.roads[0].name, 'Viale Carlo III');
  assert.equal(parsed.roads[0].width, 10.5);
  assert.equal(parsed.buildings.length, 1);
  assert.equal(parsed.buildings[0].style, 'palace');
  assert.ok(parsed.buildings[0].h >= 20);
  assert.ok(parsed.buildings[0].footprint.length >= 4, 'Building polygon footprint must be preserved');
  assert.equal(parsed.plazas.length, 1);
  assert.equal(parsed.plazas[0].name, 'Piazza Carlo di Borbone');
  assert.equal(parsed.parks.length, 1);
  assert.equal(parsed.pois.length, 2);
  assert.equal(parsed.pois[0].kind, 'bar');
  assert.equal(parsed.pois[1].kind, 'police');

  // Verify live street-name tracking resolves Piazza & Viale accurately
  assert.equal(
    findNearestStreetName(0, 0, parsed.roads, parsed.plazas, 'Fallback'),
    'Piazza Carlo di Borbone',
  );
  assert.equal(
    findNearestStreetName(2, -65, parsed.roads, parsed.plazas, 'Fallback'),
    'Viale Carlo III',
  );

  const q = buildOverpassQuery(bboxAroundPoint(lat, lon, 250));
  assert.ok(q.includes('way["building"]'));
  assert.ok(q.includes('way["highway"'));
  assert.ok(q.includes('way["place"="square"]'));
});

test('Campania local search finds Napoli & Caserta comuni and creates valid custom zones', () => {
  const sorrento = filterLocalCampaniaLocations('Sorrento');
  assert.ok(sorrento.some((c) => c.name.includes('Sorrento') && c.province === 'Napoli'));

  const aversa = filterLocalCampaniaLocations('Aversa');
  assert.ok(aversa.some((c) => c.name.includes('Aversa') && c.province === 'Caserta'));

  const casavatore = filterLocalCampaniaLocations('Casavatore');
  assert.ok(casavatore.length >= 1);
  const customZone = createCustomZoneMeta(casavatore[0]);
  assert.equal(customZone.province, 'Napoli');
  assert.ok(customZone.osmTileUrl.startsWith('https://tile.openstreetmap.org/15/'));
});

test('Curated 1:1 OSM tiles and live fetcher fallback cleanly for every Campania territory', async () => {
  for (const zone of OSM_ZONE_LIST) {
    const tile = generateCuratedOsmTile(zone);
    assert.ok(tile.roads.length >= 8, `Expected roads for ${zone.id}`);
    assert.ok(tile.buildings.length >= 16, `Expected buildings for ${zone.id}`);
    assert.ok(
      tile.buildings.every((b) => b.footprint.length >= 3),
      `Expected valid 1:1 polygon footprints for ${zone.id}`,
    );
    assert.ok(tile.pois.length >= 5, `Expected POIs for ${zone.id}`);
    if (zone.isIsland) {
      assert.ok((tile.islandRadius ?? 0) > 120);
    }
  }

  // Flagship Napoli Centro has Piazza del Plebiscito & 4 hero landmarks
  const napoli = generateCuratedOsmTile(CAMPANIA_OSM_ZONES.napoli_centro);
  assert.ok(napoli.landmarks.length >= 4);
  assert.ok(napoli.plazas.some((p) => p.name?.includes('Plebiscito')));

  // Test fetchOsmZoneTile graceful fallback when network fails
  const failingFetch = (async () => {
    throw new Error('Offline test');
  }) as unknown as typeof fetch;

  const capriTile = await fetchOsmZoneTile('capri', { forceLive: true, fetcher: failingFetch });
  assert.equal(capriTile.zone.id, 'capri');
  assert.equal(capriTile.source, 'osm-fallback');
  assert.ok(capriTile.buildings.length >= 16);
  assert.ok(capriTile.landmarks.some((l) => l.kind === 'capri_faraglioni'));
});
