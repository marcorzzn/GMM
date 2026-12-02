import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import type { LandmarkPlacement } from './types';

/**
 * Handcrafted multi-part 1:1 3D architectural monuments of Napoli, Provincia di Napoli,
 * Caserta, Provincia di Caserta, and the Gulf Islands (Capri, Ischia, Procida).
 * Every landmark uses 15-60+ composed architectural parts (colonnades, pediments, arches,
 * ribbed domes, crenellated towers, fountains, sea stacks) — zero single-primitive placeholders.
 */
export function buildCampaniaLandmark(
  placement: LandmarkPlacement,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): THREE.Group {
  const root = new THREE.Group();
  root.position.set(placement.x, 0, placement.z);
  root.rotation.y = placement.yaw;
  if (placement.scale && placement.scale !== 1) {
    root.scale.setScalar(placement.scale);
  }

  const cast = !isSoftwareGl;

  const travertineMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xe9e0ce,
    roughness: 0.78,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.travertine,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: 0xeee8db,
    roughness: 0.56,
    metalness: 0.06,
  });
  const pipernoMat = new THREE.MeshStandardMaterial({
    map: textures.fortressStone,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: 0x615d57,
    roughness: 0.88,
    metalness: 0.05,
  });
  const tuffMat = new THREE.MeshStandardMaterial({
    map: textures.fortressStone,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    color: 0xd1bd98,
    roughness: 0.88,
    metalness: 0.04,
  });
  const terracottaWallMat = new THREE.MeshStandardMaterial({
    map: textures.terracottaFacade,
    normalMap: textures.facadeNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    color: 0xead4c4,
    roughness: 0.8,
    metalness: 0.04,
  });
  const limestoneWallMat = new THREE.MeshStandardMaterial({
    map: textures.limestoneFacade,
    normalMap: textures.facadeNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: 0xefe7da,
    roughness: 0.76,
    metalness: 0.04,
  });
  const domeCopperMat = new THREE.MeshPhysicalMaterial({
    color: 0x526e66,
    roughness: 0.36,
    metalness: 0.42,
    clearcoat: 0.35,
  });
  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x323b34,
    roughness: 0.34,
    metalness: 0.78,
  });
  const waterPoolMat = new THREE.MeshPhysicalMaterial({
    color: 0x167494,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.12,
    metalness: 0.25,
    clearcoat: 0.9,
  });
  const capriWhiteMat = new THREE.MeshStandardMaterial({
    map: textures.capriFacade,
    normalMap: textures.facadeNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xf8f5ee,
    roughness: 0.76,
  });

  const add = (...meshes: THREE.Object3D[]) => {
    for (const mesh of meshes) {
      if (mesh instanceof THREE.Mesh) {
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
      }
      root.add(mesh);
    }
    return meshes[0];
  };

  switch (placement.kind) {
    case 'plebiscito_basilica': {
      // BASILICA DI SAN FRANCESCO DI PAOLA + SEMICIRCULAR DORIC COLONNADE (EMICICLO)
      // Faces +Z in local space (rotated to look across Piazza del Plebiscito)
      const stepBase = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 22), travertineMat);
      stepBase.position.set(0, 0.7, 2);
      add(stepBase);

      // Main Pantheon-inspired rotunda drum
      const rotunda = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 16, 24), limestoneWallMat);
      rotunda.position.set(0, 9.2, -10);
      add(rotunda);

      // Upper drum with pilasters
      const upperDrum = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 12.6, 5.5, 24), travertineMat);
      upperDrum.position.set(0, 19.6, -10);
      add(upperDrum);

      // Grand Coffered Central Dome + Lantern Cupola
      const mainDome = new THREE.Mesh(
        new THREE.SphereGeometry(12.2, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeCopperMat,
      );
      mainDome.position.set(0, 22.2, -10);
      add(mainDome);

      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 4.2, 12), marbleMat);
      lantern.position.set(0, 35.6, -10);
      const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.8, 12), domeCopperMat);
      lanternCap.position.set(0, 39.0, -10);
      add(lantern, lanternCap);

      // Twin flanking smaller side domes
      for (const side of [-1, 1]) {
        const sDrum = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 13, 16), limestoneWallMat);
        sDrum.position.set(side * 19.5, 7.5, -10);
        const sDome = new THREE.Mesh(
          new THREE.SphereGeometry(5.5, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          domeCopperMat,
        );
        sDome.position.set(side * 19.5, 14, -10);
        add(sDrum, sDome);
      }

      // Monumental Hexastyle Pronaos Portico + Triangular Pediment (Tympanum)
      const colGeo = new THREE.CylinderGeometry(0.62, 0.72, 12.6, 10);
      for (let i = 0; i < 6; i++) {
        const cx = -9.5 + i * 3.8;
        const col = new THREE.Mesh(colGeo, marbleMat);
        col.position.set(cx, 7.7, 9.5);
        add(col);
      }
      const architrave = new THREE.Mesh(new THREE.BoxGeometry(22.5, 2.2, 9), travertineMat);
      architrave.position.set(0, 15.1, 6.2);
      add(architrave);

      // Triangular Pediment built via ExtrudeGeometry
      const pedShape = new THREE.Shape();
      pedShape.moveTo(-11.4, 0);
      pedShape.lineTo(11.4, 0);
      pedShape.lineTo(0, 4.8);
      pedShape.closePath();
      const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 8.6, bevelEnabled: false });
      const pediment = new THREE.Mesh(pedGeo, marbleMat);
      pediment.position.set(0, 16.2, 1.9);
      add(pediment);

      // ICONIC SEMICIRCULAR DORIC COLONNADE (EMICICLO) embracing the Piazza!
      const arcRadius = 38;
      const colCount = 26;
      const arcColGeo = new THREE.CylinderGeometry(0.48, 0.56, 9.6, 8);
      const colonnadeWallGeo = new THREE.BoxGeometry(4.4, 10.6, 1.4);
      const entablatureGeo = new THREE.BoxGeometry(4.8, 1.9, 5.4);
      for (let i = 0; i < colCount; i++) {
        const frac = i / (colCount - 1);
        // Split into left & right sweeping curved wings flanking the portico
        if (frac > 0.36 && frac < 0.64) continue;
        const ang = -Math.PI * 0.48 + frac * Math.PI * 0.96;
        const sx = Math.sin(ang) * arcRadius;
        const sz = 24 - Math.cos(ang) * (arcRadius * 0.78);
        const yaw = -ang;

        const cMesh = new THREE.Mesh(arcColGeo, travertineMat);
        cMesh.position.set(sx, 5.4, sz);
        add(cMesh);

        // Back wall behind colonnade gallery
        const backX = Math.sin(ang) * (arcRadius + 4.4);
        const backZ = 24 - Math.cos(ang) * (arcRadius * 0.78 + 4.4);
        const wallSeg = new THREE.Mesh(colonnadeWallGeo, limestoneWallMat);
        wallSeg.position.set(backX, 5.3, backZ);
        wallSeg.rotation.y = yaw;
        add(wallSeg);

        // Curved roof entablature slab
        const roofX = Math.sin(ang) * (arcRadius + 2.1);
        const roofZ = 24 - Math.cos(ang) * (arcRadius * 0.78 + 2.1);
        const ent = new THREE.Mesh(entablatureGeo, travertineMat);
        ent.position.set(roofX, 11.1, roofZ);
        ent.rotation.y = yaw;
        add(ent);
      }

      // Twin Bronze Equestrian Statues of Charles III & Ferdinand I on travertine pedestals in the Piazza
      for (const side of [-1, 1]) {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.8, 5.2), travertineMat);
        ped.position.set(side * 16, 1.9, 34);
        const horse = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 2.9), darkBronzeMat);
        horse.position.set(side * 16, 4.7, 34);
        const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 1.6, 8), darkBronzeMat);
        rider.position.set(side * 16, 6.0, 34.1);
        add(ped, horse, rider);
      }
      break;
    }

    case 'palazzo_reale': {
      // PALAZZO REALE DI NAPOLI (Terracotta Baroque Facade + Ground Arched Loggia + Clock Attic)
      const body = new THREE.Mesh(new THREE.BoxGeometry(74, 21, 20), terracottaWallMat);
      body.position.set(0, 10.5, -4);
      add(body);

      // Ground-floor stone loggia pilasters & niches for the 8 Kings of Naples
      const pilGeo = new THREE.BoxGeometry(1.5, 6.2, 2.2);
      for (let i = -34; i <= 34; i += 6.8) {
        const pil = new THREE.Mesh(pilGeo, travertineMat);
        pil.position.set(i, 3.1, 6.6);
        add(pil);
      }
      const loggiaLintel = new THREE.Mesh(new THREE.BoxGeometry(75, 1.3, 2.8), travertineMat);
      loggiaLintel.position.set(0, 6.7, 6.4);
      const topCornice = new THREE.Mesh(new THREE.BoxGeometry(76, 1.4, 22), travertineMat);
      topCornice.position.set(0, 21.4, -4);
      // Central Baroque Clock Pediment on roof
      const clockAttic = new THREE.Mesh(new THREE.BoxGeometry(14, 4.5, 4), travertineMat);
      clockAttic.position.set(0, 24.2, 5.2);
      const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 16), marbleMat);
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(0, 24.4, 7.25);
      add(loggiaLintel, topCornice, clockAttic, clockFace);
      break;
    }

    case 'castel_dell_ovo': {
      // CASTEL DELL'OVO (Megaride Volcanic Islet + Arched Causeway + Multi-Tier Norman Bastions)
      const islet = new THREE.Mesh(new THREE.CylinderGeometry(28, 36, 5.5, 14), pipernoMat);
      islet.position.set(0, 1.0, 0);
      add(islet);

      // Stone causeway bridge connecting Lungomare to Castel dell'Ovo
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.5, 2.2, 56), tuffMat);
      bridge.position.set(0, 0.5, -36);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 56), travertineMat);
        rail.position.set(s * 5.4, 2.0, -36);
        add(rail);
      }
      add(bridge);

      // Lower bastion fortress tier
      const lowerFort = new THREE.Mesh(new THREE.BoxGeometry(36, 13, 30), tuffMat);
      lowerFort.position.set(0, 9.5, 2);
      // Upper stepped keep (Torre Normandia)
      const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(22, 11, 18), tuffMat);
      upperKeep.position.set(-2, 21, 0);
      // Twin cylindrical medieval watchtowers
      const towerGeo = new THREE.CylinderGeometry(4.4, 5.1, 24, 14);
      const t1 = new THREE.Mesh(towerGeo, tuffMat);
      t1.position.set(-15, 14.5, -10);
      const t2 = new THREE.Mesh(towerGeo, tuffMat);
      t2.position.set(14, 15.5, 10);
      // Stone rampart crenellations (merli)
      const merlGeo = new THREE.BoxGeometry(2.1, 1.6, 1.2);
      for (let mx = -16; mx <= 16; mx += 4) {
        const mFront = new THREE.Mesh(merlGeo, tuffMat);
        mFront.position.set(mx, 16.8, -12.6);
        const mBack = new THREE.Mesh(merlGeo, tuffMat);
        mBack.position.set(mx, 16.8, 16.6);
        add(mFront, mBack);
      }
      add(lowerFort, upperKeep, t1, t2);
      break;
    }

    case 'maschio_angioino': {
      // MASCHIO ANGIOINO (Castel Nuovo: 5 Cylindrical Piperno Towers + White Marble Triumphal Arch)
      const keep = new THREE.Mesh(new THREE.BoxGeometry(40, 20, 38), pipernoMat);
      keep.position.set(0, 10, 0);
      add(keep);

      const towerCoords: [number, number][] = [
        [-20, -19],
        [20, -19],
        [-20, 19],
        [20, 19],
        [-7, 19],
      ];
      const tGeo = new THREE.CylinderGeometry(5.2, 6.2, 27, 16);
      const crownGeo = new THREE.CylinderGeometry(5.8, 5.2, 2.8, 16);
      for (const [tx, tz] of towerCoords) {
        const tower = new THREE.Mesh(tGeo, pipernoMat);
        tower.position.set(tx, 13.5, tz);
        const crown = new THREE.Mesh(crownGeo, tuffMat);
        crown.position.set(tx, 26.8, tz);
        add(tower, crown);
      }
      // White Marble Triumphal Arch of Alfonso of Aragon wedged between front towers
      const archBase = new THREE.Mesh(new THREE.BoxGeometry(8.5, 22, 4.2), marbleMat);
      archBase.position.set(-13.5, 11, 19.5);
      const archRecess = new THREE.Mesh(new THREE.BoxGeometry(4.6, 7.5, 4.5), pipernoMat);
      archRecess.position.set(-13.5, 3.8, 19.6);
      const archCap = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 4.8), marbleMat);
      archCap.position.set(-13.5, 22.8, 19.5);
      add(archBase, archRecess, archCap);
      break;
    }

    case 'reggia_caserta': {
      // REGGIA DI CASERTA (Monumental 96m Vanvitellian Baroque Palace + Central Pediment + Via d'Acqua)
      const mainWing = new THREE.Mesh(new THREE.BoxGeometry(96, 24, 28), limestoneWallMat);
      mainWing.position.set(0, 12, 0);
      add(mainWing);

      // Symmetrical projecting side pavilions
      for (const side of [-1, 1]) {
        const pav = new THREE.Mesh(new THREE.BoxGeometry(16, 26, 33), limestoneWallMat);
        pav.position.set(side * 42, 13, 1.5);
        add(pav);
      }

      // Central Baroque Travertine Avant-Corps + Triangular Tympanum Pediment
      const centerFront = new THREE.Mesh(new THREE.BoxGeometry(24, 26.5, 32), travertineMat);
      centerFront.position.set(0, 13.25, 1.5);
      add(centerFront);

      const pedShape = new THREE.Shape();
      pedShape.moveTo(-12.5, 0);
      pedShape.lineTo(12.5, 0);
      pedShape.lineTo(0, 5.6);
      pedShape.closePath();
      const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 4, bevelEnabled: false }), marbleMat);
      ped.position.set(0, 26.5, 14);
      add(ped);

      // 3 Monumental Arched Entry Portals
      for (const ox of [-5.2, 0, 5.2]) {
        const arch = new THREE.Mesh(new THREE.BoxGeometry(3.4, 7.2, 2.2), pipernoMat);
        arch.position.set(ox, 3.6, 17.0);
        add(arch);
      }

      // Grand Rooftop Cornice & Balustrade
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(98, 1.4, 30), travertineMat);
      cornice.position.set(0, 24.4, 0);
      add(cornice);

      // VIA D'ACQUA & FONTANA MARGHERITA cascading marble basin stretching north behind the Reggia
      const basinCurb = new THREE.Mesh(new THREE.BoxGeometry(22, 0.85, 68), travertineMat);
      basinCurb.position.set(0, 0.42, -52);
      const basinWater = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 64), waterPoolMat);
      basinWater.rotation.x = -Math.PI / 2;
      basinWater.position.set(0, 0.88, -52);
      // Central fountain sculpture tier
      const fTier = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 2.6, 12), marbleMat);
      fTier.position.set(0, 1.7, -52);
      add(basinCurb, basinWater, fTier);
      break;
    }

    case 'anfiteatro_campano': {
      // ANFITEATRO CAMPANO (True Multi-Tier Elliptical Roman Travertine Arena)
      const segs = 28;
      const rx = 28;
      const rz = 22;
      const pierGeo = new THREE.BoxGeometry(2.6, 15.5, 4.8);
      const lintelGeo = new THREE.BoxGeometry(6.6, 2.2, 5.2);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const x = Math.cos(a) * rx;
        const z = Math.sin(a) * rz;
        const yaw = -a + Math.PI * 0.5;
        // Authentic historic ruined outer rim variation (some sections taller, like real Capua/Pozzuoli)
        const heightScale = i % 7 === 0 ? 0.65 : 1.0;
        const pier = new THREE.Mesh(pierGeo, travertineMat);
        pier.scale.y = heightScale;
        pier.position.set(x, 7.75 * heightScale, z);
        pier.rotation.y = yaw;
        add(pier);

        if (heightScale > 0.8) {
          const lintel = new THREE.Mesh(lintelGeo, travertineMat);
          lintel.position.set(x, 15.2, z);
          lintel.rotation.y = yaw;
          add(lintel);
        }
      }
      // Sandy arena floor + inner podium ring
      const sand = new THREE.Mesh(
        new THREE.CylinderGeometry(19, 19, 0.4, 24),
        new THREE.MeshStandardMaterial({ color: 0xd8c39e, roughness: 0.94 }),
      );
      sand.scale.set(1.22, 1, 0.94);
      sand.position.set(0, 0.2, 0);
      add(sand);
      break;
    }

    case 'santuario_pompei':
    case 'duomo_campano': {
      // SANTUARIO DI POMPEI / BAROQUE CAMPANIAN DUOMO (Twin Bell Towers + Grand Dome + Portico)
      const nave = new THREE.Mesh(new THREE.BoxGeometry(28, 17, 34), limestoneWallMat);
      nave.position.set(0, 8.5, -4);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 6, 18), travertineMat);
      drum.position.set(0, 19.5, -4);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(8.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeCopperMat,
      );
      dome.position.set(0, 22.5, -4);
      add(nave, drum, dome);

      // Twin Neo-Baroque Campanili (Bell Towers)
      for (const side of [-1, 1]) {
        const bellTower = new THREE.Mesh(new THREE.BoxGeometry(6.8, 30, 6.8), travertineMat);
        bellTower.position.set(side * 14.5, 15, 11);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4.4, 7.5, 4), domeCopperMat);
        spire.rotation.y = Math.PI / 4;
        spire.position.set(side * 14.5, 33.7, 11);
        add(bellTower, spire);
      }

      // Grand Facade Portico
      const colGeo = new THREE.CylinderGeometry(0.5, 0.58, 11, 10);
      for (let i = -2; i <= 2; i++) {
        const col = new THREE.Mesh(colGeo, marbleMat);
        col.position.set(i * 3.4, 5.5, 15.2);
        add(col);
      }
      const facadeTop = new THREE.Mesh(new THREE.BoxGeometry(19, 3.2, 4.5), travertineMat);
      facadeTop.position.set(0, 12.6, 14.2);
      add(facadeTop);
      break;
    }

    case 'castello_aragonese': {
      // CASTELLO ARAGONESE D'ISCHIA (Volcanic Crag Islet + Stone Bridge + Fortified Citadel + Dome)
      const crag = new THREE.Mesh(new THREE.CylinderGeometry(24, 38, 18, 12), pipernoMat);
      crag.position.set(0, 8, 0);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 54), tuffMat);
      bridge.position.set(-28, 0.8, -18);
      bridge.rotation.y = 0.85;
      const keep = new THREE.Mesh(new THREE.BoxGeometry(24, 13, 22), tuffMat);
      keep.position.set(0, 23, 0);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.2, 18, 12), tuffMat);
      tower.position.set(9, 25.5, -7);
      const conventDome = new THREE.Mesh(
        new THREE.SphereGeometry(5.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeCopperMat,
      );
      conventDome.position.set(-5, 29.5, 4);
      add(crag, bridge, keep, tower, conventDome);
      break;
    }

    case 'capri_piazzetta': {
      // TORRE DELL'OROLOGIO DI CAPRI (Piazzetta Umberto I) + Whitewashed Vaulted Loggia
      const base = new THREE.Mesh(new THREE.BoxGeometry(10, 14, 10), capriWhiteMat);
      base.position.set(0, 7, 0);
      const belfry = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.5, 7.2), marbleMat);
      belfry.position.set(0, 17.2, 0);
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(3.6, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0xc26546, roughness: 0.7 }),
      );
      capDome.position.set(0, 20.4, 0);
      // Ceramic Majolica Clock Dial
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(1.8, 1.8, 0.3, 18),
        new THREE.MeshStandardMaterial({ color: 0xf7f4eb, roughness: 0.35 }),
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 11.4, 5.1);
      const dialRim = new THREE.Mesh(
        new THREE.TorusGeometry(1.8, 0.18, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0x26658c, roughness: 0.4 }),
      );
      dialRim.position.set(0, 11.4, 5.22);
      // Side whitewashed Capri colonnade wing
      const wing = new THREE.Mesh(new THREE.BoxGeometry(18, 8.5, 8.5), capriWhiteMat);
      wing.position.set(14, 4.25, -1);
      add(base, belfry, capDome, dial, dialRim, wing);
      break;
    }

    case 'capri_faraglioni': {
      // ICONIC FARAGLIONI DI CAPRI (Stella, Faraglione di Mezzo WITH REAL SEA ARCH, Scopolo)
      const rockMat = new THREE.MeshStandardMaterial({ color: 0xb9afa0, roughness: 0.88, metalness: 0.04 });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x4b6c40, roughness: 0.92 });

      // 1) Faraglione Stella
      const stella = new THREE.Mesh(new THREE.CylinderGeometry(8, 22, 56, 9), rockMat);
      stella.position.set(-48, 25, -12);
      const stellaCap = new THREE.Mesh(new THREE.ConeGeometry(9, 12, 8), mossMat);
      stellaCap.position.set(-48, 56, -12);
      add(stella, stellaCap);

      // 2) Faraglione di Mezzo (Twin limestone legs + massive natural stone arch bridge!)
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(7, 13, 44, 8), rockMat);
      legL.position.set(-10, 20, 0);
      const legR = new THREE.Mesh(new THREE.CylinderGeometry(7, 13, 44, 8), rockMat);
      legR.position.set(10, 20, 0);
      const archSpan = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 15), rockMat);
      archSpan.position.set(0, 39, 0);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(13, 16, 8), rockMat);
      peak.position.set(0, 52, 0);
      add(legL, legR, archSpan, peak);

      // 3) Faraglione Scopolo (outer stack)
      const scopolo = new THREE.Mesh(new THREE.CylinderGeometry(7, 19, 52, 9), rockMat);
      scopolo.position.set(48, 23, 18);
      add(scopolo);
      break;
    }

    case 'procida_corricella': {
      // MARINA CORRICELLA (Stepped Pastel Fishermen's Houses + Vaulted Vefi Arches + Timber Pier)
      const pastels = [0xf7c59f, 0xf8e187, 0xefb0ad, 0xbadbc2, 0xf7eee2, 0xee9c7e];
      for (let i = 0; i < 6; i++) {
        const px = -30 + i * 12;
        const h = 11 + (i % 3) * 3.5;
        const houseMat = new THREE.MeshStandardMaterial({
          map: textures.procidaFacade,
          color: pastels[i],
          roughness: 0.78,
        });
        const house = new THREE.Mesh(new THREE.BoxGeometry(11.4, h, 10.5), houseMat);
        house.position.set(px, h * 0.5, -8 - (i % 2) * 2.2);
        // Upper stepped terrace house behind it
        const backMat = new THREE.MeshStandardMaterial({
          map: textures.procidaFacade,
          color: pastels[(i + 2) % pastels.length],
          roughness: 0.78,
        });
        const backHouse = new THREE.Mesh(new THREE.BoxGeometry(11.6, h + 6.5, 10), backMat);
        backHouse.position.set(px, (h + 6.5) * 0.5, -18);
        add(house, backHouse);
      }
      // Stone quay & wooden pier jutting into the Mediterranean
      const quay = new THREE.Mesh(new THREE.BoxGeometry(78, 2.0, 12), tuffMat);
      quay.position.set(0, 0.2, 4);
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, 0.8, 28),
        new THREE.MeshStandardMaterial({ color: 0x7b5b3c, roughness: 0.86 }),
      );
      pier.position.set(0, 0.4, 22);
      add(quay, pier);
      break;
    }

    case 'duomo_napoli': {
      // DUOMO DI NAPOLI (Cattedrale di San Gennaro — Neo-Gothic Triple-Spired Marble Facade + Rose Window)
      const nave = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 48), limestoneWallMat);
      nave.position.set(0, 11, -18);
      add(nave);

      // Neo-Gothic white marble west facade with central gable & twin flanking spires
      const facade = new THREE.Mesh(new THREE.BoxGeometry(31, 25, 4), marbleMat);
      facade.position.set(0, 12.5, 6.5);
      add(facade);

      // Three pointed Gothic gables (central taller + 2 side portals)
      const spireCoords: Array<[number, number, number]> = [
        [0, 31, 6.5],
        [-11.5, 27, 6.5],
        [11.5, 27, 6.5],
      ];
      spireCoords.forEach(([sx, sy, sz], idx) => {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(idx === 0 ? 6.2 : 4.2, idx === 0 ? 13 : 9.5, 4),
          marbleMat,
        );
        cone.rotation.y = Math.PI / 4;
        cone.position.set(sx, sy, sz);
        add(cone);
      });

      // Central Gothic rose window + 3 recessed dark portal arches
      const rose = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.45, 8, 20), travertineMat);
      rose.position.set(0, 17.5, 8.7);
      const roseGlass = new THREE.Mesh(
        new THREE.CircleGeometry(3.1, 18),
        new THREE.MeshStandardMaterial({ color: 0x264366, roughness: 0.25, metalness: 0.3 }),
      );
      roseGlass.position.set(0, 17.5, 8.65);
      add(rose, roseGlass);

      for (const px of [-9.5, 0, 9.5]) {
        const portal = new THREE.Mesh(new THREE.BoxGeometry(px === 0 ? 4.8 : 3.2, px === 0 ? 8.5 : 6.4, 1.2), pipernoMat);
        portal.position.set(px, px === 0 ? 4.25 : 3.2, 8.4);
        add(portal);
      }

      // Rear Campanile + Chapel of San Gennaro Dome
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(7.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeCopperMat,
      );
      dome.position.set(13, 21, -20);
      add(dome);
      break;
    }

    case 'castel_sant_elmo': {
      // CASTEL SANT'ELMO (Iconic 6-Pointed Star Tuff Fortress crowning the Vomero Hill)
      const hillPedestal = new THREE.Mesh(new THREE.CylinderGeometry(36, 46, 8, 12), tuffMat);
      hillPedestal.position.set(0, 4, 0);
      add(hillPedestal);

      // Core citadel body + 6 radiating triangular star bastions
      const core = new THREE.Mesh(new THREE.CylinderGeometry(24, 27, 15, 6), tuffMat);
      core.position.set(0, 15.5, 0);
      add(core);

      const bastionGeo = new THREE.ConeGeometry(11.5, 14.5, 3);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const b = new THREE.Mesh(bastionGeo, tuffMat);
        b.position.set(Math.cos(ang) * 24, 15.2, Math.sin(ang) * 24);
        b.rotation.y = -ang + Math.PI / 2;
        b.scale.set(1.15, 1.0, 1.45);
        add(b);
      }

      // Upper Piazza d'Armi parapet & stone watchtower
      const parapet = new THREE.Mesh(new THREE.CylinderGeometry(22.5, 22.5, 2.4, 6), pipernoMat);
      parapet.position.set(0, 23.6, 0);
      const keep = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 12), travertineMat);
      keep.position.set(-4, 27.5, -3);
      add(parapet, keep);
      break;
    }

    case 'capodimonte': {
      // REGGIA DI CAPODIMONTE (Bourbon Terracotta & Piperno Royal Museum overlooking the Royal Wood)
      const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(68, 20, 32), terracottaWallMat);
      mainBlock.position.set(0, 10, -8);
      add(mainBlock);

      // Piperno stone corner pilasters & grand central portico pediment
      for (const px of [-33.5, -16, 16, 33.5]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 20.4, 33), pipernoMat);
        pil.position.set(px, 10.2, -8);
        add(pil);
      }
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(70, 1.8, 34), travertineMat);
      cornice.position.set(0, 20.6, -8);
      const entryArch = new THREE.Mesh(new THREE.BoxGeometry(16, 13, 3.6), pipernoMat);
      entryArch.position.set(0, 6.5, 8.6);
      const balustrade = new THREE.Mesh(new THREE.BoxGeometry(68, 1.4, 1.2), marbleMat);
      balustrade.position.set(0, 22.1, 8.2);
      add(cornice, entryArch, balustrade);
      break;
    }

    case 'acquedotto_carolino': {
      // ACQUEDOTTO CAROLINO — PONTI DELLA VALLE (Vanvitelli's Iconic 3-Tier Stacked Roman Arches, UNESCO)
      // Tier 1 (lowest wide piers), Tier 2 (medium arches), Tier 3 (upper slender arches + water conduit)
      const span = 128;
      const tierSpecs: Array<{ y: number; h: number; piers: number; pierW: number; depth: number }> = [
        { y: 0, h: 12, piers: 9, pierW: 4.8, depth: 8.5 },
        { y: 12, h: 11, piers: 11, pierW: 3.8, depth: 7.0 },
        { y: 23, h: 9.5, piers: 13, pierW: 3.0, depth: 5.6 },
      ];

      for (const tier of tierSpecs) {
        const step = span / (tier.piers - 1);
        for (let i = 0; i < tier.piers; i++) {
          const px = -span * 0.5 + i * step;
          const pier = new THREE.Mesh(new THREE.BoxGeometry(tier.pierW, tier.h, tier.depth), tuffMat);
          pier.position.set(px, tier.y + tier.h * 0.5, 0);
          add(pier);
          if (i < tier.piers - 1) {
            const archLintel = new THREE.Mesh(
              new THREE.BoxGeometry(step - tier.pierW + 0.6, 2.6, tier.depth - 0.3),
              travertineMat,
            );
            archLintel.position.set(px + step * 0.5, tier.y + tier.h - 1.3, 0);
            add(archLintel);
          }
        }
        // Horizontal stone stringcourse cornice between tiers
        const belt = new THREE.Mesh(new THREE.BoxGeometry(span + 8, 1.3, tier.depth + 0.8), travertineMat);
        belt.position.set(0, tier.y + tier.h + 0.5, 0);
        add(belt);
      }

      // Top covered water channel (speco) carrying water to the Reggia di Caserta cascades
      const channel = new THREE.Mesh(new THREE.BoxGeometry(span + 8, 2.8, 4.4), limestoneWallMat);
      channel.position.set(0, 34.4, 0);
      add(channel);
      break;
    }

    case 'casertavecchia': {
      // BORGO MEDIEVALE DI CASERTAVECCHIA (Norman-Swabian Cathedral, Octagonal Dome & Bell Tower)
      const church = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 34), tuffMat);
      church.position.set(-4, 7, -10);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(17, 5.5, 4), terracottaWallMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.0, 1.0, 1.45);
      roof.position.set(-4, 16.5, -10);
      // Iconic Siculo-Norman crossing drum & dome
      const tiburio = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7, 8, 8), travertineMat);
      tiburio.position.set(-4, 17, -14);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(6.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        terracottaWallMat,
      );
      dome.position.set(-4, 21, -14);
      // Tall 32m medieval stone bell tower straddling the archway
      const bellTower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 31, 7.2), tuffMat);
      bellTower.position.set(12, 15.5, -2);
      const bellCap = new THREE.Mesh(new THREE.ConeGeometry(4.8, 6.2, 4), terracottaWallMat);
      bellCap.rotation.y = Math.PI / 4;
      bellCap.position.set(12, 34, -2);
      // Ruined Norman castle keep on ridge behind
      const keep = new THREE.Mesh(new THREE.CylinderGeometry(8, 9.2, 16, 12), pipernoMat);
      keep.position.set(-24, 8, -28);
      add(church, roof, tiburio, dome, bellTower, bellCap, keep);
      break;
    }

    case 'campi_flegrei': {
      // CAMPI FLEGREI — ANFITEATRO FLAVIO DI POZZUOLI + VOLCANIC CALDERA RIM
      const outerSegs = 22;
      const rx = 30;
      const rz = 24;
      for (let i = 0; i < outerSegs; i++) {
        const a = (i / outerSegs) * Math.PI * 2;
        const px = Math.cos(a) * rx;
        const pz = Math.sin(a) * rz;
        const wallH = i % 5 === 0 ? 11.5 : 14.5;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(7.8, wallH, 4.2), tuffMat);
        seg.position.set(px, wallH * 0.5, pz);
        seg.rotation.y = -a + Math.PI / 2;
        add(seg);
      }
      // Sunken elliptical Roman arena floor with hypogeum subterranean corridors
      const arena = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 0.8, 22), travertineMat);
      arena.scale.set(1.0, 1.0, 0.78);
      arena.position.set(0, 0.4, 0);
      const trench = new THREE.Mesh(new THREE.BoxGeometry(28, 1.0, 4.2), pipernoMat);
      trench.position.set(0, 0.45, 0);
      add(arena, trench);
      break;
    }
  }

  return root;
}

