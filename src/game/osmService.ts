import type {
  CampaniaSearchCandidate,
  LandmarkPlacement,
  OsmBbox,
  OsmCoastMode,
  OsmLoadSource,
  OsmPoint,
  OsmTileCoord,
  OsmZoneCategory,
  OsmZoneId,
  OsmZoneMeta,
} from './types';

export type OsmRoadPoint = OsmPoint;

export interface OsmRoad {
  id: string;
  name: string;
  highway: string;
  surface: 'asphalt' | 'basolato' | 'cobble' | 'pedestrian';
  width: number;
  speedLimit: number;
  points: OsmRoadPoint[];
}

export interface OsmBuilding {
  id: string;
  name?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  levels: number;
  footprint: OsmPoint[];
  orientationRad: number;
  style:
    | 'tuff'
    | 'terracotta'
    | 'limestone'
    | 'glass'
    | 'industrial'
    | 'palace'
    | 'fortress'
    | 'capri_white'
    | 'procida_pastel';
  roofStyle: 'flat' | 'pitched' | 'dome' | 'terrace';
  hasBalconies: boolean;
  tint: number;
}

export interface OsmPlaza {
  id: string;
  name?: string;
  x: number;
  z: number;
  footprint: OsmPoint[];
  surface: 'travertine' | 'basolato';
}

export interface OsmPark {
  id: string;
  name?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  footprint?: OsmPoint[];
}

export interface OsmPoi {
  id: string;
  name: string;
  kind: 'hospital' | 'police' | 'bar' | 'pizzeria' | 'tabacchi' | 'alimentari' | 'lavanderia' | 'landmark';
  x: number;
  z: number;
}

export interface OsmParsedTile {
  zone: OsmZoneMeta;
  bbox: OsmBbox;
  source: OsmLoadSource;
  fetchedAt: number;
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  plazas: OsmPlaza[];
  parks: OsmPark[];
  pois: OsmPoi[];
  landmarks: LandmarkPlacement[];
  islandRadius?: number;
}

export interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
}

export interface OverpassResponse {
  version?: number;
  elements?: OverpassElement[];
}

const EARTH_RADIUS_M = 6378137;
const DEG2RAD = Math.PI / 180;

/**
 * Standard OpenStreetMap Slippy Map tile coordinates (Web Mercator XYZ).
 */
export function latLonToTile(lat: number, lon: number, zoom = 15): OsmTileCoord {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = clampedLat * DEG2RAD;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  return { z: zoom, x, y };
}

/**
 * Inverse Slippy Map tile coordinates to WGS84 bounding box.
 */
export function tileToBbox(z: number, x: number, y: number): OsmBbox {
  const n = Math.pow(2, z);
  const west = (x / n) * 360 - 180;
  const east = ((x + 1) / n) * 360 - 180;
  const northRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const southRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 1)) / n)));
  return {
    south: southRad / DEG2RAD,
    west,
    north: northRad / DEG2RAD,
    east,
  };
}

/**
 * Builds an OSM raster tile URL for attribution/reference previews.
 */
export function getOsmTileUrl(coord: OsmTileCoord): string {
  return `https://tile.openstreetmap.org/${coord.z}/${coord.x}/${coord.y}.png`;
}

/**
 * Computes a local WGS84 bounding box centered on (lat, lon) with half-extent in meters (1:1 scale).
 */
export function bboxAroundPoint(lat: number, lon: number, radiusMeters: number): OsmBbox {
  const dLat = (radiusMeters / EARTH_RADIUS_M) / DEG2RAD;
  const dLon = (radiusMeters / (EARTH_RADIUS_M * Math.cos(lat * DEG2RAD))) / DEG2RAD;
  return {
    south: lat - dLat,
    west: lon - dLon,
    north: lat + dLat,
    east: lon + dLon,
  };
}

/**
 * Local tangent-plane projection (true 1:1 meters): +X = East, +Z = South (Three.js world axes).
 */
export function projectLatLonToLocal(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number,
): OsmPoint {
  const cosLat = Math.cos(originLat * DEG2RAD);
  const x = (lon - originLon) * DEG2RAD * EARTH_RADIUS_M * cosLat + 0;
  const z = -(lat - originLat) * DEG2RAD * EARTH_RADIUS_M + 0;
  return { x, z };
}

function makeZone(base: Omit<OsmZoneMeta, 'tileCoord' | 'osmTileUrl'>): OsmZoneMeta {
  const tileCoord = latLonToTile(base.centerLat, base.centerLon, 15);
  return {
    ...base,
    tileCoord,
    osmTileUrl: getOsmTileUrl(tileCoord),
  };
}

/**
 * Comprehensive 1:1 Campania Atlas covering Napoli (all iconic historic quarters),
 * Provincia di Napoli (15 major comuni), Caserta (Reggia, Casertavecchia, San Leucio),
 * Provincia di Caserta (11 major comuni), and ALL islands of the Gulf (Capri, Anacapri,
 * Ischia Porto, Forio, Sant'Angelo, Procida, Nisida).
 */
