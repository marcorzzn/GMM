import * as THREE from 'three';
import { CAR_SPECS } from './rules';
import type { CarModelId, WeaponId } from './types';

export interface CarVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  wheels: THREE.Object3D[];
  frontWheelPivots: THREE.Object3D[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  headlights: THREE.MeshStandardMaterial;
  taillights: THREE.MeshStandardMaterial;
  headlightBeams: THREE.Group;
  shadowDisc: THREE.Mesh;
}

export interface PedVisual {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  gunPistol: THREE.Group;
  gunSmg: THREE.Group;
  gunShotgun: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
}

export interface HeliVisual {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Group;
  searchCone: THREE.Mesh;
}

let sharedInit = false;
let contactShadowMat: THREE.MeshBasicMaterial;
let contactShadowGeo: THREE.CircleGeometry;
let wheelTireGeo: THREE.CylinderGeometry;
let wheelInnerGeo: THREE.CylinderGeometry;
let wheelSpokeGeo: THREE.BoxGeometry;
let wheelHubGeo: THREE.CylinderGeometry;
let tireMat: THREE.MeshStandardMaterial;
let rimMat: THREE.MeshStandardMaterial;
let caliperMat: THREE.MeshStandardMaterial;
let glassMat: THREE.MeshPhysicalMaterial;
let interiorMat: THREE.MeshStandardMaterial;
let chromeMat: THREE.MeshStandardMaterial;
let darkTrimMat: THREE.MeshStandardMaterial;
let plateMat: THREE.MeshStandardMaterial;
let busDisplayMat: THREE.MeshStandardMaterial;
let beamMat: THREE.MeshBasicMaterial;
let gunMetalMat: THREE.MeshStandardMaterial;
let gunWoodMat: THREE.MeshStandardMaterial;

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(4, 6, 10, 0.84)');
  grad.addColorStop(0.58, 'rgba(4, 6, 10, 0.42)');
  grad.addColorStop(1, 'rgba(4, 6, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createLicensePlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5f6f8';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#1444a6';
  ctx.fillRect(0, 0, 16, 32);
  ctx.fillRect(112, 0, 16, 32);
  ctx.fillStyle = '#111418';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NA 801 CE', 64, 17);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBusDisplayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0c0e12';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = '#ffb703';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R2 PLEBISCITO - GARIBALDI', 128, 25);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ensureShared(): void {
  if (sharedInit) return;
  sharedInit = true;

  contactShadowGeo = new THREE.CircleGeometry(1, 20);
  contactShadowGeo.rotateX(-Math.PI / 2);
  contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });

  wheelTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 20);
  wheelTireGeo.rotateZ(Math.PI / 2);
  wheelInnerGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.26, 16);
  wheelInnerGeo.rotateZ(Math.PI / 2);
  wheelSpokeGeo = new THREE.BoxGeometry(0.27, 0.42, 0.045);
  wheelHubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.28, 10);
  wheelHubGeo.rotateZ(Math.PI / 2);

  tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.04 });
  rimMat = new THREE.MeshStandardMaterial({ color: 0xd6dce4, roughness: 0.2, metalness: 0.88 });
  caliperMat = new THREE.MeshStandardMaterial({ color: 0xb82222, roughness: 0.35, metalness: 0.65 });
  glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101c26,
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.78,
  });
  interiorMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.92, metalness: 0.05 });
  chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6ebf2, roughness: 0.12, metalness: 0.92 });
  darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.72, metalness: 0.22 });
  plateMat = new THREE.MeshStandardMaterial({ map: createLicensePlateTexture(), roughness: 0.35 });
  busDisplayMat = new THREE.MeshStandardMaterial({
    map: createBusDisplayTexture(),
    emissive: 0xff9f1c,
    emissiveMap: createBusDisplayTexture(),
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d4,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x262a32, roughness: 0.32, metalness: 0.72 });
  gunWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4328, roughness: 0.7, metalness: 0.05 });
}