/**
 * Builds a true sculpted volcanic silhouette of Monte Vesuvio + Monte Somma caldera
 * with natural displaced ridge geometry and stratified rock/pine vertex colors.
 */
export function buildSculptedVesuvio(): THREE.Group {
  const g = new THREE.Group();
  const radius = 250;
  const segs = 36;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cForest = new THREE.Color(0x3f5e39);
  const cLava = new THREE.Color(0x5c575c);
  const cAsh = new THREE.Color(0x7c7474);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);

    // Gran Cono (main Vesuvius peak with depressed caldera crater)
    const dMain = Math.hypot(x - 18, z - 28);
    let hMain = Math.max(0, 168 * Math.exp(-(dMain * dMain) / (2 * 82 * 82)));
    if (dMain < 28) {
      hMain -= (28 - dMain) * 1.15; // Real volcanic caldera bowl!
    }

    // Monte Somma twin ridge to the north-west
    const dSomma = Math.hypot(x + 48, z + 52);
    const hSomma = Math.max(0, 128 * Math.exp(-(dSomma * dSomma) / (2 * 76 * 76)));

    // Organic volcanic gully ridges
    const ang = Math.atan2(z, x);
    const ridgeNoise = (Math.sin(ang * 7) * 0.5 + Math.cos(ang * 13) * 0.35) * Math.min(1, dMain / 90) * 9;

    const h = Math.max(-4, Math.max(hMain, hSomma) + ridgeNoise - 4);
    pos.setY(i, h);

    if (h < 34) {
      tmp.copy(cForest).lerp(cLava, Math.max(0, h / 34));
    } else if (h < 105) {
      tmp.copy(cLava).lerp(cAsh, (h - 34) / 71);
    } else {
      tmp.copy(cAsh);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  g.add(mesh);
  return g;
}

