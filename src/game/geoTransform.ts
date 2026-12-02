import type { AttributionEntry, GpsRoute, OsmPoint, OsmZoneId } from './types';
import type { OsmRoad } from './osmService';

/**
 * WGS84 Ellipsoid Constants (EPSG:4326 -> EPSG:4978 ECEF -> Local Tangent Plane ENU)
 * Standard OGC 3D Tiles & geodesy specification (precision < 1 mm over Campania).
 */
export const WGS84_A = 6378137.0; // Semi-major axis (meters)
export const WGS84_F = 1 / 298.257223563; // Flattening
export const WGS84_E2 = WGS84_F * (2 - WGS84_F); // First eccentricity squared

export interface GeodeticCoord {
  lat: number; // degrees
  lon: number; // degrees
  alt: number; // meters above WGS84 ellipsoid
}

export interface EcefCoord {
  x: number;
  y: number;
  z: number;
}

export interface EnuCoord {
  east: number; // +X in Three.js world
  north: number; // -Z in Three.js world
  up: number; // +Y in Three.js world
}

/**
 * Converts WGS84 geodetic coordinates (EPSG:4326) to Earth-Centered Earth-Fixed (EPSG:4978).
 */
export function wgs84ToEcef(latDeg: number, lonDeg: number, altMeters = 0): EcefCoord {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);

  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  return {
    x: (n + altMeters) * cosLat * cosLon,
    y: (n + altMeters) * cosLat * sinLon,
    z: (n * (1 - WGS84_E2) + altMeters) * sinLat,
  };
}

/**
 * Converts ECEF (EPSG:4978) to WGS84 geodetic coordinates (EPSG:4326) via Bowring's iterative method.
 */
export function ecefToWgs84(ecef: EcefCoord): GeodeticCoord {
  const { x, y, z } = ecef;
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - WGS84_E2));
  let alt = 0;

  for (let i = 0; i < 6; i++) {
    const sinLat = Math.sin(lat);
    const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    alt = p / Math.cos(lat) - n;
    lat = Math.atan2(z, p * (1 - (WGS84_E2 * n) / (n + alt)));
  }

  return {
    lat: (lat * 180) / Math.PI,
    lon: (lon * 180) / Math.PI,
    alt,
  };
}

/**
 * Projects a WGS84 point into a Local Tangent Plane ENU frame anchored at (originLat, originLon, originAlt).
 * Three.js world convention: x = east, y = up, z = -north.
 */
export function wgs84ToEnu(
  latDeg: number,
  lonDeg: number,
  altMeters: number,
  originLatDeg: number,
  originLonDeg: number,
  originAltMeters = 0,
): EnuCoord {
  const p = wgs84ToEcef(latDeg, lonDeg, altMeters);
  const o = wgs84ToEcef(originLatDeg, originLonDeg, originAltMeters);
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  const dz = p.z - o.z;

  const lat0 = (originLatDeg * Math.PI) / 180;
  const lon0 = (originLonDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat0);
  const cosLat = Math.cos(lat0);
  const sinLon = Math.sin(lon0);
  const cosLon = Math.cos(lon0);

  return {
    east: -sinLon * dx + cosLon * dy,
    north: -sinLat * cosLon * dx - sinLat * sinLon * dy + cosLat * dz,
    up: cosLat * cosLon * dx + cosLat * sinLon * dy + sinLat * dz,
  };
}

/**
 * Inverse transform: Local Tangent Plane ENU (meters) back to WGS84 (EPSG:4326).
 */
export function enuToWgs84(
  enu: EnuCoord,
  originLatDeg: number,
  originLonDeg: number,
  originAltMeters = 0,
): GeodeticCoord {
  const o = wgs84ToEcef(originLatDeg, originLonDeg, originAltMeters);
  const lat0 = (originLatDeg * Math.PI) / 180;
  const lon0 = (originLonDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat0);
  const cosLat = Math.cos(lat0);
  const sinLon = Math.sin(lon0);
  const cosLon = Math.cos(lon0);

  const dx = -sinLon * enu.east - sinLat * cosLon * enu.north + cosLat * cosLon * enu.up;
  const dy = cosLon * enu.east - sinLat * sinLon * enu.north + cosLat * sinLon * enu.up;
  const dz = cosLat * enu.north + sinLat * enu.up;

  return ecefToWgs84({ x: o.x + dx, y: o.y + dy, z: o.z + dz });
}

