import * as THREE from 'three';
import { campaniaCoastZ } from './campaniaWorld';
import type { BuildingDef, CityLayout } from './cityLayout';
import {
  buildCafeTableSet,
  buildCampaniaLandmark,
  buildGozzoBoat,
  buildSculptedVesuvio,
} from './landmarks';
import { coastZAtX, groundHeightAt } from './rules';
import type { ProceduralTextures } from './textures';
import type { OsmPoint } from './types';

export interface BuiltWorld {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  waterMaterial: THREE.MeshPhysicalMaterial;
  beaconRings: Map<string, THREE.Mesh>;
  boatNodes: Array<{ group: THREE.Group; baseY: number; phase: number }>;
  trafficRedMat?: THREE.MeshStandardMaterial;
  trafficGreenMat?: THREE.MeshStandardMaterial;
  lampBulbMat?: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds a true 1:1 extruded polygon geometry from an OSM footprint in XZ meters
 * with proper world-space wall UV coordinates (so windows & stones never stretch!).
 */
function createWorldUvExtrudedGeometry(footprint: OsmPoint[], height: number): THREE.ExtrudeGeometry {
  // Shape sits in XY; after rotateX(-PI/2), shape (x, y) -> world (x, z = -y) and depth -> +Y!
  const shape = new THREE.Shape();
  shape.moveTo(footprint[0].x, -footprint[0].z);
  for (let i = 1; i < footprint.length; i++) {
    shape.lineTo(footprint[i].x, -footprint[i].z);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);

  // Re-project UVs into real world meters: 1 texture tile = 9m wide x 10.5m tall (3 windows x 3 floors)
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  const tileW = 9.0;
  const tileH = 10.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny > 0.65) {
      // Roof / cap face
      uv.setXY(i, x / 8, z / 8);
    } else {
      // Vertical facade wall: project horizontally along dominant tangent
      const u = nx > nz ? z / tileW : x / tileW;
      const v = y / tileH;
      uv.setXY(i, u, v);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a flat horizontal ShapeGeometry from an OSM polygon footprint at y = 0.
 */
function createFlatPolygonGeo(footprint: OsmPoint[], uvScale = 12): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(footprint[0].x, -footprint[0].z);
  for (let i = 1; i < footprint.length; i++) {
    shape.lineTo(footprint[i].x, -footprint[i].z);
  }
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / uvScale, pos.getZ(i) / uvScale);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Offsets a polygon outward slightly for stone plinths & overhanging eaves/cornices.
 */
function scaleFootprintAroundCentroid(footprint: OsmPoint[], cx: number, cz: number, extraMeters: number): OsmPoint[] {
  return footprint.map((p) => {
    const dx = p.x - cx;
    const dz = p.z - cz;
    const len = Math.hypot(dx, dz) || 1;
    return {
      x: p.x + (dx / len) * extraMeters,
      z: p.z + (dz / len) * extraMeters,
    };
  });
}

export function buildNapoliWorld(
  layout: CityLayout,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const beaconRings = new Map<string, THREE.Mesh>();
  const boatNodes: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];

  const isContinuous = Boolean(layout.isContinuousWorld);
  const isIsland = !isContinuous && layout.coastMode === 'island';
  const isInland = !isContinuous && layout.coastMode === 'inland';
  const islandRad = layout.islandRadius ?? 174;
  const cast = !isSoftwareGl;

