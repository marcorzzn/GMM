import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONTINUOUS_ANCHORS,
  buildContinuousCampaniaTile,
  getCampaniaContinuousDistrict,
  isCampaniaWater,
} from './campaniaWorld';

test('Continuous Campania world unifies Napoli, Caserta, Vesuvio, Campi Flegrei & Gulf Islands without fragmentation', () => {
  const tile = buildContinuousCampaniaTile();
  assert.ok(tile.landmarks.length >= 17, `Expected >= 17 dedicated landmarks, got ${tile.landmarks.length}`);
  assert.ok(tile.roads.length >= 14, `Expected continuous arterial road network, got ${tile.roads.length}`);
  assert.ok(tile.buildings.length >= 250, `Expected dense continuous urban fabric, got ${tile.buildings.length}`);

  // Verify Piazza del Plebiscito, Reggia di Caserta, Capri, Ischia & Procida are all on dry land
  for (const key of ['napoli_centro', 'caserta_reggia', 'capri', 'ischia', 'procida', 'pompei', 'pozzuoli']) {
    const anc = CONTINUOUS_ANCHORS[key];
    assert.ok(anc, `Missing continuous anchor for ${key}`);
    assert.equal(isCampaniaWater(anc.x, anc.z), false, `Anchor ${key} must be on dry land/island`);
  }

  // Open sea in the Gulf of Naples is detected as water
  assert.equal(isCampaniaWater(0, 320), true, 'Open Gulf of Naples should be water');
  // Scenic bridge to Capri is drivable dry deck
  assert.equal(isCampaniaWater(160, 260), false, 'Scenic bay bridge to Capri must be drivable');

  // District recognition spans Napoli -> Caserta -> Islands seamlessly
  assert.match(getCampaniaContinuousDistrict(10, 0).name, /Plebiscito/i);
  assert.equal(getCampaniaContinuousDistrict(95, -920).province, 'Caserta');
  assert.match(getCampaniaContinuousDistrict(160, 430).name, /Capri/i);
});