/**
 * Haversine geodesic distance in meters between two WGS84 points.
 */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371008.8;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat * 0.5) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon * 0.5) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Campania Official ISTAT Province Codes & Administrative Coverage Metadata:
 * - Città Metropolitana di Napoli (ISTAT code 063): 92 comuni
 * - Provincia di Caserta (ISTAT code 061): 104 comuni
 * Total: 196 comuni officially belonging to NA + CE.
 */
export const CAMPANIA_ISTAT_SUMMARY = {
  napoliProvinceCode: '063',
  napoliComuniCount: 92,
  casertaProvinceCode: '061',
  casertaComuniCount: 104,
  totalComuni: 196,
  sourceDataset: 'ISTAT Confini delle unità amministrative a fini statistici (WGS84 / UTM 32N)',
  license: 'CC BY 4.0',
} as const;

/**
 * Mandatory Open-Data & CC0 Attribution Registry (always visible in UI & validated by tests).
 */
export const OPEN_DATA_ATTRIBUTIONS: AttributionEntry[] = [
  {
    id: 'osm',
    source: 'OpenStreetMap contributors',
    scope: 'Rete stradale, marciapiedi, footprint edifici, piazze, costa, ferrovie, POI',
    license: 'ODbL 1.0',
    url: 'https://www.openstreetmap.org/copyright',
  },
  {
    id: 'overture',
    source: 'Overture Maps Foundation (Buildings & Places)',
    scope: 'Integrazione edifici 3D, altezze e POI dove OSM è incompleto',
    license: 'ODbL 1.0 / CDLA Permissive 2.0',
    url: 'https://overturemaps.org/',
  },
  {
    id: 'istat',
    source: 'ISTAT — Confini Amministrativi (Prov. 063 Napoli, Prov. 061 Caserta)',
    scope: 'Perimetri ufficiali dei 92 comuni di Napoli e 104 comuni di Caserta',
    license: 'CC BY 4.0',
    url: 'https://www.istat.it/notizia/confini-delle-unita-amministrative-a-fini-statistici-al-1-gennaio-2018-2/',
  },
  {
    id: 'copernicus',
    source: 'Copernicus DEM GLO-30 (ESA / European Union)',
    scope: 'Modello digitale di elevazione (30m) per Vesuvio, Vomero, Campi Flegrei, Capri, Ischia e Casertavecchia (con fallback analitico locale in modalità browser offline)',
    license: 'Copernicus Open License (Free & Open)',
    url: 'https://dataspace.copernicus.eu/',
  },
  {
    id: 'audio',
    source: 'Audio procedurale WebAudio + Freesound.org contributors',
    scope: 'Effetti ambientali urbani, mare del Golfo, motori e sirene',
    license: 'CC0 1.0 Public Domain',
    url: 'https://freesound.org/',
  },
];

export interface LandmarkTourStop {
  id: string;
  zoneId: OsmZoneId;
  title: string;
  subtitle: string;
  province: 'Napoli' | 'Caserta';
  lat: number;
  lon: number;
}

/**
 * Guided Architectural Landmark Tour covering all mandatory Napoli, Caserta, and Island icons.
 */
