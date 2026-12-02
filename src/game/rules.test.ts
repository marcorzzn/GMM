import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GRAPHICS_PRESETS,
  calculateExportPayout,
  calculateReload,
  calculateResprayFee,
  calculateTaxiPayout,
  calculateWeaponDamage,
  getDistrict,
  groundHeightAt,
  isWater,
  rayIntersectsBox,
  resolveCircleBoxes,
  scoreToHeat,
} from './rules';
import type { WorldBox } from './types';

test('Napoli-Caserta districts and Golfo water detection map accurately', () => {
  assert.equal(getDistrict(0, 75), 'Piazza del Plebiscito');
  assert.equal(getDistrict(-90, 20), 'Quartieri Spagnoli');
  assert.equal(getDistrict(110, 120), 'Porto di Napoli');
  assert.equal(getDistrict(-10, -185), 'Reggia di Caserta');
  assert.equal(getDistrict(-72, 204), "Castel dell'Ovo");
  assert.equal(getDistrict(20, 210), 'Golfo di Napoli');

  assert.equal(isWater(20, 210), true);
  assert.equal(isWater(-72, 204), false); // Castel dell'Ovo islet is dry land
  assert.equal(isWater(0, 75), false);
  assert.equal(groundHeightAt(20, 210), -1.8);
  assert.equal(groundHeightAt(-72, 204), 0.35);
});

test('Potato 2014 preset reduces render cost compared to balanced and ultra', () => {
  const p = GRAPHICS_PRESETS.potato2014;
  const b = GRAPHICS_PRESETS.balanced;
  const u = GRAPHICS_PRESETS.ultra;

  assert.equal(p.shadows, false);
  assert.ok(p.renderScale < b.renderScale);
  assert.ok(p.maxTraffic < b.maxTraffic);
  assert.ok(b.maxTraffic < u.maxTraffic);
  assert.ok(p.farClip < u.farClip);
});

test('Weapon reload and headshot damage calculations behave correctly', () => {
  assert.deepEqual(calculateReload(4, 24, 12), { clipAmmo: 12, reserveAmmo: 16 });
  assert.deepEqual(calculateReload(10, 1, 12), { clipAmmo: 11, reserveAmmo: 0 });
  assert.deepEqual(calculateReload(12, 20, 12), { clipAmmo: 12, reserveAmmo: 20 });

  const body = calculateWeaponDamage(1, 20, false);
  const head = calculateWeaponDamage(1, 20, true);
  assert.ok(head > body * 2);

  const closeShotgun = calculateWeaponDamage(3, 4, false);
  const farShotgun = calculateWeaponDamage(3, 40, false);
  assert.ok(closeShotgun > farShotgun);
});

test('Wanted level heat escalation and job payouts compute properly', () => {
  assert.equal(scoreToHeat(0), 0);
  assert.equal(scoreToHeat(12), 1);
  assert.equal(scoreToHeat(40), 2);
  assert.equal(scoreToHeat(80), 3);
  assert.equal(scoreToHeat(130), 4);
  assert.equal(scoreToHeat(190), 5);

  assert.equal(calculateResprayFee(1), 200);
  assert.equal(calculateResprayFee(3), 400);

  assert.equal(calculateExportPayout('suv', 1000), 700);
  assert.ok(calculateExportPayout('suv', 200) < 700);
  assert.equal(calculateExportPayout('polizia', 1000), 0);

  const fastRide = calculateTaxiPayout(240, 10);
  const slowRide = calculateTaxiPayout(240, 40);
  assert.ok(fastRide.tip > 0);
  assert.equal(slowRide.tip, 0);
  assert.equal(fastRide.base, slowRide.base);
});

test('Collision pushout and raycast box intersection work cleanly', () => {
  const box: WorldBox = {
    minX: 10,
    minY: 0,
    minZ: 10,
    maxX: 20,
    maxY: 12,
    maxZ: 20,
    kind: 'building',
  };
  const pushed = resolveCircleBoxes(9.6, 15, 1.0, [box]);
  assert.equal(pushed.hit, true);
  assert.ok(pushed.x <= 9.0001);

  const clear = resolveCircleBoxes(5, 15, 1.0, [box]);
  assert.equal(clear.hit, false);

  const hitT = rayIntersectsBox(0, 2, 15, 1, 0, 0, 50, box);
  assert.ok(Math.abs(hitT - 10) < 0.001);
  const missT = rayIntersectsBox(0, 2, 0, 1, 0, 0, 50, box);
  assert.equal(missT, -1);
});
