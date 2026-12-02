import type {
  CarModelId,
  CarSpec,
  GraphicsConfig,
  GraphicsPreset,
  ShopItem,
  WeaponId,
  WeaponSpec,
  WorldBox,
} from './types';

// World spans X: [-240, 240], Z: [-260, 260]
// South (+Z > 155) and Southeast open into Golfo di Napoli (Mediterranean Sea)
// North (-Z toward -220) runs up Viale Carlo III toward Reggia di Caserta
export const WORLD_HALF = 260;

export const GRAPHICS_PRESETS: Record<GraphicsPreset, GraphicsConfig> = {
  potato2014: {
    id: 'potato2014',
    label: 'Patata 2014',
    subtitle: 'Scala 65%, niente ombre, nebbia vicina — ideale per GPU 1 GB',
    renderScale: 0.65,
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 512,
    fogDensity: 0.0046,
    farClip: 420,
    maxTraffic: 12,
    maxPeds: 16,
    waterWaves: false,
    antialias: false,
  },
  balanced: {
    id: 'balanced',
    label: 'Bilanciato',
    subtitle: 'Scala 100%, ombre nitide, mondo continuo e folla realistica',
    renderScale: 1.0,
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    fogDensity: 0.00145,
    farClip: 1350,
    maxTraffic: 28,
    maxPeds: 36,
    waterWaves: true,
    antialias: true,
  },
  ultra: {
    id: 'ultra',
    label: 'Massimo',
    subtitle: 'Risoluzione nativa, ombre 2K, Golfo, Vesuvio e Caserta a piena vista',
    renderScale: 1.0,
    maxPixelRatio: 2.0,
    shadows: true,
    shadowMapSize: 2048,
    fogDensity: 0.00095,
    farClip: 1850,
    maxTraffic: 38,
    maxPeds: 48,
    waterWaves: true,
    antialias: true,
  },
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  0: {
    id: 0,
    name: 'Mani nude',
    role: 'Combo corpo a corpo',
    damage: 14,
    fireRate: 2.5,
    spread: 0,
    range: 2.2,
    clipSize: 0,
    pellets: 1,
    reloadSec: 0,
  },
  1: {
    id: 1,
    name: 'Pistola 9mm',
    role: 'Precisa a media distanza',
    damage: 26,
    fireRate: 3.8,
    spread: 0.012,
    range: 90,
    clipSize: 12,
    pellets: 1,
    reloadSec: 1.4,
  },
  2: {
    id: 2,
    name: 'Mitraglietta',
    role: 'Raffica rapida ravvicinata',
    damage: 15,
    fireRate: 10.5,
    spread: 0.04,
    range: 78,
    clipSize: 30,
    pellets: 1,
    reloadSec: 1.85,
  },
  3: {
    id: 3,
    name: 'Fucile a pompa',
    role: 'Rosata pesante da vicino',
    damage: 14,
    fireRate: 1.15,
    spread: 0.075,
    range: 46,
    clipSize: 6,
    pellets: 8,
    reloadSec: 2.5,
  },
};