const RAW_ZONES: Array<Omit<OsmZoneMeta, 'tileCoord' | 'osmTileUrl'>> = [
  // ---- NAPOLI CITTÀ ----
  {
    id: 'napoli_centro',
    name: 'Napoli — Piazza del Plebiscito & Lungomare',
    shortLabel: 'Napoli Plebiscito',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8359,
    centerLon: 14.2488,
    radiusMeters: 260,
    primaryLandmark: 'plebiscito_basilica',
    pavementStyle: 'basolato',
    description: "Piazza del Plebiscito, Basilica di S. Francesco di Paola, Palazzo Reale, Via Toledo e Castel dell'Ovo.",
  },
  {
    id: 'napoli_spaccanapoli',
    name: 'Napoli — Spaccanapoli & Centro Storico',
    shortLabel: 'Spaccanapoli',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8489,
    centerLon: 14.2564,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Via San Gregorio Armeno, Via dei Tribunali, Piazza San Domenico Maggiore e decumani in basolato lavico.',
  },
  {
    id: 'napoli_quartieri',
    name: 'Napoli — Quartieri Spagnoli & Via Toledo',
    shortLabel: 'Quartieri Spagnoli',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8414,
    centerLon: 14.2468,
    radiusMeters: 240,
    pavementStyle: 'basolato',
    description: 'Reticolo ortogonale storico, vicoli con panni stesi, Via Toledo, Largo Maradona e bassi napoletani.',
  },
  {
    id: 'napoli_porto',
    name: 'Napoli — Maschio Angioino & Molo Beverello',
    shortLabel: 'Maschio Angioino',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8384,
    centerLon: 14.2537,
    radiusMeters: 260,
    primaryLandmark: 'maschio_angioino',
    pavementStyle: 'basolato',
    description: 'Castel Nuovo, Piazza Municipio, Via Marina, imbarchi aliscafi per Capri/Ischia/Procida e terminal porto.',
  },
  {
    id: 'napoli_vomero',
    name: "Napoli — Vomero & Castel Sant'Elmo",
    shortLabel: "Vomero / Sant'Elmo",
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8436,
    centerLon: 14.2385,
    radiusMeters: 250,
    primaryLandmark: 'castel_sant_elmo',
    pavementStyle: 'asphalt',
    description: "Piazza Vanvitelli, Certosa di San Martino, fortezza stellare di Castel Sant'Elmo e palazzi liberty collinari.",
  },
  {
    id: 'duomo_napoli',
    name: 'Napoli — Duomo di San Gennaro & Decumani',
    shortLabel: 'Duomo Napoli',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8527,
    centerLon: 14.2595,
    radiusMeters: 245,
    primaryLandmark: 'duomo_napoli',
    pavementStyle: 'basolato',
    description: 'Cattedrale metropolitana di San Gennaro, Via Duomo, Via dei Tribunali e centro antico UNESCO.',
  },
  {
    id: 'capodimonte',
    name: 'Napoli — Reggia e Bosco di Capodimonte',
    shortLabel: 'Capodimonte',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8671,
    centerLon: 14.2505,
    radiusMeters: 260,
    primaryLandmark: 'capodimonte',
    pavementStyle: 'asphalt',
    description: 'Reggia borbonica di Capodimonte, Porta Grande, Real Bosco e belvedere sulla città e sul Vesuvio.',
  },
  {
    id: 'napoli_posillipo',
    name: 'Napoli — Posillipo & Marechiaro',
    shortLabel: 'Posillipo',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8058,
    centerLon: 14.2054,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Via Posillipo panoramica, ville sul mare, discesa Marechiaro e terrazze sul Golfo di Napoli.',
  },

  // ---- PROVINCIA DI NAPOLI (Città Metropolitana) ----
  {
    id: 'campi_flegrei',
    name: 'Campi Flegrei — Solfatara & Anfiteatro Flavio',
    shortLabel: 'Campi Flegrei',
    comune: 'Pozzuoli',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8258,
    centerLon: 14.1253,
    radiusMeters: 260,
    primaryLandmark: 'campi_flegrei',
    pavementStyle: 'basolato',
    description: 'Caldera vulcanica dei Campi Flegrei, Anfiteatro Flavio, Solfatara, Lago d’Averno e Rione Terra.',
  },
  {
    id: 'provincia_napoli',
    name: 'Pompei — Piazza Bartolo Longo & Santuario',
    shortLabel: 'Pompei',
    comune: 'Pompei',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.7495,
    centerLon: 14.4998,
    radiusMeters: 250,
    primaryLandmark: 'santuario_pompei',
    pavementStyle: 'basolato',
    description: 'Santuario della Beata Vergine del Rosario, Via Roma, Piazza Bartolo Longo e area archeologica ai piedi del Vesuvio.',
  },
  {
    id: 'sorrento',
    name: 'Sorrento — Piazza Tasso & Corso Italia',
    shortLabel: 'Sorrento',
    comune: 'Sorrento',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.6263,
    centerLon: 14.3758,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Piazza Tasso, Corso Italia, Marina Piccola, limoneti e costone tufaceo sulla Penisola Sorrentina.',
  },
  {
    id: 'ercolano',
    name: 'Ercolano — Corso Resina & Scavi',
    shortLabel: 'Ercolano',
    comune: 'Ercolano',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8069,
    centerLon: 14.3496,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Miglio d’Oro, Corso Resina, mercato di Pugliano, ville vesuviane settecentesche e Scavi di Ercolano.',
  },
  {
    id: 'pozzuoli',
    name: 'Pozzuoli — Rione Terra & Lungomare',
    shortLabel: 'Pozzuoli',
    comune: 'Pozzuoli',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8229,
    centerLon: 14.1204,
    radiusMeters: 250,
    primaryLandmark: 'anfiteatro_campano',
    pavementStyle: 'basolato',
    description: 'Piazza della Repubblica, Tempio di Serapide, porto flegreo, Rione Terra e Anfiteatro Flavio.',
  },
  {
    id: 'torre_del_greco',
    name: 'Torre del Greco — Piazza Santa Croce',
    shortLabel: 'Torre del Greco',
    comune: 'Torre del Greco',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.7859,
    centerLon: 14.3694,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Basilica di Santa Croce, Corso Vittorio Emanuele, botteghe del corallo e porto borbonico.',
  },
  {
    id: 'castellammare',
    name: 'Castellammare di Stabia — Villa Comunale',
    shortLabel: 'Castellammare',
    comune: 'Castellammare di Stabia',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.6956,
    centerLon: 14.4806,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Lungomare Garibaldi, Cassa Armonica, Corso Vittorio Emanuele e cantieri navali stabiesi.',
  },
  {
    id: 'portici',
    name: 'Portici — Reggia di Portici & Via Università',
    shortLabel: 'Portici',
    comune: 'Portici',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.8132,
    centerLon: 14.3435,
    radiusMeters: 250,
    primaryLandmark: 'palazzo_reale',
    pavementStyle: 'basolato',
    description: 'Reggia Borbonica di Portici, Orto Botanico, Corso Garibaldi e porto del Granatello.',
  },
  {
    id: 'bacoli',
    name: 'Bacoli & Baia — Lago Miseno',
    shortLabel: 'Bacoli',
    comune: 'Bacoli',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.7995,
    centerLon: 14.0764,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Borgo storico di Bacoli, Piscina Mirabilis, Castello Aragonese di Baia e costa flegrea.',
  },
  {
    id: 'giugliano',
    name: 'Giugliano in Campania — Piazza Gramsci',
    shortLabel: 'Giugliano',
    comune: 'Giugliano in Campania',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9287,
    centerLon: 14.1965,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'asphalt',
    description: 'Corso Campano, Piazza Matteotti, Chiesa di Santa Sofia e vie commerciali dell’area nord di Napoli.',
  },
  {
    id: 'nola',
    name: 'Nola — Piazza Duomo & Gigli',
    shortLabel: 'Nola',
    comune: 'Nola',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9259,
    centerLon: 14.5284,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Piazza Duomo, Palazzo Orsini, Corso Tommaso Vitale e storico percorso della Festa dei Gigli.',
  },
  {
    id: 'acerra',
    name: 'Acerra — Castello dei Conti & Piazza Duomo',
    shortLabel: 'Acerra',
    comune: 'Acerra',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9453,
    centerLon: 14.3712,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Castello Baronale, Museo di Pulcinella, Corso Garibaldi e centro storico acerrano.',
  },
  {
    id: 'afragola',
    name: 'Afragola — Piazza Municipio & Corso Garibaldi',
    shortLabel: 'Afragola',
    comune: 'Afragola',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9228,
    centerLon: 14.3106,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'asphalt',
    description: 'Basilica di Sant’Antonio, Piazza Castello, Corso Garibaldi e quartieri storici dell’hinterland.',
  },
  {
    id: 'casoria',
    name: 'Casoria — Piazza Cirillo & Via Principe di Piemonte',
    shortLabel: 'Casoria',
    comune: 'Casoria',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9061,
    centerLon: 14.2932,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Piazza San Paolo, Via Marconi, palazzi novecenteschi e snodo urbano tra Napoli e Afragola.',
  },
  {
    id: 'marano',
    name: 'Marano di Napoli — Corso Europa',
    shortLabel: 'Marano',
    comune: 'Marano di Napoli',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.8975,
    centerLon: 14.1886,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Corso Umberto I, Corso Europa, colline dei Camaldoli e borghi dell’area flegreo-collinare.',
  },
  {
    id: 'torre_annunziata',
    name: 'Torre Annunziata — Corso Vittorio Emanuele & Oplontis',
    shortLabel: 'Torre Annunziata',
    comune: 'Torre Annunziata',
    province: 'Napoli',
    category: 'provincia_napoli',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.7562,
    centerLon: 14.4465,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Villa di Poppea (Oplontis), Corso Vittorio Emanuele III, storici pastifici e lungomare vesuviano.',
  },

  // ---- CASERTA CITTÀ ----
  {
    id: 'caserta_reggia',
    name: 'Caserta — Reggia Vanvitelliana & Viale Carlo III',
    shortLabel: 'Caserta Reggia',
    comune: 'Caserta',
    province: 'Caserta',
    category: 'caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0732,
    centerLon: 14.3272,
    radiusMeters: 270,
    primaryLandmark: 'reggia_caserta',
    pavementStyle: 'basolato',
    description: 'Reggia di Caserta in scala 1:1, Piazza Carlo di Borbone, Viale Carlo III, Corso Trieste e Parco Reale.',
  },
  {
    id: 'casertavecchia',
    name: 'Casertavecchia — Borgo Medievale & Duomo',
    shortLabel: 'Casertavecchia',
    comune: 'Caserta',
    province: 'Caserta',
    category: 'caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0977,
    centerLon: 14.3694,
    radiusMeters: 230,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Piazza Vescovado, Cattedrale di San Michele Arcangelo, torre del castello normanno e vicoli in pietra.',
  },
  {
    id: 'san_leucio',
    name: 'Caserta — Belvedere di San Leucio',
    shortLabel: 'San Leucio',
    comune: 'Caserta',
    province: 'Caserta',
    category: 'caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.1003,
    centerLon: 14.3168,
    radiusMeters: 240,
    primaryLandmark: 'palazzo_reale',
    pavementStyle: 'basolato',
    description: 'Complesso Monumentale del Belvedere, Reali Setifici borbonici e borgo operaio settecentesco.',
  },
  {
    id: 'acquedotto_carolino',
    name: 'Acquedotto Carolino — Ponti della Valle (UNESCO)',
    shortLabel: 'Acq. Carolino',
    comune: 'Valle di Maddaloni',
    province: 'Caserta',
    category: 'caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0596,
    centerLon: 14.4021,
    radiusMeters: 260,
    primaryLandmark: 'acquedotto_carolino',
    pavementStyle: 'asphalt',
    description: 'Ponte-acquedotto a tre ordini di arcate progettato da Luigi Vanvitelli per alimentare il Parco Reale di Caserta.',
  },

  // ---- PROVINCIA DI CASERTA ----
  {
    id: 'litorale_domizio',
    name: 'Litorale Domizio — Pineta Mare & Via Domitiana',
    shortLabel: 'Litorale Domizio',
    comune: 'Castel Volturno',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 40.9625,
    centerLon: 13.9722,
    radiusMeters: 260,
    pavementStyle: 'asphalt',
    description: 'Costa tirrenica casertana tra Pineta Mare, Via Domitiana, foce del Volturno e riserva dei Variconi.',
  },
  {
    id: 'provincia_caserta',
    name: 'Santa Maria Capua Vetere — Anfiteatro Campano',
    shortLabel: 'S.M. Capua Vetere',
    comune: 'Santa Maria Capua Vetere',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0858,
    centerLon: 14.2504,
    radiusMeters: 250,
    primaryLandmark: 'anfiteatro_campano',
    pavementStyle: 'basolato',
    description: 'Anfiteatro Campano di Spartaco, Piazza Adriano, Corso Garibaldi e antica Via Appia.',
  },
  {
    id: 'aversa',
    name: 'Aversa — Via Roma & Piazza Municipio',
    shortLabel: 'Aversa',
    comune: 'Aversa',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 40.9735,
    centerLon: 14.2069,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Città normanna dalle cento chiese: Via Roma, Arco dell’Annunziata, Piazza Duomo e Porta Napoli.',
  },
  {
    id: 'capua',
    name: 'Capua — Piazza dei Giudici & Corso Appio',
    shortLabel: 'Capua',
    comune: 'Capua',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.1066,
    centerLon: 14.2136,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Anello del fiume Volturno, Cattedrale di Capua, Corso Appio, Torri di Federico II e Museo Campano.',
  },
  {
    id: 'marcianise',
    name: 'Marcianise — Piazza Umberto I & Duomo',
    shortLabel: 'Marcianise',
    comune: 'Marcianise',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0315,
    centerLon: 14.3005,
    radiusMeters: 250,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Piazza Umberto I, Chiesa dell’Annunziata, Via Marconi e palazzi a corte della Terra di Lavoro.',
  },
  {
    id: 'maddaloni',
    name: 'Maddaloni — Piazza Matteotti & Castello',
    shortLabel: 'Maddaloni',
    comune: 'Maddaloni',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0361,
    centerLon: 14.3849,
    radiusMeters: 250,
    pavementStyle: 'basolato',
    description: 'Corso I Ottobre, Piazza della Pace, Basilica del Corpus Domini e colline verso l’Acquedotto Carolino.',
  },
  {
    id: 'mondragone',
    name: 'Mondragone — Lungomare & Piazza Umberto I',
    shortLabel: 'Mondragone',
    comune: 'Mondragone',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 41.1086,
    centerLon: 13.8842,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Viale Margherita, lungomare domitio sul Tirreno, centro storico ai piedi del Monte Petrino.',
  },
  {
    id: 'castel_volturno',
    name: 'Castel Volturno — Centro Storico & Foce',
    shortLabel: 'Castel Volturno',
    comune: 'Castel Volturno',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'coastal',
    centerLat: 41.0493,
    centerLon: 13.9259,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Piazza Annunziata, Castello Volturnese, ponte sul Volturno e litorale domitio.',
  },
  {
    id: 'sessa_aurunca',
    name: 'Sessa Aurunca — Corso Lucilio & Piazza Duomo',
    shortLabel: 'Sessa Aurunca',
    comune: 'Sessa Aurunca',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.2361,
    centerLon: 13.9348,
    radiusMeters: 240,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Cattedrale romanica, Teatro Romano, Castello Ducale e Corso Lucilio nell’Alto Casertano.',
  },
  {
    id: 'teano',
    name: 'Teano — Piazza Umberto I & Centro Storico',
    shortLabel: 'Teano',
    comune: 'Teano',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.2518,
    centerLon: 14.0672,
    radiusMeters: 240,
    primaryLandmark: 'duomo_campano',
    pavementStyle: 'basolato',
    description: 'Loggione di Teano, Piazza Duomo, Corso Vittorio Emanuele e vicoli del borgo sidicino.',
  },
  {
    id: 'piedimonte_matese',
    name: 'Piedimonte Matese — Piazza Roma & Vallata',
    shortLabel: 'Piedimonte Matese',
    comune: 'Piedimonte Matese',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.3556,
    centerLon: 14.3741,
    radiusMeters: 240,
    pavementStyle: 'basolato',
    description: 'Piazza Roma, Via Sorgente, borgo ai piedi del Massiccio del Matese.',
  },
  {
    id: 'casal_di_principe',
    name: 'Casal di Principe — Corso Umberto I',
    shortLabel: 'Casal di Principe',
    comune: 'Casal di Principe',
    province: 'Caserta',
    category: 'provincia_caserta',
    isIsland: false,
    coastMode: 'inland',
    centerLat: 41.0102,
    centerLon: 14.1278,
    radiusMeters: 250,
    pavementStyle: 'asphalt',
    description: 'Corso Umberto I, Piazza Villa e tessuto urbano dell’agro aversano.',
  },

  // ---- ISOLE DEL GOLFO (PROVINCIA DI NAPOLI) ----
  {
    id: 'capri',
    name: 'Isola di Capri — Piazzetta & Faraglioni',
    shortLabel: 'Capri',
    comune: 'Capri',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.5507,
    centerLon: 14.2426,
    radiusMeters: 245,
    primaryLandmark: 'capri_piazzetta',
    pavementStyle: 'limestone',
    description: 'Piazzetta Umberto I con Torre dell’Orologio, Via Camerelle, ville bianche a cupola e Faraglioni sul mare.',
  },
  {
    id: 'anacapri',
    name: 'Isola di Capri — Anacapri & Piazza Vittoria',
    shortLabel: 'Anacapri',
    comune: 'Anacapri',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.5542,
    centerLon: 14.2185,
    radiusMeters: 240,
    primaryLandmark: 'capri_piazzetta',
    pavementStyle: 'limestone',
    description: 'Piazza Vittoria, Via Giuseppe Orlandi, Villa San Michele e terrazze panoramiche sul Golfo.',
  },
  {
    id: 'ischia',
    name: "Isola d'Ischia — Ischia Ponte & Castello Aragonese",
    shortLabel: 'Ischia',
    comune: 'Ischia',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.7318,
    centerLon: 13.9612,
    radiusMeters: 255,
    primaryLandmark: 'castello_aragonese',
    pavementStyle: 'basolato',
    description: 'Borgo di Ischia Ponte, ponte in pietra verso il Castello Aragonese, Corso Vittoria Colonna e costa termale.',
  },
  {
    id: 'forio_ischia',
    name: "Isola d'Ischia — Forio & Chiesa del Soccorso",
    shortLabel: 'Forio (Ischia)',
    comune: 'Forio',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.7376,
    centerLon: 13.8588,
    radiusMeters: 245,
    primaryLandmark: 'capri_piazzetta',
    pavementStyle: 'limestone',
    description: 'Torrione di Forio, Corso Francesco Regine, promontorio bianco del Soccorso e porto turistico.',
  },
  {
    id: 'sant_angelo_ischia',
    name: "Isola d'Ischia — Borgo di Sant'Angelo",
    shortLabel: "Sant'Angelo",
    comune: 'Serrara Fontana',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.6957,
    centerLon: 13.8923,
    radiusMeters: 230,
    primaryLandmark: 'procida_corricella',
    pavementStyle: 'limestone',
    description: 'Piazzetta marinara, case mediterranee a picco, istmo sabbioso e porticciolo di Sant’Angelo.',
  },
  {
    id: 'procida',
    name: 'Isola di Procida — Marina Corricella & Terra Murata',
    shortLabel: 'Procida',
    comune: 'Procida',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.7604,
    centerLon: 14.0285,
    radiusMeters: 235,
    primaryLandmark: 'procida_corricella',
    pavementStyle: 'basolato',
    description: 'Anfiteatro pastello di Marina Corricella, archi vefi, gozzi in legno, Via Roma e Abbazia di Terra Murata.',
  },
  {
    id: 'nisida',
    name: 'Isola di Nisida — Golfo di Pozzuoli (NA)',
    shortLabel: 'Nisida',
    comune: 'Napoli',
    province: 'Napoli',
    category: 'isole',
    isIsland: true,
    coastMode: 'island',
    centerLat: 40.7955,
    centerLon: 14.1636,
    radiusMeters: 225,
    primaryLandmark: 'castello_aragonese',
    pavementStyle: 'basolato',
    description: 'Isolotto vulcanico a mezzaluna collegato a Coroglio dal pontile in pietra, baia di Porto Paone e fortezza.',
  },
];