export const CAMPANIA_LANDMARK_TOUR: LandmarkTourStop[] = [
  {
    id: 'tour_plebiscito',
    zoneId: 'napoli_centro',
    title: 'Piazza del Plebiscito & Basilica S. Francesco di Paola',
    subtitle: 'Emiciclo dorico neoclassico, Palazzo Reale e affaccio su Castel dell’Ovo e Vesuvio',
    province: 'Napoli',
    lat: 40.8359,
    lon: 14.2488,
  },
  {
    id: 'tour_maschio',
    zoneId: 'napoli_porto',
    title: 'Maschio Angioino (Castel Nuovo)',
    subtitle: 'Fortezza angioina a cinque torri in piperno con Arco di Trionfo aragonese',
    province: 'Napoli',
    lat: 40.8384,
    lon: 14.2528,
  },
  {
    id: 'tour_duomo',
    zoneId: 'duomo_napoli',
    title: 'Duomo di Napoli & Spaccanapoli',
    subtitle: 'Cattedrale di San Gennaro e decumano inferiore nel cuore antico di Neapolis',
    province: 'Napoli',
    lat: 40.8527,
    lon: 14.2595,
  },
  {
    id: 'tour_santelmo',
    zoneId: 'napoli_vomero',
    title: 'Castel Sant’Elmo & Vomero',
    subtitle: 'Fortezza stellare a sei punte sulla collina del Vomero dominante il Golfo',
    province: 'Napoli',
    lat: 40.8436,
    lon: 14.2385,
  },
  {
    id: 'tour_capodimonte',
    zoneId: 'capodimonte',
    title: 'Reggia e Bosco di Capodimonte',
    subtitle: 'Residenza borbonica monumentale immersa nel parco reale collinare',
    province: 'Napoli',
    lat: 40.8671,
    lon: 14.2505,
  },
  {
    id: 'tour_flegrei',
    zoneId: 'campi_flegrei',
    title: 'Campi Flegrei & Anfiteatro Flavio (Pozzuoli)',
    subtitle: 'Caldera vulcanica flegrea, Solfatara, Rione Terra e Anfiteatro romano',
    province: 'Napoli',
    lat: 40.8258,
    lon: 14.1253,
  },
  {
    id: 'tour_reggia',
    zoneId: 'caserta_reggia',
    title: 'Reggia di Caserta & Parco Reale',
    subtitle: 'Capolavoro barocco di Luigi Vanvitelli, Piazza Carlo di Borbone e Via d’Acqua',
    province: 'Caserta',
    lat: 41.0732,
    lon: 14.3271,
  },
  {
    id: 'tour_acquedotto',
    zoneId: 'acquedotto_carolino',
    title: 'Acquedotto Carolino (Ponti della Valle)',
    subtitle: 'Triplo ordine di arcate vanvitelliane (UNESCO) che alimentano le cascate della Reggia',
    province: 'Caserta',
    lat: 41.0596,
    lon: 14.4021,
  },
  {
    id: 'tour_casertavecchia',
    zoneId: 'casertavecchia',
    title: 'Borgo Medievale di Casertavecchia',
    subtitle: 'Duomo normanno-svevo, torre campanaria e borgo in pietra sui Monti Tifatini',
    province: 'Caserta',
    lat: 41.0972,
    lon: 14.3712,
  },
  {
    id: 'tour_pompei',
    zoneId: 'provincia_napoli',
    title: 'Pompei & Area Vesuviana',
    subtitle: 'Santuario della Beata Vergine del Rosario e area archeologica ai piedi del Vesuvio',
    province: 'Napoli',
    lat: 40.7495,
    lon: 14.5008,
  },
  {
    id: 'tour_capri',
    zoneId: 'capri',
    title: 'Isola di Capri — Piazzetta & Faraglioni',
    subtitle: 'Architettura bianca mediterranea, Torre dell’Orologio e arco naturale dei Faraglioni',
    province: 'Napoli',
    lat: 40.5507,
    lon: 14.2427,
  },
  {
    id: 'tour_ischia',
    zoneId: 'ischia',
    title: 'Isola d’Ischia — Castello Aragonese',
    subtitle: 'Isolotto vulcanico fortificato collegato dal ponte aragonese sul Tirreno',
    province: 'Napoli',
    lat: 40.7318,
    lon: 13.9648,
  },
  {
    id: 'tour_procida',
    zoneId: 'procida',
    title: 'Isola di Procida — Marina Corricella',
    subtitle: 'Borgo marinaro a case pastello terrazzate, archi vefi e gozzi nel porticciolo',
    province: 'Napoli',
    lat: 40.7611,
    lon: 14.0279,
  },
  {
    id: 'tour_smcv',
    zoneId: 'provincia_caserta',
    title: 'Santa Maria Capua Vetere — Anfiteatro Campano',
    subtitle: 'Secondo anfiteatro romano più grande al mondo (antica Capua)',
    province: 'Caserta',
    lat: 41.0858,
    lon: 14.2501,
  },
];

/**
 * Pure A* shortest-path GPS router operating directly on the 1:1 OpenStreetMap road graph.
 * Snaps start (player) and destination (POI/landmark) onto the nearest OSM vertices and returns
 * an ordered polyline + total road distance in meters.
 */