export const CAR_SPECS: Record<CarModelId, CarSpec> = {
  utilitaria: {
    id: 'utilitaria',
    name: 'Utilitaria',
    width: 1.72,
    height: 1.46,
    length: 3.7,
    massKg: 980,
    maxSpeed: 29,
    accel: 12.5,
    grip: 1.12,
    exportPay: 320,
  },
  berlina: {
    id: 'berlina',
    name: 'Berlina Alfa',
    width: 1.88,
    height: 1.42,
    length: 4.55,
    massKg: 1360,
    maxSpeed: 37,
    accel: 14.8,
    grip: 1.18,
    exportPay: 450,
  },
  sportiva: {
    id: 'sportiva',
    name: 'Coupé GT Sportiva',
    width: 1.98,
    height: 1.28,
    length: 4.52,
    massKg: 1280,
    maxSpeed: 46,
    accel: 19.2,
    grip: 1.32,
    exportPay: 950,
  },
  vespa: {
    id: 'vespa',
    name: 'Vespa 150',
    width: 0.78,
    height: 1.16,
    length: 1.92,
    massKg: 165,
    maxSpeed: 32,
    accel: 17.0,
    grip: 1.3,
    exportPay: 280,
    isMoto: true,
  },
  furgone: {
    id: 'furgone',
    name: 'Furgone Consegne',
    width: 2.04,
    height: 2.12,
    length: 4.9,
    massKg: 2050,
    maxSpeed: 27,
    accel: 10.6,
    grip: 0.98,
    exportPay: 550,
  },
  suv: {
    id: 'suv',
    name: 'SUV',
    width: 2.02,
    height: 1.78,
    length: 4.7,
    massKg: 1900,
    maxSpeed: 34,
    accel: 13.4,
    grip: 1.1,
    exportPay: 700,
  },
  wagon: {
    id: 'wagon',
    name: 'Station Wagon',
    width: 1.88,
    height: 1.5,
    length: 4.68,
    massKg: 1480,
    maxSpeed: 34,
    accel: 13.2,
    grip: 1.12,
    exportPay: 480,
  },
  taxi: {
    id: 'taxi',
    name: 'Taxi Napoli',
    width: 1.88,
    height: 1.52,
    length: 4.52,
    massKg: 1380,
    maxSpeed: 35,
    accel: 14.0,
    grip: 1.16,
    exportPay: 0,
  },
  bus: {
    id: 'bus',
    name: 'Autobus ANM R2',
    width: 2.48,
    height: 2.95,
    length: 9.6,
    massKg: 11200,
    maxSpeed: 23,
    accel: 6.8,
    grip: 0.88,
    exportPay: 0,
  },
  polizia: {
    id: 'polizia',
    name: 'Pantera Polizia di Stato',
    width: 1.9,
    height: 1.54,
    length: 4.62,
    massKg: 1560,
    maxSpeed: 40,
    accel: 16.8,
    grip: 1.24,
    exportPay: 0,
  },
  carabinieri: {
    id: 'carabinieri',
    name: 'Gazzella Carabinieri',
    width: 1.9,
    height: 1.54,
    length: 4.62,
    massKg: 1580,
    maxSpeed: 41,
    accel: 17.2,
    grip: 1.25,
    exportPay: 0,
  },
};

export const SHOP_STOCK: ShopItem[] = [
  { id: 'pistol', name: 'Pistola 9mm', role: 'Arma da fianco + 24 colpi', price: 350 },
  { id: 'shotgun', name: 'Fucile a pompa', role: 'Rosata pesante + 18 cartucce', price: 900 },
  { id: 'smg', name: 'Mitraglietta', role: 'Raffica veloce + 60 colpi', price: 1200 },
  { id: 'ammo', name: 'Munizioni', role: 'Due caricatori per ogni arma', price: 120 },
  { id: 'armor', name: 'Giubbotto antiproiettile', role: 'Protezione 100%', price: 400 },
];

export const HEAT_THRESHOLDS = [0, 12, 36, 72, 118, 175] as const;

export type CrimeKind =
  | 'assault'
  | 'murder'
  | 'shots'
  | 'carjack'
  | 'hit_ped'
  | 'cop_assault'
  | 'cop_murder'
  | 'robbery'
  | 'destroy_car';