  // ============================================================================
  // 1) CONTINUOUS CAMPANIA TERRAIN, GULF ISLANDS, HILLS & MONTE VESUVIO
  // ============================================================================
  const landMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: isIsland ? 0xefe7da : 0xddd6c9,
    roughness: 0.88,
    metalness: 0.03,
  });

  if (isContinuous) {
    // Seamless unbroken Campania mainland stretching from Lungomare all the way past Reggia di Caserta & Monti Tifatini!
    const mainlandGeo = new THREE.PlaneGeometry(2400, 1700);
    mainlandGeo.rotateX(-Math.PI / 2);
    const mainlandMesh = new THREE.Mesh(mainlandGeo, landMat);
    mainlandMesh.position.set(0, -0.02, -682);
    mainlandMesh.receiveShadow = true;
    group.add(mainlandMesh);

    // Sculpted limestone/tuff Gulf Island landmasses (Capri, Procida, Ischia) rising naturally from the Sea!
    const islandSpecs: Array<[number, number, number, number]> = [
      [160, 430, 88, 0xd8d0c2],   // Capri
      [-360, 360, 76, 0xb8a388],  // Procida
      [-560, 410, 94, 0xaa957a],  // Ischia
    ];
    for (const [ix, iz, ir, col] of islandSpecs) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(ir, ir + 16, 4.4, 32), landMat);
      top.position.set(ix, -2.22, iz);
      top.receiveShadow = true;
      const cliff = new THREE.Mesh(
        new THREE.CylinderGeometry(ir + 4, ir + 26, 3.6, 28),
        new THREE.MeshStandardMaterial({
          map: textures.fortressStone,
          normalMap: textures.stoneNormal,
          color: col,
          roughness: 0.9,
        }),
      );
      cliff.position.set(ix, -2.8, iz);
      group.add(top, cliff);
    }

    // Scenic stone bridge decks linking Naples Lungomare continuously to Capri, Procida & Ischia!
    const bridgeDeckMat = new THREE.MeshStandardMaterial({
      map: textures.fortressStone,
      normalMap: textures.stoneNormal,
      color: 0xc8bfb0,
      roughness: 0.84,
    });
    const capriCauseway = new THREE.Mesh(new THREE.BoxGeometry(14, 2.0, 230), bridgeDeckMat);
    capriCauseway.position.set(160, -1.0, 268);
    capriCauseway.receiveShadow = true;
    const procidaCauseway = new THREE.Mesh(new THREE.BoxGeometry(14, 2.0, 210), bridgeDeckMat);
    procidaCauseway.position.set(-360, -1.0, 245);
    procidaCauseway.receiveShadow = true;
    const ischiaLink = new THREE.Mesh(new THREE.BoxGeometry(175, 2.0, 14), bridgeDeckMat);
    ischiaLink.position.set(-450, -1.0, 385);
    ischiaLink.receiveShadow = true;
    group.add(capriCauseway, procidaCauseway, ischiaLink);
  } else if (isIsland) {
    const islandGeo = new THREE.CylinderGeometry(islandRad, islandRad + 22, 5.2, 40);
    const islandMesh = new THREE.Mesh(islandGeo, landMat);
    islandMesh.position.set(0, -2.62, 0);
    islandMesh.receiveShadow = true;
    group.add(islandMesh);

    const cliffMat = new THREE.MeshStandardMaterial({
      map: textures.fortressStone,
      normalMap: textures.stoneNormal,
      color: layout.zoneMeta.id === 'capri' ? 0xd9d0c1 : 0xa39178,
      roughness: 0.9,
    });
    const cliffRim = new THREE.Mesh(new THREE.CylinderGeometry(islandRad + 5, islandRad + 30, 3.6, 32), cliffMat);
    cliffRim.position.set(0, -2.9, 0);
    group.add(cliffRim);
  } else if (isInland) {
    const landGeo = new THREE.PlaneGeometry(1100, 1100);
    landGeo.rotateX(-Math.PI / 2);
    const landMesh = new THREE.Mesh(landGeo, landMat);
    landMesh.position.set(0, -0.02, 0);
    landMesh.receiveShadow = true;
    group.add(landMesh);
  } else {
    const landGeo = new THREE.PlaneGeometry(1100, 820);
    landGeo.rotateX(-Math.PI / 2);
    const landMesh = new THREE.Mesh(landGeo, landMat);
    landMesh.position.set(0, -0.02, -255);
    landMesh.receiveShadow = true;
    group.add(landMesh);
  }

  // Rolling Campanian Hills, Monti Tifatini, Posillipo/Vomero Ridges & Sculpted Monte Vesuvio!
  const hillsGroup = new THREE.Group();
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x3d5835,
    bumpMap: textures.bumpNoise,
    bumpScale: 0.35,
    roughness: 0.94,
    metalness: 0.02,
  });
  const tuffRockMat = new THREE.MeshStandardMaterial({
    map: textures.fortressStone,
    normalMap: textures.stoneNormal,
    color: 0x9b8970,
    roughness: 0.9,
    metalness: 0.03,
  });

  if (isContinuous) {
    // Authentic Campanian mountain ring: Monti Tifatini behind Caserta, Posillipo/Camaldoli West, Monti Lattari South-East!
    const ridges: Array<[number, number, number, number, number]> = [
      [-680, 95, -440, 240, 260],  // Camaldoli / Campi Flegrei rim
      [-480, 118, -1350, 320, 220], // Colline di Capua
      [110, 155, -1420, 420, 240],  // Monti Tifatini behind Reggia di Caserta
      [540, 140, -1320, 310, 240],  // Monte Virgo / Casertavecchia ridge
      [780, 125, 420, 280, 260],    // Monti Lattari / Penisola Sorrentina
    ];
    for (const [rx, rh, rz, sx, sz] of ridges) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        hillMat,
      );
      dome.scale.set(sx, rh, sz);
      dome.position.set(rx, -3, rz);
      hillsGroup.add(dome);
    }

    const vesuvio = buildSculptedVesuvio();
    vesuvio.scale.setScalar(1.38);
    vesuvio.position.set(760, -2, -65);
    hillsGroup.add(vesuvio);
  } else if (!isIsland) {
    const ridges: Array<[number, number, number, number, number]> = [
      [-310, 42, -130, 115, 165],
      [-300, 52, 40, 105, 145],
      [-210, 58, -360, 160, 120],
      [0, 74, -390, 210, 130],
      [220, 62, -360, 175, 125],
    ];
    for (const [rx, rh, rz, sx, sz] of ridges) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        hillMat,
      );
      dome.scale.set(sx, rh, sz);
      dome.position.set(rx, -2, rz);
      hillsGroup.add(dome);
    }

    const vesuvio = buildSculptedVesuvio();
    vesuvio.position.set(450, -2, 235);
    hillsGroup.add(vesuvio);
  } else {
    const reefMat = new THREE.MeshStandardMaterial({ color: 0x9e9280, roughness: 0.88 });
    const reefs: Array<[number, number, number, number]> = [
      [-islandRad - 75, 22, -islandRad * 0.45, 24],
      [-islandRad - 55, 15, islandRad * 0.58, 18],
      [islandRad + 72, 18, -islandRad * 0.55, 20],
    ];
    for (const [rx, rh, rz, rr] of reefs) {
      const reef = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 1), reefMat);
      reef.scale.set(1.2, rh / rr, 0.95);
      reef.position.set(rx, rh * 0.3, rz);
      hillsGroup.add(reef);
    }
  }
  group.add(hillsGroup);

  // GOLFO DI NAPOLI / TYRRHENIAN SEA — Realistic Physical Water with Normal-Mapped Ripples & Clearcoat Sky Reflection!
  const waterGeo = new THREE.PlaneGeometry(isContinuous ? 4800 : 2400, isContinuous ? 4800 : 2400);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMaterial = new THREE.MeshPhysicalMaterial({
    color: isIsland ? 0x0e6d8f : 0x105575,
    emissive: 0x041a2b,
    emissiveIntensity: 0.28,
    roughness: 0.14,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.position.set(isIsland ? 0 : 40, isInland ? -14 : -0.85, isIsland ? 0 : isContinuous ? 1280 : 480);
  waterMesh.visible = !isInland;
  group.add(waterMesh);

  // Lungomare stone seawall & promenade balustrade
  const quayMat = new THREE.MeshStandardMaterial({
    map: textures.fortressStone,
    normalMap: textures.stoneNormal,
    color: 0xd9d2c4,
    roughness: 0.84,
  });
  if (!isIsland && !isInland) {
    const startX = isContinuous ? -540 : -224;
    const endX = isContinuous ? 460 : 224;
    const stepX = isContinuous ? 24 : 16;
    for (let x = startX; x < endX; x += stepX) {
      const cz = isContinuous ? campaniaCoastZ(x + stepX * 0.5) : coastZAtX(x + stepX * 0.5);
      const block = new THREE.Mesh(new THREE.BoxGeometry(stepX + 0.5, 2.2, 24), quayMat);
      block.position.set(x + stepX * 0.5, -1.05, cz - 11.5);
      block.receiveShadow = true;
      group.add(block);
      const leaveOpening = isContinuous
        ? Math.abs(x + 95) < 16 || Math.abs(x - 160) < 16 || Math.abs(x + 360) < 16
        : Math.abs(x + 42) < 12;
      if (!leaveOpening) {
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(stepX + 0.2, 0.85, 0.65), tuffRockMat);
        parapet.position.set(x + stepX * 0.5, 0.42, cz - 0.6);
        group.add(parapet);
      }
    }
  }

  // ============================================================================
  // 2) REAL 1:1 PIAZZE, PARKS & NORMAL-MAPPED ROADS (1:1 BASOLATO + ASPHALT + CROSSWALKS)
  // ============================================================================
  const plazaTravertineMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xeae3d4,
    roughness: 0.78,
  });
  const plazaBasolatoMat = new THREE.MeshStandardMaterial({
    map: textures.basolato,
    normalMap: textures.basolatoNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    color: 0xc8c5be,
    roughness: 0.7,
    metalness: 0.08,
  });

  for (const pl of layout.plazas) {
    if (pl.footprint.length < 3) continue;
    // Realistic 1:1 stone tile scale (3.4m per 512px basolato sheet = authentic ~40cm volcanic slabs!)
    const pGeo = createFlatPolygonGeo(pl.footprint, pl.surface === 'travertine' ? 4.8 : 3.4);
    const pMesh = new THREE.Mesh(
      pGeo,
      pl.surface === 'travertine' ? plazaTravertineMat : plazaBasolatoMat,
    );
    pMesh.position.y = 0.03;
    pMesh.receiveShadow = true;
    group.add(pMesh);
  }

  // Parks & Royal Gardens
  if (layout.osmParks && layout.osmParks.length > 0) {
    const parkMat = new THREE.MeshStandardMaterial({
      color: 0x3b6034,
      bumpMap: textures.bumpNoise,
      bumpScale: 0.12,
      roughness: 0.94,
    });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x254422, roughness: 0.92 });
    for (const pk of layout.osmParks) {
      if (pk.footprint && pk.footprint.length >= 3) {
        const g = createFlatPolygonGeo(pk.footprint, 12);
        const m = new THREE.Mesh(g, parkMat);
        m.position.y = 0.035;
        m.receiveShadow = true;
        group.add(m);
      } else {
        const lawn = new THREE.Mesh(new THREE.PlaneGeometry(pk.w, pk.d), parkMat);
        lawn.rotation.x = -Math.PI / 2;
        lawn.position.set(pk.x, 0.035, pk.z);
        lawn.receiveShadow = true;
        group.add(lawn);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(pk.w, 0.55, 0.7), hedgeMat);
        rim.position.set(pk.x, 0.28, pk.z + pk.d * 0.5);
        group.add(rim);
      }
    }
  }

  // Real 1:1 Normal-Mapped Roads (Basolato Lavico vs Asphalt + Curbstones + Crosswalks)
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.05,
  });
  const basolatoRoadMat = new THREE.MeshStandardMaterial({
    map: textures.basolato,
    normalMap: textures.basolatoNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0xd6d4cf,
    roughness: 0.7,
    metalness: 0.08,
  });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.72 });
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    normalMap: textures.stoneNormal,
    color: 0xbdb5a8,
    roughness: 0.85,
  });

  if (layout.osmRoads && layout.osmRoads.length > 0) {
    for (const r of layout.osmRoads) {
      const mat = r.surface === 'asphalt' ? asphaltMat : basolatoRoadMat;
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 2.2) continue;
        const angle = Math.atan2(b.x - a.x, b.z - a.z);
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;

        const stripGeo = new THREE.PlaneGeometry(r.width, len + r.width * 0.45);
        // Scale UVs proportionally to road length so cobbles/asphalt never stretch
        const uv = stripGeo.attributes.uv;
        const repU = Math.max(1, r.width / 5.5);
        const repV = Math.max(1, len / 6.5);
        for (let k = 0; k < uv.count; k++) {
          uv.setXY(k, uv.getX(k) * repU, uv.getY(k) * repV);
        }
        const strip = new THREE.Mesh(stripGeo, mat);
        strip.rotation.order = 'YXZ';
        strip.rotation.x = -Math.PI / 2;
        strip.rotation.y = angle;
        strip.position.set(mx, 0.045, mz);
        strip.receiveShadow = true;
        group.add(strip);

        // Raised travertine sidewalk curbstones along major avenues
        if (r.width >= 8.0 && len >= 14) {
          const nx = Math.cos(angle);
          const nz = -Math.sin(angle);
          for (const side of [-1, 1]) {
            const curb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, len * 0.92), curbMat);
            curb.position.set(mx + nx * side * (r.width * 0.5 + 0.16), 0.08, mz + nz * side * (r.width * 0.5 + 0.16));
            curb.rotation.y = angle;
            group.add(curb);
          }

          // Dashed center divider line on wide asphalt/primary avenues
          if (r.surface === 'asphalt' || r.highway === 'primary') {
            const dashCount = Math.floor(len / 11);
            for (let d = 0; d < dashCount; d++) {
              const frac = (d + 0.5) / dashCount - 0.5;
              const dx = Math.sin(angle) * (frac * len * 0.85);
              const dz = Math.cos(angle) * (frac * len * 0.85);
              const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 4.2), stripeMat);
              dash.rotation.order = 'YXZ';
              dash.rotation.x = -Math.PI / 2;
              dash.rotation.y = angle;
              dash.position.set(mx + dx, 0.06, mz + dz);
              group.add(dash);
            }
          }
        }
      }
    }
  }

  // ============================================================================
  // 3) HANDCRAFTED 1:1 HERO CAMPANIA LANDMARKS (BASILICA, PALAZZO REALE, REGGIA, ETC.)
  // ============================================================================
  for (const lm of layout.landmarks) {
    const landmarkGroup = buildCampaniaLandmark(lm, textures, isSoftwareGl);
    group.add(landmarkGroup);
  }

  // ============================================================================
  // 4) TRUE 1:1 EXTRUDED POLYGON PALAZZI WITH 3D BALCONIES, CORNICES & ROOFS
  // ============================================================================
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getFacadeMat = (style: BuildingDef['style'], tint: number): THREE.MeshStandardMaterial => {
    const key = `${style}_${tint}`;
    const existing = matCache.get(key);
    if (existing) return existing;
    const map =
      style === 'glass'
        ? textures.glassFacade
        : style === 'terracotta'
          ? textures.terracottaFacade
          : style === 'capri_white'
            ? textures.capriFacade
            : style === 'procida_pastel'
              ? textures.procidaFacade
              : style === 'limestone' || style === 'palace'
                ? textures.limestoneFacade
                : style === 'fortress'
                  ? textures.fortressStone
                  : textures.tuffFacade;
    const isGlass = style === 'glass';
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap: isGlass ? undefined : textures.facadeNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      color: tint,
      roughness: isGlass ? 0.18 : 0.82,
      metalness: isGlass ? 0.34 : 0.04,
    });
    matCache.set(key, mat);
    return mat;
  };

  const roofTerraceMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    color: 0x766e64,
    roughness: 0.92,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    map: textures.roofTile,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xffffff,
    roughness: 0.8,
  });
  const corniceMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    normalMap: textures.stoneNormal,
    color: 0xe6ddd0,
    roughness: 0.76,
  });
  // Photorealistic Ground-Floor Neapolitan Storefront & Piperno Portone Plinth!
  const plinthMat = new THREE.MeshStandardMaterial({
    map: textures.shopfrontFacade,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    color: 0xffffff,
    roughness: 0.8,
    metalness: 0.06,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.42, metalness: 0.65 });
  const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x526e66, roughness: 0.38, metalness: 0.36, clearcoat: 0.3 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x9b553f, roughness: 0.86 });

  // Collect 3D protruding balconies & rooftop props to batch into InstancedMeshes (fast + crisp 3D depth!)
  const balconyMatrices: THREE.Matrix4[] = [];
  const railingMatrices: THREE.Matrix4[] = [];
  const chimneyMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const b of layout.buildings) {
    const gy = isContinuous ? 0 : groundHeightAt(b.x, b.z);
    const hasPoly = b.footprint && b.footprint.length >= 3;
    const wallMat = getFacadeMat(b.style, b.tint);

    if (hasPoly) {
      // A) True 1:1 Extruded OSM Polygon Wall Mass
      const mainGeo = createWorldUvExtrudedGeometry(b.footprint, b.h);
      const mainMesh = new THREE.Mesh(mainGeo, wallMat);
      mainMesh.position.y = gy;
      mainMesh.castShadow = cast;
      mainMesh.receiveShadow = true;
      group.add(mainMesh);

      // B) Ground-floor Neapolitan Storefront / Piperno Plinth (Botteghe, Bar, Portoni)
      const plinthPoly = scaleFootprintAroundCentroid(b.footprint, b.x, b.z, 0.22);
      const plinthH = Math.min(3.4, b.h * 0.32);
      const plinthGeo = createWorldUvExtrudedGeometry(plinthPoly, plinthH);
      // Align vertical UV of shopfront texture cleanly from 0..1 across ground floor height
      const pUv = plinthGeo.attributes.uv;
      const pPos = plinthGeo.attributes.position;
      for (let pi = 0; pi < pPos.count; pi++) {
        pUv.setY(pi, pPos.getY(pi) / Math.max(0.5, plinthH));
      }
      pUv.needsUpdate = true;
      const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
      plinthMesh.position.y = gy;
      plinthMesh.receiveShadow = true;
      group.add(plinthMesh);

      // C) Overhanging Top Architectural Cornice Band (Cornicione)
      const cornicePoly = scaleFootprintAroundCentroid(b.footprint, b.x, b.z, 0.42);
      const corniceGeo = createWorldUvExtrudedGeometry(cornicePoly, 0.65);
      const corniceMesh = new THREE.Mesh(corniceGeo, corniceMat);
      corniceMesh.position.y = gy + b.h - 0.35;
      group.add(corniceMesh);

      // D) Roof Silhouette (Terracotta pitched cap, Mediterranean parapet terrace, or dome)
      if (b.roofStyle === 'dome') {
        const dr = Math.min(b.w, b.d) * 0.26;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(dr, dr * 1.05, 2.8, 16), corniceMat);
        drum.position.set(b.x, gy + b.h + 1.4, b.z);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(dr, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          domeMat,
        );
        dome.position.set(b.x, gy + b.h + 2.7, b.z);
        group.add(drum, dome);
      } else if (b.roofStyle === 'pitched' && b.footprint.length <= 5) {
        const roofR = Math.max(b.w, b.d) * 0.62;
        const pitched = new THREE.Mesh(new THREE.ConeGeometry(roofR, 2.9, 4), roofTileMat);
        pitched.rotation.y = Math.PI / 4 - b.orientationRad;
        pitched.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
        pitched.position.set(b.x, gy + b.h + 1.45, b.z);
        group.add(pitched);
      } else {
        // Flat Mediterranean terrace cap + rooftop parapet & terracotta chimneys
        const capGeo = createFlatPolygonGeo(b.footprint, 8);
        const capMesh = new THREE.Mesh(capGeo, roofTerraceMat);
        capMesh.position.y = gy + b.h + 0.04;
        group.add(capMesh);

        // Add rooftop chimney / solar cistern silhouette
        dummy.position.set(b.x + (b.w * 0.18), gy + b.h + 0.75, b.z - (b.d * 0.14));
        dummy.rotation.set(0, b.orientationRad, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chimneyMatrices.push(dummy.matrix.clone());
      }

      // E) Real 3D Protruding Neapolitan Balconies along the longest polygon edges!
      if (b.hasBalconies && b.h >= 8.5) {
        let edgesAdded = 0;
        for (let ei = 0; ei < b.footprint.length && edgesAdded < 2; ei++) {
          const pA = b.footprint[ei];
          const pB = b.footprint[(ei + 1) % b.footprint.length];
          const eLen = Math.hypot(pB.x - pA.x, pB.z - pA.z);
          if (eLen < 7.5) continue;
          edgesAdded++;

          const ex = (pB.x - pA.x) / eLen;
          const ez = (pB.z - pA.z) / eLen;
          // Outward normal pointing away from building centroid
          let nx = ez;
          let nz = -ex;
          const mx = (pA.x + pB.x) * 0.5;
          const mz = (pA.z + pB.z) * 0.5;
          if (nx * (mx - b.x) + nz * (mz - b.z) < 0) {
            nx = -nx;
            nz = -nz;
          }
          const eYaw = Math.atan2(ex, ez);
          const floors = Math.min(4, Math.max(1, Math.floor((b.h - 3.6) / 3.5)));
          const slots = eLen > 14 ? [-0.26, 0.26] : [0];

          for (let f = 0; f < floors; f++) {
            const by = gy + 4.0 + f * 3.5;
            if (by > gy + b.h - 1.4) break;
            for (const sOff of slots) {
              const bx = mx + ex * (eLen * sOff) + nx * 0.58;
              const bz = mz + ez * (eLen * sOff) + nz * 0.58;

              // Stone slab
              dummy.position.set(bx, by, bz);
              dummy.rotation.set(0, eYaw, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              balconyMatrices.push(dummy.matrix.clone());

              // Iron balustrade above slab
              dummy.position.set(bx + nx * 0.32, by + 0.52, bz + nz * 0.32);
              dummy.updateMatrix();
              railingMatrices.push(dummy.matrix.clone());
            }
          }
        }
      }
    }
  }

  // Batch all 3D protruding balconies, railings & rooftop chimneys into 3 ultra-fast InstancedMeshes!
  if (balconyMatrices.length > 0) {
    const slabGeo = new THREE.BoxGeometry(1.15, 0.2, 2.8);
    const slabInst = new THREE.InstancedMesh(slabGeo, corniceMat, balconyMatrices.length);
    const railGeo = new THREE.BoxGeometry(0.12, 0.92, 2.75);
    const railInst = new THREE.InstancedMesh(railGeo, ironMat, railingMatrices.length);
    for (let i = 0; i < balconyMatrices.length; i++) {
      slabInst.setMatrixAt(i, balconyMatrices[i]);
      railInst.setMatrixAt(i, railingMatrices[i]);
    }
    slabInst.computeBoundingSphere();
    railInst.computeBoundingSphere();
    group.add(slabInst, railInst);
  }

  if (chimneyMatrices.length > 0) {
    const chimGeo = new THREE.BoxGeometry(1.2, 1.5, 1.2);
    const chimInst = new THREE.InstancedMesh(chimGeo, chimneyMat, chimneyMatrices.length);
    for (let i = 0; i < chimneyMatrices.length; i++) {
      chimInst.setMatrixAt(i, chimneyMatrices[i]);
    }
    chimInst.computeBoundingSphere();
    group.add(chimInst);
  }

  // ============================================================================
  // 5) LIVING STREET ATMOSPHERE: CAFÉ UMBRELLAS, HANGING LAUNDRY, BOATS & PORT
  // ============================================================================
  for (const cf of layout.cafes) {
    const set = buildCafeTableSet(cf.color);
    set.position.set(cf.x, groundHeightAt(cf.x, cf.z), cf.z);
    set.rotation.y = cf.yaw;
    group.add(set);
  }

  for (const bt of layout.boats) {
    const boat = buildGozzoBoat(bt.hullColor, bt.accentColor);
    const baseY = -0.82;
    boat.position.set(bt.x, baseY, bt.z);
    boat.rotation.y = bt.yaw;
    group.add(boat);
    boatNodes.push({ group: boat, baseY, phase: bt.phase });
  }

  // Hanging Neapolitan Laundry Lines (panni stesi)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x24262b });
  const clothColors = [0xf5f2ec, 0x3b82c4, 0xd65a47, 0xe8c456, 0x7cb088];
  const clothGeo = new THREE.BoxGeometry(0.72, 0.9, 0.08);
  for (const line of layout.laundryLines) {
    const pts = [new THREE.Vector3(line.ax, line.y, line.az), new THREE.Vector3(line.bx, line.y, line.bz)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, cableMat));
    for (let k = 1; k <= 5; k++) {
      const t = k / 6;
      const colorIdx = Math.abs(k + Math.round(line.ax)) % clothColors.length;
      const mesh = new THREE.Mesh(
        clothGeo,
        new THREE.MeshStandardMaterial({ color: clothColors[colorIdx], roughness: 0.9 }),
      );
      mesh.position.set(
        line.ax + (line.bx - line.ax) * t,
        line.y - 0.55 - Math.sin(t * Math.PI) * 0.45,
        line.az + (line.bz - line.az) * t,
      );
      group.add(mesh);
    }
  }

  // Port Containers & Dockside Crane
  const containerGeo = new THREE.BoxGeometry(8.8, 2.8, 3.0);
  for (const c of layout.containers) {
    const cMat = new THREE.MeshStandardMaterial({
      map: textures.containerMetal,
      color: c.color,
      roughness: 0.58,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(containerGeo, cMat);
    mesh.position.set(c.x, c.y + 1.4, c.z);
    mesh.rotation.y = c.yaw;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (!isInland && !isIsland) {
    const craneGroup = new THREE.Group();
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xd97a26, roughness: 0.52, metalness: 0.28 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18, 1.1), craneMat);
    legL.position.set(-5, 9, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 18, 1.1), craneMat);
    legR.position.set(5, 9, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(12, 1.4, 1.4), craneMat);
    cross.position.set(0, 17.5, 0);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 26), craneMat);
    boom.position.set(0, 18.6, 8);
    craneGroup.add(legL, legR, cross, boom);
    craneGroup.position.set(layout.exportPos.x + 12, 0, layout.exportPos.z + 10);
    group.add(craneGroup);
  }

  // Shop Awnings & Interactive Mission/Shop Ground Rings
  const awningColors: Record<string, number> = {
    lavanderia: 0x3b82c4,
    bar: 0x9e322a,
    pizzeria: 0x2f7d4a,
    tabacchi: 0x3a4878,
    alimentari: 0xc97b2c,
  };
  for (const s of layout.shops) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.35, 2.0),
      new THREE.MeshStandardMaterial({ color: awningColors[s.kind] ?? 0xc97b2c, roughness: 0.72 }),
    );
    awning.position.set(s.doorX, 3.1, s.doorZ);
    awning.rotation.y = s.yaw;
    group.add(awning);
  }

  const addZoneRing = (slot: string, x: number, z: number, radius: number, color: number) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.45, radius, 28),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.08, z);
    group.add(ring);
    beaconRings.set(slot, ring);
  };
  addZoneRing('mission', layout.donTotoPos.x, layout.donTotoPos.z, 2.4, 0xff9933);
  addZoneRing('shop', layout.gunShopPos.x, layout.gunShopPos.z, 2.4, 0x52c47a);
  addZoneRing('respray', layout.resprayPos.x, layout.resprayPos.z, 4.2, 0xb878e6);
  addZoneRing('export', layout.exportPos.x, layout.exportPos.z, 4.8, 0x4cb8e6);

  // ============================================================================
  // 6) REALISTIC BARK-TEXTURED MEDITERRANEAN TREES WITH PER-INSTANCE COLOR VARIATION
  // ============================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, color: 0xffffff, roughness: 0.92 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const pineCanopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
  const cypressMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const tmpCol = new THREE.Color();

  const palms = layout.trees.filter((t) => t.kind === 'palm');
  const pines = layout.trees.filter((t) => t.kind === 'pine');
  const cypresses = layout.trees.filter((t) => t.kind === 'cypress');

  const palmPalette = [0x2f5425, 0x385e2b, 0x284720, 0x3f6630];
  const pinePalette = [0x224024, 0x2b4b2a, 0x1d361f, 0x30522c];
  const cypressPalette = [0x1c341d, 0x233d23, 0x182c19, 0x294426];

  if (palms.length > 0) {
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.34, 6.8, 8), trunkMat, palms.length);
    const frondGeo = new THREE.BoxGeometry(0.48, 0.08, 3.3);
    const frondInst = new THREE.InstancedMesh(frondGeo, palmLeafMat, palms.length * 8);
    let fIdx = 0;
    palms.forEach((t, i) => {
      const y = isContinuous ? 0 : groundHeightAt(t.x, t.z);
      dummy.position.set(t.x, y + 3.4 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0.05, i * 1.1, 0.04);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      tmpCol.setHex(palmPalette[i % palmPalette.length]);
      for (let f = 0; f < 8; f++) {
        const ang = (f / 8) * Math.PI * 2 + i * 0.4;
        dummy.position.set(
          t.x + Math.sin(ang) * 1.5 * t.scale,
          y + (6.65 - (f % 2) * 0.22) * t.scale,
          t.z + Math.cos(ang) * 1.5 * t.scale,
        );
        dummy.rotation.set(0.36 + (f % 2) * 0.14, ang, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        frondInst.setMatrixAt(fIdx, dummy.matrix);
        frondInst.setColorAt(fIdx, tmpCol);
        fIdx++;
      }
    });
    trunkInst.computeBoundingSphere();
    frondInst.computeBoundingSphere();
    if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
    group.add(trunkInst, frondInst);
  }

  if (pines.length > 0) {
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.38, 6.4, 8), trunkMat, pines.length);
    const canopyGeo = new THREE.IcosahedronGeometry(2.5, 1);
    canopyGeo.scale(1.32, 0.44, 1.32);
    const canopyInst = new THREE.InstancedMesh(canopyGeo, pineCanopyMat, pines.length * 3);
    let cIdx = 0;
    pines.forEach((t, i) => {
      const y = isContinuous ? 0 : groundHeightAt(t.x, t.z);
      dummy.position.set(t.x, y + 3.2 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0.03, i * 0.7, 0);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      tmpCol.setHex(pinePalette[i % pinePalette.length]);
      // 3 overlapping asymmetrical umbrella-pine crown lobes (authentic Pino Marittimo!)
      const lobes: [number, number, number, number][] = [
        [0, 6.3, 0, 1.0],
        [0.95, 6.85, -0.55, 0.76],
        [-0.85, 6.65, 0.6, 0.72],
      ];
      for (const [ox, oy, oz, sc] of lobes) {
        dummy.position.set(t.x + ox * t.scale, y + oy * t.scale, t.z + oz * t.scale);
        dummy.scale.set(t.scale * sc, t.scale * sc, t.scale * sc);
        dummy.rotation.set(0, i * 1.1 + ox, 0);
        dummy.updateMatrix();
        canopyInst.setMatrixAt(cIdx, dummy.matrix);
        canopyInst.setColorAt(cIdx, tmpCol);
        cIdx++;
      }
    });
    trunkInst.computeBoundingSphere();
    canopyInst.computeBoundingSphere();
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    group.add(trunkInst, canopyInst);
  }

  if (cypresses.length > 0) {
    // Organic multi-cluster Mediterranean cypresses on bark trunks (zero geometric cones!)
    const cTrunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 2.4, 7), trunkMat, cypresses.length);
    const cLobeGeo = new THREE.IcosahedronGeometry(1.05, 1);
    cLobeGeo.scale(0.78, 1.55, 0.78);
    const cLobeInst = new THREE.InstancedMesh(cLobeGeo, cypressMat, cypresses.length * 4);
    let clIdx = 0;
    const tiers: [number, number, number][] = [
      [2.6, 1.05, 0.0],
      [4.5, 0.92, 0.65],
      [6.4, 0.72, 1.3],
      [8.0, 0.46, 2.1],
    ];
    cypresses.forEach((t, i) => {
      const y = isContinuous ? 0 : groundHeightAt(t.x, t.z);
      dummy.position.set(t.x, y + 1.2 * t.scale, t.z);
      dummy.scale.set(t.scale, t.scale, t.scale);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.updateMatrix();
      cTrunkInst.setMatrixAt(i, dummy.matrix);

      tmpCol.setHex(cypressPalette[i % cypressPalette.length]);
      for (const [ty, radSc, rotOff] of tiers) {
        dummy.position.set(t.x, y + ty * t.scale, t.z);
        dummy.scale.set(t.scale * radSc, t.scale * radSc, t.scale * radSc);
        dummy.rotation.set(0.04, i * 1.1 + rotOff, -0.03);
        dummy.updateMatrix();
        cLobeInst.setMatrixAt(clIdx, dummy.matrix);
        cLobeInst.setColorAt(clIdx, tmpCol);
        clIdx++;
      }
    });
    cTrunkInst.computeBoundingSphere();
    cLobeInst.computeBoundingSphere();
    if (cLobeInst.instanceColor) cLobeInst.instanceColor.needsUpdate = true;
    group.add(cTrunkInst, cLobeInst);
  }

  // ============================================================================
  // 7) ORNATE NEAPOLITAN STREETLAMPS + WORKING TRAFFIC LIGHTS (SEMAFORI)
  // ============================================================================
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.44, metalness: 0.65 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffebc2,
    emissive: 0xffb84d,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  if (layout.lamps.length > 0) {
    const baseInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 1.0, 8), poleMat, layout.lamps.length);
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.13, 5.4, 8), poleMat, layout.lamps.length);
    const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 1.1), poleMat, layout.lamps.length);
    const lanternInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.16, 0.52, 6), lampBulbMat, layout.lamps.length);
    layout.lamps.forEach((l, i) => {
      const gy = isContinuous ? 0 : groundHeightAt(l.x, l.z);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, l.yaw, 0);

      dummy.position.set(l.x, gy + 0.5, l.z);
      dummy.updateMatrix();
      baseInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, gy + 3.1, l.z);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      const ax = Math.sin(l.yaw) * 0.5;
      const az = Math.cos(l.yaw) * 0.5;
      dummy.position.set(l.x + ax, gy + 5.75, l.z + az);
      dummy.updateMatrix();
      armInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x + ax * 1.75, gy + 5.48, l.z + az * 1.75);
      dummy.updateMatrix();
      lanternInst.setMatrixAt(i, dummy.matrix);
    });
    baseInst.computeBoundingSphere();
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    lanternInst.computeBoundingSphere();
    group.add(baseInst, poleInst, armInst, lanternInst);
  }

  // Working Italian Traffic Lights (Semafori) & Zebra Crosswalks at key intersections!
  const trafficRedMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2a1f,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const trafficGreenMat = new THREE.MeshStandardMaterial({
    color: 0x34c759,
    emissive: 0x22c55e,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const intersections: [number, number][] = isContinuous
    ? [
        [0, 62],
        [0, -140],
        [95, 62],
        [95, -140],
        [170, 62],
        [170, -140],
        [-95, 58],
        [95, -720],
        [95, -905],
      ]
    : [
        [0, 52],
        [0, -52],
      ];
  for (const [ix, iz] of intersections) {
    const tfGroup = new THREE.Group();
    tfGroup.position.set(ix + 7.2, 0, iz + 7.2);
    const tPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.6, 8), poleMat);
    tPole.position.y = 2.3;
    const tBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.34), poleMat);
    tBox.position.set(0, 4.1, 0);
    const redLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), trafficRedMat);
    redLens.position.set(0, 4.4, 0.17);
    const greenLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), trafficGreenMat);
    greenLens.position.set(0, 3.8, 0.17);
    tfGroup.add(tPole, tBox, redLens, greenLens);
    group.add(tfGroup);

    // Zebra crosswalk stripes across adjacent road
    for (let s = -2.8; s <= 2.8; s += 1.12) {
      const zStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.8), stripeMat);
      zStrip.rotation.x = -Math.PI / 2;
      zStrip.position.set(ix + s, 0.065, iz + 7.8);
      group.add(zStrip);
    }
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      }
    });
  };

  return { group, waterMesh, waterMaterial, beaconRings, boatNodes, trafficRedMat, trafficGreenMat, lampBulbMat, dispose };
}
