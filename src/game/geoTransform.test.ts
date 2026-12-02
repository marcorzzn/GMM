import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPANIA_ISTAT_SUMMARY,
  CAMPANIA_LANDMARK_TOUR,
  OPEN_DATA_ATTRIBUTIONS,
  computeOsmGpsRoute,
  ecefToWgs84,
  enuToWgs84,
  haversineMeters,
  wgs84ToEcef,
  wgs84ToEnu,
} from './geoTransform';
import { CAMPANIA_OSM_ZONES, generateCuratedOsmTile } from './osmService';

test('WGS84 <-> ECEF <-> ENU geodetic transform round-trips within 1 cm across Napoli and Caserta', () => {
  // Anchor: Piazza del Plebiscito, Napoli -> Target: Reggia di Caserta
  const originLat = 40.8359;
  const originLon = 14.2488;
  const targetLat = 41.0732;
  const targetLon = 14.3271;
  const targetAlt = 68.5;

  const ecef = wgs84ToEcef(targetLat, targetLon, targetAlt);
  const roundWgs = ecefToWgs84(ecef);
  assert.ok(Math.abs(roundWgs.lat - targetLat) < 1e-8);
  assert.ok(Math.abs(roundWgs.lon - targetLon) < 1e-8);
  assert.ok(Math.abs(roundWgs.alt - targetAlt) < 0.005);

  const enu = wgs84ToEnu(targetLat, targetLon, targetAlt, originLat, originLon, 12.0);
  // Caserta is ~26.3 km North and ~6.6 km East of Piazza del Plebiscito
  assert.ok(enu.north > 25000 && enu.north < 27500);
  assert.ok(enu.east > 5500 && enu.east < 7800);

  const back = enuToWgs84(enu, originLat, originLon, 12.0);
  const errMeters = haversineMeters(targetLat, targetLon, back.lat, back.lon);
  assert.ok(errMeters < 0.01, `Expected <1cm round-trip error, got ${errMeters}m`);
});

test('A* OSM GPS router produces valid connected road routes in Napoli, Caserta, and Capri', () => {
  for (const zoneId of ['napoli_centro', 'caserta_reggia', 'capri'] as const) {
    const tile = generateCuratedOsmTile(CAMPANIA_OSM_ZONES[zoneId]);
    const target = tile.landmarks[0];
    assert.ok(target, `Expected primary landmark in ${zoneId}`);

    const route = computeOsmGpsRoute(0, 20, target.x, target.z, target.name, tile.roads);
    assert.equal(route.targetName, target.name);
    assert.ok(route.points.length >= 3, `Expected multi-waypoint GPS route in ${zoneId}`);
    assert.ok(route.distanceM > 15 && route.distanceM < 1200, `Unexpected GPS distance ${route.distanceM}m`);
  }
});

test('ISTAT administrative coverage, mandatory Landmark Tour, and Open-Data attributions satisfy MUST rules', () => {
  assert.equal(CAMPANIA_ISTAT_SUMMARY.napoliProvinceCode, '063');
  assert.equal(CAMPANIA_ISTAT_SUMMARY.napoliComuniCount, 92);
  assert.equal(CAMPANIA_ISTAT_SUMMARY.casertaProvinceCode, '061');
  assert.equal(CAMPANIA_ISTAT_SUMMARY.casertaComuniCount, 104);
  assert.equal(CAMPANIA_ISTAT_SUMMARY.totalComuni, 196);

  // Every tour stop must reference a real zone in CAMPANIA_OSM_ZONES with >= 1 dedicated landmark
  assert.ok(CAMPANIA_LANDMARK_TOUR.length >= 14);
  for (const stop of CAMPANIA_LANDMARK_TOUR) {
    const zone = CAMPANIA_OSM_ZONES[stop.zoneId];
    assert.ok(zone, `Missing tour zone ${stop.zoneId}`);
    const tile = generateCuratedOsmTile(zone);
    assert.ok(tile.landmarks.length >= 1, `Missing 3D landmark in tour stop ${stop.id}`);
  }

  // Mandatory open-data attributions: OSM, Overture, ISTAT, Copernicus, CC0 Audio
  const ids = new Set(OPEN_DATA_ATTRIBUTIONS.map((a) => a.id));
  for (const reqId of ['osm', 'overture', 'istat', 'copernicus', 'audio']) {
    assert.ok(ids.has(reqId), `Missing mandatory attribution entry '${reqId}'`);
  }
});
