import {
  buildContinuousCampaniaTile,
  campaniaCoastZ,
  isCampaniaWater,
} from './campaniaWorld';
import {
  type OsmBuilding,
  type OsmPark,
  type OsmParsedTile,
  type OsmPlaza,
  type OsmRoad,
} from './osmService';
import { coastZAtX, distXZ } from './rules';
import type {
  LandmarkPlacement,
  Lane,
  OsmCoastMode,
  OsmLoadSource,
  OsmPoint,
  OsmZoneMeta,
  ShopDef,
  Vec3,
  WalkNode,
  WorldBox,
} from './types';

export interface BuildingDef {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  levels: number;
  footprint: OsmPoint[];
  orientationRad: number;
  style: OsmBuilding['style'];
  roofStyle: OsmBuilding['roofStyle'];
  hasBalconies?: boolean;
  tint: number;
  district: string;
  name?: string;
}

export interface TreeDef {
  x: number;
  z: number;
  kind: 'palm' | 'pine' | 'cypress';
  scale: number;
}

export interface LampDef {
  x: number;
  z: number;
  yaw: number;
}

export interface LaundryLineDef {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  y: number;
}

export interface ContainerDef {
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: number;
}

export interface CafeDef {
  x: number;
  z: number;
  yaw: number;
  color: number;
}

export interface BoatDef {
  x: number;
  z: number;
  yaw: number;
  hullColor: number;
  accentColor: number;
  phase: number;
}

