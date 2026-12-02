import * as THREE from 'three';
import { CAR_SPECS } from './rules';
import type { CarModelId, WeaponId } from './types';

export interface CarVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterials: THREE.MeshStandardMaterial[];
  wheels: THREE.Object3D[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  headlights: THREE.MeshStandardMaterial;
  taillights: THREE.MeshStandardMaterial;
  shadowDisc: THREE.Mesh;
}

export interface PedVisual {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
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
let wheelRimGeo: THREE.CylinderGeometry;
let wheelHubGeo: THREE.CylinderGeometry;
let tireMat: THREE.MeshStandardMaterial;
let rimMat: THREE.MeshStandardMaterial;
let glassMat: THREE.MeshStandardMaterial;
let chromeMat: THREE.MeshStandardMaterial;
let darkTrimMat: THREE.MeshStandardMaterial;
let plateMat: THREE.MeshStandardMaterial;
let gunMetalMat: THREE.MeshStandardMaterial;
let gunWoodMat: THREE.MeshStandardMaterial;

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(6, 8, 12, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 8, 12, 0.34)');
  grad.addColorStop(1, 'rgba(6, 8, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createLicensePlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f6f7f9';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#1847a8';
  ctx.fillRect(0, 0, 16, 32);
  ctx.fillRect(112, 0, 16, 32);
  ctx.fillStyle = '#15181e';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NA 801 CE', 64, 17);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ensureShared(): void {
  if (sharedInit) return;
  sharedInit = true;

  contactShadowGeo = new THREE.CircleGeometry(1, 16);
  contactShadowGeo.rotateX(-Math.PI / 2);
  contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  wheelTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 16);
  wheelTireGeo.rotateZ(Math.PI / 2);
  wheelRimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.26, 12);
  wheelRimGeo.rotateZ(Math.PI / 2);
  wheelHubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.28, 8);
  wheelHubGeo.rotateZ(Math.PI / 2);

  tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.9, metalness: 0.05 });
  rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.24, metalness: 0.78 });
  glassMat = new THREE.MeshStandardMaterial({ color: 0x1a2c3b, roughness: 0.1, metalness: 0.42 });
  chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e7ee, roughness: 0.16, metalness: 0.85 });
  darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1f2228, roughness: 0.76, metalness: 0.18 });
  plateMat = new THREE.MeshStandardMaterial({ map: createLicensePlateTexture(), roughness: 0.4 });
  gunMetalMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.35, metalness: 0.65 });
  gunWoodMat = new THREE.MeshStandardMaterial({ color: 0x6f472b, roughness: 0.72, metalness: 0.05 });
}

/**
 * Builds a contoured Italian car chassis silhouette extruded sideways (with raked hood,
 * angled windshield, sculpted roofline & sloped rear deck — zero Lego bricks!).
 */
function buildContouredCarBodyGeo(model: CarModelId, w: number, h: number, l: number): THREE.ExtrudeGeometry {
  const hl = l * 0.5;
  const base = 0.28;
  const shape = new THREE.Shape();

  if (model === 'furgone') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.62);
    shape.lineTo(hl - 0.42, base + 0.84);
    shape.lineTo(hl - 0.88, h);
    shape.lineTo(-hl + 0.14, h);
    shape.lineTo(-hl, h - 0.2);
    shape.closePath();
  } else if (model === 'suv' || model === 'wagon') {
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.52);
    shape.lineTo(hl - 0.18, base + 0.68);
    shape.lineTo(hl - 1.15, base + 0.72);
    shape.lineTo(hl - 1.65, h);
    shape.lineTo(-hl + 0.36, h);
    shape.lineTo(-hl, base + 0.78);
    shape.closePath();
  } else if (model === 'utilitaria') {
    // Classic compact Italian hatchback (Fiat 500 / Panda silhouette)
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.48);
    shape.lineTo(hl - 0.2, base + 0.64);
    shape.lineTo(hl - 0.9, base + 0.68);
    shape.lineTo(hl - 1.35, h);
    shape.lineTo(-hl + 0.55, h);
    shape.lineTo(-hl + 0.06, base + 0.64);
    shape.closePath();
  } else {
    // Sleek Italian Berlina / Alfa Romeo / Polizia / Carabinieri fastback sedan
    shape.moveTo(-hl, base);
    shape.lineTo(hl, base);
    shape.lineTo(hl, base + 0.46);
    shape.lineTo(hl - 0.2, base + 0.64);
    shape.lineTo(hl - 1.25, base + 0.7);
    shape.lineTo(hl - 1.85, h);
    shape.lineTo(-hl + 1.25, h);
    shape.lineTo(-hl + 0.72, base + 0.72);
    shape.lineTo(-hl, base + 0.66);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: w - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  // Rotate so profile X becomes Z (+front), Y stays Y, and extrusion depth centers on X!
  geo.rotateY(-Math.PI / 2);
  geo.translate((w - 0.12) * 0.5, 0, 0);
  return geo;
}

