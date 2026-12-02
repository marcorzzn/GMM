import { CAMPANIA_OSM_ZONES, type OsmBuilding, type OsmPark, type OsmParsedTile, type OsmPlaza, type OsmRoad } from './osmService';
import type { LandmarkPlacement, OsmPoint, OsmZoneId } from './types';

export interface ContinuousAnchor {
  zoneId: OsmZoneId;
  x: number;
  z: number;
  yaw: number;
  district: string;
  province: 'Napoli' | 'Caserta';
}

/**
 * Continuous Campania Coastline Curve (South edge facing Golfo di Napoli).
 * Z > campaniaCoastZ(x) is Mediterranean Sea (except Castel dell'Ovo & Gulf Islands!).
 */
export function campaniaCoastZ(x: number): number {
  if (x < -380) {
    // Posillipo -> Pozzuoli / Campi Flegrei curves gently North-West
    return 155 - ((-380 - x) * 0.22) + Math.sin(x * 0.015) * 14;
  }
  if (x > 340) {
    // Portici / Ercolano / Pompei / Castellammare curves South-East around the Bay
    return 175 + ((x - 340) * 0.34) + Math.sin(x * 0.012) * 12;
  }
  // Lungomare Caracciolo -> Via Partenope -> Molo Beverello / Porto di Napoli
  return 162 + Math.sin(x * 0.018) * 12;
}

export function isOnCampaniaIslandOrCauseway(x: number, z: number): boolean {
  // Castel dell'Ovo causeway & Megaride islet
  if (Math.abs(x + 95) <= 9 && z >= 152 && z <= 228) return true;
  if (Math.hypot(x + 95, z - 224) <= 34) return true;
  // Gulf Islands reachable by scenic bridges/piers or GPS fast-travel
  // Procida
  if (Math.hypot(x + 360, z - 360) <= 74) return true;
  // Ischia
  if (Math.hypot(x + 560, z - 410) <= 92) return true;
  // Capri
  if (Math.hypot(x - 160, z - 430) <= 86) return true;
  // Scenic bridge causeways to Capri & Procida so players can even drive across the bay if they wish!
  if (Math.abs(x - 160) <= 7.5 && z >= 158 && z <= 360) return true;
  if (Math.abs(x + 360) <= 7.5 && z >= 152 && z <= 295) return true;
  if (Math.abs(z - 385) <= 7.5 && x >= -480 && x <= -355) return true;
  return false;
}

export function isCampaniaWater(x: number, z: number): boolean {
  if (isOnCampaniaIslandOrCauseway(x, z)) return false;
  return z > campaniaCoastZ(x);
}

/**
 * Continuous Campania district & municipality lookup across the unified open world.
 */
export function getCampaniaContinuousDistrict(x: number, z: number): { name: string; province: 'Napoli' | 'Caserta' } {
  if (Math.hypot(x - 160, z - 430) <= 105) return { name: 'Capri — Piazzetta & Faraglioni', province: 'Napoli' };
  if (Math.hypot(x + 560, z - 410) <= 115) return { name: 'Ischia — Castello Aragonese', province: 'Napoli' };
  if (Math.hypot(x + 360, z - 360) <= 95) return { name: 'Procida — Marina Corricella', province: 'Napoli' };
  if (Math.hypot(x + 95, z - 224) <= 46) return { name: "Napoli — Castel dell'Ovo", province: 'Napoli' };
  if (isCampaniaWater(x, z)) return { name: 'Golfo di Napoli', province: 'Napoli' };

  // Provincia di Caserta (North: Z < -680)
  if (z < -680) {
    if (x > 280 && z < -1020) return { name: 'Casertavecchia — Borgo Medievale', province: 'Caserta' };
    if (x > 280) return { name: 'Acquedotto Carolino — Ponti della Valle', province: 'Caserta' };
    if (x < -140 && z < -860) return { name: 'Santa Maria Capua Vetere — Anfiteatro', province: 'Caserta' };
    if (x < -140) return { name: 'Aversa — Agro Aversano', province: 'Caserta' };
    if (z < -1040) return { name: 'Caserta — Parco Reale della Reggia', province: 'Caserta' };
    return { name: 'Caserta — Reggia Vanvitelliana', province: 'Caserta' };
  }

  // Area Vesuviana & Penisola Sorrentina (East: X > 310)
  if (x > 310) {
    if (z > 240) return { name: 'Sorrento — Costiera', province: 'Napoli' };
    if (z < -40) return { name: 'Area Vesuviana — Monte Vesuvio', province: 'Napoli' };
    return { name: 'Pompei — Santuario & Scavi', province: 'Napoli' };
  }

  // Campi Flegrei & Posillipo (West: X < -350)
  if (x < -490) return { name: 'Pozzuoli — Campi Flegrei & Anfiteatro', province: 'Napoli' };
  if (x < -350) return { name: 'Napoli — Posillipo', province: 'Napoli' };

  // Napoli Città (Central Continuous Core)
  if (z < -370) return { name: 'Napoli — Reggia & Bosco di Capodimonte', province: 'Napoli' };
  if (x < -175 && z < -85) return { name: "Napoli — Vomero & Castel Sant'Elmo", province: 'Napoli' };
  if (x > 110 && z > 15 && z < 165) return { name: 'Napoli — Maschio Angioino & Porto', province: 'Napoli' };
  if (x > 75 && z <= -110) return { name: 'Napoli — Duomo & Spaccanapoli', province: 'Napoli' };
  if (x < -50 && z >= -180 && z <= 65) return { name: 'Napoli — Quartieri Spagnoli', province: 'Napoli' };
  if (z > 95) return { name: 'Napoli — Lungomare Caracciolo', province: 'Napoli' };
  if (Math.abs(x) <= 90 && Math.abs(z) <= 95) return { name: 'Napoli — Piazza del Plebiscito', province: 'Napoli' };
  return { name: 'Napoli — Via Toledo & Centro Storico', province: 'Napoli' };
}