export interface CityLayout {
  roadXs: number[];
  roadZs: number[];
  roadHalfWidth: number;
  buildings: BuildingDef[];
  plazas: OsmPlaza[];
  landmarks: LandmarkPlacement[];
  boxes: WorldBox[];
  lanes: Lane[];
  walkNodes: WalkNode[];
  shops: ShopDef[];
  trees: TreeDef[];
  lamps: LampDef[];
  laundryLines: LaundryLineDef[];
  containers: ContainerDef[];
  cafes: CafeDef[];
  boats: BoatDef[];
  spawnPos: Vec3;
  spawnYaw: number;
  hospitalPos: Vec3;
  questuraPos: Vec3;
  donTotoPos: Vec3;
  gunShopPos: Vec3;
  resprayPos: Vec3;
  exportPos: Vec3;
  stashes: Vec3[];
  zoneMeta: OsmZoneMeta;
  coastMode: OsmCoastMode;
  islandRadius?: number;
  osmSource: OsmLoadSource;
  osmRoads?: OsmRoad[];
  osmParks?: OsmPark[];
  osmStats: {
    streets: number;
    buildings: number;
    pois: number;
  };
  isContinuousWorld?: boolean;
  worldHalfX?: number;
  worldMinZ?: number;
  worldMaxZ?: number;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Default flagship startup layout: ONE SINGLE CONTINUOUS SEAMLESS CAMPANIA OPEN WORLD
 * uniting Napoli (Plebiscito, Lungomare, Castel dell'Ovo, Maschio Angioino, Via Toledo,
 * Quartieri Spagnoli, Spaccanapoli, Duomo, Vomero/Sant'Elmo, Capodimonte, Posillipo),
 * Campi Flegrei, Area Vesuviana (Pompei/Vesuvio/Sorrento), Provincia di Caserta
 * (Viale Carlo III, Reggia, Acquedotto Carolino, Casertavecchia, Aversa, S.M.C.V.),
 * and Gulf Islands (Capri, Ischia, Procida) without section cuts or loading walls.
 */
export function buildCityLayout(_seed = 80121): CityLayout {
  const tile = buildContinuousCampaniaTile();
  return buildCityLayoutFromOsm(tile);
}

/**
 * Converts ANY parsed 1:1 OpenStreetMap tile (continuous Campania world, live Overpass API,
 * or curated blueprint) into a complete playable 3D CityLayout.
 */
export function buildCityLayoutFromOsm(tile: OsmParsedTile): CityLayout {
  const zone = tile.zone;
  const rng = seededRandom(zone.tileCoord.x * 31 + zone.tileCoord.y * 17 + 1337);
  const isContinuous = zone.shortLabel === 'Campania Continua';
  const islandRadius = tile.islandRadius;
  const isIsland = !isContinuous && zone.coastMode === 'island' && typeof islandRadius === 'number';
  const isCoastal = isContinuous || zone.coastMode === 'coastal';

  const insideLand = (x: number, z: number, margin = 10): boolean => {
    if (isContinuous) {
      if (Math.abs(x) > 740 - margin || z < -1220 + margin || z > 540 - margin) return false;
      return !isCampaniaWater(x, z);
    }
    if (Math.abs(x) > 235 - margin || Math.abs(z) > 235 - margin) return false;
    if (isIsland) return Math.hypot(x, z) < (islandRadius ?? 174) - margin;
    if (isCoastal) return z < coastZAtX(x) - margin;
    return true;
  };

  const roadXs: number[] = [];
  const roadZs: number[] = [];
  const roadHalfWidth = isIsland ? 4.4 : 5.4;

  const lanes: Lane[] = [];
  let nextLaneId = 0;

  const walkNodes: WalkNode[] = [];
  const addWalkNode = (x: number, z: number): number => {
    for (let i = 0; i < walkNodes.length; i++) {
      if (distXZ(walkNodes[i].x, walkNodes[i].z, x, z) < 12) return i;
    }
    const id = walkNodes.length;
    walkNodes.push({ id, x, z, neighbors: [] });
    return id;
  };

  // 1) Build bidirectional traffic lanes & pedestrian sidewalk graph directly from OSM road polylines
  for (const road of tile.roads) {
    const pts = road.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = distXZ(a.x, a.z, b.x, b.z);
      if (len < 6) continue;
      if (!insideLand((a.x + b.x) * 0.5, (a.z + b.z) * 0.5, 4)) continue;

      const dx = (b.x - a.x) / len;
      const dz = (b.z - a.z) / len;
      const nx = -dz;
      const nz = dx;
      const offset = Math.min(2.6, road.width * 0.27);

      // Driveable vehicular lanes (skip narrow pedestrian-only alleys for cars)
      if (road.highway !== 'pedestrian' || road.width >= 6.5) {
        lanes.push({
          id: nextLaneId++,
          ax: a.x + nx * offset,
          az: a.z + nz * offset,
          bx: b.x + nx * offset,
          bz: b.z + nz * offset,
          dx,
          dz,
          len,
          speed: road.speedLimit,
          next: [],
        });
        lanes.push({
          id: nextLaneId++,
          ax: b.x - nx * offset,
          az: b.z - nz * offset,
          bx: a.x - nx * offset,
          bz: a.z - nz * offset,
          dx: -dx,
          dz: -dz,
          len,
          speed: road.speedLimit,
          next: [],
        });
      }

      // Sidewalk nodes flanking the road
      const sideOff = road.width * 0.5 + 1.6;
      const wa = addWalkNode(a.x + nx * sideOff, a.z + nz * sideOff);
      const wb = addWalkNode(b.x + nx * sideOff, b.z + nz * sideOff);
      if (wa !== wb) {
        if (!walkNodes[wa].neighbors.includes(wb)) walkNodes[wa].neighbors.push(wb);
        if (!walkNodes[wb].neighbors.includes(wa)) walkNodes[wb].neighbors.push(wa);
      }
    }
  }

  // Ensure minimum loop lanes exist even on sparse rural OSM extracts
  if (lanes.length < 4) {
    const r = isIsland ? 74 : 96;
    const loopPts = [
      { x: -r, z: -r },
      { x: r, z: -r },
      { x: r, z: r },
      { x: -r, z: r },
    ];
    for (let i = 0; i < 4; i++) {
      const a = loopPts[i];
      const b = loopPts[(i + 1) % 4];
      const len = distXZ(a.x, a.z, b.x, b.z);
      lanes.push({
        id: nextLaneId++,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        dx: (b.x - a.x) / len,
        dz: (b.z - a.z) / len,
        len,
        speed: 12,
        next: [],
      });
    }
  }

  // Link lane endpoints cleanly to outgoing intersections
  for (const lane of lanes) {
    for (const cand of lanes) {
      if (cand.id === lane.id) continue;
      if (distXZ(lane.bx, lane.bz, cand.ax, cand.az) < 18) {
        const dot = lane.dx * cand.dx + lane.dz * cand.dz;
        if (dot > -0.6) lane.next.push(cand.id);
      }
    }
    if (lane.next.length === 0) {
      let bestId = (lane.id + 1) % lanes.length;
      let bestD = Infinity;
      for (const cand of lanes) {
        if (cand.id === lane.id) continue;
        const d = distXZ(lane.bx, lane.bz, cand.ax, cand.az);
        if (d < bestD) {
          bestD = d;
          bestId = cand.id;
        }
      }
      lane.next.push(bestId);
    }
  }

  if (walkNodes.length < 10) {
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 42;
      addWalkNode(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    for (let i = 0; i < walkNodes.length; i++) {
      const next = (i + 1) % walkNodes.length;
      const prev = (i - 1 + walkNodes.length) % walkNodes.length;
      walkNodes[i].neighbors.push(next, prev);
    }
  }

  // 2) Hero Spawn Vista: place player on open piazza/avenue directly facing the primary 1:1 landmark!
  let spawnPos: Vec3 = { x: 4, y: 0, z: 18 };
  let spawnYaw = Math.PI; // Default facing North (-Z)
  if (zone.id === 'napoli_centro') {
    // Center-east of Piazza del Plebiscito looking West-Northwest at Basilica di S. Francesco di Paola & Emiciclo!
    spawnPos = { x: 14, y: 0, z: 4 };
    spawnYaw = -Math.PI * 0.56;
  } else if (zone.id === 'caserta_reggia') {
    // Standing on Viale Carlo III looking straight North down Piazza Carlo di Borbone at the Reggia di Caserta!
    spawnPos = { x: 0, y: 0, z: 24 };
    spawnYaw = Math.PI;
  } else if (zone.id === 'capri') {
    spawnPos = { x: 6, y: 0, z: 12 };
    spawnYaw = -Math.PI * 0.72;
  } else if (zone.id === 'procida') {
    spawnPos = { x: 0, y: 0, z: 22 };
    spawnYaw = 0; // Looking South toward Marina Corricella & Mediterranean sea
  }

  // 3) Convert true 1:1 OSM building polygons + landmark footprints into solid world boxes
  const buildings: BuildingDef[] = [];
  const boxes: WorldBox[] = [];
  const landmarks = tile.landmarks ?? [];

  // Register collision boxes for hero landmarks first
  for (const lm of landmarks) {
    let hw = 18;
    let hd = 16;
    let h = 24;
    if (lm.kind === 'reggia_caserta') {
      hw = 48;
      hd = 16;
      h = 28;
    } else if (lm.kind === 'palazzo_reale') {
      hw = 12;
      hd = 37;
      h = 24;
    } else if (lm.kind === 'plebiscito_basilica') {
      hw = 18;
      hd = 24;
      h = 36;
    } else if (lm.kind === 'anfiteatro_campano') {
      hw = 26;
      hd = 22;
      h = 16;
    } else if (lm.kind === 'maschio_angioino') {
      hw = 22;
      hd = 22;
      h = 28;
    } else if (lm.kind === 'castel_dell_ovo') {
      hw = 20;
      hd = 18;
      h = 26;
    } else if (lm.kind === 'capri_faraglioni') {
      continue; // Offshore sea stacks
    }
    boxes.push({
      minX: lm.x - hw,
      minY: 0,
      minZ: lm.z - hd,
      maxX: lm.x + hw,
      maxY: h,
      maxZ: lm.z + hd,
      kind: 'landmark',
      district: lm.name,
    });
  }

  for (const ob of tile.buildings) {
    if (!insideLand(ob.x, ob.z, Math.min(18, Math.max(ob.w, ob.d) * 0.45))) continue;
    // Keep spawn vista completely unobstructed
    if (distXZ(ob.x, ob.z, spawnPos.x, spawnPos.z) < Math.max(ob.w, ob.d) * 0.55 + 14) continue;
    // Avoid overlapping handcrafted 3D hero monuments
    const overlapsLandmark = landmarks.some((lm) => {
      if (lm.kind === 'capri_faraglioni') return false;
      const rad = lm.kind === 'reggia_caserta' ? 54 : lm.kind === 'plebiscito_basilica' ? 44 : 30;
      return distXZ(ob.x, ob.z, lm.x, lm.z) < rad;
    });
    if (overlapsLandmark) continue;

    buildings.push({
      x: ob.x,
      z: ob.z,
      w: ob.w,
      d: ob.d,
      h: ob.h,
      levels: ob.levels,
      footprint: ob.footprint,
      orientationRad: ob.orientationRad,
      style: ob.style,
      roofStyle: ob.roofStyle,
      hasBalconies: ob.hasBalconies,
      tint: ob.tint,
      district: zone.name,
      name: ob.name,
    });

    // Tight collision box from the actual polygon bounds
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of ob.footprint) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (!Number.isFinite(minX)) {
      minX = ob.x - ob.w * 0.5;
      maxX = ob.x + ob.w * 0.5;
      minZ = ob.z - ob.d * 0.5;
      maxZ = ob.z + ob.d * 0.5;
    }
    // Slightly inset polygon AABB so L-shaped/angled buildings don't have invisible wall corners
    const insetX = Math.min(1.2, (maxX - minX) * 0.08);
    const insetZ = Math.min(1.2, (maxZ - minZ) * 0.08);
    boxes.push({
      minX: minX + insetX,
      minY: 0,
      minZ: minZ + insetZ,
      maxX: maxX - insetX,
      maxY: ob.h,
      maxZ: maxZ - insetZ,
      kind: ob.style === 'palace' || ob.style === 'fortress' ? 'landmark' : 'building',
      district: zone.name,
    });
  }

  const findClearSpot = (prefX: number, prefZ: number): Vec3 => {
    for (let r = 0; r <= 44; r += 5) {
      const steps = r === 0 ? 1 : 10;
      for (let i = 0; i < steps; i++) {
        const ang = (i / steps) * Math.PI * 2;
        const x = prefX + Math.cos(ang) * r;
        const z = prefZ + Math.sin(ang) * r;
        if (!insideLand(x, z, 10)) continue;
        const blocked = boxes.some(
          (b) => x > b.minX - 3.5 && x < b.maxX + 3.5 && z > b.minZ - 3.5 && z < b.maxZ + 3.5,
        );
        if (!blocked) return { x, y: 0, z };
      }
    }
    return { x: spawnPos.x + 12, y: 0, z: spawnPos.z + 10 };
  };

  // 4) Extract real OSM POIs for hospital, questura, and local Campanian shops
  const hospPoi = tile.pois.find((p) => p.kind === 'hospital');
  const copPoi = tile.pois.find((p) => p.kind === 'police');
  const shopPois = tile.pois.filter(
    (p) =>
      p.kind === 'bar' ||
      p.kind === 'pizzeria' ||
      p.kind === 'tabacchi' ||
      p.kind === 'alimentari' ||
      p.kind === 'lavanderia',
  );

  const hospitalPos = findClearSpot(hospPoi?.x ?? -84, hospPoi?.z ?? -42);
  const questuraPos = findClearSpot(copPoi?.x ?? 82, copPoi?.z ?? -28);
  const donTotoPos = findClearSpot(-26, 46);
  const gunShopPos = findClearSpot(52, 48);
  const resprayPos = findClearSpot(-66, -64);
  const exportPos = findClearSpot(isIsland ? 24 : 96, isIsland ? 98 : isCoastal ? 94 : 84);

  const shops: ShopDef[] = [];
  const defaultShops: Array<{ name: string; kind: ShopDef['kind']; x: number; z: number }> = [
    { name: `Gran Caffè ${zone.comune}`, kind: 'bar', x: 18, z: -34 },
    { name: `Antica Pizzeria ${zone.comune}`, kind: 'pizzeria', x: -34, z: 46 },
    { name: `Tabacchi ${zone.shortLabel}`, kind: 'tabacchi', x: 42, z: 54 },
    { name: `Alimentari ${zone.shortLabel}`, kind: 'alimentari', x: -58, z: -60 },
    { name: `Lavanderia ${zone.shortLabel}`, kind: 'lavanderia', x: 64, z: 22 },
  ];

  const chosenShops = shopPois.length >= 3 ? shopPois.slice(0, 6) : defaultShops;
  for (let i = 0; i < chosenShops.length; i++) {
    const s = chosenShops[i];
    const clear = findClearSpot(s.x, s.z);
    shops.push({
      id: i,
      name: s.name,
      kind: s.kind as ShopDef['kind'],
      doorX: clear.x,
      doorZ: clear.z,
      insideX: clear.x + 2.4,
      insideZ: clear.z + 2.4,
      yaw: (i * Math.PI) * 0.5,
      robbedAt: -999,
    });
  }

  // 5) Outdoor Italian Café / Pizzeria Umbrella Vignettes near bars, pizzerie & piazze
  const cafes: CafeDef[] = [];
  const umbrellaColors = [0xc94232, 0xf2e8d5, 0x2a6c8e, 0xd48e2a, 0x2f6b47];
  for (let i = 0; i < shops.length; i++) {
    const s = shops[i];
    if (s.kind === 'bar' || s.kind === 'pizzeria') {
      for (let k = 0; k < 2; k++) {
        const cx = s.doorX + (k === 0 ? -2.6 : 2.6);
        const cz = s.doorZ + 2.2;
        if (insideLand(cx, cz, 8)) {
          cafes.push({
            x: cx,
            z: cz,
            yaw: k * 0.7,
            color: umbrellaColors[(i + k) % umbrellaColors.length],
          });
        }
      }
    }
  }
  // Iconic café tables on Piazza del Plebiscito, Piazza Municipio, Capri & Caserta
  if (isContinuous || zone.id === 'napoli_centro' || zone.id === 'capri') {
    for (let i = 0; i < 5; i++) {
      cafes.push({
        x: 24 + i * 5.2,
        z: -34,
        yaw: i * 0.5,
        color: i % 2 === 0 ? 0xf2ead9 : 0xb3382c,
      });
    }
    if (isContinuous) {
      const extraCafeSpots: [number, number, number][] = [
        [152, 42, 0x2a6c8e],
        [164, 42, 0xf2ead9],
        [44, -128, 0xb3382c],
        [52, -128, 0xd48e2a],
        [160, 384, 0x2a6c8e],
        [168, 384, 0xf2ead9],
        [78, -900, 0x2f6b47],
        [112, -900, 0xf2ead9],
      ];
      for (const [cx, cz, col] of extraCafeSpots) {
        cafes.push({ x: cx, z: cz, yaw: cx * 0.1, color: col });
      }
    }
  }

  // 6) Mediterranean Trees (Palms along Lungomare/Islands, Umbrella Pines, Caserta Cypresses)
  const trees: TreeDef[] = [];
  for (const pk of tile.parks) {
    const count = isContinuous ? 22 : 10;
    for (let i = 0; i < count; i++) {
      const tx = pk.x + (rng() - 0.5) * pk.w * 0.84;
      const tz = pk.z + (rng() - 0.5) * pk.d * 0.84;
      if (insideLand(tx, tz, 6)) {
        trees.push({
          x: tx,
          z: tz,
          kind: pk.name?.includes('Caserta') ? 'cypress' : i % 3 === 0 ? 'cypress' : 'pine',
          scale: 0.9 + rng() * 0.5,
        });
      }
    }
  }
  // Cypresses framing the Reggia di Caserta Via d'Acqua & Viale Carlo III!
  if (isContinuous) {
    for (let z = -1020; z >= -1195; z -= 16) {
      trees.push({ x: 76, z, kind: 'cypress', scale: 1.2 });
      trees.push({ x: 114, z, kind: 'cypress', scale: 1.2 });
    }
    for (let z = -560; z >= -875; z -= 28) {
      trees.push({ x: 83, z, kind: 'cypress', scale: 1.05 });
      trees.push({ x: 107, z, kind: 'cypress', scale: 1.05 });
    }
    // Coastal Palm promenade along the continuous Lungomare Caracciolo -> Via Marina!
    for (let x = -420; x <= 320; x += 26) {
      const tz = campaniaCoastZ(x) - 10;
      if (insideLand(x, tz, 4) && Math.abs(x + 95) > 16 && Math.abs(x - 160) > 16) {
        trees.push({ x, z: tz, kind: 'palm', scale: 0.95 + rng() * 0.38 });
      }
    }
  } else {
    if (zone.id === 'caserta_reggia') {
      for (let z = -125; z >= -185; z -= 12) {
        trees.push({ x: -16, z, kind: 'cypress', scale: 1.15 });
        trees.push({ x: 16, z, kind: 'cypress', scale: 1.15 });
      }
    }
    if (isCoastal) {
      for (let x = -168; x <= 168; x += 22) {
        const tz = coastZAtX(x) - 10;
        if (insideLand(x, tz, 4) && Math.abs(x + 42) > 14) {
          trees.push({ x, z: tz, kind: 'palm', scale: 0.95 + rng() * 0.35 });
        }
      }
    }
  }
  const extraTrees = isContinuous ? 110 : 42;
  for (let i = 0; i < extraTrees; i++) {
    const tx = isContinuous ? (rng() - 0.5) * 1150 : Math.cos(rng() * Math.PI * 2) * (36 + rng() * (isIsland ? 116 : 155));
    const tz = isContinuous ? -1080 + rng() * 1480 : Math.sin(rng() * Math.PI * 2) * (36 + rng() * (isIsland ? 116 : 155));
    if (!insideLand(tx, tz, 10)) continue;
    const hit = boxes.some(
      (b) => tx > b.minX - 4 && tx < b.maxX + 4 && tz > b.minZ - 4 && tz < b.maxZ + 4,
    );
    const onPlaza = tile.plazas.some((pl) => distXZ(tx, tz, pl.x, pl.z) < 40);
    if (!hit && !onPlaza) {
      trees.push({
        x: tx,
        z: tz,
        kind: tz < -650 ? (i % 2 === 0 ? 'cypress' : 'pine') : tz > 80 ? 'palm' : 'pine',
        scale: 0.9 + rng() * 0.42,
      });
    }
  }

  // 7) Ornate Neapolitan Cast-Iron Streetlamps strictly along sidewalks (never inside road lanes!)
  const isInsideAnyRoad = (px: number, pz: number): boolean => {
    for (const r of tile.roads) {
      const clearance = r.width * 0.5 + 0.9;
      for (let s = 0; s < r.points.length - 1; s++) {
        const a = r.points[s];
        const b = r.points[s + 1];
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const l2 = vx * vx + vz * vz;
        if (l2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / l2));
        const dx = px - (a.x + vx * t);
        const dz = pz - (a.z + vz * t);
        if (dx * dx + dz * dz < clearance * clearance) return true;
      }
    }
    return false;
  };
  const lamps: LampDef[] = [];
  const maxLamps = isContinuous ? 120 : 46;
  for (let i = 0; i < walkNodes.length; i += 2) {
    if (lamps.length >= maxLamps) break;
    const wn = walkNodes[i];
    if (insideLand(wn.x, wn.z, 8) && !isInsideAnyRoad(wn.x, wn.z)) {
      lamps.push({ x: wn.x, z: wn.z, yaw: (i % 4) * (Math.PI * 0.5) });
    }
  }