export function createCarVisual(model: CarModelId, paintHex: number): CarVisual {
  ensureShared();
  const spec = CAR_SPECS[model];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadowDisc.scale.set(spec.width * 0.78, 1, spec.length * 0.66);
  shadowDisc.position.y = 0.025;
  group.add(shadowDisc);

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintHex,
    roughness: 0.26,
    metalness: 0.34,
  });
  const paintMaterials = [paintMat];

  const headlights = new THREE.MeshStandardMaterial({
    color: 0xfff6dd,
    emissive: 0xffe4a8,
    emissiveIntensity: 0.82,
    roughness: 0.12,
  });
  const taillights = new THREE.MeshStandardMaterial({
    color: 0xd92424,
    emissive: 0xbb1414,
    emissiveIntensity: 0.72,
    roughness: 0.18,
  });

  const wheels: THREE.Object3D[] = [];
  let sirenRed: THREE.Mesh | undefined;
  let sirenBlue: THREE.Mesh | undefined;

  if (model === 'vespa') {
    // ICONIC SCULPTED NEAPOLITAN VESPA 150 (Teardrop cowls, curved legshield, chrome handlebars, round lamp)
    const wheelPositions: [number, number, number][] = [
      [0, 0.25, 0.68],
      [0, 0.25, -0.66],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(wheelTireGeo, tireMat);
      tire.scale.set(0.62, 0.72, 0.72);
      const rim = new THREE.Mesh(wheelRimGeo, rimMat);
      rim.scale.set(0.62, 0.72, 0.72);
      wg.add(tire, rim);
      wg.position.set(wx, wy, wz);
      bodyGroup.add(wg);
      wheels.push(wg);
    }

    // Rounded teardrop rear body + twin side cowls (pance)
    const rearHull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), paintMat);
    rearHull.scale.set(0.75, 0.62, 1.38);
    rearHull.position.set(0, 0.5, -0.35);
    rearHull.castShadow = true;
    bodyGroup.add(rearHull);

    // Flat floorboard with rubber strips
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.66), darkTrimMat);
    floor.position.set(0, 0.28, 0.1);
    bodyGroup.add(floor);

    // Sculpted curved front legshield
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.7, 12, 1, false, -0.85, 1.7), paintMat);
    shield.position.set(0, 0.64, 0.34);
    shield.rotation.x = -0.18;
    shield.castShadow = true;
    bodyGroup.add(shield);

    // Rounded front mudguard
    const fender = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), paintMat);
    fender.scale.set(0.6, 0.85, 1.1);
    fender.position.set(0, 0.38, 0.68);
    bodyGroup.add(fender);

    // Chrome handlebars, mirrors & classic round headlight nacelle
    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.68, 8), chromeMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.02, 0.44);
    const nacelle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), paintMat);
    nacelle.position.set(0, 1.04, 0.48);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 12), headlights);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 1.04, 0.57);
    const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.46, 6, 10), darkTrimMat);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(0, 0.78, -0.25);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), taillights);
    tail.position.set(0, 0.62, -0.84);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), chromeMat);
    rack.position.set(0, 0.75, -0.78);
    bodyGroup.add(handlebar, nacelle, lamp, seat, tail, rack);

    return { group, bodyGroup, paintMaterials, wheels, headlights, taillights, shadowDisc };
  }

  // ---- SCULPTED 4-WHEELED ITALIAN VEHICLES ----
  const w = spec.width;
  const h = spec.height;
  const l = spec.length;
  const wheelY = 0.35;
  const axleX = w * 0.46;
  const axleFrontZ = l * 0.31;
  const axleRearZ = -l * 0.31;

  const wheelCoords: [number, number, number][] = [
    [-axleX, wheelY, axleFrontZ],
    [axleX, wheelY, axleFrontZ],
    [-axleX, wheelY, axleRearZ],
    [axleX, wheelY, axleRearZ],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(wheelTireGeo, tireMat);
    const rim = new THREE.Mesh(wheelRimGeo, rimMat);
    const hub = new THREE.Mesh(wheelHubGeo, darkTrimMat);
    if (model === 'suv' || model === 'furgone') {
      tire.scale.set(1.12, 1.12, 1.12);
      rim.scale.set(1.12, 1.12, 1.12);
      hub.scale.set(1.12, 1.12, 1.12);
    }
    wg.add(tire, rim, hub);
    wg.position.set(wx, wy, wz);
    bodyGroup.add(wg);
    wheels.push(wg);
  }

  // 1) Contoured Beveled ExtrudeGeometry Car Silhouette
  const hullGeo = buildContouredCarBodyGeo(model, w, h, l);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyGroup.add(hullMesh);

  // 2) Tinted Sloped Windshield + Flush Side Window Greenhouse Band + B-Pillar
  const cabZ = model === 'furgone' ? 0.12 : -0.16;
  const cabL = model === 'furgone' ? l * 0.44 : model === 'utilitaria' ? l * 0.42 : l * 0.40;
  const glassY = h - 0.27;
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.34, cabL), glassMat);
  sideGlass.position.set(0, glassY, cabZ);
  const bPillar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.045, 0.36, 0.11), paintMat);
  bPillar.position.set(0, glassY, cabZ - 0.04);
  const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.08, l * 0.56), darkTrimMat);
  sideSkirt.position.set(0, 0.36, 0);
  // Angled front windshield pane
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.48, 0.08), glassMat);
  frontGlass.position.set(0, glassY + 0.02, cabZ + cabL * 0.58);
  frontGlass.rotation.x = -0.62;
  // Angled rear window
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.42, 0.08), glassMat);
  rearGlass.position.set(0, glassY + 0.01, cabZ - cabL * 0.58);
  rearGlass.rotation.x = 0.55;
  bodyGroup.add(sideGlass, bPillar, sideSkirt, frontGlass, rearGlass);

  // 3) Bumpers, Chrome Grille, Side Mirrors & Italian License Plates (NA 801 CE)
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.22, 0.16), darkTrimMat);
  frontBumper.position.set(0, 0.38, l * 0.5 + 0.04);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.22, 0.16), darkTrimMat);
  rearBumper.position.set(0, 0.38, -l * 0.5 - 0.04);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.46, 0.2, 0.07), darkTrimMat);
  grille.position.set(0, 0.62, l * 0.5 + 0.03);
  const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, 0.04, 0.08), chromeMat);
  grilleTrim.position.set(0, 0.72, l * 0.5 + 0.03);
  const plateF = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  plateF.position.set(0, 0.44, l * 0.5 + 0.13);
  const plateR = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  plateR.rotation.y = Math.PI;
  plateR.position.set(0, 0.56, -l * 0.5 - 0.13);
  bodyGroup.add(frontBumper, rearBumper, grille, grilleTrim, plateF, plateR);

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.07), headlights);
    hl.position.set(side * (w * 0.35), 0.66, l * 0.5 + 0.02);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.07), taillights);
    tl.position.set(side * (w * 0.35), 0.68, -l * 0.5 - 0.02);
    // Wing mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), paintMat);
    mirror.position.set(side * (w * 0.52), 0.98, cabZ + cabL * 0.42);
    bodyGroup.add(hl, tl, mirror);
  }

  // 4) Authentic Italian Liveries (Taxi Napoli, Polizia di Stato Pantera, Carabinieri)
  if (model === 'taxi') {
    const signMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xffb703,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.22), signMat);
    sign.position.set(0, h + 0.1, cabZ + 0.15);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.1, l * 0.76), signMat);
    stripe.position.set(0, 0.66, 0);
    bodyGroup.add(sign, stripe);
  } else if (model === 'polizia' || model === 'carabinieri') {
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.08, cabL * 0.95),
      new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.28 }),
    );
    roofCap.position.set(0, h + 0.03, cabZ);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: model === 'polizia' ? 0xf5f7fa : 0xc82333,
      roughness: 0.32,
    });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.14, l * 0.88), stripeMat);
    stripe.position.set(0, 0.66, 0);
    bodyGroup.add(roofCap, stripe);

    const barY = h + 0.12;
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.24), darkTrimMat);
    barBase.position.set(0, barY - 0.02, cabZ + 0.15);
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: model === 'polizia' ? 0x60a5fa : 0xef4444,
      emissive: model === 'polizia' ? 0x3b82f6 : 0xdc2626,
      emissiveIntensity: 0.35,
      roughness: 0.15,
    });
    sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), blueMat);
    sirenBlue.position.set(-0.24, barY + 0.04, cabZ + 0.15);
    sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.22), redMat);
    sirenRed.position.set(0.24, barY + 0.04, cabZ + 0.15);
    bodyGroup.add(barBase, sirenBlue, sirenRed);
  } else if (model === 'suv' || model === 'wagon') {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, cabL * 0.88), chromeMat);
      rail.position.set(side * (w * 0.36), h + 0.04, cabZ);
      bodyGroup.add(rail);
    }
  }

  return {
    group,
    bodyGroup,
    paintMaterials,
    wheels,
    sirenRed,
    sirenBlue,
    headlights,
    taillights,
    shadowDisc,
  };
}