function buildMultiSpokeWheel(scale = 1, isSport = false): THREE.Group {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(wheelTireGeo, tireMat);
  const inner = new THREE.Mesh(wheelInnerGeo, darkTrimMat);
  const hub = new THREE.Mesh(wheelHubGeo, rimMat);
  wg.add(tire, inner, hub);
  // 5-spoke star alloy wheel
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(wheelSpokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wg.add(spoke);
  }
  if (isSport) {
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.1), caliperMat);
    cal.position.set(0, 0.08, 0.12);
    wg.add(cal);
  }
  if (scale !== 1) wg.scale.setScalar(scale);
  return wg;
}

/**
 * Builds a sleek, realistic contoured Italian automotive body profile extruded sideways.
 */
function buildContouredCarBodyGeo(model: CarModelId, w: number, h: number, l: number): THREE.ExtrudeGeometry {
  const hl = l * 0.5;
  const base = 0.27;
  const shape = new THREE.Shape();

  if (model === 'bus') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, h - 0.18);
    shape.lineTo(hl - 0.24, h);
    shape.lineTo(-hl + 0.15, h);
    shape.lineTo(-hl, h - 0.15);
    shape.closePath();
  } else if (model === 'sportiva') {
    // Low aggressive Italian GT Coupé (wedge nose, sweeping fastback roofline)
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.36);
    shape.lineTo(hl - 0.22, base + 0.54);
    shape.lineTo(hl - 1.48, base + 0.62);
    shape.lineTo(hl - 2.18, h);
    shape.lineTo(-hl + 1.15, h);
    shape.lineTo(-hl + 0.32, base + 0.66);
    shape.lineTo(-hl, base + 0.58);
    shape.closePath();
  } else if (model === 'furgone') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.62);
    shape.lineTo(hl - 0.44, base + 0.86);
    shape.lineTo(hl - 0.92, h);
    shape.lineTo(-hl + 0.14, h);
    shape.lineTo(-hl, h - 0.18);
    shape.closePath();
  } else if (model === 'suv' || model === 'wagon') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.52);
    shape.lineTo(hl - 0.2, base + 0.7);
    shape.lineTo(hl - 1.18, base + 0.74);
    shape.lineTo(hl - 1.68, h);
    shape.lineTo(-hl + 0.34, h);
    shape.lineTo(-hl, base + 0.8);
    shape.closePath();
  } else if (model === 'utilitaria') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.48);
    shape.lineTo(hl - 0.22, base + 0.66);
    shape.lineTo(hl - 0.94, base + 0.7);
    shape.lineTo(hl - 1.38, h);
    shape.lineTo(-hl + 0.52, h);
    shape.lineTo(-hl + 0.06, base + 0.65);
    shape.closePath();
  } else {
    // Sleek Italian Berlina (Alfa Romeo Giulia / Polizia Pantera / Carabinieri Gazzella)
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.44);
    shape.lineTo(hl - 0.22, base + 0.64);
    shape.lineTo(hl - 1.3, base + 0.7);
    shape.lineTo(hl - 1.92, h);
    shape.lineTo(-hl + 1.24, h);
    shape.lineTo(-hl + 0.68, base + 0.74);
    shape.lineTo(-hl, base + 0.66);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w - 0.14,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate((w - 0.14) * 0.5, 0, 0);
  return geo;
}