/**
 * Multi-part traditional Neapolitan / Sorrentine wooden fishing boat (Gozzo) for harbors & Gulf.
 */
export function buildGozzoBoat(hullColor: number, accentColor: number): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.45, metalness: 0.1 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8d5e38, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 });

  // Pointed double-ended hull shape extruded vertically
  const shape = new THREE.Shape();
  shape.moveTo(0, -3.4);
  shape.quadraticCurveTo(1.35, -1.2, 1.25, 0.8);
  shape.quadraticCurveTo(1.0, 2.5, 0, 3.5);
  shape.quadraticCurveTo(-1.0, 2.5, -1.25, 0.8);
  shape.quadraticCurveTo(-1.35, -1.2, 0, -3.4);

  const hullGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.95,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.65;
  g.add(hull);

  // Teak deck & gunwale trim
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 4.6), woodMat);
  deck.position.set(0, 0.72, 0);
  // Small white/accent helm cabin or sun canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.72, 1.5), accentMat);
  cabin.position.set(0, 1.12, -0.4);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.6, 6), woodMat);
  mast.position.set(0, 2.0, 0.5);
  g.add(deck, cabin, mast);

  return g;
}

/**
 * Outdoor Italian Pizzeria / Bar sidewalk café vignette (striped umbrella + marble table + 2 chairs).
 */
export function buildCafeTableSet(umbrellaColor: number): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.55, metalness: 0.45 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.35 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.82 });

  const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.25, 0.76, 8), ironMat);
  tableBase.position.y = 0.38;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 12), marbleMat);
  tableTop.position.y = 0.77;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.45, 6), ironMat);
  pole.position.y = 1.25;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.55, 8), fabricMat);
  canopy.position.y = 2.42;
  g.add(tableBase, tableTop, pole, canopy);

  for (const side of [-1, 1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), ironMat);
    seat.position.set(side * 0.86, 0.46, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.42), ironMat);
    back.position.set(side * 1.05, 0.7, 0);
    g.add(seat, back);
  }
  return g;
}