export function createPedVisual(
  shirtHex: number,
  pantsHex: number,
  skinHex: number,
  hairHex: number,
  role: 'player' | 'civ' | 'cop' | 'swat',
): PedVisual {
  ensureShared();
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const shadowDisc = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  shadowDisc.scale.set(0.56, 1, 0.56);
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.76 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.84 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.86 });
  const flashMaterials = [shirtMat, pantsMat, skinMat];

  // Articulated Rounded Legs (Capsule thigh/shin + sculpted sneaker/shoe)
  const makeLeg = (xOff: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.84, 0);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.56, 5, 8), pantsMat);
    limb.position.y = -0.36;
    limb.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.25), shoeMat);
    shoe.position.set(0, -0.78, 0.04);
    leg.add(limb, shoe);
    return leg;
  };
  const legL = makeLeg(-0.11);
  const legR = makeLeg(0.11);
  bodyPivot.add(legL, legR);

  // Contoured Humanoid Torso (Tapered shoulders + waist + neck)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.58, 10), shirtMat);
  torso.scale.set(1.06, 1, 0.65);
  torso.position.set(0, 1.13, 0);
  torso.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), skinMat);
  neck.position.set(0, 1.44, 0);
  bodyPivot.add(torso, neck);

  if (role === 'swat') {
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.44, 10), darkTrimMat);
    vest.scale.set(1.05, 1, 0.75);
    vest.position.set(0, 1.15, 0);
    bodyPivot.add(vest);
  } else if (role === 'cop') {
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 10), darkTrimMat);
    belt.scale.set(1.05, 1, 0.72);
    belt.position.set(0, 0.87, 0);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.04), chromeMat);
    badge.position.set(0.1, 1.24, 0.14);
    bodyPivot.add(belt, badge);
  } else if (role === 'player') {
    // Signature open jacket lapels for the Neapolitan protagonist
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 12), darkTrimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.41, 0);
    bodyPivot.add(collar);
  }

  // Sculpted Rounded Head + Hair / Sunglasses / Cap / SWAT Helmet
  const head = new THREE.Group();
  head.position.set(0, 1.58, 0);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skinMat);
  cranium.scale.set(0.92, 1.08, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  if (role === 'swat') {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), darkTrimMat);
    helmet.position.set(0, 0.02, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), glassMat);
    visor.position.set(0, 0.02, 0.12);
    head.add(helmet, visor);
  } else if (role === 'cop') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.09, 10), shirtMat);
    cap.position.set(0, 0.12, 0.01);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.12), darkTrimMat);
    brim.position.set(0, 0.085, 0.13);
    head.add(cap, brim);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.142, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 0.02, -0.01);
    head.add(hair);
    if (role === 'player') {
      const shades = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), darkTrimMat);
      shades.position.set(0, 0.02, 0.125);
      head.add(shades);
    }
  }
  bodyPivot.add(head);

  // Rounded Articulated Arms
  const makeArm = (xOff: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(xOff, 1.36, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 4, 8), shirtMat);
    sleeve.position.y = -0.21;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), skinMat);
    hand.position.y = -0.46;
    arm.add(sleeve, hand);
    return arm;
  };
  const armL = makeArm(-0.27);
  const armR = makeArm(0.27);
  bodyPivot.add(armL, armR);

  // 3D Weapon meshes attached to right hand
  const gunPistol = new THREE.Group();
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.24), gunMetalMat);
  pSlide.position.set(0, 0.03, 0.12);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.12, 0.07), darkTrimMat);
  pGrip.position.set(0, -0.04, 0.03);
  gunPistol.add(pSlide, pGrip);
  gunPistol.position.set(0, -0.48, 0.08);
  gunPistol.visible = false;
  armR.add(gunPistol);

  const gunSmg = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.4), gunMetalMat);
  sBody.position.set(0, 0.03, 0.18);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.06), darkTrimMat);
  sMag.position.set(0, -0.09, 0.18);
  gunSmg.add(sBody, sMag);
  gunSmg.position.set(0, -0.48, 0.08);
  gunSmg.visible = false;
  armR.add(gunSmg);

  const gunShotgun = new THREE.Group();
  const shBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.66), gunMetalMat);
  shBarrel.position.set(0, 0.04, 0.3);
  const shStock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.09, 0.26), gunWoodMat);
  shStock.position.set(0, 0.01, -0.08);
  gunShotgun.add(shBarrel, shStock);
  gunShotgun.position.set(0, -0.48, 0.08);
  gunShotgun.visible = false;
  armR.add(gunShotgun);

  return {
    group,
    bodyPivot,
    head,
    armL,
    armR,
    legL,
    legR,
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

  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2c6fb8, roughness: 0.28, metalness: 0.38 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0f3f7, roughness: 0.32, metalness: 0.15 });

  const cabin = new THREE.Mesh(new THREE.CapsuleGeometry(1.05, 2.6, 8, 12), hullMat);
  cabin.rotation.x = Math.PI / 2;
  cabin.position.set(0, 0.2, 0.2);
  const noseGlass = new THREE.Mesh(new THREE.SphereGeometry(0.98, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glassMat);
  noseGlass.rotation.x = Math.PI / 2;
  noseGlass.position.set(0, 0.25, 1.55);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.24, 3.4), whiteMat);
  stripe.position.set(0, -0.05, 0.2);
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 5.4, 8), hullMat);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 0.35, -4.2);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.4, 0.9), whiteMat);
  tailFin.position.set(0, 0.85, -6.8);

  for (const s of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 6), darkTrimMat);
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