export function createCarVisual(model: CarModelId, paintHex: number): CarVisual {
  ensureShared();
  const spec = CAR_SPECS[model];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadowDisc.scale.set(spec.width * 0.82, 1, spec.length * 0.68);
  shadowDisc.position.y = 0.03;
  group.add(shadowDisc);

  // Automotive metallic clearcoat PBR paint!
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    roughness: model === 'bus' ? 0.34 : 0.2,
    metalness: model === 'bus' ? 0.24 : 0.48,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const paintMaterials = [paintMat];

  const headlights = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffe8b0,
    emissiveIntensity: 0.9,
    roughness: 0.1,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: 0xd61e1e,
    emissive: 0xb81010,
    emissiveIntensity: 0.75,
    roughness: 0.16,
  });

  // Volumetric headlight beams (activated automatically at night/dusk or [L])
  const headlightBeams = new THREE.Group();
  const beamGeo = new THREE.ConeGeometry(1.5, 11, 12, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 5.5);
  for (const side of [-1, 1]) {
    const bm = new THREE.Mesh(beamGeo, beamMat);
    bm.position.set(side * (spec.width * 0.32), 0.64, spec.length * 0.5);
    bm.rotation.x = 0.12;
    headlightBeams.add(bm);
  }
  headlightBeams.visible = false;
  bodyGroup.add(headlightBeams);

  const wheels: THREE.Object3D[] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;

  if (model === 'vespa') {
    // ICONIC HIGH-DETAIL NEAPOLITAN VESPA 150
    const wheelPositions: [number, number, number, boolean][] = [
      [0, 0.25, 0.68, true],
      [0, 0.25, -0.66, false],
    ];
    for (const [wx, wy, wz, isFront] of wheelPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);
      const wg = buildMultiSpokeWheel(0.68, false);
      pivot.add(wg);
      bodyGroup.add(pivot);
      wheels.push(wg);
      if (isFront) frontWheelPivots.push(pivot);
    }

    const rearHull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), paintMat);
    rearHull.scale.set(0.76, 0.62, 1.38);
    rearHull.position.set(0, 0.5, -0.35);
    rearHull.castShadow = true;
    bodyGroup.add(rearHull);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.68), darkTrimMat);
    floor.position.set(0, 0.28, 0.1);
    bodyGroup.add(floor);

    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.72, 16, 1, false, -0.85, 1.7), paintMat);
    shield.position.set(0, 0.64, 0.34);
    shield.rotation.x = -0.18;
    shield.castShadow = true;
    bodyGroup.add(shield);

    // Clear curved acrylic Vespa windscreen
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.03), glassMat);
    windscreen.position.set(0, 1.24, 0.42);
    windscreen.rotation.x = -0.22;
    bodyGroup.add(windscreen);

    const fender = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), paintMat);
    fender.scale.set(0.6, 0.85, 1.1);
    fender.position.set(0, 0.38, 0.68);
    bodyGroup.add(fender);

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 10), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.02, 0.44);
    const nacelle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), paintMat);
    nacelle.position.set(0, 1.04, 0.48);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 14), headlights);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 1.04, 0.57);
    const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.46, 6, 12), darkTrimMat);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(0, 0.78, -0.25);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), taillights);
    tail.position.set(0, 0.62, -0.84);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), chromeMat);
    rack.position.set(0, 0.75, -0.78);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 8), chromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0.22, 0.3, -0.52);
    bodyGroup.add(handlebar, nacelle, lamp, seat, tail, rack, exhaust);

    return {
      group,
      bodyGroup,
      paintMaterials,
      wheels,
      frontWheelPivots,
      headlights,
      taillights,
      headlightBeams,
      shadowDisc,
    };
  }

  // ---- HIGH-DETAIL 4-WHEELED ITALIAN VEHICLES & ANM NAPOLI BUS ----
  const w = spec.width;
  const h = spec.height;
  const l = spec.length;
  const isBus = model === 'bus';
  const isSport = model === 'sportiva';
  const wheelScale = isBus ? 1.42 : model === 'suv' || model === 'furgone' ? 1.14 : 1.0;
  const wheelY = 0.35 * wheelScale;
  const axleX = w * 0.47;
  const axleFrontZ = l * (isBus ? 0.32 : 0.31);
  const axleRearZ = -l * (isBus ? 0.3 : 0.31);

  const wheelCoords: [number, number, number, boolean][] = [
    [-axleX, wheelY, axleFrontZ, true],
    [axleX, wheelY, axleFrontZ, true],
    [-axleX, wheelY, axleRearZ, false],
    [axleX, wheelY, axleRearZ, false],
  ];
  for (const [wx, wy, wz, isFront] of wheelCoords) {
    // Dark recessed wheel well arch
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41 * wheelScale, 0.41 * wheelScale, 0.28, 14),
      interiorMat,
    );
    arch.rotation.z = Math.PI / 2;
    arch.position.set(wx * 0.92, wy + 0.04, wz);
    bodyGroup.add(arch);

    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const wg = buildMultiSpokeWheel(wheelScale, isSport);
    pivot.add(wg);
    bodyGroup.add(pivot);
    wheels.push(wg);
    if (isFront) frontWheelPivots.push(pivot);
  }

  // 1) Contoured Beveled Clearcoat Body Shell
  const hullGeo = buildContouredCarBodyGeo(model, w, h, l);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  if (isBus) {
    // AUTOBUS URBANO ANM NAPOLI (R2 Plebiscito - Garibaldi)
    const lowerBand = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.03, 0.52, l * 0.96),
      new THREE.MeshPhysicalMaterial({ color: 0x164a8a, roughness: 0.32, metalness: 0.2, clearcoat: 0.8 }),
    );
    lowerBand.position.set(0, 0.66, 0);
    const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 1.18, l * 0.88), glassMat);
    sideWindows.position.set(0, 1.88, -0.05);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 1.48, 0.08), glassMat);
    windshield.position.set(0, 1.72, l * 0.5 + 0.01);
    const ledSign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, 0.32), busDisplayMat);
    ledSign.position.set(0, h - 0.28, l * 0.5 + 0.06);
    const acPod1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 2.2), darkTrimMat);
    acPod1.position.set(0, h + 0.14, 1.2);
    const acPod2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 2.2), darkTrimMat);
    acPod2.position.set(0, h + 0.14, -2.0);
    bodyGroup.add(lowerBand, sideWindows, windshield, ledSign, acPod1, acPod2);
    // Window pillars
    for (let pz = -l * 0.38; pz <= l * 0.38; pz += 1.55) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 1.2, 0.14), darkTrimMat);
      pil.position.set(0, 1.88, pz);
      bodyGroup.add(pil);
    }
  } else {
    // 2) Visible Interior Cabin + Smoked Reflective Greenhouse Glass
    const cabZ = model === 'furgone' ? 0.14 : isSport ? -0.26 : -0.16;
    const cabL = model === 'furgone' ? l * 0.44 : isSport ? l * 0.36 : l * 0.42;
    const glassY = h - (isSport ? 0.22 : 0.27);
    const glassH = isSport ? 0.28 : 0.34;

    // Dark cabin interior silhouette (seats + dashboard) visible through tinted glass
    const cabinInner = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, glassH * 0.88, cabL * 0.92), interiorMat);
    cabinInner.position.set(0, glassY - 0.03, cabZ);
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, glassH, cabL), glassMat);
    sideGlass.position.set(0, glassY, cabZ);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.045, glassH + 0.02, 0.1), darkTrimMat);
    bPillar.position.set(0, glassY, cabZ - 0.04);
    const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.08, l * 0.56), darkTrimMat);
    sideSkirt.position.set(0, 0.34, 0);
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, isSport ? 0.52 : 0.48, 0.07), glassMat);
    frontGlass.position.set(0, glassY + 0.02, cabZ + cabL * 0.58);
    frontGlass.rotation.x = isSport ? -0.84 : -0.62;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.42, 0.07), glassMat);
    rearGlass.position.set(0, glassY + 0.01, cabZ - cabL * 0.58);
    rearGlass.rotation.x = isSport ? 0.78 : 0.55;
    bodyGroup.add(cabinInner, sideGlass, bPillar, sideSkirt, frontGlass, rearGlass);

    // Sportiva GT aero wing, front splitter & twin chrome exhausts
    if (isSport) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.05, 0.26), darkTrimMat);
      wing.position.set(0, 0.98, -l * 0.46);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.16), darkTrimMat);
      wingL.position.set(-w * 0.32, 0.88, -l * 0.46);
      const wingR = wingL.clone();
      wingR.position.x = w * 0.32;
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.05, 0.24), darkTrimMat);
      splitter.position.set(0, 0.28, l * 0.5 + 0.06);
      bodyGroup.add(wing, wingL, wingR, splitter);
    }
  }

  // 3) Bumpers, Chrome Grille, Exhaust Pipes, Mirrors & Italian License Plates (NA 801 CE)
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.22, 0.16), darkTrimMat);
  frontBumper.position.set(0, 0.38, l * 0.5 + 0.04);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.22, 0.16), darkTrimMat);
  rearBumper.position.set(0, 0.38, -l * 0.5 - 0.04);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.2, 0.07), darkTrimMat);
  grille.position.set(0, 0.6, l * 0.5 + 0.03);
  const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.045, 0.08), chromeMat);
  grilleTrim.position.set(0, 0.71, l * 0.5 + 0.03);
  const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  plateF.position.set(0, 0.44, l * 0.5 + 0.13);
  const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  plateR.rotation.y = Math.PI;
  plateR.position.set(0, 0.54, -l * 0.5 - 0.13);
  const exhaustL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), chromeMat);
  exhaustL.rotation.x = Math.PI / 2;
  exhaustL.position.set(-w * 0.28, 0.32, -l * 0.5 - 0.08);
  bodyGroup.add(frontBumper, rearBumper, grille, grilleTrim, plateF, plateR, exhaustL);
  if (isSport || model === 'berlina' || model === 'polizia' || model === 'carabinieri') {
    const exhaustR = exhaustL.clone();
    exhaustR.position.x = w * 0.28;
    bodyGroup.add(exhaustR);
  }

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.07), headlights);
    hl.position.set(side * (w * 0.34), isSport ? 0.58 : 0.66, l * 0.5 + 0.02);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.07), taillights);
    tl.position.set(side * (w * 0.34), isSport ? 0.62 : 0.68, -l * 0.5 - 0.02);
    if (!isBus) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.12), paintMat);
      mirror.position.set(side * (w * 0.53), h - 0.46, l * 0.06);
      bodyGroup.add(mirror);
    }
    bodyGroup.add(hl, tl);
  }

  // 4) Authentic Italian Liveries (Taxi Napoli, Polizia di Stato Pantera, Carabinieri Gazzella)
  if (model === 'taxi') {
    const signMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xffb703,
      emissiveIntensity: 0.85,
      roughness: 0.22,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.22), signMat);
    sign.position.set(0, h + 0.1, 0.0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, 0.11, l * 0.78), signMat);
    stripe.position.set(0, 0.64, 0);
    bodyGroup.add(sign, stripe);
  } else if (model === 'polizia' || model === 'carabinieri') {
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.08, l * 0.4),
      new THREE.MeshPhysicalMaterial({ color: 0xf4f6f9, roughness: 0.22, clearcoat: 0.9 }),
    );
    roofCap.position.set(0, h + 0.03, -0.16);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: model === 'polizia' ? 0xf5f7fa : 0xc82333,
      roughness: 0.28,
    });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.14, l * 0.88), stripeMat);
    stripe.position.set(0, 0.66, 0);
    bodyGroup.add(roofCap, stripe);

    const barY = h + 0.12;
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.24), darkTrimMat);
    barBase.position.set(0, barY - 0.02, -0.02);
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: model === 'polizia' ? 0x60a5fa : 0xef4444,
      emissive: model === 'polizia' ? 0x3b82f6 : 0xdc2626,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    });
    sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.22), blueMat);
    sirenBlue.position.set(-0.24, barY + 0.04, -0.02);
    sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.22), redMat);
    sirenRed.position.set(0.24, barY + 0.04, -0.02);
    bodyGroup.add(barBase, sirenBlue, sirenRed);
  } else if (model === 'suv' || model === 'wagon') {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, l * 0.36), chromeMat);
      rail.position.set(side * (w * 0.36), h + 0.04, -0.16);
      bodyGroup.add(rail);
    }
  }

  return {
    group,
    bodyGroup,
    paintMaterials,
    wheels,
    frontWheelPivots,
    sirenRed,
    sirenBlue,
    headlights,
    taillights,
    headlightBeams,
    shadowDisc,
  };
}