export const CAMPANIA_OSM_ZONES: Record<string, OsmZoneMeta> = Object.fromEntries(
  RAW_ZONES.map((z) => [z.id, makeZone(z)]),
);

export const OSM_ZONE_LIST: OsmZoneMeta[] = RAW_ZONES.map((z) => CAMPANIA_OSM_ZONES[z.id]);

/**
 * Additional Campania comuni (Napoli + Caserta provinces) searchable offline & streamed 1:1 via Overpass!
 */
const EXTRA_CAMPANIA_COMUNI: Array<{
  name: string;
  province: 'Napoli' | 'Caserta';
  lat: number;
  lon: number;
  coastMode: OsmCoastMode;
  isIsland?: boolean;
}> = [
  { name: 'Vico Equense', province: 'Napoli', lat: 40.6625, lon: 14.4267, coastMode: 'coastal' },
  { name: 'Meta', province: 'Napoli', lat: 40.6422, lon: 14.4158, coastMode: 'coastal' },
  { name: 'Piano di Sorrento', province: 'Napoli', lat: 40.6345, lon: 14.4112, coastMode: 'coastal' },
  { name: 'Sant’Agnello', province: 'Napoli', lat: 40.6295, lon: 14.3988, coastMode: 'coastal' },
  { name: 'Massa Lubrense', province: 'Napoli', lat: 40.6095, lon: 14.3435, coastMode: 'coastal' },
  { name: 'Gragnano', province: 'Napoli', lat: 40.6952, lon: 14.5162, coastMode: 'inland' },
  { name: 'Boscoreale', province: 'Napoli', lat: 40.7753, lon: 14.4762, coastMode: 'inland' },
  { name: 'Boscotrecase', province: 'Napoli', lat: 40.7798, lon: 14.4622, coastMode: 'inland' },
  { name: 'San Giorgio a Cremano', province: 'Napoli', lat: 40.8318, lon: 14.3364, coastMode: 'coastal' },
  { name: 'San Sebastiano al Vesuvio', province: 'Napoli', lat: 40.8414, lon: 14.3705, coastMode: 'inland' },
  { name: 'Somma Vesuviana', province: 'Napoli', lat: 40.8722, lon: 14.4362, coastMode: 'inland' },
  { name: 'Ottaviano', province: 'Napoli', lat: 40.8505, lon: 14.4775, coastMode: 'inland' },
  { name: 'Terzigno', province: 'Napoli', lat: 40.8069, lon: 14.5022, coastMode: 'inland' },
  { name: 'San Giuseppe Vesuviano', province: 'Napoli', lat: 40.8364, lon: 14.5048, coastMode: 'inland' },
  { name: 'Poggiomarino', province: 'Napoli', lat: 40.7995, lon: 14.5442, coastMode: 'inland' },
  { name: 'Palma Campania', province: 'Napoli', lat: 40.8691, lon: 14.5528, coastMode: 'inland' },
  { name: 'Pomigliano d’Arco', province: 'Napoli', lat: 40.9102, lon: 14.3878, coastMode: 'inland' },
  { name: 'Casalnuovo di Napoli', province: 'Napoli', lat: 40.9125, lon: 14.3492, coastMode: 'inland' },
  { name: 'Volla', province: 'Napoli', lat: 40.8781, lon: 14.3435, coastMode: 'inland' },
  { name: 'Cercola', province: 'Napoli', lat: 40.8595, lon: 14.3578, coastMode: 'inland' },
  { name: 'Caivano', province: 'Napoli', lat: 40.9502, lon: 14.3042, coastMode: 'inland' },
  { name: 'Cardito', province: 'Napoli', lat: 40.9412, lon: 14.2981, coastMode: 'inland' },
  { name: 'Frattamaggiore', province: 'Napoli', lat: 40.9418, lon: 14.2722, coastMode: 'inland' },
  { name: 'Sant’Antimo', province: 'Napoli', lat: 40.9442, lon: 14.2361, coastMode: 'inland' },
  { name: 'Melito di Napoli', province: 'Napoli', lat: 40.9195, lon: 14.2312, coastMode: 'inland' },
  { name: 'Mugnano di Napoli', province: 'Napoli', lat: 40.9092, lon: 14.2098, coastMode: 'inland' },
  { name: 'Villaricca', province: 'Napoli', lat: 40.9175, lon: 14.1942, coastMode: 'inland' },
  { name: 'Qualiano', province: 'Napoli', lat: 40.9182, lon: 14.1502, coastMode: 'inland' },
  { name: 'Quarto', province: 'Napoli', lat: 40.8782, lon: 14.1362, coastMode: 'inland' },
  { name: 'Monte di Procida', province: 'Napoli', lat: 40.7992, lon: 14.0492, coastMode: 'coastal' },
  { name: 'Arzano', province: 'Napoli', lat: 40.9152, lon: 14.2682, coastMode: 'inland' },
  { name: 'Casavatore', province: 'Napoli', lat: 40.9002, lon: 14.2742, coastMode: 'inland' },
  { name: 'Casandrino', province: 'Napoli', lat: 40.9352, lon: 14.2505, coastMode: 'inland' },
  { name: 'Grumo Nevano', province: 'Napoli', lat: 40.9388, lon: 14.2612, coastMode: 'inland' },
  { name: 'Barano d’Ischia', province: 'Napoli', lat: 40.7145, lon: 13.9242, coastMode: 'island', isIsland: true },
  { name: 'Casamicciola Terme', province: 'Napoli', lat: 40.7478, lon: 13.9082, coastMode: 'island', isIsland: true },
  { name: 'Lacco Ameno', province: 'Napoli', lat: 40.7525, lon: 13.8895, coastMode: 'island', isIsland: true },
  { name: 'San Nicola la Strada', province: 'Caserta', lat: 41.0558, lon: 14.3392, coastMode: 'inland' },
  { name: 'Casagiove', province: 'Caserta', lat: 41.0762, lon: 14.3105, coastMode: 'inland' },
  { name: 'Casapulla', province: 'Caserta', lat: 41.0805, lon: 14.2912, coastMode: 'inland' },
  { name: 'Curti', province: 'Caserta', lat: 41.0785, lon: 14.2795, coastMode: 'inland' },
  { name: 'San Prisco', province: 'Caserta', lat: 41.0885, lon: 14.2768, coastMode: 'inland' },
  { name: 'Recale', province: 'Caserta', lat: 41.0532, lon: 14.3038, coastMode: 'inland' },
  { name: 'Portico di Caserta', province: 'Caserta', lat: 41.0528, lon: 14.2872, coastMode: 'inland' },
  { name: 'Macerata Campania', province: 'Caserta', lat: 41.0695, lon: 14.2722, coastMode: 'inland' },
  { name: 'Orta di Atella', province: 'Caserta', lat: 40.9682, lon: 14.2665, coastMode: 'inland' },
  { name: 'Succivo', province: 'Caserta', lat: 40.9802, lon: 14.2562, coastMode: 'inland' },
  { name: 'Sant’Arpino', province: 'Caserta', lat: 40.9575, lon: 14.2485, coastMode: 'inland' },
  { name: 'Gricignano di Aversa', province: 'Caserta', lat: 40.9805, lon: 14.2345, coastMode: 'inland' },
  { name: 'Carinaro', province: 'Caserta', lat: 40.9842, lon: 14.2192, coastMode: 'inland' },
  { name: 'Teverola', province: 'Caserta', lat: 40.9962, lon: 14.2135, coastMode: 'inland' },
  { name: 'Trentola Ducenta', province: 'Caserta', lat: 40.9762, lon: 14.1785, coastMode: 'inland' },
  { name: 'Lusciano', province: 'Caserta', lat: 40.9718, lon: 14.1872, coastMode: 'inland' },
  { name: 'Parete', province: 'Caserta', lat: 40.9585, lon: 14.1678, coastMode: 'inland' },
  { name: 'San Cipriano d’Aversa', province: 'Caserta', lat: 41.0012, lon: 14.1322, coastMode: 'inland' },
  { name: 'Villa Literno', province: 'Caserta', lat: 41.0095, lon: 14.0752, coastMode: 'inland' },
  { name: 'San Felice a Cancello', province: 'Caserta', lat: 41.0182, lon: 14.4828, coastMode: 'inland' },
  { name: 'Santa Maria a Vico', province: 'Caserta', lat: 41.0265, lon: 14.4622, coastMode: 'inland' },
  { name: 'Caiazzo', province: 'Caserta', lat: 41.1782, lon: 14.3672, coastMode: 'inland' },
  { name: 'Alife', province: 'Caserta', lat: 41.3268, lon: 14.3292, coastMode: 'inland' },
  { name: 'Sparanise', province: 'Caserta', lat: 41.1862, lon: 14.0985, coastMode: 'inland' },
  { name: 'Calvi Risorta', province: 'Caserta', lat: 41.2082, lon: 14.1312, coastMode: 'inland' },
  { name: 'Cellole', province: 'Caserta', lat: 41.2015, lon: 13.8495, coastMode: 'coastal' },
  { name: 'Baia Domizia', province: 'Caserta', lat: 41.1858, lon: 13.7962, coastMode: 'coastal' },
  { name: 'Vitulazio', province: 'Caserta', lat: 41.1618, lon: 14.2122, coastMode: 'inland' },
  { name: 'Bellona', province: 'Caserta', lat: 41.1602, lon: 14.2368, coastMode: 'inland' },
  { name: 'Pignataro Maggiore', province: 'Caserta', lat: 41.1982, lon: 14.1725, coastMode: 'inland' },
  { name: 'Grazzanise', province: 'Caserta', lat: 41.0912, lon: 14.1008, coastMode: 'inland' },
];

