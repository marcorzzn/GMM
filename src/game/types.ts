export type GameMode = 'title' | 'playing' | 'paused' | 'dead' | 'busted';

export type GraphicsPreset = 'potato2014' | 'balanced' | 'ultra';

export interface GraphicsConfig {
  id: GraphicsPreset;
  label: string;
  subtitle: string;
  renderScale: number;
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  fogDensity: number;
  farClip: number;
  maxTraffic: number;
  maxPeds: number;
  waterWaves: boolean;
  antialias: boolean;
}

export type WeaponId = 0 | 1 | 2 | 3; // 0: Fists, 1: Pistol, 2: SMG, 3: Shotgun

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  fireRate: number;
  spread: number;
  range: number;
  clipSize: number;
  pellets: number;
  reloadSec: number;
}

export type CarModelId =
  | 'utilitaria'
  | 'berlina'
  | 'sportiva'
  | 'vespa'
  | 'furgone'
  | 'suv'
  | 'wagon'
  | 'taxi'
  | 'bus'
  | 'polizia'
  | 'carabinieri';

export interface CarSpec {
  id: CarModelId;
  name: string;
  width: number;
  height: number;
  length: number;
  massKg: number;
  maxSpeed: number; // m/s
  accel: number; // m/s^2
  grip: number;
  exportPay: number;
  isMoto?: boolean;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface OsmPoint {
  x: number;
  z: number;
}

export interface WorldBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  kind: 'building' | 'landmark' | 'container' | 'wall' | 'prop';
  district?: string;
}

export interface Lane {
  id: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  dx: number;
  dz: number;
  len: number;
  speed: number;
  next: number[];
}

export interface WalkNode {
  id: number;
  x: number;
  z: number;
  neighbors: number[];
}

export interface ShopDef {
  id: number;
  name: string;
  kind: 'lavanderia' | 'bar' | 'pizzeria' | 'tabacchi' | 'alimentari';
  doorX: number;
  doorZ: number;
  insideX: number;
  insideZ: number;
  yaw: number;
  robbedAt: number;
}

export type MarkerKind = 'mission' | 'target' | 'shop' | 'respray' | 'export' | 'stash';

export interface MarkerDef {
  slot: string;
  x: number;
  y: number;
  z: number;
  kind: MarkerKind;
  label?: string;
}

export interface ProjectedBeacon {
  slot: string;
  x: number;
  y: number;
  distM: number;
  kind: MarkerKind;
}

export interface DialogueMessage {
  id: number;
  speaker: string;
  napoletano: string;
  italiano?: string;
  until: number;
}

export interface ShopItem {
  id: 'pistol' | 'smg' | 'shotgun' | 'ammo' | 'armor';
  name: string;
  role: string;
  price: number;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'cop' | 'heli' | 'shop' | 'pickup_hp' | 'pickup_armor' | 'pickup_gun' | 'hospital' | 'questura';
  yaw?: number;
  searching?: boolean;
  cooled?: boolean;
}

export type OsmZoneId = string;

export type OsmZoneCategory =
  | 'napoli'
  | 'provincia_napoli'
  | 'caserta'
  | 'provincia_caserta'
  | 'isole';

export type OsmCoastMode = 'coastal' | 'inland' | 'island';

export type OsmLoadSource = 'osm-live' | 'osm-cache' | 'osm-fallback';

export type OsmLoadStatus = 'idle' | 'loading' | 'live' | 'cached' | 'fallback';

export type TimeOfDay = 'alba' | 'giorno' | 'tramonto' | 'notte';

export type WeatherKind = 'sereno' | 'foschia' | 'pioggia';

export interface GpsRoute {
  targetName: string;
  targetX: number;
  targetZ: number;
  distanceM: number;
  points: OsmPoint[];
}

export interface AttributionEntry {
  id: string;
  source: string;
  scope: string;
  license: string;
  url: string;
}

export type LandmarkKind =
  | 'plebiscito_basilica'
  | 'palazzo_reale'
  | 'castel_dell_ovo'
  | 'maschio_angioino'
  | 'duomo_napoli'
  | 'castel_sant_elmo'
  | 'capodimonte'
  | 'campi_flegrei'
  | 'reggia_caserta'
  | 'acquedotto_carolino'
  | 'casertavecchia'
  | 'anfiteatro_campano'
  | 'santuario_pompei'
  | 'castello_aragonese'
  | 'capri_piazzetta'
  | 'capri_faraglioni'
  | 'procida_corricella'
  | 'duomo_campano';

export interface LandmarkPlacement {
  kind: LandmarkKind;
  name: string;
  x: number;
  z: number;
  yaw: number;
  scale?: number;
}

export interface OsmTileCoord {
  z: number;
  x: number;
  y: number;
}

export interface OsmBbox {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface OsmZoneMeta {
  id: OsmZoneId;
  name: string;
  shortLabel: string;
  comune: string;
  province: 'Napoli' | 'Caserta';
  category: OsmZoneCategory;
  isIsland: boolean;
  coastMode: OsmCoastMode;
  centerLat: number;
  centerLon: number;
  radiusMeters: number;
  tileCoord: OsmTileCoord;
  osmTileUrl: string;
  description: string;
  primaryLandmark?: LandmarkKind;
  pavementStyle?: 'basolato' | 'asphalt' | 'limestone';
}

export interface CampaniaSearchCandidate {
  id: string;
  name: string;
  subtitle: string;
  province: 'Napoli' | 'Caserta';
  category: OsmZoneCategory;
  lat: number;
  lon: number;
  coastMode: OsmCoastMode;
  isIsland: boolean;
  presetZoneId?: OsmZoneId;
}

export interface HudSnapshot {
  mode: GameMode;
  health: number;
  armor: number;
  cash: number;
  heat: number;
  heatSearch: number;
  lastSeenX: number;
  lastSeenZ: number;
  weapon: WeaponId;
  weaponName: string;
  clipAmmo: number;
  reserveAmmo: number;
  reloadProgress: number; // 0..1, 0 if not reloading
  ownedWeapons: boolean[];
  aiming: boolean;
  aimOverTarget: boolean;
  inCar: boolean;
  carName: string;
  carSpeedKmh: number;
  carHealthPct: number;
  carOnFire: boolean;
  nearCarPrompt: boolean;
  district: string;
  currentStreet: string;
  objective: string;
  bigBanner: string;
  bigBannerSub: string;
  dialogue: DialogueMessage | null;
  toast: string;
  robberyActive: boolean;
  robberyFrac: number;
  robberyCash: number;
  shopOpen: boolean;
  shopSelected: number;
  mapOpen: boolean;
  radioOn: boolean;
  radioStation: string;
  muted: boolean;
  graphicsPreset: GraphicsPreset;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  camYaw: number;
  markers: MarkerDef[];
  beacons: ProjectedBeacon[];
  blips: RadarBlip[];
  missionsDone: number;
  totalMissions: number;
  stashesFound: number;
  totalStashes: number;
  endFee: number;
  fpsEstimate: number;
  zoneId: OsmZoneId;
  zoneName: string;
  zoneProvince: 'Napoli' | 'Caserta';
  osmStatus: OsmLoadStatus;
  osmTileLabel: string;
  osmStreetCount: number;
  osmBuildingCount: number;
  osmPoiCount: number;
  timeOfDay: TimeOfDay;
  weather: WeatherKind;
  gpsRoute: GpsRoute | null;
  tourActiveIndex: number;
  stamina: number;
  headlightsOn: boolean;
  cameraModeLabel: string;
  continuousWorld: boolean;
}