/**
 * Anatomically proportioned, articulated multi-layer humanoid character (zero peg-doll look!):
 * Pelvis, layered jacket/shirt torso, deltoid shoulders, articulated elbows & knees,
 * sculpted cranium/jaw/nose/hair/glasses, and distinct Italian crowd/uniform archetypes.
 */
export function createPedVisual(
  shirtHex: number,
  pantsHex: number,
  skinHex: number,
  hairHex: number,
  role: 'player' | 'civ' | 'cop' | 'swat',
  styleSeed = 0,
): PedVisual {
  ensureShared();
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadowDisc.scale.set(0.54, 1, 0.54);
  shadowDisc.position.y = 0.025;
  group.add(shadowDisc);

  const isLeatherJacket = role === 'player' || (role === 'civ' && styleSeed % 5 === 0);
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtHex,
    roughness: isLeatherJacket ? 0.48 : 0.86,
    metalness: isLeatherJacket ? 0.14 : 0.03,
  });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: role === 'player' ? 0xd9d6ce : styleSeed % 2 === 0 ? 0xebe8e0 : 0x2a313b,
    roughness: 0.88,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.9, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.58, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: role === 'player' || role === 'cop' || role === 'swat' ? 0x17191d : styleSeed % 3 === 0 ? 0xe4e2dc : 0x3b2c22,
    roughness: 0.62,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.9 });
  const flashMaterials = [shirtMat, pantsMat, skinMat];

  // Pelvis / Hips block with belt
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.15, 0.16, 12), pantsMat);
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.set(0, 0.88, 0);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.162, 0.055, 12), darkTrimMat);
  belt.scale.set(1.12, 1, 0.74);
  belt.position.set(0, 0.94, 0);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.03), chromeMat);
  buckle.position.set(0, 0.94, 0.12);
  bodyPivot.add(pelvis, belt, buckle);

  // Articulated 2-Segment Humanoid Legs (Thigh -> Knee -> Calf/Shin -> Sculpted Shoe)
  const makeLeg = (xOff: number): { leg: THREE.Group; shin: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.052, 0.38, 10), pantsMat);
    calf.position.y = -0.19;
    calf.castShadow = true;
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.08, 0.24), shoeMat);
    shoeUpper.position.set(0, -0.39, 0.045);
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.028, 0.255), soleMat);
    shoeSole.position.set(0, -0.43, 0.045);
    shin.add(calf, shoeUpper, shoeSole);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: legL, shin: shinL } = makeLeg(-0.1);
  const { leg: legR, shin: shinR } = makeLeg(0.1);
  bodyPivot.add(legL, legR);

  // Layered Anatomical Torso (Torso Group pivots slightly on walk/sprint/breathe!)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.95, 0);
  bodyPivot.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.155, 0.48, 14), shirtMat);
  chest.scale.set(1.1, 1, 0.66);
  chest.position.set(0, 0.25, 0);
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Inner shirt V-front & tailored jacket lapels for player / smart civilians
  if (role === 'player' || (role === 'civ' && styleSeed % 3 !== 2)) {
    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.03), innerShirtMat);
    shirtFront.position.set(0, 0.25, 0.125);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.026, 8, 14), shirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.49, -0.01);
    torsoGroup.add(shirtFront, collar);
  }

  // Archetype accessories (Backpack, Barista Apron, Tactical Vest, Police Badge)
  if (role === 'swat') {
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.195, 0.42, 12), darkTrimMat);
    vest.scale.set(1.12, 1, 0.76);
    vest.position.set(0, 0.25, 0);
    torsoGroup.add(vest);
  } else if (role === 'cop') {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.025), chromeMat);
    badge.position.set(0.095, 0.34, 0.135);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 0.03), darkTrimMat);
    radio.position.set(-0.11, 0.36, 0.13);
    torsoGroup.add(badge, radio);
  } else if (role === 'civ' && styleSeed % 4 === 1) {
    // Tourist / Commuter backpack
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.34, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.85 }),
    );
    pack.position.set(0, 0.26, -0.17);
    pack.castShadow = true;
    torsoGroup.add(pack);
  } else if (role === 'civ' && styleSeed % 4 === 3) {
    // Neapolitan Barista / Pizzeria bistro apron
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.42, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.9 }),
    );
    apron.position.set(0, 0.1, 0.135);
    torsoGroup.add(apron);
  }

  // Tapered Neck & Sculpted Realistic Head (Cranium, Jaw, Nose, Ears, Hair/Cap/Sunglasses)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.11, 10), skinMat);
  neck.position.set(0, 0.52, 0);
  torsoGroup.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.65, 0.01);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 12), skinMat);
  cranium.scale.set(0.88, 1.06, 0.95);
  cranium.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.056, 0.09, 10), skinMat);
  jaw.position.set(0, -0.065, 0.018);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.042, 6), skinMat);
  nose.rotation.x = Math.PI * 0.45;
  nose.position.set(0, -0.01, 0.105);
  head.add(cranium, jaw, nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
    ear.scale.set(0.45, 1.2, 0.8);
    ear.position.set(s * 0.096, -0.01, 0);
    head.add(ear);
  }

  if (role === 'swat') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), darkTrimMat);
    helmet.position.set(0, 0.015, -0.005);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.058, 0.05), glassMat);
    visor.position.set(0, 0.01, 0.105);
    head.add(helmet, visor);
  } else if (role === 'cop') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.108, 0.075, 12), shirtMat);
    cap.position.set(0, 0.1, 0.005);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.1), darkTrimMat);
    brim.position.set(0, 0.072, 0.1);
    head.add(cap, brim);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.scale.set(0.92, 1.04, 0.98);
    hair.position.set(0, 0.018, -0.012);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.06), hairMat);
    hairBack.position.set(0, -0.01, -0.088);
    head.add(hair, hairBack);
    if (role === 'player' || styleSeed % 5 === 0) {
      // Sleek Italian aviator sunglasses
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.038, 0.032), darkTrimMat);
      shades.position.set(0, 0.012, 0.102);
      head.add(shades);
    }
  }
  torsoGroup.add(head);

  // Articulated 2-Segment Arms (Rounded Deltoid Shoulder -> Upper Arm -> Elbow/Forearm -> Hand)
  const makeArm = (xOff: number): { arm: THREE.Group; forearm: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 0.45, 0);
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), shirtMat);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.27, 10), shirtMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    arm.add(shoulder, upper);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.27, 0);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.24, 10), role === 'civ' && styleSeed % 3 === 1 ? skinMat : shirtMat);
    lower.position.y = -0.12;
    lower.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.scale.set(0.85, 1.1, 0.72);
    hand.position.y = -0.26;
    forearm.add(lower, hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: armL, forearm: forearmL } = makeArm(-0.245);
  const { arm: armR, forearm: forearmR } = makeArm(0.245);
  torsoGroup.add(armL, armR);

  // 3D Weapon meshes attached cleanly to right forearm hand
  const gunPistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.06, 0.22), gunMetalMat);
  pSlide.position.set(0, 0.03, 0.11);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.11, 0.06), darkTrimMat);
  pGrip.position.set(0, -0.04, 0.02);
  gunPistol.add(pSlide, pGrip);
  gunPistol.position.set(0, -0.26, 0.05);
  gunPistol.visible = false;
  forearmR.add(gunPistol);

  const gunSmg = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.38), gunMetalMat);
  sBody.position.set(0, 0.03, 0.17);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.18, 0.055), darkTrimMat);
  sMag.position.set(0, -0.08, 0.17);
  gunSmg.add(sBody, sMag);
  gunSmg.position.set(0, -0.26, 0.05);
  gunSmg.visible = false;
  forearmR.add(gunSmg);

  const gunShotgun = new THREE.Group();
  const shBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.64), gunMetalMat);
  shBarrel.position.set(0, 0.04, 0.28);
  const shStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.085, 0.25), gunWoodMat);
  shStock.position.set(0, 0.01, -0.08);
  gunShotgun.add(shBarrel, shStock);
  gunShotgun.position.set(0, -0.26, 0.05);
  gunShotgun.visible = false;
  forearmR.add(gunShotgun);

  return {
    group,
    bodyPivot,
    torsoGroup,
    head,
    armL,
    armR,
    forearmL,
    forearmR,
    legL,
    legR,
    shinL,
    shinR,
    gunPistol,
    gunSmg,
    gunShotgun,
    flashMaterials,
    shadowDisc,
  };
}