export const ALL_CAMPANIA_SEARCH_CANDIDATES: CampaniaSearchCandidate[] = [
  ...OSM_ZONE_LIST.map((z) => ({
    id: z.id,
    name: z.name,
    subtitle: `${z.comune} (${z.province === 'Napoli' ? 'NA' : 'CE'}) · Scala 1:1`,
    province: z.province,
    category: z.category,
    lat: z.centerLat,
    lon: z.centerLon,
    coastMode: z.coastMode,
    isIsland: z.isIsland,
    presetZoneId: z.id,
  })),
  ...EXTRA_CAMPANIA_COMUNI.map((c) => ({
    id: `comune_${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name: `${c.name} (${c.province === 'Napoli' ? 'NA' : 'CE'})`,
    subtitle: `Comune di Provincia di ${c.province} · OpenStreetMap 1:1`,
    province: c.province,
    category: (c.isIsland
      ? 'isole'
      : c.province === 'Napoli'
        ? 'provincia_napoli'
        : 'provincia_caserta') as OsmZoneCategory,
    lat: c.lat,
    lon: c.lon,
    coastMode: c.coastMode,
    isIsland: Boolean(c.isIsland),
  })),
];

export function filterLocalCampaniaLocations(query: string): CampaniaSearchCandidate[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_CAMPANIA_SEARCH_CANDIDATES.slice(0, 12);
  return ALL_CAMPANIA_SEARCH_CANDIDATES.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.subtitle.toLowerCase().includes(q) ||
      c.province.toLowerCase().includes(q),
  ).slice(0, 14);
}

/**
 * Queries OpenStreetMap Nominatim restricted to Napoli & Caserta provinces so players
 * can jump to ANY real street, piazza, or comune in Campania at 1:1 scale.
 */
export async function searchCampaniaLocationsLive(
  query: string,
  fetcher?: typeof fetch,
): Promise<CampaniaSearchCandidate[]> {
  const local = filterLocalCampaniaLocations(query);
  const q = query.trim();
  const doFetch = fetcher ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!q || q.length < 3 || !doFetch) return local;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6` +
      `&viewbox=13.70,41.55,14.68,40.50&bounded=1&q=${encodeURIComponent(`${q}, Campania, Italia`)}`;
    const res = await doFetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return local;
    const rows = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
      address?: { county?: string; city?: string; town?: string; village?: string; road?: string };
    }>;
    const remote: CampaniaSearchCandidate[] = [];
    for (const r of rows) {
      const lat = parseFloat(r.lat);
      const lon = parseFloat(r.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const county = (r.address?.county || r.display_name).toLowerCase();
      const isCaserta = county.includes('caserta');
      const isNapoli = county.includes('napoli') || !isCaserta;
      if (!isCaserta && !isNapoli) continue;
      const province: 'Napoli' | 'Caserta' = isCaserta ? 'Caserta' : 'Napoli';
      const label = r.display_name.split(',').slice(0, 2).join(', ');
      const isIsland =
        /capri|anacapri|ischia|forio|procida|casamicciola|lacco ameno|barano|serrara|nisida/i.test(
          r.display_name,
        );
      remote.push({
        id: `nom_${r.place_id}`,
        name: label,
        subtitle: `OpenStreetMap Live · Provincia di ${province}`,
        province,
        category: isIsland ? 'isole' : isCaserta ? 'provincia_caserta' : 'provincia_napoli',
        lat,
        lon,
        coastMode: isIsland ? 'island' : 'inland',
        isIsland,
      });
    }
    const merged = [...local];
    for (const r of remote) {
      if (!merged.some((m) => Math.hypot(m.lat - r.lat, m.lon - r.lon) < 0.002)) {
        merged.push(r);
      }
    }
    return merged.slice(0, 14);
  } catch {
    clearTimeout(timer);
    return local;
  }
}

export function createCustomZoneMeta(candidate: CampaniaSearchCandidate): OsmZoneMeta {
  if (candidate.presetZoneId && CAMPANIA_OSM_ZONES[candidate.presetZoneId]) {
    return CAMPANIA_OSM_ZONES[candidate.presetZoneId];
  }
  return makeZone({
    id: candidate.id,
    name: candidate.name,
    shortLabel: candidate.name.split('—')[0].split('(')[0].trim().slice(0, 18),
    comune: candidate.name.split('(')[0].trim(),
    province: candidate.province,
    category: candidate.category,
    isIsland: candidate.isIsland,
    coastMode: candidate.coastMode,
    centerLat: candidate.lat,
    centerLon: candidate.lon,
    radiusMeters: 250,
    pavementStyle: candidate.isIsland ? 'limestone' : 'basolato',
    description: `${candidate.subtitle} (${candidate.lat.toFixed(4)}°N, ${candidate.lon.toFixed(4)}°E).`,
  });
}

/**
 * Builds an Overpass QL query fetching 1:1 OSM roads, building polygons, squares/piazze,
 * parks, and real local shops/POIs for any bounding box in Napoli or Caserta.
 */
export function buildOverpassQuery(bbox: OsmBbox): string {
  const s = bbox.south.toFixed(5);
  const w = bbox.west.toFixed(5);
  const n = bbox.north.toFixed(5);
  const e = bbox.east.toFixed(5);
  const b = `${s},${w},${n},${e}`;
  return [
    '[out:json][timeout:12];',
    '(',
    `  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service)$"](${b});`,
    `  way["building"](${b});`,
    `  way["place"="square"](${b});`,
    `  way["leisure"~"^(park|garden|pitch)$"](${b});`,
    `  node["amenity"~"^(hospital|clinic|police|cafe|bar|restaurant|fast_food|pharmacy)$"](${b});`,
    `  node["shop"](${b});`,
    ');',
    'out body;',
    '>;',
    'out skel qt;',
  ].join('\n');
}

function hashInt(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function classifyRoad(
  highway: string,
  tags: Record<string, string>,
  zone: OsmZoneMeta,
): { width: number; speedLimit: number; surface: OsmRoad['surface'] } {
  const rawSurf = (tags.surface || '').toLowerCase();
  const isCobble =
    rawSurf.includes('cobble') ||
    rawSurf.includes('sett') ||
    rawSurf.includes('paving') ||
    rawSurf.includes('stone') ||
    zone.pavementStyle === 'basolato' ||
    highway === 'pedestrian' ||
    highway === 'living_street';

  const surface: OsmRoad['surface'] =
    highway === 'pedestrian'
      ? 'pedestrian'
      : isCobble
        ? 'basolato'
        : 'asphalt';

  switch (highway) {
    case 'motorway':
    case 'trunk':
      return { width: 12, speedLimit: 19, surface: 'asphalt' };
    case 'primary':
      return { width: 10.5, speedLimit: 16, surface };
    case 'secondary':
    case 'tertiary':
      return { width: 8.6, speedLimit: 13.5, surface };
    case 'residential':
    case 'unclassified':
    case 'living_street':
      return { width: 6.8, speedLimit: 10.5, surface };
    case 'service':
      return { width: 5.2, speedLimit: 8.5, surface };
    default:
      return { width: 5.8, speedLimit: 8, surface: 'pedestrian' };
  }
}

function parseHeightFromTags(
  tags: Record<string, string>,
  idSeed: number,
  zone: OsmZoneMeta,
): { h: number; levels: number } {
  const rawH = tags.height || tags['building:height'];
  if (rawH) {
    const parsed = parseFloat(rawH);
    if (Number.isFinite(parsed) && parsed >= 3.2 && parsed <= 95) {
      return { h: parsed, levels: Math.max(1, Math.round(parsed / 3.4)) };
    }
  }
  const rawLevels = tags['building:levels'];
  if (rawLevels) {
    const levels = parseFloat(rawLevels);
    if (Number.isFinite(levels) && levels >= 1 && levels <= 28) {
      return { h: Math.max(4.5, levels * 3.45), levels: Math.round(levels) };
    }
  }
  const h = hashInt(idSeed);
  if (zone.isIsland) {
    const levels = 2 + (h % 3);
    return { h: levels * 3.3 + 0.8, levels };
  }
  if (zone.category === 'napoli') {
    const levels = 4 + (h % 3);
    return { h: levels * 3.5 + 1.2, levels };
  }
  if (zone.category === 'caserta') {
    const levels = 3 + (h % 3);
    return { h: levels * 3.4 + 1.0, levels };
  }
  const levels = 2 + (h % 4);
  return { h: levels * 3.4 + 0.8, levels };
}

function classifyBuildingStyle(
  tags: Record<string, string>,
  idSeed: number,
  zone: OsmZoneMeta,
): {
  style: OsmBuilding['style'];
  roofStyle: OsmBuilding['roofStyle'];
  tint: number;
  hasBalconies: boolean;
} {
  const bType = (tags.building || '').toLowerCase();
  const historic = (tags.historic || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();

  if (historic === 'castle' || historic === 'fort' || bType === 'fortress') {
    return { style: 'fortress', roofStyle: 'terrace', tint: 0xd8cbb2, hasBalconies: false };
  }
  if (bType === 'palace' || bType === 'cathedral' || bType === 'church' || amenity === 'place_of_worship') {
    return { style: 'palace', roofStyle: bType === 'church' || bType === 'cathedral' ? 'dome' : 'terrace', tint: 0xf4ecdc, hasBalconies: true };
  }
  if (bType === 'office' || bType === 'commercial' || bType === 'retail') {
    return { style: 'glass', roofStyle: 'flat', tint: 0xa2bdd0, hasBalconies: false };
  }
  if (bType === 'industrial' || bType === 'warehouse') {
    return { style: 'industrial', roofStyle: 'flat', tint: 0xc2bcb2, hasBalconies: false };
  }

  const h = hashInt(idSeed);
  if (zone.id === 'capri' || zone.id === 'anacapri' || zone.id === 'forio_ischia') {
    return {
      style: 'capri_white',
      roofStyle: h % 3 === 0 ? 'dome' : 'terrace',
      tint: h % 2 === 0 ? 0xfaf7f0 : 0xf1ece1,
      hasBalconies: true,
    };
  }
  if (zone.id === 'procida' || zone.id === 'sant_angelo_ischia') {
    const pastelTints = [0xf7c59f, 0xf8e187, 0xefb0ad, 0xbadbc2, 0xf6ede0, 0xefd0a5];
    return {
      style: 'procida_pastel',
      roofStyle: 'terrace',
      tint: pastelTints[h % pastelTints.length],
      hasBalconies: true,
    };
  }
  if (zone.id === 'ischia' || zone.id === 'nisida') {
    const ischiaTints = [0xf5ebd8, 0xebd3b6, 0xdfb996, 0xf2e9dc];
    return {
      style: h % 2 === 0 ? 'limestone' : 'tuff',
      roofStyle: h % 3 === 0 ? 'pitched' : 'terrace',
      tint: ischiaTints[h % ischiaTints.length],
      hasBalconies: true,
    };
  }

  const styles: OsmBuilding['style'][] = ['tuff', 'terracotta', 'limestone', 'tuff'];
  const style = styles[h % styles.length];
  const warmTints = [0xffffff, 0xf9efe0, 0xf5e3cf, 0xf0dfd1];
  return {
    style,
    roofStyle: h % 3 === 0 ? 'pitched' : 'terrace',
    tint: warmTints[(h >>> 3) % warmTints.length],
    hasBalconies: true,
  };
}

function classifyPoiKind(tags: Record<string, string>): OsmPoi['kind'] | null {
  const amenity = (tags.amenity || '').toLowerCase();
  const shop = (tags.shop || '').toLowerCase();
  const historic = (tags.historic || '').toLowerCase();

  if (amenity === 'hospital' || amenity === 'clinic') return 'hospital';
  if (amenity === 'police') return 'police';
  if (amenity === 'cafe' || amenity === 'bar') return 'bar';
  if (amenity === 'restaurant' || amenity === 'fast_food') return 'pizzeria';
  if (shop === 'tobacco' || shop === 'newsagent') return 'tabacchi';
  if (shop === 'laundry' || shop === 'dry_cleaning') return 'lavanderia';
  if (shop === 'supermarket' || shop === 'convenience' || shop === 'bakery' || shop) return 'alimentari';
  if (historic) return 'landmark';
  return null;
}

/**
 * Cleans an OSM polygon ring (drops closing duplicate, removes tiny degenerate edges,
 * enforces counter-clockwise winding in XZ, and computes dominant edge orientation).
 */
export function normalizeFootprint(rawPts: OsmPoint[]): {
  footprint: OsmPoint[];
  cx: number;
  cz: number;
  w: number;
  d: number;
  orientationRad: number;
  area: number;
} | null {
  if (rawPts.length < 3) return null;
  const pts: OsmPoint[] = [];
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 0.65) {
      pts.push({ x: p.x, z: p.z });
    }
  }
  if (pts.length >= 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.z - last.z) < 0.8) {
      pts.pop();
    }
  }
  if (pts.length < 3) return null;

  // Signed area in XZ plane
  let signedArea2 = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    signedArea2 += a.x * b.z - b.x * a.z;
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.z < minZ) minZ = a.z;
    if (a.z > maxZ) maxZ = a.z;
  }
  const area = Math.abs(signedArea2) * 0.5;
  if (area < 14) return null; // Skip tiny sheds/kiosks

  // Ensure consistent winding
  const ordered = signedArea2 < 0 ? [...pts].reverse() : pts;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const w = Math.max(4, maxX - minX);
  const d = Math.max(4, maxZ - minZ);

  // Dominant longest edge angle for aligning roof ridges and balconies
  let bestLen = 0;
  let orientationRad = 0;
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i];
    const b = ordered[(i + 1) % ordered.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len > bestLen) {
      bestLen = len;
      orientationRad = Math.atan2(b.z - a.z, b.x - a.x);
    }
  }

  // Cap overly complex footprints at 18 vertices for fast ExtrudeGeometry
  const simplified =
    ordered.length > 18
      ? ordered.filter((_, idx) => idx % Math.ceil(ordered.length / 18) === 0)
      : ordered;

  return { footprint: simplified, cx, cz, w, d, orientationRad, area };
}