  // 8) Authentic Neapolitan Hanging Laundry Lines between close historic palazzi
  const laundryLines: LaundryLineDef[] = [];
  const maxLaundry = isContinuous ? 36 : 22;
  for (let i = 0; i < buildings.length && laundryLines.length < maxLaundry; i++) {
    for (let j = i + 1; j < buildings.length && laundryLines.length < maxLaundry; j++) {
      const a = buildings[i];
      const b = buildings[j];
      const d = distXZ(a.x, a.z, b.x, b.z);
      if (d > 14 && d < 32 && Math.min(a.h, b.h) >= 9) {
        laundryLines.push({
          ax: a.x,
          az: a.z,
          bx: b.x,
          bz: b.z,
          y: Math.min(a.h, b.h) - 2.6,
        });
        break;
      }
    }
  }

  // 9) Harbor Containers near Export point
  const containers: ContainerDef[] = [];
  const contColors = [0xb3382c, 0x265985, 0xc78926, 0x2d6e4c];
  for (let i = 0; i < 4; i++) {
    const cx = exportPos.x + (i % 2 === 0 ? -11 : 11);
    const cz = exportPos.z + (i < 2 ? -8 : 8);
    if (insideLand(cx, cz, 8)) {
      containers.push({
        x: cx,
        y: 0,
        z: cz,
        yaw: i % 2 === 0 ? 0 : Math.PI * 0.5,
        color: contColors[i % contColors.length],
      });
    }
  }