export function computeOsmGpsRoute(
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
  targetName: string,
  roads: OsmRoad[] | undefined,
): GpsRoute {
  if (!roads || roads.length === 0) {
    const dist = Math.hypot(targetX - startX, targetZ - startZ);
    return {
      targetName,
      targetX,
      targetZ,
      distanceM: Math.round(dist),
      points: [
        { x: startX, z: startZ },
        { x: targetX, z: targetZ },
      ],
    };
  }

  // Build spatial vertex graph from OSM road polylines (quantize to 4m grid to stitch intersections)
  interface Node {
    id: number;
    x: number;
    z: number;
    edges: Array<{ to: number; w: number }>;
  }
  const nodes: Node[] = [];
  const keyToId = new Map<string, number>();

  const getOrCreate = (x: number, z: number): number => {
    const k = `${Math.round(x / 4)}_${Math.round(z / 4)}`;
    const existing = keyToId.get(k);
    if (existing !== undefined) return existing;
    const id = nodes.length;
    nodes.push({ id, x, z, edges: [] });
    keyToId.set(k, id);
    return id;
  };

  for (const r of roads) {
    if (r.points.length < 2) continue;
    // Subdivide long segments every ~22m so road junctions and snaps stay accurate
    const dense: OsmPoint[] = [r.points[0]];
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(segLen / 22));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        dense.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    for (let i = 0; i < dense.length - 1; i++) {
      const u = getOrCreate(dense[i].x, dense[i].z);
      const v = getOrCreate(dense[i + 1].x, dense[i + 1].z);
      if (u === v) continue;
      const dist = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].z - nodes[v].z);
      nodes[u].edges.push({ to: v, w: dist });
      nodes[v].edges.push({ to: u, w: dist });
    }
  }

  // Connect nearby vertices (<16m) across crossings so slightly offset OSM segments form one graph
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z);
      if (d > 0.1 && d < 16) {
        nodes[i].edges.push({ to: j, w: d * 1.15 });
        nodes[j].edges.push({ to: i, w: d * 1.15 });
      }
    }
  }

  const findNearestNode = (x: number, z: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (const n of nodes) {
      const d = (n.x - x) * (n.x - x) + (n.z - z) * (n.z - z);
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    return best;
  };

  const startId = findNearestNode(startX, startZ);
  const goalId = findNearestNode(targetX, targetZ);

  // Standard A* search
  const gScore = new Float64Array(nodes.length).fill(Infinity);
  const fScore = new Float64Array(nodes.length).fill(Infinity);
  const cameFrom = new Int32Array(nodes.length).fill(-1);
  const closed = new Uint8Array(nodes.length);
  const open = new Set<number>([startId]);

  gScore[startId] = 0;
  fScore[startId] = Math.hypot(nodes[goalId].x - nodes[startId].x, nodes[goalId].z - nodes[startId].z);

  while (open.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const id of open) {
      if (fScore[id] < bestF) {
        bestF = fScore[id];
        current = id;
      }
    }
    if (current < 0 || current === goalId) break;
    open.delete(current);
    closed[current] = 1;

    for (const edge of nodes[current].edges) {
      if (closed[edge.to]) continue;
      const tentativeG = gScore[current] + edge.w;
      if (tentativeG < gScore[edge.to]) {
        cameFrom[edge.to] = current;
        gScore[edge.to] = tentativeG;
        fScore[edge.to] =
          tentativeG + Math.hypot(nodes[goalId].x - nodes[edge.to].x, nodes[goalId].z - nodes[edge.to].z);
        open.add(edge.to);
      }
    }
  }

  // Reconstruct route polyline
  const pathPoints: OsmPoint[] = [{ x: startX, z: startZ }];
  if (cameFrom[goalId] !== -1 || startId === goalId) {
    const rev: OsmPoint[] = [];
    let cur = goalId;
    while (cur !== -1) {
      rev.push({ x: nodes[cur].x, z: nodes[cur].z });
      cur = cameFrom[cur];
    }
    rev.reverse();
    pathPoints.push(...rev);
  }
  pathPoints.push({ x: targetX, z: targetZ });

  let totalM = 0;
  for (let i = 0; i < pathPoints.length - 1; i++) {
    totalM += Math.hypot(pathPoints[i + 1].x - pathPoints[i].x, pathPoints[i + 1].z - pathPoints[i].z);
  }

  return {
    targetName,
    targetX,
    targetZ,
    distanceM: Math.round(totalM),
    points: pathPoints,
  };
}