/**
 * Helper to create a rotated rectangular footprint polygon in 1:1 world meters.
 */
export function makeRectFootprint(
  cx: number,
  cz: number,
  w: number,
  d: number,
  yaw = 0,
): OsmPoint[] {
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

/**
 * Computes the closest real OpenStreetMap street or piazza name for a player position (x, z).
 */
export function findNearestStreetName(
  x: number,
  z: number,
  roads: OsmRoad[] | undefined,
  plazas: OsmPlaza[] | undefined,
  fallbackLabel: string,
): string {
  if (plazas) {
    for (const pl of plazas) {
      if (!pl.name) continue;
      if (Math.hypot(x - pl.x, z - pl.z) < 38) {
        return pl.name;
      }
    }
  }
  if (!roads || roads.length === 0) return fallbackLabel;

  let bestName = fallbackLabel;
  let bestDistSq = 48 * 48;
  for (const r of roads) {
    if (!r.name || r.points.length < 2) continue;
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const lenSq = vx * vx + vz * vz;
      if (lenSq < 1) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / lenSq));
      const px = a.x + vx * t;
      const pz = a.z + vz * t;
      const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestName = r.name;
      }
    }
  }
  return bestName;
}

/**
 * Pure parser converting raw OpenStreetMap Overpass JSON into a true 1:1 local-metric
 * OsmParsedTile preserving exact building polygon footprints, piazze, curved streets,
 * parks, and local POIs.
 */
export function parseOverpassJson(
  raw: OverpassResponse,
  zone: OsmZoneMeta,
  source: OsmLoadSource = 'osm-live',
): OsmParsedTile {
  const bbox = bboxAroundPoint(zone.centerLat, zone.centerLon, zone.radiusMeters);
  const elements = Array.isArray(raw.elements) ? raw.elements : [];

  const nodeCoords = new Map<number, OsmPoint>();
  for (const el of elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      nodeCoords.set(el.id, projectLatLonToLocal(el.lat, el.lon, zone.centerLat, zone.centerLon));
    }
  }

  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const plazas: OsmPlaza[] = [];
  const parks: OsmPark[] = [];
  const pois: OsmPoi[] = [];

  const bound = zone.radiusMeters - 8;

  for (const el of elements) {
    const tags = el.tags;
    if (!tags) continue;

    if (el.type === 'node') {
      const pt = nodeCoords.get(el.id);
      if (!pt || Math.abs(pt.x) > bound || Math.abs(pt.z) > bound) continue;
      const kind = classifyPoiKind(tags);
      if (kind) {
        pois.push({
          id: `node_${el.id}`,
          name: tags.name || tags.brand || `${kind.toUpperCase()} Locale`,
          kind,
          x: pt.x,
          z: pt.z,
        });
      }
      continue;
    }

    if (el.type !== 'way' || !Array.isArray(el.nodes) || el.nodes.length < 2) continue;

    const pts: OsmPoint[] = [];
    for (const nid of el.nodes) {
      const c = nodeCoords.get(nid);
      if (c) pts.push(c);
    }
    if (pts.length < 2) continue;

    // 1) OpenStreetMap Piazze / Pedestrian Squares
    if (
      (tags.place === 'square' || (tags.highway === 'pedestrian' && tags.area === 'yes')) &&
      pts.length >= 3
    ) {
      const norm = normalizeFootprint(pts);
      if (norm && Math.abs(norm.cx) <= bound && Math.abs(norm.cz) <= bound) {
        plazas.push({
          id: `sq_${el.id}`,
          name: tags.name || `Piazza ${zone.comune}`,
          x: norm.cx,
          z: norm.cz,
          footprint: norm.footprint,
          surface: zone.pavementStyle === 'limestone' ? 'travertine' : 'basolato',
        });
      }
      continue;
    }

    // 2) Real OpenStreetMap Street Polylines
    if (tags.highway) {
      const clipped = pts.filter((p) => Math.abs(p.x) <= bound + 24 && Math.abs(p.z) <= bound + 24);
      if (clipped.length >= 2) {
        const cls = classifyRoad(tags.highway, tags, zone);
        roads.push({
          id: `way_${el.id}`,
          name: tags.name || `Via ${zone.comune}`,
          highway: tags.highway,
          surface: cls.surface,
          width: cls.width,
          speedLimit: cls.speedLimit,
          points: clipped,
        });
      }
      continue;
    }

    // 3) True 1:1 OpenStreetMap Building Polygon Footprints
    if (tags.building && pts.length >= 3) {
      const norm = normalizeFootprint(pts);
      if (!norm) continue;
      if (Math.abs(norm.cx) > bound || Math.abs(norm.cz) > bound) continue;
      if (norm.w > 130 || norm.d > 130) continue;

      const styleInfo = classifyBuildingStyle(tags, el.id, zone);
      const { h, levels } = parseHeightFromTags(tags, el.id, zone);
      buildings.push({
        id: `b_${el.id}`,
        name: tags.name,
        x: norm.cx,
        z: norm.cz,
        w: norm.w,
        d: norm.d,
        h,
        levels,
        footprint: norm.footprint,
        orientationRad: norm.orientationRad,
        style: styleInfo.style,
        roofStyle: styleInfo.roofStyle,
        hasBalconies: styleInfo.hasBalconies,
        tint: styleInfo.tint,
      });
      continue;
    }

    // 4) Real OSM Parks & Gardens
    if ((tags.leisure === 'park' || tags.leisure === 'garden') && pts.length >= 3) {
      const norm = normalizeFootprint(pts);
      if (norm && Math.abs(norm.cx) <= bound && Math.abs(norm.cz) <= bound) {
        parks.push({
          id: `pk_${el.id}`,
          name: tags.name,
          x: norm.cx,
          z: norm.cz,
          w: Math.max(10, Math.min(140, norm.w)),
          d: Math.max(10, Math.min(140, norm.d)),
          footprint: norm.footprint,
        });
      }
    }
  }

  // Keep densest central real buildings up to 210 footprints for smooth performance
  buildings.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const cappedBuildings = buildings.slice(0, 210);

  const landmarks = buildZoneLandmarks(zone, true);

  return {
    zone,
    bbox,
    source,
    fetchedAt: Date.now(),
    roads: roads.slice(0, 140),
    buildings: cappedBuildings,
    plazas: plazas.slice(0, 18),
    parks: parks.slice(0, 24),
    pois: pois.slice(0, 56),
    landmarks,
    islandRadius: zone.isIsland ? 178 : undefined,
  };
}