export const CRIME_POINTS: Record<CrimeKind, number> = {
  assault: 14,
  murder: 30,
  shots: 6,
  carjack: 16,
  hit_ped: 15,
  cop_assault: 34,
  cop_murder: 68,
  robbery: 40,
  destroy_car: 14,
};

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function angleDiff(from: number, to: number): number {
  let d = (to - from + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export function distXZ(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Coastline curve along the southern edge of Naples (Lungomare Caracciolo -> Porto di Napoli).
 * Returns the Z coordinate where the sea begins for a given X.
 * Smaller Z is inland (north toward Caserta); larger Z is south into Golfo di Napoli.
 */
export function coastZAtX(x: number): number {
  // West (Posillipo/Lungomare): curves gracefully around Z=145..162
  // East (Porto di Napoli): straight pier quay at Z=156
  if (x > 65) return 156;
  return 152 + Math.sin(x * 0.022) * 10 - (x < -120 ? (x + 120) * 0.14 : 0);
}

export function isOnCastelCauseway(x: number, z: number): boolean {
  // Causeway & islet of Castel dell'Ovo jutting into the Gulf around X = -72, Z = 152..218
  const onCauseway = Math.abs(x + 72) <= 6.5 && z >= 145 && z <= 192;
  const onIslet = Math.hypot(x + 72, z - 204) <= 22;
  return onCauseway || onIslet;
}

export function isWater(x: number, z: number): boolean {
  if (isOnCastelCauseway(x, z)) return false;
  if (x > 215 && z > 85) return true;
  return z > coastZAtX(x);
}

export function groundHeightAt(x: number, z: number): number {
  if (isOnCastelCauseway(x, z)) return 0.35;
  if (isWater(x, z)) return -1.8;
  // Gentle rise on the far west hillside (Vomero / Posillipo slope) outside roads
  if (x < -195) {
    const t = clamp((-195 - x) / 65, 0, 1);
    return t * t * 14;
  }
  return 0;
}

export function getDistrict(x: number, z: number): string {
  if (isOnCastelCauseway(x, z)) return "Castel dell'Ovo";
  if (isWater(x, z)) return 'Golfo di Napoli';
  if (z < -155) return 'Reggia di Caserta';
  if (z < -92) return 'Viale Carlo III';
  if (x < -155) return 'Vomero';
  if (z > 112 && x < 55) return 'Lungomare Caracciolo';
  if (z > 88 && x >= 55) return 'Porto di Napoli';
  if (x >= 72 && z <= 88 && z >= -45) return 'Centro Direzionale';
  if (x >= -55 && x <= 42 && z >= 38 && z <= 112) return 'Piazza del Plebiscito';
  if (x < -45 && z >= -40 && z <= 112) return 'Quartieri Spagnoli';
  if (z < -40 && z >= -92) return 'Tangenziale Nord';
  return 'Spaccanapoli';
}

export function scoreToHeat(score: number): number {
  let lv = 0;
  for (let i = 1; i < HEAT_THRESHOLDS.length; i++) {
    if (score >= HEAT_THRESHOLDS[i]) lv = i;
  }
  return lv;
}

export function calculateReload(
  clipAmmo: number,
  reserveAmmo: number,
  clipSize: number,
): { clipAmmo: number; reserveAmmo: number } {
  const need = Math.max(0, clipSize - clipAmmo);
  const take = Math.min(need, Math.max(0, reserveAmmo));
  return {
    clipAmmo: clipAmmo + take,
    reserveAmmo: reserveAmmo - take,
  };
}

export function calculateWeaponDamage(
  weaponId: WeaponId,
  distance: number,
  isHeadshot: boolean,
): number {
  const spec = WEAPONS[weaponId];
  let falloff = 1;
  if (spec.pellets > 1) {
    falloff = clamp(1 - Math.pow(clamp(distance / spec.range, 0, 1), 1.2), 0.15, 1);
  }
  const base = spec.damage * falloff;
  return isHeadshot ? base * 2.4 : base;
}

export function calculateResprayFee(heat: number): number {
  return 100 + Math.max(0, heat) * 100;
}

export function calculateExportPayout(model: CarModelId, health: number): number {
  const base = CAR_SPECS[model].exportPay;
  if (base <= 0) return 0;
  const condition = 0.35 + 0.65 * clamp(health / 1000, 0, 1);
  return Math.round(base * condition);
}

export function calculateTaxiPayout(distanceM: number, elapsedSec: number): { base: number; tip: number } {
  const par = Math.max(10, distanceM / 12);
  const base = 20 + Math.round(distanceM * 0.25);
  const speedRatio = clamp((par - elapsedSec) / par, 0, 1);
  const tip = Math.round(speedRatio * distanceM * 0.14);
  return { base, tip };
}

export function resolveCircleBoxes(
  x: number,
  z: number,
  radius: number,
  boxes: readonly WorldBox[],
): { x: number; z: number; hit: boolean } {
  let px = x;
  let pz = z;
  let hit = false;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.maxY < 0.25) continue;
    const cx = clamp(px, b.minX, b.maxX);
    const cz = clamp(pz, b.minZ, b.maxZ);
    const dx = px - cx;
    const dz = pz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    hit = true;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const push = radius - d;
      px += (dx / d) * push;
      pz += (dz / d) * push;
    } else {
      // Inside box: push out along nearest face
      const dl = Math.abs(px - b.minX);
      const dr = Math.abs(b.maxX - px);
      const dt = Math.abs(pz - b.minZ);
      const db = Math.abs(b.maxZ - pz);
      const m = Math.min(dl, dr, dt, db);
      if (m === dl) px = b.minX - radius;
      else if (m === dr) px = b.maxX + radius;
      else if (m === dt) pz = b.minZ - radius;
      else pz = b.maxZ + radius;
    }
  }
  return { x: px, z: pz, hit };
}

export function rayIntersectsBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  box: WorldBox,
): number {
  let tmin = 0;
  let tmax = maxDist;

  const checkAxis = (o: number, d: number, mn: number, mx: number): boolean => {
    if (Math.abs(d) < 1e-8) {
      return o >= mn && o <= mx;
    }
    let t1 = (mn - o) / d;
    let t2 = (mx - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    return tmin <= tmax;
  };

  if (
    !checkAxis(ox, dx, box.minX, box.maxX) ||
    !checkAxis(oy, dy, box.minY, box.maxY) ||
    !checkAxis(oz, dz, box.minZ, box.maxZ)
  ) {
    return -1;
  }
  return tmin >= 0 && tmin <= maxDist ? tmin : -1;
}