  // 10) Traditional Fishing Boats (Gozzi) bobbing in the Gulf of Naples / Island Harbors
  const boats: BoatDef[] = [];
  const boatColors: Array<[number, number]> = [
    [0xf4f0e8, 0x265f8f],
    [0x245880, 0xf2ede4],
    [0xb83b2e, 0xf4eee0],
    [0x2f6e52, 0xf2c64d],
  ];
  if (isContinuous) {
    for (let i = 0; i < 18; i++) {
      const bx = -460 + i * 54;
      const bz = campaniaCoastZ(bx) + 38 + (i % 3) * 28;
      if (!isCampaniaWater(bx, bz)) continue;
      const [hc, ac] = boatColors[i % boatColors.length];
      boats.push({ x: bx, z: bz, yaw: 0.4 + i * 0.5, hullColor: hc, accentColor: ac, phase: i * 1.1 });
    }
  } else if (isCoastal) {
    for (let i = 0; i < 8; i++) {
      const bx = -135 + i * 38;
      const bz = coastZAtX(bx) + 26 + (i % 3) * 18;
      if (Math.abs(bx + 42) < 28) continue; // Keep Castel dell'Ovo causeway clear
      const [hc, ac] = boatColors[i % boatColors.length];
      boats.push({ x: bx, z: bz, yaw: 0.4 + i * 0.6, hullColor: hc, accentColor: ac, phase: i * 1.1 });
    }
  } else if (isIsland) {
    const rad = (islandRadius ?? 174) + 28;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.25;
      const [hc, ac] = boatColors[i % boatColors.length];
      boats.push({
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad,
        yaw: ang + Math.PI * 0.5,
        hullColor: hc,
        accentColor: ac,
        phase: i * 0.9,
      });
    }
  }

  // 11) 12 Hidden Stashes distributed cleanly across the city
  const stashes: Vec3[] = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + 0.3;
    const rad = isIsland ? 44 + (i % 3) * 32 : 52 + (i % 3) * 44;
    stashes.push(findClearSpot(Math.cos(ang) * rad, Math.sin(ang) * rad));
  }

  return {
    roadXs,
    roadZs,
    roadHalfWidth,
    buildings,
    plazas: tile.plazas,
    landmarks,
    boxes,
    lanes,
    walkNodes,
    shops,
    trees,
    lamps,
    laundryLines,
    containers,
    cafes,
    boats,
    spawnPos,
    spawnYaw,
    hospitalPos,
    questuraPos,
    donTotoPos,
    gunShopPos,
    resprayPos,
    exportPos,
    stashes,
    zoneMeta: zone,
    coastMode: zone.coastMode,
    islandRadius,
    osmSource: tile.source,
    osmRoads: tile.roads,
    osmParks: tile.parks,
    osmStats: {
      streets: tile.roads.length,
      buildings: buildings.length + landmarks.length,
      pois: tile.pois.length,
    },
    isContinuousWorld: isContinuous,
    worldHalfX: isContinuous ? 740 : 235,
    worldMinZ: isContinuous ? -1220 : -235,
    worldMaxZ: isContinuous ? 540 : 235,
  };
}