export function setPedWeaponVisual(vis: PedVisual, weapon: WeaponId): void {
  vis.gunPistol.visible = weapon === 1;
  vis.gunSmg.visible = weapon === 2;
  vis.gunShotgun.visible = weapon === 3;
}

export function createHeliVisual(): HeliVisual {
  ensureShared();
  const group = new THREE.Group();

  const hullMat = new THREE.MeshPhysicalMaterial({ color: 0x2665ad, roughness: 0.24, metalness: 0.45, clearcoat: 0.9 });
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f5f9, roughness: 0.28, metalness: 0.15, clearcoat: 0.8 });

  const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 2.6, 8, 14), hullMat);
  cabin.rotation.x = Math.PI / 2;
  cabin.position.set(0, 0.2, 0.2);
  const noseGlass = new THREE.Mesh(new THREE.SphereGeometry(0.98, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), glassMat);
  noseGlass.rotation.x = Math.PI / 2;
  noseGlass.position.set(0, 0.25, 1.55);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 3.4), whiteMat);
  stripe.position.set(0, -0.05, 0.2);
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 5.4, 10), hullMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 0.35, -4.2);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.4, 0.9), whiteMat);
  tailFin.position.set(0, 0.85, -6.8);

  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), darkTrimMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(s * 1.1, -1.0, 0.2);
    group.add(skid);
  }

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.32, 0.2);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.06, 0.32), darkTrimMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 9.6), darkTrimMat);
  mainRotor.add(blade1, blade2);

  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.22, 0.95, -6.8);
  const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.14), darkTrimMat);
  tailRotor.add(tBlade);

  const coneGeo = new THREE.ConeGeometry(8.5, 34, 16, 1, true);
  coneGeo.translate(0, -17, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c2,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const searchCone = new THREE.Mesh(coneGeo, coneMat);
  searchCone.position.set(0, -0.6, 1.9);

  group.add(cabin, noseGlass, stripe, tailBoom, tailFin, mainRotor, tailRotor, searchCone);
  return { group, mainRotor, tailRotor, searchCone };
}