/**
 * Real geographic fast-travel anchors inside the SINGLE continuous Campania open world.
 * Selecting any zone or tour stop smoothly moves the player here WITHOUT wiping the world!
 */
export const CONTINUOUS_ANCHORS: Record<string, ContinuousAnchor> = {
  napoli_centro: { zoneId: 'napoli_centro', x: 14, z: 6, yaw: -Math.PI * 0.56, district: 'Piazza del Plebiscito', province: 'Napoli' },
  napoli_spaccanapoli: { zoneId: 'napoli_spaccanapoli', x: 108, z: -215, yaw: Math.PI * 0.5, district: 'Spaccanapoli', province: 'Napoli' },
  napoli_quartieri: { zoneId: 'napoli_quartieri', x: -110, z: -95, yaw: 0.25, district: 'Quartieri Spagnoli', province: 'Napoli' },
  napoli_maschio: { zoneId: 'napoli_maschio', x: 162, z: 64, yaw: Math.PI * 0.45, district: 'Maschio Angioino', province: 'Napoli' },
  napoli_vomero: { zoneId: 'napoli_vomero', x: -245, z: -205, yaw: -Math.PI * 0.65, district: "Vomero & Castel Sant'Elmo", province: 'Napoli' },
  duomo_napoli: { zoneId: 'duomo_napoli', x: 170, z: -182, yaw: Math.PI, district: 'Duomo di Napoli', province: 'Napoli' },
  capodimonte: { zoneId: 'capodimonte', x: -8, z: -435, yaw: Math.PI, district: 'Reggia di Capodimonte', province: 'Napoli' },
  napoli_posillipo: { zoneId: 'napoli_posillipo', x: -415, z: 42, yaw: -Math.PI * 0.4, district: 'Posillipo', province: 'Napoli' },
  campi_flegrei: { zoneId: 'campi_flegrei', x: -565, z: -85, yaw: -Math.PI * 0.55, district: 'Campi Flegrei — Pozzuoli', province: 'Napoli' },
  pozzuoli: { zoneId: 'pozzuoli', x: -565, z: -85, yaw: -Math.PI * 0.55, district: 'Pozzuoli', province: 'Napoli' },
  pompei: { zoneId: 'pompei', x: 485, z: 122, yaw: Math.PI * 0.5, district: 'Pompei', province: 'Napoli' },
  ercolano: { zoneId: 'ercolano', x: 375, z: 68, yaw: Math.PI * 0.45, district: 'Ercolano', province: 'Napoli' },
  sorrento: { zoneId: 'sorrento', x: 525, z: 280, yaw: Math.PI * 0.7, district: 'Sorrento', province: 'Napoli' },
  caserta_reggia: { zoneId: 'caserta_reggia', x: 95, z: -905, yaw: Math.PI, district: 'Reggia di Caserta', province: 'Caserta' },
  caserta_centro: { zoneId: 'caserta_centro', x: 95, z: -860, yaw: Math.PI, district: 'Caserta Centro', province: 'Caserta' },
  acquedotto_carolino: { zoneId: 'acquedotto_carolino', x: 388, z: -895, yaw: Math.PI, district: 'Acquedotto Carolino', province: 'Caserta' },
  casertavecchia: { zoneId: 'casertavecchia', x: 342, z: -1062, yaw: Math.PI, district: 'Casertavecchia', province: 'Caserta' },
  aversa: { zoneId: 'aversa', x: -215, z: -720, yaw: -Math.PI * 0.5, district: 'Aversa', province: 'Caserta' },
  santa_maria_cv: { zoneId: 'santa_maria_cv', x: -245, z: -940, yaw: -Math.PI * 0.75, district: 'Anfiteatro Campano (S.M.C.V.)', province: 'Caserta' },
  capua: { zoneId: 'capua', x: -285, z: -985, yaw: -Math.PI * 0.5, district: 'Capua', province: 'Caserta' },
  capri: { zoneId: 'capri', x: 160, z: 392, yaw: 0, district: 'Capri — Piazzetta & Faraglioni', province: 'Napoli' },
  ischia: { zoneId: 'ischia', x: -528, z: 396, yaw: -Math.PI * 0.5, district: 'Ischia — Castello Aragonese', province: 'Napoli' },
  procida: { zoneId: 'procida', x: -360, z: 332, yaw: 0, district: 'Procida — Marina Corricella', province: 'Napoli' },
};