/**
 * Places handcrafted multi-part 3D hero monuments at authentic 1:1 coordinates for each zone.
 */
function buildZoneLandmarks(zone: OsmZoneMeta, isLiveOsm: boolean): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];

  if (zone.id === 'napoli_centro') {
    // True 1:1 geographic layout centered on Piazza del Plebiscito (40.8359, 14.2488):
    // Basilica di San Francesco di Paola to the WNW, Palazzo Reale to the ESE,
    // Castel dell'Ovo offshore to the SSW along Borgo Marinari!
    if (!isLiveOsm) {
      out.push(
        { kind: 'plebiscito_basilica', name: 'Basilica di San Francesco di Paola', x: -56, z: -8, yaw: Math.PI * 0.5 },
        { kind: 'palazzo_reale', name: 'Palazzo Reale di Napoli', x: 58, z: -6, yaw: -Math.PI * 0.5 },
        { kind: 'castel_dell_ovo', name: "Castel dell'Ovo", x: -42, z: 186, yaw: 0.12 },
        { kind: 'maschio_angioino', name: 'Maschio Angioino', x: 138, z: -88, yaw: -0.35 },
      );
    } else {
      out.push(
        { kind: 'plebiscito_basilica', name: 'Basilica di San Francesco di Paola', x: -54, z: -12, yaw: Math.PI * 0.5 },
        { kind: 'castel_dell_ovo', name: "Castel dell'Ovo", x: -42, z: 192, yaw: 0.12 },
      );
    }
  } else if (zone.id === 'napoli_porto') {
    out.push({ kind: 'maschio_angioino', name: 'Maschio Angioino (Castel Nuovo)', x: -34, z: -26, yaw: 0.2 });
  } else if (zone.id === 'napoli_vomero') {
    out.push({ kind: 'castel_sant_elmo', name: "Castel Sant'Elmo", x: 0, z: -72, yaw: 0.25 });
  } else if (zone.id === 'duomo_napoli') {
    out.push({ kind: 'duomo_napoli', name: 'Duomo di San Gennaro', x: 0, z: -64, yaw: 0 });
  } else if (zone.id === 'capodimonte') {
    out.push({ kind: 'capodimonte', name: 'Reggia di Capodimonte', x: 0, z: -76, yaw: 0 });
  } else if (zone.id === 'campi_flegrei' || zone.id === 'pozzuoli') {
    out.push({
      kind: 'campi_flegrei',
      name: 'Anfiteatro Flavio — Campi Flegrei',
      x: 0,
      z: -68,
      yaw: 0.2,
    });
  } else if (zone.id === 'caserta_reggia') {
    out.push({ kind: 'reggia_caserta', name: 'Reggia di Caserta', x: 0, z: -98, yaw: 0 });
  } else if (zone.id === 'acquedotto_carolino') {
    out.push({ kind: 'acquedotto_carolino', name: 'Acquedotto Carolino (Ponti della Valle)', x: 0, z: -72, yaw: 0.08 });
  } else if (zone.id === 'casertavecchia') {
    out.push({ kind: 'casertavecchia', name: 'Duomo & Borgo di Casertavecchia', x: 0, z: -66, yaw: 0.15 });
  } else if (zone.id === 'provincia_caserta') {
    out.push({
      kind: 'anfiteatro_campano',
      name: 'Anfiteatro Campano',
      x: 0,
      z: -68,
      yaw: 0.25,
    });
  } else if (zone.id === 'provincia_napoli') {
    out.push({ kind: 'santuario_pompei', name: 'Santuario di Pompei', x: 0, z: -66, yaw: 0 });
  } else if (zone.id === 'capri' || zone.id === 'anacapri') {
    out.push(
      { kind: 'capri_piazzetta', name: 'Torre dell’Orologio — Piazzetta', x: -24, z: -28, yaw: 0.3 },
      { kind: 'capri_faraglioni', name: 'Faraglioni di Capri', x: 195, z: 120, yaw: -0.4 },
    );
  } else if (zone.id === 'ischia' || zone.id === 'nisida') {
    out.push({
      kind: 'castello_aragonese',
      name: zone.id === 'nisida' ? 'Fortezza di Nisida' : 'Castello Aragonese',
      x: 92,
      z: 68,
      yaw: -0.45,
    });
  } else if (zone.id === 'procida' || zone.id === 'sant_angelo_ischia') {
    out.push({
      kind: 'procida_corricella',
      name: zone.id === 'procida' ? 'Marina Corricella' : "Borgo di Sant'Angelo",
      x: 0,
      z: 96,
      yaw: 0,
    });
  } else if (zone.primaryLandmark) {
    out.push({
      kind: zone.primaryLandmark,
      name: zone.name.split('—')[1]?.trim() || zone.comune,
      x: 0,
      z: -62,
      yaw: 0,
    });
  }

  return out;
}

/**
 * Generates an authentic, geographically curated 1:1 OSM-schema architectural blueprint
 * (with real polygonal footprints, angled avenues, named piazze, and signature monuments)
 * for any Campania territory — used for instant zero-latency rendering and offline fallback.
 */