export function createPickupVisual(
  kind: 'health' | 'armor' | 'pistol' | 'smg' | 'shotgun' | 'ammo' | 'cash' | 'stash',
): THREE.Group {
  ensureShared();
  const group = new THREE.Group();

  const padColor =
    kind === 'health'
      ? 0xe84038
      : kind === 'armor'
        ? 0x62a1e8
        : kind === 'cash' || kind === 'stash'
          ? 0x4db86e
          : 0xff9933;

  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.44, 18),
    new THREE.MeshBasicMaterial({ color: padColor, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.03;
  group.add(padRing);

  const item = new THREE.Group();
  item.name = 'spinItem';
  item.position.y = 0.65;

  if (kind === 'health') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.45 }),
    );
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.08, 0.39),
      new THREE.MeshStandardMaterial({ color: 0xd9362e, roughness: 0.5 }),
    );
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.24, 0.39),
      new THREE.MeshStandardMaterial({ color: 0xd9362e, roughness: 0.5 }),
    );
    item.add(box, crossH, crossV);
  } else if (kind === 'armor') {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.54, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x3b5882, roughness: 0.6 }),
    );
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.32, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x7cb0e8, roughness: 0.4 }),
    );
    item.add(vest, plate);
  } else if (kind === 'cash' || kind === 'stash') {
    const mat = new THREE.MeshStandardMaterial({ color: kind === 'stash' ? 0xd99b26 : 0x3f9959, roughness: 0.5 });
    const band = new THREE.MeshStandardMaterial({ color: 0xf4ebd0, roughness: 0.6 });
    const stack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.26), mat);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.28), band);
    item.add(stack, strap);
  } else if (kind === 'ammo') {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.3, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x5c6848, roughness: 0.72 }),
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xe6be46, roughness: 0.5 }),
    );
    item.add(crate, stripe);
  } else {
    const barrelLen = kind === 'shotgun' ? 0.76 : kind === 'smg' ? 0.52 : 0.38;
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, barrelLen), gunMetalMat);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.12), darkTrimMat);
    grip.position.set(0, -0.14, -barrelLen * 0.25);
    item.add(barrel, grip);
  }

  group.add(item);
  return group;
}