function rectFootprint(cx: number, cz: number, w: number, d: number, yaw = 0): OsmPoint[] {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return corners.map(([lx, lz]) => ({
    x: cx + lx * c - lz * s,
    z: cz + lx * s + lz * c,
  }));
}

function lShapeFootprint(cx: number, cz: number, w: number, d: number): OsmPoint[] {
  const hw = w * 0.5;
  const hd = d * 0.5;
  return [
    { x: cx - hw, z: cz - hd },
    { x: cx + hw, z: cz - hd },
    { x: cx + hw, z: cz + hd * 0.1 },
    { x: cx + hw * 0.1, z: cz + hd * 0.1 },
    { x: cx + hw * 0.1, z: cz + hd },
    { x: cx - hw, z: cz + hd },
  ];
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Generates ONE SINGLE CONTINUOUS SEAMLESS CAMPANIA OPEN-WORLD TILE:
 * Napoli (Piazza del Plebiscito, Lungomare, Castel dell'Ovo, Maschio Angioino, Via Toledo,
 * Quartieri Spagnoli, Spaccanapoli, Duomo, Vomero/Sant'Elmo, Capodimonte, Posillipo)
 * -> Campi Flegrei (Pozzuoli)
 * -> Area Vesuviana (Ercolano, Pompei, Monte Vesuvio, Sorrento)
 * -> Provincia di Caserta (Viale Carlo III, Aversa, S.M.C.V. Anfiteatro Campano, Reggia di Caserta,
 *    Parco Reale, Acquedotto Carolino, Casertavecchia)
 * -> Golfo di Napoli Islands (Capri, Ischia, Procida) — ALL simultaneously present & connected!
 */
export function buildContinuousCampaniaTile(): OsmParsedTile {
  const rng = seeded(8012199);
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const plazas: OsmPlaza[] = [];
  const parks: OsmPark[] = [];
  const landmarks: LandmarkPlacement[] = [];
  let idSeq = 1000;

  // ============================================================================
  // 1) ALL HERO 1:1 MULTI-PART LANDMARKS STANDING SIMULTANEOUSLY IN ONE WORLD!
  // ============================================================================
  landmarks.push(
    // NAPOLI CENTRO & GOLFO
    { kind: 'plebiscito_basilica', name: 'Basilica di San Francesco di Paola', x: -46, z: -4, yaw: Math.PI * 0.5 },
    { kind: 'palazzo_reale', name: 'Palazzo Reale di Napoli', x: 64, z: -4, yaw: -Math.PI * 0.5 },
    { kind: 'castel_dell_ovo', name: "Castel dell'Ovo (Borgo Marinari)", x: -95, z: 224, yaw: 0 },
    { kind: 'maschio_angioino', name: 'Maschio Angioino (Castel Nuovo)', x: 205, z: 58, yaw: -Math.PI * 0.15 },
    { kind: 'duomo_napoli', name: 'Duomo di Napoli (San Gennaro)', x: 170, z: -232, yaw: 0 },
    { kind: 'castel_sant_elmo', name: "Castel Sant'Elmo (Vomero)", x: -292, z: -245, yaw: 0.35 },
    { kind: 'capodimonte', name: 'Reggia e Museo di Capodimonte', x: -10, z: -492, yaw: 0 },
    // CAMPI FLEGREI & AREA VESUVIANA
    { kind: 'campi_flegrei', name: 'Anfiteatro Flavio (Pozzuoli)', x: -618, z: -98, yaw: 0.2 },
    { kind: 'santuario_pompei', name: 'Santuario e Scavi di Pompei', x: 538, z: 120, yaw: -Math.PI * 0.5 },
    // PROVINCIA DI CASERTA (CONTINUA A NORD LUNGO VIALE CARLO III)
    { kind: 'reggia_caserta', name: 'Reggia di Caserta (Patrimonio UNESCO)', x: 95, z: -990, yaw: 0 },
    { kind: 'acquedotto_carolino', name: 'Acquedotto Carolino (Ponti della Valle)', x: 388, z: -965, yaw: 0 },
    { kind: 'casertavecchia', name: 'Duomo e Borgo di Casertavecchia', x: 342, z: -1125, yaw: 0.12 },
    { kind: 'anfiteatro_campano', name: 'Anfiteatro Campano (S.M. Capua Vetere)', x: -295, z: -950, yaw: 0.35 },
    { kind: 'duomo_campano', name: 'Cattedrale di San Paolo (Aversa)', x: -255, z: -720, yaw: Math.PI * 0.5 },
    // ISOLE DEL GOLFO DI NAPOLI
    { kind: 'capri_piazzetta', name: 'Piazzetta di Capri', x: 160, z: 432, yaw: Math.PI },
    { kind: 'capri_faraglioni', name: 'Faraglioni di Capri', x: 215, z: 495, yaw: -0.3 },
    { kind: 'castello_aragonese', name: 'Castello Aragonese di Ischia', x: -600, z: 412, yaw: Math.PI * 0.5 },
    { kind: 'procida_corricella', name: 'Marina Corricella (Procida)', x: -360, z: 382, yaw: Math.PI },
  );

  // ============================================================================
  // 2) CONTINUOUS ARTERIAL & URBAN ROAD NETWORK (NAPOLI <-> CASERTA <-> VESUVIO <-> ISOLE)
  // ============================================================================
  const addRoad = (
    name: string,
    highway: OsmRoad['highway'],
    width: number,
    speedLimit: number,
    surface: OsmRoad['surface'],
    pts: [number, number][],
  ) => {
    roads.push({
      id: `cw_road_${idSeq++}`,
      name,
      highway,
      width,
      speedLimit,
      surface,
      points: pts.map(([x, z]) => ({ x, z })),
    });
  };

  // Primary North-South Spines
  addRoad('Via Toledo — Corso Amedeo di Savoia', 'primary', 11.5, 16, 'basolato', [
    [0, 146],
    [0, 62],
    [0, -45],
    [0, -180],
    [0, -320],
    [-8, -440],
  ]);
  addRoad('Viale Carlo III — Strada Statale 87 (Napoli → Caserta)', 'primary', 14.5, 24, 'asphalt', [
    [95, 146],
    [95, -20],
    [95, -210],
    [95, -420],
    [95, -660],
    [95, -880],
    [95, -945],
  ]);
  addRoad('Via Marina — Strada Vesuviana SS18 (Porto → Ercolano → Pompei → Sorrento)', 'primary', 13.5, 22, 'asphalt', [
    [-460, 118],
    [-260, 134],
    [-95, 146],
    [0, 146],
    [135, 138],
    [265, 128],
    [390, 95],
    [495, 122],
    [545, 265],
  ]);
  addRoad('Via Posillipo — Via Domiziana (Lungomare → Campi Flegrei)', 'primary', 11.5, 19, 'asphalt', [
    [-260, 134],
    [-420, 52],
    [-555, -55],
    [-570, -110],
  ]);

  // Iconic Historic East-West & Diagonal Boulevards
  addRoad('Via Chiaia — Via Acton — Piazza Municipio', 'primary', 11.5, 16, 'basolato', [
    [-210, 58],
    [-95, 58],
    [0, 62],
    [135, 62],
    [265, 62],
  ]);
  addRoad('Spaccanapoli (Via Benedetto Croce — Via dei Tribunali)', 'secondary', 9.5, 14, 'basolato', [
    [-190, -140],
    [-85, -140],
    [0, -140],
    [95, -140],
    [190, -140],
    [275, -140],
  ]);
  addRoad('Via Duomo — Corso Umberto I', 'primary', 11.0, 16, 'basolato', [
    [170, 134],
    [170, -25],
    [170, -140],
    [170, -210],
    [170, -340],
  ]);
  addRoad('Corso Vittorio Emanuele (Centro → Vomero / Castel Sant\'Elmo)', 'secondary', 10.5, 16, 'asphalt', [
    [-95, 58],
    [-155, -20],
    [-215, -110],
    [-245, -195],
    [-170, -270],
    [0, -320],
  ]);
  addRoad('Via Roma Quartieri Spagnoli', 'residential', 7.8, 12, 'basolato', [
    [-85, 58],
    [-85, -45],
    [-85, -140],
    [-85, -260],
  ]);
  addRoad('Viale dei Colli Aminei (Vomero → Capodimonte → Viale Carlo III)', 'secondary', 11.0, 18, 'asphalt', [
    [-245, -205],
    [-165, -365],
    [-8, -440],
    [95, -420],
  ]);

  // Provincia di Caserta Continuous Network
  addRoad('Asse Mediano Agro Aversano (Viale Carlo III → Aversa → S.M.C.V.)', 'primary', 12.5, 22, 'asphalt', [
    [95, -720],
    [-80, -720],
    [-215, -720],
    [-240, -880],
    [-245, -945],
    [-80, -905],
    [95, -905],
  ]);
  addRoad('Via Appia — Strada per Acquedotto Carolino & Casertavecchia', 'primary', 11.5, 20, 'asphalt', [
    [95, -905],
    [245, -905],
    [388, -905],
    [388, -1045],
    [342, -1075],
    [95, -1075],
  ]);
  addRoad('Via Borgo Marinari (Causeway Castel dell\'Ovo)', 'secondary', 8.5, 12, 'basolato', [
    [-95, 146],
    [-95, 210],
  ]);
  // Scenic Bay Crossing Bridges to Capri, Procida & Ischia (continuous sea-level access!)
  addRoad('Ponte Marittimo del Golfo → Capri', 'secondary', 9.0, 22, 'asphalt', [
    [160, 144],
    [160, 275],
    [160, 395],
  ]);
  addRoad('Ponte Flegreo → Procida → Ischia', 'secondary', 9.0, 22, 'asphalt', [
    [-360, 140],
    [-360, 345],
    [-360, 385],
    [-535, 385],
  ]);

  // ============================================================================
  // 3) ICONIC MONUMENTAL PIAZZE & ROYAL PARKS
  // ============================================================================
  plazas.push(
    { id: `cw_plaza_${idSeq++}`, name: 'Piazza del Plebiscito', x: 8, z: -2, footprint: rectFootprint(8, -2, 86, 98), surface: 'basolato' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazza Municipio', x: 162, z: 62, footprint: rectFootprint(162, 62, 64, 52), surface: 'travertine' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazza del Gesù & Spaccanapoli', x: 48, z: -140, footprint: rectFootprint(48, -140, 42, 34), surface: 'basolato' },
    { id: `cw_plaza_${idSeq++}`, name: 'Largo San Gennaro (Duomo)', x: 170, z: -188, footprint: rectFootprint(170, -188, 38, 34), surface: 'travertine' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazzale San Martino (Vomero)', x: -245, z: -205, footprint: rectFootprint(-245, -205, 52, 44), surface: 'travertine' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazza Carlo di Borbone (Reggia di Caserta)', x: 95, z: -925, footprint: rectFootprint(95, -925, 118, 72), surface: 'travertine' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazza Valle di Maddaloni (Acquedotto)', x: 388, z: -910, footprint: rectFootprint(388, -910, 56, 42), surface: 'travertine' },
    { id: `cw_plaza_${idSeq++}`, name: 'Piazzetta di Capri', x: 160, z: 396, footprint: rectFootprint(160, 396, 38, 32), surface: 'travertine' },
  );

  parks.push(
    { id: `cw_park_${idSeq++}`, name: 'Villa Comunale di Napoli', x: -235, z: 105, w: 120, d: 34 },
    { id: `cw_park_${idSeq++}`, name: 'Real Bosco di Capodimonte', x: -10, z: -565, w: 185, d: 95 },
    { id: `cw_park_${idSeq++}`, name: 'Parco Reale della Reggia di Caserta', x: 95, z: -1120, w: 135, d: 185 },
    { id: `cw_park_${idSeq++}`, name: 'Parco Virgiliano (Posillipo)', x: -455, z: 88, w: 72, d: 44 },
    { id: `cw_park_${idSeq++}`, name: 'Giardini di Pompei', x: 490, z: 58, w: 68, d: 42 },
  );

  // ============================================================================
  // 4) PROCEDURAL 1:1 URBAN FABRIC FILLING EVERY DISTRICT CONTINUOUSLY (ZERO EMPTY VOIDS!)
  // ============================================================================
  const nearLandmarkOrRoad = (cx: number, cz: number, bw: number, bd: number): boolean => {
    const pad = Math.max(bw, bd) * 0.5 + 8;
    // Never build in water
    if (isCampaniaWater(cx, cz) || isCampaniaWater(cx + bw * 0.5, cz + bd * 0.5) || isCampaniaWater(cx - bw * 0.5, cz - bd * 0.5)) {
      return true;
    }
    // Keep landmarks clear
    for (const lm of landmarks) {
      const clearR =
        lm.kind === 'reggia_caserta'
          ? 74
          : lm.kind === 'plebiscito_basilica' || lm.kind === 'palazzo_reale'
            ? 56
            : lm.kind === 'acquedotto_carolino'
              ? 64
              : 42;
      if (Math.hypot(cx - lm.x, cz - lm.z) < clearR + pad * 0.45) return true;
    }
    // Keep piazze clear
    for (const pl of plazas) {
      if (Math.hypot(cx - pl.x, cz - pl.z) < 42) return true;
    }
    // Keep parks clear
    for (const pk of parks) {
      if (Math.abs(cx - pk.x) < pk.w * 0.5 + bw * 0.5 + 4 && Math.abs(cz - pk.z) < pk.d * 0.5 + bd * 0.5 + 4) {
        return true;
      }
    }
    // Keep roads clear
    for (const r of roads) {
      const clearDist = r.width * 0.5 + Math.max(bw, bd) * 0.48 + 3.0;
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((cx - a.x) * dx + (cz - a.z) * dz) / l2));
        const px = a.x + t * dx;
        const pz = a.z + t * dz;
        if (Math.hypot(cx - px, cz - pz) < clearDist) return true;
      }
    }
    return false;
  };

  interface UrbanCluster {
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    step: number;
    styles: OsmBuilding['style'][];
    minFloors: number;
    maxFloors: number;
    tints: number[];
  }

  const clusters: UrbanCluster[] = [
    // Napoli Centro / Via Toledo / Quartieri Spagnoli / Spaccanapoli / Duomo
    { cx: 40, cz: -110, rx: 280, rz: 245, step: 34, styles: ['tuff', 'terracotta', 'limestone'], minFloors: 4, maxFloors: 6, tints: [0xf7eedd, 0xf2dfc8, 0xe8d0b8, 0xf5e8d6] },
    // Vomero & Colli Aminei
    { cx: -255, cz: -215, rx: 115, rz: 105, step: 36, styles: ['limestone', 'tuff'], minFloors: 4, maxFloors: 6, tints: [0xf4eee4, 0xeee5d8, 0xf2dfc8] },
    // Posillipo & Campi Flegrei (Pozzuoli)
    { cx: -480, cz: -20, rx: 170, rz: 135, step: 42, styles: ['tuff', 'limestone', 'terracotta'], minFloors: 3, maxFloors: 5, tints: [0xf7f1e6, 0xf0dcc4, 0xe8d4bc] },
    // Capodimonte / Sanità
    { cx: 10, cz: -410, rx: 140, rz: 95, step: 38, styles: ['terracotta', 'tuff', 'limestone'], minFloors: 3, maxFloors: 5, tints: [0xf2e2cc, 0xebccb4, 0xf4ece0] },
    // Area Vesuviana: Portici -> Ercolano -> Pompei -> Sorrento
    { cx: 445, cz: 115, rx: 160, rz: 155, step: 42, styles: ['tuff', 'terracotta', 'limestone'], minFloors: 2, maxFloors: 4, tints: [0xf6ebda, 0xefd5be, 0xf2e7d5] },
    // Asse Viale Carlo III -> Caserta Centro -> Reggia
    { cx: 95, cz: -785, rx: 165, rz: 185, step: 40, styles: ['limestone', 'tuff', 'palace'], minFloors: 3, maxFloors: 5, tints: [0xf5efe5, 0xf0e4d2, 0xebe0cc] },
    // Aversa & S.M.C.V.
    { cx: -220, cz: -840, rx: 115, rz: 155, step: 42, styles: ['tuff', 'limestone', 'terracotta'], minFloors: 3, maxFloors: 5, tints: [0xf4ead8, 0xeedbc6, 0xf2ece0] },
    // Acquedotto Carolino & Casertavecchia borgo
    { cx: 365, cz: -1010, rx: 110, rz: 140, step: 42, styles: ['tuff', 'fortress', 'limestone'], minFloors: 2, maxFloors: 4, tints: [0xe8dac2, 0xdfd0b4, 0xf0e6d2] },
    // Isole: Capri, Procida, Ischia
    { cx: 160, cz: 410, rx: 68, rz: 58, step: 26, styles: ['capri_white'], minFloors: 2, maxFloors: 3, tints: [0xffffff, 0xfcfaf5] },
    { cx: -360, cz: 360, rx: 60, rz: 52, step: 26, styles: ['procida_pastel'], minFloors: 2, maxFloors: 4, tints: [0xfde4cc, 0xfad2d2, 0xd8eef5, 0xfbf2c8] },
    { cx: -555, cz: 400, rx: 72, rz: 62, step: 28, styles: ['capri_white', 'tuff'], minFloors: 2, maxFloors: 4, tints: [0xfdf9f2, 0xf4e4cc] },
  ];

  for (const cl of clusters) {
    for (let x = cl.cx - cl.rx; x <= cl.cx + cl.rx; x += cl.step) {
      for (let z = cl.cz - cl.rz; z <= cl.cz + cl.rz; z += cl.step) {
        const jx = x + (rng() - 0.5) * (cl.step * 0.35);
        const jz = z + (rng() - 0.5) * (cl.step * 0.35);
        const bw = 13 + rng() * 11;
        const bd = 12 + rng() * 10;
        if (nearLandmarkOrRoad(jx, jz, bw, bd)) continue;

        const levels = cl.minFloors + Math.floor(rng() * (cl.maxFloors - cl.minFloors + 1));
        const h = levels * 3.5 + 1.2;
        const style = cl.styles[Math.floor(rng() * cl.styles.length)];
        const tint = cl.tints[Math.floor(rng() * cl.tints.length)];
        const footprint = rng() < 0.32 ? lShapeFootprint(jx, jz, bw, bd) : rectFootprint(jx, jz, bw, bd, (rng() - 0.5) * 0.08);

        buildings.push({
          id: `cw_bldg_${idSeq++}`,
          x: jx,
          z: jz,
          w: bw,
          d: bd,
          h,
          levels,
          footprint,
          orientationRad: 0,
          style,
          roofStyle: rng() < 0.65 ? 'pitched' : 'terrace',
          hasBalconies: levels >= 3 && rng() < 0.72,
          tint,
        });
      }
    }
  }

  return {
    zone: {
      ...CAMPANIA_OSM_ZONES.napoli_centro,
      name: 'Campania 1:1 — Mondo Continuo (Napoli · Caserta · Isole)',
      shortLabel: 'Campania Continua',
      description:
        'Mondo aperto continuo senza caricamenti: Napoli, Vomero, Capodimonte, Posillipo, Campi Flegrei, Vesuvio, Pompei, Reggia di Caserta, Acquedotto Carolino, Casertavecchia e Isole del Golfo.',
    },
    source: 'osm-cache',
    bbox: { south: 40.54, west: 13.85, north: 41.15, east: 14.55 },
    roads,
    buildings,
    plazas,
    parks,
    landmarks,
    pois: landmarks.map((lm) => ({
      id: `cw_poi_${idSeq++}`,
      name: lm.name,
      kind: 'landmark' as const,
      x: lm.x,
      z: lm.z,
    })),
    fetchedAt: Date.now(),
  };
}