export function generateCuratedOsmTile(zone: OsmZoneMeta): OsmParsedTile {
  const bbox = bboxAroundPoint(zone.centerLat, zone.centerLon, zone.radiusMeters);
  const roads: OsmRoad[] = [];
  const buildings: OsmBuilding[] = [];
  const plazas: OsmPlaza[] = [];
  const parks: OsmPark[] = [];
  const pois: OsmPoi[] = [];
  const landmarks = buildZoneLandmarks(zone, false);

  const isIsland = zone.isIsland;
  const surfaceDefault: OsmRoad['surface'] = zone.pavementStyle === 'asphalt' ? 'asphalt' : 'basolato';

  const streetNamesByCategory: Record<string, string[]> = {
    napoli_centro: [
      'Via Toledo',
      'Via Partenope',
      'Via Chiaia',
      'Via San Carlo',
      'Via Santa Lucia',
      'Via Cesario Console',
      'Via Acton',
      'Via Monte di Dio',
      'Via Medina',
    ],
    napoli_spaccanapoli: [
      'Via Benedetto Croce (Spaccanapoli)',
      'Via San Biagio dei Librai',
      'Via dei Tribunali',
      'Via San Gregorio Armeno',
      'Via Duomo',
      'Via Mezzocannone',
    ],
    caserta_reggia: [
      'Viale Carlo III',
      'Corso Trieste',
      'Via Mazzini',
      'Viale Douhet',
      'Via San Carlo',
      'Viale Ellittico',
    ],
    capri: [
      'Via Roma',
      'Via Vittorio Emanuele',
      'Via Camerelle',
      'Via Marina Grande',
      'Via Croce',
      'Via Tragara',
    ],
    ischia: [
      'Corso Vittoria Colonna',
      'Via Luigi Mazzella',
      'Via Roma (Ischia)',
      'Via Borbonica',
      'Lungomare Cristoforo Colombo',
    ],
    procida: [
      'Via Roma',
      'Via Marina Corricella',
      'Via Vittorio Emanuele',
      'Salita Castello (Terra Murata)',
      'Via San Rocco',
    ],
  };

  const localStreets = streetNamesByCategory[zone.id] ?? [
    `Corso ${zone.comune}`,
    `Via Roma (${zone.comune})`,
    'Corso Garibaldi',
    'Via Mazzini',
    'Via Vittorio Emanuele',
    'Viale della Repubblica',
    'Via Duomo',
  ];

  // ---- SIGNATURE NON-GRID 1:1 STREET NETWORKS & PIAZZE ----
  if (zone.id === 'napoli_centro') {
    // True 1:1 Piazza del Plebiscito + curved Via Partenope Lungomare + Via Toledo + Via Chiaia!
    plazas.push({
      id: 'piazza_plebiscito',
      name: 'Piazza del Plebiscito',
      x: 0,
      z: -6,
      surface: 'basolato',
      footprint: [
        { x: -56, z: -48 },
        { x: 42, z: -46 },
        { x: 44, z: 36 },
        { x: -54, z: 38 },
        { x: -72, z: 14 },
        { x: -72, z: -26 },
      ],
    });

    roads.push(
      // Via Toledo heading North from Piazza Trieste e Trento
      {
        id: 'via_toledo',
        name: 'Via Toledo',
        highway: 'primary',
        surface: 'basolato',
        width: 11,
        speedLimit: 14,
        points: [
          { x: 24, z: -42 },
          { x: 18, z: -110 },
          { x: 10, z: -185 },
        ],
      },
      // Via San Carlo -> Piazza Municipio -> Maschio Angioino
      {
        id: 'via_san_carlo',
        name: 'Via San Carlo',
        highway: 'primary',
        surface: 'basolato',
        width: 11,
        speedLimit: 15,
        points: [
          { x: 24, z: -42 },
          { x: 86, z: -48 },
          { x: 165, z: -56 },
        ],
      },
      // Via Chiaia curving west into Quartieri Spagnoli
      {
        id: 'via_chiaia',
        name: 'Via Chiaia',
        highway: 'secondary',
        surface: 'basolato',
        width: 8.5,
        speedLimit: 11,
        points: [
          { x: 18, z: -46 },
          { x: -48, z: -64 },
          { x: -120, z: -52 },
          { x: -185, z: -22 },
        ],
      },
      // Via Cesario Console -> Lungomare Via Nazario Sauro & Via Partenope curve
      {
        id: 'via_cesario_console',
        name: 'Via Cesario Console',
        highway: 'primary',
        surface: 'asphalt',
        width: 11,
        speedLimit: 16,
        points: [
          { x: 34, z: 36 },
          { x: 42, z: 96 },
          { x: 26, z: 126 },
        ],
      },
      {
        id: 'via_partenope',
        name: 'Lungomare Via Partenope',
        highway: 'primary',
        surface: 'asphalt',
        width: 12,
        speedLimit: 16,
        points: [
          { x: -195, z: 118 },
          { x: -120, z: 128 },
          { x: -42, z: 132 },
          { x: 26, z: 126 },
          { x: 115, z: 110 },
          { x: 185, z: 98 },
        ],
      },
      // Via Santa Lucia linking Piazza Plebiscito to Borgo Marinari
      {
        id: 'via_santa_lucia',
        name: 'Via Santa Lucia',
        highway: 'secondary',
        surface: 'basolato',
        width: 9,
        speedLimit: 12.5,
        points: [
          { x: -48, z: 38 },
          { x: -46, z: 86 },
          { x: -42, z: 132 },
        ],
      },
      // Via Monte di Dio & Quartieri Spagnoli transversal
      {
        id: 'via_monte_di_dio',
        name: 'Via Monte di Dio',
        highway: 'residential',
        surface: 'basolato',
        width: 7.5,
        speedLimit: 11,
        points: [
          { x: -120, z: -150 },
          { x: -116, z: -52 },
          { x: -114, z: 42 },
          { x: -118, z: 126 },
        ],
      },
      // Via Medina / Porto arterial
      {
        id: 'via_medina',
        name: 'Via Medina',
        highway: 'primary',
        surface: 'asphalt',
        width: 10.5,
        speedLimit: 15,
        points: [
          { x: 108, z: -165 },
          { x: 108, z: -52 },
          { x: 112, z: 42 },
          { x: 115, z: 110 },
        ],
      },
      // Spaccanapoli / Quartieri upper cross street
      {
        id: 'via_nizza',
        name: 'Via Speranzella (Quartieri)',
        highway: 'residential',
        surface: 'basolato',
        width: 7,
        speedLimit: 10.5,
        points: [
          { x: -180, z: -118 },
          { x: -118, z: -118 },
          { x: 18, z: -110 },
          { x: 108, z: -112 },
          { x: 175, z: -114 },
        ],
      },
      // Via Acton / Via Marina lower boulevard
      {
        id: 'via_acton',
        name: 'Via Ferdinando Acton',
        highway: 'secondary',
        surface: 'asphalt',
        width: 10,
        speedLimit: 15,
        points: [
          { x: -180, z: 68 },
          { x: -114, z: 74 },
          { x: -46, z: 82 },
          { x: 42, z: 86 },
          { x: 114, z: 72 },
          { x: 180, z: 62 },
        ],
      },
    );

    parks.push(
      { id: 'giardini_reali', name: 'Giardini Reali', x: 96, z: 18, w: 36, d: 44 },
      { id: 'giardini_molosiglio', name: 'Giardini del Molosiglio', x: 76, z: 96, w: 40, d: 24 },
    );
  } else if (zone.id === 'caserta_reggia') {
    // True 1:1 Axial Vanvitelli Baroque masterplan: Viale Carlo III + Elliptical Piazza Carlo di Borbone!
    plazas.push({
      id: 'piazza_carlo_borbone',
      name: 'Piazza Carlo di Borbone',
      x: 0,
      z: -16,
      surface: 'basolato',
      footprint: Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        return { x: Math.cos(a) * 62, z: -16 + Math.sin(a) * 44 };
      }),
    });

    roads.push(
      {
        id: 'viale_carlo_iii',
        name: 'Viale Carlo III',
        highway: 'primary',
        surface: 'asphalt',
        width: 14,
        speedLimit: 17,
        points: [
          { x: 0, z: 195 },
          { x: 0, z: 92 },
          { x: 0, z: 28 },
        ],
      },
      {
        id: 'corso_trieste',
        name: 'Corso Trieste',
        highway: 'primary',
        surface: 'basolato',
        width: 10.5,
        speedLimit: 14,
        points: [
          { x: -185, z: 42 },
          { x: -72, z: 42 },
          { x: 0, z: 42 },
          { x: 78, z: 42 },
          { x: 185, z: 42 },
        ],
      },
      {
        id: 'viale_douhet',
        name: 'Viale Giulio Douhet',
        highway: 'secondary',
        surface: 'asphalt',
        width: 9.5,
        speedLimit: 14,
        points: [
          { x: -175, z: -26 },
          { x: -78, z: -26 },
          { x: -64, z: 42 },
          { x: -64, z: 170 },
        ],
      },
      {
        id: 'viale_ellittico',
        name: 'Viale Ellittico',
        highway: 'secondary',
        surface: 'asphalt',
        width: 9.5,
        speedLimit: 14,
        points: [
          { x: 175, z: -26 },
          { x: 78, z: -26 },
          { x: 64, z: 42 },
          { x: 64, z: 170 },
        ],
      },
      {
        id: 'via_mazzini',
        name: 'Via Giuseppe Mazzini',
        highway: 'secondary',
        surface: 'basolato',
        width: 8.5,
        speedLimit: 12,
        points: [
          { x: -175, z: 112 },
          { x: 0, z: 112 },
          { x: 175, z: 112 },
        ],
      },
      {
        id: 'via_san_carlo_ce',
        name: 'Via San Carlo',
        highway: 'residential',
        surface: 'basolato',
        width: 7.5,
        speedLimit: 11,
        points: [
          { x: -124, z: -120 },
          { x: -124, z: 42 },
          { x: -124, z: 170 },
        ],
      },
      {
        id: 'via_roma_ce',
        name: 'Via Roma',
        highway: 'residential',
        surface: 'basolato',
        width: 7.5,
        speedLimit: 11,
        points: [
          { x: 124, z: -120 },
          { x: 124, z: 42 },
          { x: 124, z: 170 },
        ],
      },
      {
        id: 'corso_giannone',
        name: 'Corso Pietro Giannone',
        highway: 'secondary',
        surface: 'asphalt',
        width: 9,
        speedLimit: 13,
        points: [
          { x: -175, z: -115 },
          { x: -124, z: -115 },
          { x: -78, z: -72 },
        ],
      },
      {
        id: 'via_vivaldi_ce',
        name: 'Via Luigi Vanvitelli',
        highway: 'secondary',
        surface: 'basolato',
        width: 8.5,
        speedLimit: 12,
        points: [
          { x: -175, z: 168 },
          { x: 0, z: 168 },
          { x: 175, z: 168 },
        ],
      },
    );

    parks.push(
      { id: 'parco_reale_n', name: 'Parco Reale della Reggia', x: 0, z: -182, w: 165, d: 68 },
      { id: 'giardini_flora', name: 'Giardini della Flora', x: -102, z: -84, w: 54, d: 52 },
      { id: 'giardino_inglese_est', name: 'Bosco Vecchio', x: 102, z: -84, w: 54, d: 52 },
    );
  } else if (isIsland) {
    // Organic coastal ring road + radial island alleys + Piazzetta
    plazas.push({
      id: `piazza_${zone.id}`,
      name: zone.id === 'capri' ? 'Piazzetta Umberto I' : `Piazza ${zone.comune}`,
      x: 0,
      z: 0,
      surface: 'travertine',
      footprint: makeRectFootprint(0, 0, 38, 34, 0.14),
    });

    const ringPts: OsmPoint[] = [];
    const ringR = 116;
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 3) * 0.08;
      ringPts.push({ x: Math.cos(a) * ringR * wobble, z: Math.sin(a) * ringR * wobble });
    }
    roads.push({
      id: `ring_${zone.id}`,
      name: localStreets[0],
      highway: 'secondary',
      surface: surfaceDefault,
      width: 7.5,
      speedLimit: 12,
      points: ringPts,
    });

    const innerRingPts: OsmPoint[] = [];
    const innerR = 62;
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const wobble = 1 + Math.cos(a * 2) * 0.06;
      innerRingPts.push({ x: Math.cos(a) * innerR * wobble, z: Math.sin(a) * innerR * wobble });
    }
    roads.push({
      id: `inner_ring_${zone.id}`,
      name: localStreets[1 % localStreets.length],
      highway: 'residential',
      surface: surfaceDefault,
      width: 6.2,
      speedLimit: 10,
      points: innerRingPts,
    });

    const spokes: Array<[OsmPoint, OsmPoint, OsmPoint]> = [
      [{ x: -128, z: -18 }, { x: -26, z: -6 }, { x: 126, z: 16 }],
      [{ x: -16, z: -126 }, { x: 4, z: 0 }, { x: 12, z: 130 }],
      [{ x: -92, z: 82 }, { x: -16, z: 22 }, { x: 90, z: -76 }],
      [{ x: -84, z: -86 }, { x: -12, z: -16 }, { x: 88, z: 84 }],
      [{ x: -112, z: 44 }, { x: -58, z: 32 }, { x: -18, z: 16 }],
      [{ x: 114, z: -42 }, { x: 60, z: -26 }, { x: 20, z: -10 }],
    ];
    spokes.forEach((pts, idx) => {
      roads.push({
        id: `spoke_${idx}`,
        name: localStreets[(idx + 2) % localStreets.length],
        highway: idx === 0 ? 'primary' : 'residential',
        surface: surfaceDefault,
        width: idx === 0 ? 8.2 : 6.4,
        speedLimit: 10.5,
        points: pts,
      });
    });

    parks.push({
      id: `giardino_${zone.id}`,
      name: zone.id === 'capri' ? 'Giardini di Augusto' : `Pineta di ${zone.comune}`,
      x: -56,
      z: 56,
      w: 38,
      d: 34,
    });
  } else {
    // Organic Historic Campanian City Plan (radial corso + angled historic avenues + central piazza)
    const skew = ((hashInt(zone.tileCoord.x + zone.tileCoord.y * 7) % 11) - 5) * 0.025;
    plazas.push({
      id: `piazza_${zone.id}`,
      name: `Piazza ${zone.comune}`,
      x: 0,
      z: -6,
      surface: 'basolato',
      footprint: makeRectFootprint(0, -6, 48, 42, skew),
    });

    const span = 185;
    const zMax = zone.coastMode === 'coastal' ? 124 : span;
    const axes = [-132, -68, 0, 68, 132];
    let rIdx = 0;
    for (const x of axes) {
      roads.push({
        id: `ns_${rIdx}`,
        name: localStreets[rIdx % localStreets.length],
        highway: x === 0 ? 'primary' : 'secondary',
        surface: surfaceDefault,
        width: x === 0 ? 10.5 : 8.0,
        speedLimit: x === 0 ? 15 : 12.5,
        points: [
          { x: x - skew * 110, z: -span },
          { x, z: 0 },
          { x: x + skew * 90, z: zMax },
        ],
      });
      rIdx++;
    }
    for (const z of axes) {
      if (zone.coastMode === 'coastal' && z > 124) continue;
      roads.push({
        id: `ew_${rIdx}`,
        name: localStreets[rIdx % localStreets.length],
        highway: z === 0 || z === 132 ? 'primary' : 'residential',
        surface: surfaceDefault,
        width: z === 0 ? 10 : 7.6,
        speedLimit: z === 0 ? 14.5 : 11.5,
        points: [
          { x: -span, z: z + skew * 95 },
          { x: 0, z },
          { x: span, z: z - skew * 95 },
        ],
      });
      rIdx++;
    }
    if (zone.coastMode === 'coastal') {
      roads.push({
        id: `lungomare_${zone.id}`,
        name: `Lungomare di ${zone.comune}`,
        highway: 'primary',
        surface: 'asphalt',
        width: 11,
        speedLimit: 15,
        points: [
          { x: -185, z: 122 },
          { x: -60, z: 128 },
          { x: 60, z: 124 },
          { x: 185, z: 114 },
        ],
      });
    }
    parks.push({
      id: `villa_${zone.id}`,
      name: `Villa Comunale di ${zone.comune}`,
      x: -98,
      z: -98,
      w: 48,
      d: 44,
    });
  }

  // ---- POPULATE TRUE 1:1 POLYGONAL PALAZZI ALONG THE STREETS (AVOIDING ROADS, PIAZZE & LANDMARKS) ----
  const pointNearAnyRoad = (px: number, pz: number, clearance: number): boolean => {
    for (const r of roads) {
      const minD = r.width * 0.5 + clearance;
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const lenSq = vx * vx + vz * vz;
        if (lenSq < 1) continue;
        const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / lenSq));
        const cx = a.x + vx * t;
        const cz = a.z + vz * t;
        if (Math.hypot(px - cx, pz - cz) < minD) return true;
      }
    }
    return false;
  };

  const canPlacePalazzo = (cx: number, cz: number, roadClear: number, rad: number): boolean => {
    if (Math.abs(cx) > 198 || Math.abs(cz) > 198) return false;
    if (isIsland && Math.hypot(cx, cz) > 148) return false;
    if (zone.coastMode === 'coastal' && cz > 110) return false;
    // Keep spawn & central piazza completely open
    if (Math.hypot(cx, cz - 14) < rad + 16) return false;
    for (const pl of plazas) {
      if (Math.hypot(cx - pl.x, cz - pl.z) < rad + 34) return false;
    }
    for (const pk of parks) {
      if (Math.abs(cx - pk.x) < pk.w * 0.5 + rad && Math.abs(cz - pk.z) < pk.d * 0.5 + rad) return false;
    }
    for (const lm of landmarks) {
      const lmClear = lm.kind === 'reggia_caserta' ? 62 : lm.kind === 'plebiscito_basilica' ? 40 : 34;
      if (Math.hypot(cx - lm.x, cz - lm.z) < rad + lmClear) return false;
    }
    if (pointNearAnyRoad(cx, cz, roadClear)) return false;
    for (const b of buildings) {
      if (Math.hypot(cx - b.x, cz - b.z) < (rad + Math.max(b.w, b.d) * 0.45) * 0.92 + 1.4) return false;
    }
    return true;
  };

  // Place street-aligned palazzi flanking every real road segment so streets feel like real Italian urban canyons!
  let bId = 1;
  for (const r of roads) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 16) continue;
      const dx = (b.x - a.x) / segLen;
      const dz = (b.z - a.z) / segLen;
      const nx = -dz;
      const nz = dx;
      const yaw = Math.atan2(dz, dx);

      const step = 18;
      for (let dist = 10; dist < segLen - 8; dist += step) {
        for (const side of [-1, 1]) {
          const seed = hashInt(bId * 131 + zone.tileCoord.x * 19 + i * 37 + dist * 7);
          const bw = 13 + (seed % 8); // facade length along street
          const bd = 11 + ((seed >>> 4) % 7); // depth back from street
          const offset = r.width * 0.5 + bd * 0.5 + 3.4;
          const cx = a.x + dx * dist + nx * side * offset;
          const cz = a.z + dz * dist + nz * side * offset;
          const rad = Math.hypot(bw * 0.5, bd * 0.5);

          if (!canPlacePalazzo(cx, cz, bd * 0.5 + 1.4, rad * 0.8)) continue;

          const styleInfo = classifyBuildingStyle({}, seed, zone);
          const { h, levels } = parseHeightFromTags({}, seed, zone);
          // Build authentic L-shaped courtyard palazzi for larger historic blocks!
          let footprint: OsmPoint[];
          if (bw >= 16 && bd >= 13 && seed % 3 === 0) {
            const hw = bw * 0.5;
            const hd = bd * 0.5;
            const c = Math.cos(yaw);
            const s = Math.sin(yaw);
            const lPts: [number, number][] = [
              [-hw, -hd],
              [hw, -hd],
              [hw, hd * 0.15],
              [hw * 0.1, hd * 0.15],
              [hw * 0.1, hd],
              [-hw, hd],
            ];
            footprint = lPts.map(([lx, lz]) => ({
              x: cx + lx * c - lz * s,
              z: cz + lx * s + lz * c,
            }));
          } else {
            footprint = makeRectFootprint(cx, cz, bw, bd, yaw);
          }

          buildings.push({
            id: `cur_b_${bId++}`,
            x: cx,
            z: cz,
            w: bw,
            d: bd,
            h,
            levels,
            footprint,
            orientationRad: yaw,
            style: styleInfo.style,
            roofStyle: styleInfo.roofStyle,
            hasBalconies: styleInfo.hasBalconies,
            tint: styleInfo.tint,
          });
        }
      }
    }
  }

  // Authentic local POIs (Hospitals, Questura/Carabinieri, Bars, Pizzerie, Tabacchi)
  const zonePois: Array<{ name: string; kind: OsmPoi['kind']; x: number; z: number }> = [
    {
      name: zone.province === 'Caserta' ? "Ospedale Sant'Anna" : 'Ospedale Pellegrini',
      kind: 'hospital',
      x: -88,
      z: -38,
    },
    {
      name: `Questura / Carabinieri ${zone.comune}`,
      kind: 'police',
      x: 78,
      z: -24,
    },
    {
      name: zone.id === 'napoli_centro' ? 'Gran Caffè Gambrinus' : `Gran Caffè ${zone.comune}`,
      kind: 'bar',
      x: 18,
      z: -36,
    },
    {
      name: zone.id === 'napoli_centro' ? 'Antica Pizzeria Brandi' : `Pizzeria ${zone.comune}`,
      kind: 'pizzeria',
      x: -36,
      z: 48,
    },
    {
      name: `Tabacchi ${localStreets[0]}`,
      kind: 'tabacchi',
      x: 42,
      z: 52,
    },
    {
      name: zone.province === 'Caserta' ? 'Caseificio Mozzarella DOP' : `Salumeria ${zone.comune}`,
      kind: 'alimentari',
      x: -54,
      z: -62,
    },
    {
      name: `Lavanderia ${zone.comune}`,
      kind: 'lavanderia',
      x: 62,
      z: 24,
    },
  ];

  zonePois.forEach((p, idx) => {
    pois.push({ id: `cur_poi_${idx}`, ...p });
  });

  return {
    zone,
    bbox,
    source: 'osm-fallback',
    fetchedAt: Date.now(),
    roads,
    buildings,
    plazas,
    parks,
    pois,
    landmarks,
    islandRadius: isIsland ? 174 : undefined,
  };
}

const memoryTileCache = new Map<string, OsmParsedTile>();
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function readLocalCache(zoneId: string): OsmParsedTile | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`gmm_osm_tile_v2_${zoneId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OsmParsedTile;
    if (!parsed || !Array.isArray(parsed.roads) || !Array.isArray(parsed.buildings)) return null;
    if (Date.now() - parsed.fetchedAt > 86_400_000) return null;
    return { ...parsed, source: 'osm-cache' };
  } catch {
    return null;
  }
}

function writeLocalCache(zoneId: string, tile: OsmParsedTile): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(`gmm_osm_tile_v2_${zoneId}`, JSON.stringify(tile));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Fetches and parses real 1:1 OpenStreetMap geospatial tiles for ANY Campania zone
 * or custom coordinate (Napoli, Provincia di Napoli, Caserta, Provincia di Caserta,
 * Capri, Ischia, Procida, Nisida) with caching and rich architectural fallback.
 */
export async function fetchOsmZoneTile(
  zoneOrId: OsmZoneId | OsmZoneMeta,
  options?: { forceLive?: boolean; timeoutMs?: number; fetcher?: typeof fetch },
): Promise<OsmParsedTile> {
  const zone: OsmZoneMeta =
    typeof zoneOrId === 'string'
      ? CAMPANIA_OSM_ZONES[zoneOrId] ?? CAMPANIA_OSM_ZONES.napoli_centro
      : zoneOrId;
  const timeoutMs = options?.timeoutMs ?? 6500;
  const doFetch = options?.fetcher ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (!options?.forceLive) {
    const mem = memoryTileCache.get(zone.id);
    if (mem) return mem;
    const cached = readLocalCache(zone.id);
    if (cached) {
      memoryTileCache.set(zone.id, cached);
      return cached;
    }
  }

  const bbox = bboxAroundPoint(zone.centerLat, zone.centerLon, zone.radiusMeters);
  const query = buildOverpassQuery(bbox);

  if (doFetch) {
    for (const endpoint of OVERPASS_ENDPOINTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await doFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: `data=${encodeURIComponent(query)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const json = (await res.json()) as OverpassResponse;
        const parsed = parseOverpassJson(json, zone, 'osm-live');
        if (parsed.buildings.length >= 6 && parsed.roads.length >= 3) {
          memoryTileCache.set(zone.id, parsed);
          writeLocalCache(zone.id, parsed);
          return parsed;
        }
      } catch {
        clearTimeout(timer);
      }
    }
  }

  const fallback = generateCuratedOsmTile(zone);
  memoryTileCache.set(zone.id, fallback);
  return fallback;
}
