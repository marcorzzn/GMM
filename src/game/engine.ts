import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { GmmAudio } from './audio';
import {
  CONTINUOUS_ANCHORS,
  campaniaCoastZ,
  getCampaniaContinuousDistrict,
  isCampaniaWater,
} from './campaniaWorld';
import { buildCityLayout, buildCityLayoutFromOsm, type CityLayout } from './cityLayout';
import { CAMPANIA_LANDMARK_TOUR, computeOsmGpsRoute } from './geoTransform';
import {
  CAMPANIA_OSM_ZONES,
  createCustomZoneMeta,
  fetchOsmZoneTile,
  findNearestStreetName,
  generateCuratedOsmTile,
} from './osmService';
import {
  createCarVisual,
  createHeliVisual,
  createPedVisual,
  createPickupVisual,
  setPedWeaponVisual,
  type CarVisual,
  type HeliVisual,
  type PedVisual,
} from './models';
import {
  CAR_SPECS,
  CRIME_POINTS,
  GRAPHICS_PRESETS,
  SHOP_STOCK,
  WEAPONS,
  angleDiff,
  calculateExportPayout,
  calculateReload,
  calculateResprayFee,
  calculateTaxiPayout,
  calculateWeaponDamage,
  clamp,
  distXZ,
  getDistrict,
  groundHeightAt,
  isWater,
  rayIntersectsBox,
  resolveCircleBoxes,
  scoreToHeat,
  type CrimeKind,
} from './rules';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import type {
  CampaniaSearchCandidate,
  CarModelId,
  DialogueMessage,
  GameMode,
  GpsRoute,
  GraphicsPreset,
  HudSnapshot,
  MarkerDef,
  OsmLoadStatus,
  OsmZoneId,
  ProjectedBeacon,
  RadarBlip,
  TimeOfDay,
  WeaponId,
  WeatherKind,
} from './types';
import { buildNapoliWorld, type BuiltWorld } from './worldBuilder';

interface CarEntity {
  id: number;
  model: CarModelId;
  ai: 'none' | 'parked' | 'traffic' | 'cop' | 'flee' | 'wreck';
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  speed: number;
  steer: number;
  pitchTilt: number;
  rollTilt: number;
  wheelSpin: number;
  health: number;
  paintHex: number;
  driverId: number; // -1 none, 0 player, >0 ped id
  laneId: number;
  siren: boolean;
  fireTimer: number;
  smokeTimer: number;
  isPoliceUnit: boolean;
  missionOwned: boolean;
  visual: CarVisual;
}

interface PedEntity {
  id: number;
  kind: 'player' | 'civ' | 'cop';
  swat: boolean;
  state: 'idle' | 'walk' | 'flee' | 'cower' | 'chase' | 'calling' | 'hands_up' | 'in_car' | 'dead';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  health: number;
  armor: number;
  carId: number;
  weapon: WeaponId;
  ammo: [number, number, number, number];
  clipAmmo: number;
  storedClips: [number, number, number, number];
  ownedWeapons: [boolean, boolean, boolean, boolean];
  fireCd: number;
  reloadTimer: number;
  aiming: boolean;
  crouching: boolean;
  gaitPhase: number;
  hitFlash: number;
  koTimer: number;
  nodeId: number;
  nextNodeId: number;
  shootCd: number;
  strafeDir: number;
  strafeTimer: number;
  burstCount: number;
  callTimer: number;
  callPts: number;
  shopId: number; // >=0 if shop clerk
  homeCarId: number;
  visual: PedVisual;
}

interface PickupEntity {
  id: number;
  kind: 'health' | 'armor' | 'pistol' | 'smg' | 'shotgun' | 'ammo' | 'cash' | 'stash';
  x: number;
  y: number;
  z: number;
  amount: number;
  active: boolean;
  respawnTimer: number;
  tempLife: number;
  stashIndex: number;
  mesh: THREE.Group;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 220;

const CIV_PAINTS = [0xe8e8e6, 0x23252a, 0xa8aeb6, 0x5c626b, 0x243b6b, 0x9c2428, 0x2d5e43, 0xc7b18a, 0xd49c24];
const VESPA_PAINTS = [0xc92a2a, 0x2a7ab0, 0xdfded8, 0x3b8c52, 0xd99b26];
const RESPRAY_PAINTS = [0x2c5699, 0xd2d6dc, 0x1e2024, 0xd69628, 0x3a7d58, 0xa82834];

const MISSION_TITLES = [
  'TERZO GIORNO',
  'LA STATION DI MIMMO',
  'CENTRIFUGA',
  "MERCE D'ESPORTAZIONE",
  'CIRO SCAPPA',
];
const MISSION_PAYS = [300, 450, 600, 800, 1200];

const TAXI_QUOTES: Array<{ nap: string; ita: string }> = [
  { nap: "Guida forte, guagliò! Sto già 'n ritardo!", ita: 'Guida veloce, ragazzo! Sono già in ritardo!' },
  { nap: "Purtamme luntano 'a ccà, nun fa domande.", ita: 'Portami lontano da qui, non fare domande.' },
  { nap: "Che jurnata storta... passa p'o lungomare.", ita: 'Che giornata storta... passa per il lungomare.' },
  { nap: "Si me faie arrivà primma, 'a mancia è bbona.", ita: 'Se mi fai arrivare prima, la mancia è buona.' },
];

export class GmmEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onLayoutChange?: (layout: CityLayout) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private layout: CityLayout;
  private world: BuiltWorld;
  private audio = new GmmAudio();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;

  private graphicsPreset: GraphicsPreset = 'balanced';
  private mode: GameMode = 'title';
  private osmStatus: OsmLoadStatus = 'cached';
  private osmLoadSeq = 0;
  private mapOpen = false;
  private shopOpen = false;
  private shopSelected = 0;

  private cars: CarEntity[] = [];
  private peds: PedEntity[] = [];
  private pickups: PickupEntity[] = [];
  private nextCarId = 1;
  private nextPedId = 1;
  private nextPickupId = 1;

  // Police helicopter
  private heliVisual: HeliVisual;
  private heliActive = false;
  private heliPos = new THREE.Vector3(0, 40, 0);
  private heliVel = new THREE.Vector3();
  private heliYaw = 0;
  private heliOrbit = 0;

  // Pooled particle system (zero GC per frame)
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;
  private dummyObj = new THREE.Object3D();
  private tmpVec = new THREE.Vector3();
  private tmpVec2 = new THREE.Vector3();

  // Tracers
  private tracers: Array<{ line: THREE.Line; life: number }> = [];

  // Atmosphere (Time-of-Day, Light Weather), 3D GPS Route & Landmark Tour
  private skyMesh!: Sky;
  private timeOfDay: TimeOfDay = 'tramonto';
  private weather: WeatherKind = 'sereno';
  private rainMesh: THREE.InstancedMesh | null = null;
  private rainOffsets: Float32Array = new Float32Array(0);
  private gpsRoute: GpsRoute | null = null;
  private gpsLineMesh: THREE.Line | null = null;
  private tourActiveIndex = -1;

  // Input state
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseLeft = false;
  private mouseLeftJust = false;
  private mouseRight = false;
  private lookDx = 0;
  private lookDy = 0;
  private pointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;

  // Camera & Juice
  private camYaw = 0.25;
  private camPitch = -0.16;
  private camDistMode = 1; // 0 close, 1 wide, 2 hood/first-person
  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private trauma = 0;
  private hitstopTimer = 0;
  private titleAngle = 0;
  private headlightsOn = false;
  private stamina = 100;
  private hornCooldown = 0;
  private activeContinuousZoneId: OsmZoneId = 'napoli_centro';
  private trafficRecycleAcc = 0;

  // Player jump / punch / progression state
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private punchCombo = 0;
  private punchComboTimer = 0;
  private cash = 250;
  private heat = 0;
  private crimeScore = 0;
  private heatSearch = 0;
  private seenTimer = 99;
  private lastSeenX = 0;
  private lastSeenZ = 0;
  private arrestTimer = 0;
  private copSpawnCd = 0;
  private shotAge = 99;
  private endModeTimer = 0;
  private endFee = 0;
  private gameTime = 0;
  private fpsEstimate = 60;

  // Missions & Side Jobs
  private missionCur = 0;
  private missionStep = 0; // 0 waiting at Don Totò, 1+ active
  private missionStartTime = 0;
  private missionCarId = -1;
  private missionWasHot = false;
  private missionPinTimer = 0;

  private exportWanted: CarModelId[] = ['utilitaria', 'suv', 'furgone'];
  private resprayCd = 0;

  private taxiState: 'none' | 'wait' | 'ride' = 'none';
  private taxiPedId = -1;
  private taxiFromX = 0;
  private taxiFromZ = 0;
  private taxiToX = 0;
  private taxiToZ = 0;
  private taxiElapsed = 0;
  private taxiCd = 3;

  private stashesFound = 0;
  private robberyShopId = -1;
  private robberyGot = 0;
  private robberyTotal = 0;
  private robberyLostTimer = 0;
  private robberyAlarmShopId = -1;
  private robberyAlarmTimer = 0;

  // HUD Messaging & Markers
  private markers = new Map<string, MarkerDef>();
  private objective = '';
  private bigBanner = '';
  private bigBannerSub = '';
  private bigBannerUntil = 0;
  private toast = '';
  private toastUntil = 0;
  private dialogueQueue: Array<{ speaker: string; nap: string; ita?: string }> = [];
  private activeDialogue: DialogueMessage | null = null;
  private dialogueIdCounter = 1;
  private lastDistrict = '';

  // Loop & Lifecycle
  private disposed = false;
  private frameHandle = 0;
  private lastFrameMs = 0;
  private hudPushAcc = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onLayoutChange?: (layout: CityLayout) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onLayoutChange = onLayoutChange;

    // 1) Detect software WebGL (SwiftShader / llvmpipe) strictly from renderer string
    this.isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2) Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // 3) Scene, Physical Mediterranean Sky Dome & Studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xd7c6ae); // Warm late-afternoon Naples golden coastal haze
    this.scene.background = skyColor;
    this.fog = new THREE.FogExp2(0xd9cab2, GRAPHICS_PRESETS.balanced.fogDensity * 0.85);
    this.scene.fog = this.fog;

    // Physical Rayleigh/Mie Mediterranean Sky Dome (golden-hour Golfo di Napoli sun)
    this.skyMesh = new Sky();
    this.skyMesh.scale.setScalar(4500);
    this.scene.add(this.skyMesh);

    // Lightweight instanced rain streaks (hidden unless weather === 'pioggia')
    const rainCount = 260;
    const rainGeo = new THREE.BoxGeometry(0.03, 0.9, 0.03);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbe3f7,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainOffsets = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 56;
      this.rainOffsets[i * 3 + 1] = Math.random() * 26;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    this.scene.add(this.rainMesh);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm golden key sun + cool Tyrrhenian sky/tuff ground hemisphere fill
    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 2.25);
    this.sunLight.position.set(110, 125, 85);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 360;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x94cbf0, 0x705c45, 1.0);
    this.scene.add(this.hemiLight);
    this.applyAtmosphere();

    // 4) Camera
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.3, GRAPHICS_PRESETS.balanced.farClip);

    // 5) Build Napoli -> Caserta World & Procedural Textures
    this.textures = createProceduralTextures(this.renderer);
    this.layout = buildCityLayout(80121);
    this.world = buildNapoliWorld(this.layout, this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    // 6) Pooled Particle Ring Buffer (InstancedMesh)
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.1,
        gravity: 9.8,
        color: new THREE.Color(0xffffff),
      });
      this.dummyObj.position.set(0, -999, 0);
      this.dummyObj.scale.set(0.001, 0.001, 0.001);
      this.dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.scene.add(this.particleMesh);

    // 7) Police Helicopter (hidden until 5 stars)
    this.heliVisual = createHeliVisual();
    this.heliVisual.group.visible = false;
    this.scene.add(this.heliVisual.group);

    // 8) Spawn Player, Initial Vehicles, Ambient Traffic, Civilians, Clerks & Pickups
    this.initEntities();
    this.applyGraphicsPreset('balanced');
    this.handleResize();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 9) Events & ResizeObserver
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Support ?autostart=1 directly into playing mode
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startGame();
    } else {
      this.setBodyState('title');
      this.pushHudSnapshot();
    }

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private setBodyState(state: 'title' | 'playing' | 'paused' | 'gameover'): void {
    document.body.dataset.state = state;
  }

  public getCityLayout(): CityLayout {
    return this.layout;
  }

  private isPointInWater(x: number, z: number): boolean {
    if (this.layout.isContinuousWorld) {
      return isCampaniaWater(x, z);
    }
    if (this.layout.coastMode === 'inland') return false;
    if (this.layout.coastMode === 'island') {
      const r = this.layout.islandRadius ?? 168;
      return Math.hypot(x, z) > r - 2.5;
    }
    return isWater(x, z);
  }

  private getZoneDistrict(x: number, z: number): string {
    if (this.layout.isContinuousWorld) {
      return getCampaniaContinuousDistrict(x, z).name;
    }
    if (this.layout.zoneMeta.id === 'napoli_centro' && !this.layout.osmRoads) {
      return getDistrict(x, z);
    }
    return this.layout.zoneMeta.name;
  }

  private getWorldBounds(): { halfX: number; minZ: number; maxZ: number } {
    return {
      halfX: (this.layout.worldHalfX ?? 210) - 12,
      minZ: (this.layout.worldMinZ ?? -190) + 12,
      maxZ: (this.layout.worldMaxZ ?? 225) - 12,
    };
  }

  /**
   * Seamless fast-travel inside the SINGLE continuous Campania open world — zero world reload!
   * Moves the player (and current vehicle if driving) to the exact real-world district anchor
   * and populates nearby ambient traffic & pedestrians around the destination.
   */
  private teleportToContinuousAnchor(zoneId: OsmZoneId): boolean {
    const anchor = CONTINUOUS_ANCHORS[zoneId];
    if (!anchor) return false;
    if (!this.layout.isContinuousWorld) {
      const continuousLayout = buildCityLayout(80121);
      this.rebuildWorldWithLayout(continuousLayout);
      this.osmStatus = 'cached';
      this.onLayoutChange?.(this.layout);
    }
    const p = this.peds[0];
    if (!p) return false;
    const car = p.carId >= 0 ? this.getCarById(p.carId) : undefined;
    const gy = Math.max(0, groundHeightAt(anchor.x, anchor.z));

    if (car) {
      car.x = anchor.x;
      car.y = gy;
      car.z = anchor.z;
      car.yaw = anchor.yaw;
      car.vx = 0;
      car.vz = 0;
      car.speed = 0;
      this.syncCarVisual(car, 0.016);
      p.x = car.x;
      p.y = car.y;
      p.z = car.z;
      p.yaw = car.yaw;
    } else {
      p.x = anchor.x;
      p.y = gy;
      p.z = anchor.z;
      p.vx = 0;
      p.vz = 0;
      p.vy = 0;
      p.yaw = anchor.yaw;
      this.syncPedVisual(p, 0.016);
    }

    this.camYaw = anchor.yaw;
    this.camPitch = -0.14;
    // Snap camera immediately behind destination anchor so there is zero sluggish cross-map fly-over!
    const snapDist = car ? 8.5 : 4.2;
    this.camPos.set(
      anchor.x - Math.sin(anchor.yaw) * snapDist,
      gy + (car ? 3.8 : 2.3),
      anchor.z - Math.cos(anchor.yaw) * snapDist,
    );
    this.camTarget.set(
      anchor.x + Math.sin(anchor.yaw) * 14,
      gy + 1.8,
      anchor.z + Math.cos(anchor.yaw) * 14,
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.activeContinuousZoneId = zoneId;
    this.lastDistrict = getCampaniaContinuousDistrict(anchor.x, anchor.z).name;
    this.recycleEntitiesAround(anchor.x, anchor.z, true);
    this.showBigBanner(anchor.district.toUpperCase(), `PROVINCIA DI ${anchor.province.toUpperCase()}`, 2.6);
    this.showToast(`Arrivo diretto: ${anchor.district} (Mondo Continuo Campania)`);
    this.pushHudSnapshot();
    return true;
  }

  /**
   * Loads an OpenStreetMap geospatial map tile (Napoli, tutta la Provincia di Napoli,
   * Caserta, tutta la Provincia di Caserta, e le Isole).
   * In Continuous Campania World mode, preset zone selections perform an instant zero-reload
   * GPS fast-travel inside the SAME seamless world! Clicking "Aggiorna OSM Live" (forceLive=true)
   * queries Overpass API directly for real-time OSM polygon updates.
   */
  public async loadOsmZone(zoneId: OsmZoneId, forceLive = false): Promise<void> {
    const seq = ++this.osmLoadSeq;
    const zone = CAMPANIA_OSM_ZONES[zoneId];
    if (!zone) return;

    if (!forceLive) {
      if (CONTINUOUS_ANCHORS[zoneId]) {
        this.teleportToContinuousAnchor(zoneId);
        return;
      }
      // Fallback for non-anchored remote municipalities in NA/CE
      const tile = generateCuratedOsmTile(zone);
      const nextLayout = buildCityLayoutFromOsm(tile);
      this.rebuildWorldWithLayout(nextLayout);
      this.osmStatus = 'fallback';
      this.showToast(`${zone.name} · ${nextLayout.osmStats.buildings} edifici 1:1`);
      this.onLayoutChange?.(this.layout);
      this.pushHudSnapshot();
      return;
    }

    this.osmStatus = 'loading';
    this.showToast(`Sincronizzazione OpenStreetMap Live: ${zone.name}...`);
    this.pushHudSnapshot();

    const tile = await fetchOsmZoneTile(zone, { forceLive: true, timeoutMs: 4200 });
    if (this.disposed || seq !== this.osmLoadSeq) return;

    const nextLayout = buildCityLayoutFromOsm(tile);
    this.rebuildWorldWithLayout(nextLayout);
    this.osmStatus = tile.source === 'osm-live' ? 'live' : tile.source === 'osm-cache' ? 'cached' : 'fallback';

    const srcLabel =
      this.osmStatus === 'live'
        ? 'OpenStreetMap Live'
        : this.osmStatus === 'cached'
          ? 'OSM Cache Locale'
          : 'Mappa 1:1 Campania';
    this.showToast(`${zone.name} (${srcLabel} · ${nextLayout.osmStats.buildings} edifici)`);
    this.onLayoutChange?.(this.layout);
    this.pushHudSnapshot();
  }

  /**
   * Loads any searched Campania comune, piazza, or street in Napoli / Caserta provinces
   * directly from OpenStreetMap (or its preset if matched) at 1:1 scale.
   */
  public async loadCustomLocation(candidate: CampaniaSearchCandidate): Promise<void> {
    if (candidate.presetZoneId && CAMPANIA_OSM_ZONES[candidate.presetZoneId]) {
      await this.loadOsmZone(candidate.presetZoneId, false);
      return;
    }

    const seq = ++this.osmLoadSeq;
    const customZone = createCustomZoneMeta(candidate);
    this.osmStatus = 'loading';
    this.showToast(`Ricerca strade 1:1 OpenStreetMap: ${customZone.name}...`);
    this.pushHudSnapshot();

    const tile = await fetchOsmZoneTile(customZone, { forceLive: true });
    if (this.disposed || seq !== this.osmLoadSeq) return;

    const nextLayout = buildCityLayoutFromOsm(tile);
    this.rebuildWorldWithLayout(nextLayout);
    this.osmStatus = tile.source === 'osm-live' ? 'live' : tile.source === 'osm-cache' ? 'cached' : 'fallback';

    const srcLabel = this.osmStatus === 'live' ? 'OpenStreetMap Live' : 'Modello Urbano Campania';
    this.showToast(`${customZone.name} caricata (${srcLabel} · ${nextLayout.osmStats.buildings} edifici)`);
    this.onLayoutChange?.(this.layout);
    this.pushHudSnapshot();
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.applyAtmosphere();
    this.pushHudSnapshot();
  }

  public setWeather(weather: WeatherKind): void {
    this.weather = weather;
    this.applyAtmosphere();
    this.pushHudSnapshot();
  }

  private applyAtmosphere(): void {
    const uniforms = this.skyMesh?.material?.uniforms;
    const sunVec = new THREE.Vector3();
    let elevDeg = 21;
    let azimDeg = 138;
    let turbidity = 5.2;
    let rayleigh = 1.65;
    let sunColor = 0xffe1b5;
    let sunInt = 2.25;
    let hemiSky = 0x94cbf0;
    let hemiGnd = 0x705c45;
    let hemiInt = 1.0;
    let fogHex = 0xd9cab2;

    if (this.timeOfDay === 'alba') {
      elevDeg = 9;
      azimDeg = 72;
      turbidity = 7.5;
      rayleigh = 2.4;
      sunColor = 0xffb38a;
      sunInt = 1.85;
      hemiSky = 0xe8b5b5;
      hemiGnd = 0x5c4a3e;
      hemiInt = 0.85;
      fogHex = 0xdfbaa8;
    } else if (this.timeOfDay === 'giorno') {
      elevDeg = 54;
      azimDeg = 165;
      turbidity = 2.8;
      rayleigh = 1.1;
      sunColor = 0xfff8ea;
      sunInt = 2.55;
      hemiSky = 0x8fd0ff;
      hemiGnd = 0x7f6f58;
      hemiInt = 1.1;
      fogHex = 0xcfe2f0;
    } else if (this.timeOfDay === 'notte') {
      elevDeg = -8;
      azimDeg = 220;
      turbidity = 1.6;
      rayleigh = 0.12;
      sunColor = 0x6f92d4;
      sunInt = 0.58;
      hemiSky = 0x1e3052;
      hemiGnd = 0x141a26;
      hemiInt = 0.48;
      fogHex = 0x0c1322;
    }

    let fogMul = 0.85;
    if (this.weather === 'foschia') {
      fogMul = 1.85;
      turbidity += 4;
      sunInt *= 0.84;
    } else if (this.weather === 'pioggia') {
      fogMul = 2.1;
      turbidity += 5.5;
      sunInt *= 0.68;
      fogHex = this.timeOfDay === 'notte' ? 0x0a101c : 0x8b97a6;
    }

    if (this.skyMesh) {
      // Hide Rayleigh daylight sky dome at night to eliminate bright artificial horizon bands
      this.skyMesh.visible = this.timeOfDay !== 'notte';
    }
    if (uniforms && this.timeOfDay !== 'notte') {
      uniforms['turbidity'].value = turbidity;
      uniforms['rayleigh'].value = rayleigh;
      uniforms['mieCoefficient'].value = this.weather === 'sereno' ? 0.0045 : 0.012;
      uniforms['mieDirectionalG'].value = 0.82;
      sunVec.setFromSphericalCoords(1, Math.PI * 0.5 - THREE.MathUtils.degToRad(elevDeg), THREE.MathUtils.degToRad(azimDeg));
      uniforms['sunPosition'].value.copy(sunVec);
    }

    this.sunLight.color.setHex(sunColor);
    this.sunLight.intensity = sunInt;
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGnd);
    this.hemiLight.intensity = hemiInt;
    this.scene.background = new THREE.Color(fogHex);
    this.fog.color.setHex(fogHex);
    this.fog.density = GRAPHICS_PRESETS[this.graphicsPreset].fogDensity * fogMul;
    if (this.world?.lampBulbMat) {
      this.world.lampBulbMat.emissiveIntensity =
        this.timeOfDay === 'notte' ? 3.2 : this.timeOfDay === 'giorno' ? 0.25 : 1.75;
    }
    if (this.rainMesh) {
      this.rainMesh.visible = this.weather === 'pioggia';
    }
  }

  public navigateToLandmark(landmarkIndex: number): void {
    const lm = this.layout.landmarks[landmarkIndex];
    const p = this.peds[0];
    if (!lm || !p) return;
    this.gpsRoute = computeOsmGpsRoute(p.x, p.z, lm.x, lm.z, lm.name, this.layout.osmRoads);
    this.rebuildGpsLineMesh();
    this.showToast(`GPS attivo: ${lm.name} (${this.gpsRoute.distanceM} m)`);
    this.pushHudSnapshot();
  }

  public clearGpsRoute(): void {
    this.gpsRoute = null;
    this.rebuildGpsLineMesh();
    this.pushHudSnapshot();
  }

  private rebuildGpsLineMesh(): void {
    if (this.gpsLineMesh) {
      this.scene.remove(this.gpsLineMesh);
      this.gpsLineMesh.geometry.dispose();
      (this.gpsLineMesh.material as THREE.Material).dispose();
      this.gpsLineMesh = null;
    }
    if (!this.gpsRoute || this.gpsRoute.points.length < 2) return;
    const pts = this.gpsRoute.points.map((pt) => new THREE.Vector3(pt.x, 0.28, pt.z));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 });
    this.gpsLineMesh = new THREE.Line(geo, mat);
    this.scene.add(this.gpsLineMesh);
  }

  public async jumpToTourStop(index: number): Promise<void> {
    const safeIdx = ((index % CAMPANIA_LANDMARK_TOUR.length) + CAMPANIA_LANDMARK_TOUR.length) % CAMPANIA_LANDMARK_TOUR.length;
    const stop = CAMPANIA_LANDMARK_TOUR[safeIdx];
    this.tourActiveIndex = safeIdx;
    await this.loadOsmZone(stop.zoneId, false);
    const p = this.peds[0];
    if (p && this.layout.landmarks.length > 0) {
      // Route GPS to the closest hero landmark to the new anchor
      let bestIdx = 0;
      let bestD = Infinity;
      this.layout.landmarks.forEach((lm, idx) => {
        const d = distXZ(p.x, p.z, lm.x, lm.z);
        if (d < bestD) {
          bestD = d;
          bestIdx = idx;
        }
      });
      this.navigateToLandmark(bestIdx);
    }
    this.showToast(`Tour ${safeIdx + 1}/${CAMPANIA_LANDMARK_TOUR.length}: ${stop.title}`);
    this.pushHudSnapshot();
  }

  private rebuildWorldWithLayout(nextLayout: CityLayout): void {
    // 1) Remove & dispose previous world geometry
    this.scene.remove(this.world.group);
    this.world.dispose();

    // 2) Clear existing entities cleanly
    for (const c of this.cars) this.scene.remove(c.visual.group);
    for (const ped of this.peds) this.scene.remove(ped.visual.group);
    for (const pk of this.pickups) this.scene.remove(pk.mesh);
    this.cars = [];
    this.peds = [];
    this.pickups = [];
    this.markers.clear();
    this.nextCarId = 1;
    this.nextPedId = 1;
    this.nextPickupId = 1;
    this.clearHeat(false);
    this.missionStep = 0;
    this.missionCarId = -1;
    this.objective = '';
    this.taxiState = 'none';
    this.robberyShopId = -1;
    this.shopOpen = false;
    this.gpsRoute = null;
    this.rebuildGpsLineMesh();

    // 3) Install new OSM-generated layout & 3D geometry
    this.layout = nextLayout;
    this.world = buildNapoliWorld(this.layout, this.textures, this.isSoftwareGl);
    this.scene.add(this.world.group);

    // 4) Respawn player, vehicles, traffic, clerks, civilians, pickups & markers
    this.initEntities();
    this.applyGraphicsPreset(this.graphicsPreset);

    // Reset gameplay camera behind player on the new map
    const p = this.peds[0];
    if (p) {
      this.camYaw = p.yaw;
      this.camPitch = -0.14;
      this.camPos.set(p.x - Math.sin(p.yaw) * 4.5, p.y + 2.4, p.z - Math.cos(p.yaw) * 4.5);
      this.camTarget.set(p.x, p.y + 1.5, p.z);
    }
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.play('ui', 0.55, 1.0);
    this.mode = 'playing';
    this.mapOpen = false;
    this.keys.clear();
    this.justPressed.clear();
    this.mouseLeft = false;
    this.mouseRight = false;
    this.setBodyState('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const p = this.peds[0];
    this.camYaw = p.yaw;
    this.camPitch = -0.14;
    this.camPos.set(p.x - Math.sin(p.yaw) * 4.5, p.y + 2.4, p.z - Math.cos(p.yaw) * 4.5);
    this.camTarget.set(p.x, p.y + 1.5, p.z);

    if (this.gameTime < 1.5) {
      this.enqueueDialogue(
        'Don Totò (Telefono)',
        "Guagliò, si' asciuto 'a Poggioreale? Vieni all'officina mia ai Quartieri (M).",
        'Ragazzo, sei uscito da Poggioreale? Vieni alla mia officina ai Quartieri (M).',
      );
      this.showToast('Sali sulla Vespa o su un auto con [F] e segui il punto M');
    }
    this.pushHudSnapshot();
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.mapOpen = false;
      this.keys.clear();
      this.mouseLeft = false;
      this.mouseRight = false;
      document.exitPointerLock?.();
      this.setBodyState('paused');
      this.audio.play('ui', 0.45, 0.85);
      this.pushHudSnapshot();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.keys.clear();
      this.setBodyState('playing');
      this.audio.play('ui', 0.45, 1.1);
      this.pushHudSnapshot();
    }
  }

  public returnToTitle(): void {
    this.mode = 'title';
    this.mapOpen = false;
    this.keys.clear();
    document.exitPointerLock?.();
    this.setBodyState('title');
    this.pushHudSnapshot();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.cash = 250;
    this.missionCur = 0;
    this.missionStep = 0;
    this.missionCarId = -1;
    this.stashesFound = 0;
    this.clearHeat(false);
    const p = this.peds[0];
    if (p.carId >= 0) this.exitVehicle(p);
    p.x = this.layout.spawnPos.x;
    p.y = 0;
    p.z = this.layout.spawnPos.z;
    p.yaw = this.layout.spawnYaw;
    p.health = 100;
    p.armor = 0;
    p.weapon = 0;
    p.ownedWeapons = [true, true, false, false];
    p.ammo = [0, 36, 0, 0];
    p.storedClips = [0, 12, 0, 0];
    p.clipAmmo = 0;
    setPedWeaponVisual(p.visual, 0);
    p.state = 'idle';
    for (const pk of this.pickups) {
      if (pk.kind === 'stash' || pk.tempLife <= 0) {
        pk.active = true;
        pk.mesh.visible = true;
        pk.respawnTimer = 0;
      }
    }
    this.markers.delete('target');
    this.objective = '';
    this.startGame();
  }

  public continueFromEndState(): void {
    if (this.mode === 'dead' || this.mode === 'busted') {
      this.respawnPlayer(this.mode === 'dead');
    }
  }

  public toggleMap(): void {
    if (this.mode !== 'playing') return;
    this.mapOpen = !this.mapOpen;
    this.audio.play('ui', 0.4, this.mapOpen ? 1.15 : 0.9);
    this.pushHudSnapshot();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.pushHudSnapshot();
  }

  public toggleRadio(): void {
    this.audio.unlock();
    const st = this.audio.toggleRadio();
    this.showToast(st.on ? `Radio: ${st.station}` : 'Radio spenta');
    this.pushHudSnapshot();
  }

  public buyShopItem(index: number): void {
    const item = SHOP_STOCK[index];
    const p = this.peds[0];
    if (!item || !p) return;
    this.shopSelected = index;
    if (this.cash < item.price) {
      this.showToast(`Servono €${item.price}. Hai solo €${this.cash}.`);
      this.audio.play('empty', 0.65, 1.0);
      this.pushHudSnapshot();
      return;
    }
    let ok = false;
    if (item.id === 'pistol') {
      this.giveWeapon(1, 24);
      ok = true;
    } else if (item.id === 'smg') {
      this.giveWeapon(2, 60);
      ok = true;
    } else if (item.id === 'shotgun') {
      this.giveWeapon(3, 18);
      ok = true;
    } else if (item.id === 'ammo') {
      for (let w = 1 as WeaponId; w <= 3; w = (w + 1) as WeaponId) {
        if (p.ownedWeapons[w]) {
          p.ammo[w] += WEAPONS[w].clipSize * 2;
          ok = true;
        }
      }
      if (!ok) this.showToast('Non hai armi da ricaricare.');
    } else if (item.id === 'armor') {
      if (p.armor < 100) {
        p.armor = 100;
        ok = true;
      } else {
        this.showToast('Indossi già il giubbotto antiproiettile.');
      }
    }
    if (ok) {
      this.cash -= item.price;
      this.audio.play('cash', 0.75, 1.0);
      this.showToast(`Acquistato: ${item.name} (-€${item.price})`);
    }
    this.pushHudSnapshot();
  }

  public selectWeapon(w: WeaponId): void {
    const p = this.peds[0];
    if (!p || p.carId >= 0 || !p.ownedWeapons[w] || p.weapon === w) return;
    p.storedClips[p.weapon] = p.clipAmmo;
    p.weapon = w;
    p.clipAmmo = p.storedClips[w];
    p.reloadTimer = 0;
    setPedWeaponVisual(p.visual, w);
    this.audio.play('ui', 0.45, 1.2);
    this.pushHudSnapshot();
  }

  public applyGraphicsPreset(preset: GraphicsPreset): void {
    this.graphicsPreset = preset;
    const cfg = GRAPHICS_PRESETS[preset];

    const effectiveRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio) * cfg.renderScale;
    this.renderer.setPixelRatio(Math.max(0.5, effectiveRatio));

    const enableShadows = !this.isSoftwareGl && cfg.shadows;
    this.renderer.shadowMap.enabled = enableShadows;
    this.sunLight.castShadow = enableShadows;
    if (enableShadows) {
      this.sunLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    this.applyAtmosphere();
    this.camera.far = cfg.farClip;
    this.camera.updateProjectionMatrix();

    // Scale ambient traffic & civilian visibility smoothly for 2014 GPU headroom
    let trafficCount = 0;
    for (const c of this.cars) {
      if (c.ai === 'traffic') {
        trafficCount++;
        c.visual.group.visible = trafficCount <= cfg.maxTraffic;
      }
    }
    let civCount = 0;
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.kind === 'civ' && ped.shopId < 0) {
        civCount++;
        ped.visual.group.visible = ped.state !== 'in_car' && civCount <= cfg.maxPeds;
      }
    }

    this.handleResize();
    this.pushHudSnapshot();
  }

  private initEntities(): void {
    // Player (index 0)
    const sp = this.layout.spawnPos;
    const pVis = createPedVisual(0x283645, 0x1e222a, 0xdca984, 0x1e1814, 'player');
    pVis.group.position.set(sp.x, sp.y, sp.z);
    this.scene.add(pVis.group);
    this.peds.push({
      id: 0,
      kind: 'player',
      swat: false,
      state: 'idle',
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: this.layout.spawnYaw,
      health: 100,
      armor: 0,
      carId: -1,
      weapon: 0,
      ammo: [0, 36, 0, 0],
      clipAmmo: 0,
      storedClips: [0, 12, 0, 0],
      ownedWeapons: [true, true, false, false],
      fireCd: 0,
      reloadTimer: 0,
      aiming: false,
      crouching: false,
      gaitPhase: 0,
      hitFlash: 0,
      koTimer: 0,
      nodeId: 0,
      nextNodeId: 0,
      shootCd: 0,
      strafeDir: 1,
      strafeTimer: 0,
      burstCount: 0,
      callTimer: 0,
      callPts: 0,
      shopId: -1,
      homeCarId: -1,
      visual: pVis,
    });

    // Parked starter showcase right by Piazza del Plebiscito (Rosso Corsa Sportiva GT + Vespa 150 + Taxi + Berlina!)
    this.spawnCar('sportiva', sp.x + 11.0, sp.z - 2.0, -Math.PI * 0.42, 'parked', 0xb81d24);
    this.spawnCar('vespa', sp.x + 5.2, sp.z + 4.2, 0.35, 'parked', 0xc92a2a);
    this.spawnCar('taxi', sp.x - 10, sp.z - 8, 0.15, 'parked', 0xf4f5f7);
    this.spawnCar('utilitaria', sp.x + 16.5, sp.z + 6.5, Math.PI * 0.5, 'parked', 0xe8e8e6);
    this.spawnCar('berlina', -40, 122, Math.PI * 0.5, 'parked', 0x243b6b);
    this.spawnCar('vespa', -42, 64, 0.2, 'parked', 0x2a7ab0);
    if (this.layout.isContinuousWorld) {
      // Extra parked showcase cars at Maschio Angioino, Reggia di Caserta & Capri so every hub has ready wheels!
      this.spawnCar('sportiva', 106, -900, Math.PI, 'parked', 0x1a3058);
      this.spawnCar('vespa', 164, 388, 0.4, 'parked', 0x2a7ab0);
      this.spawnCar('taxi', 166, 72, Math.PI * 0.5, 'parked', 0xf4f5f7);
    }

    // Ambient traffic along Napoli <-> Caserta <-> Campi Flegrei <-> Vesuvio arterial lanes (including ANM R2 Bus & Sportiva GT!)
    const trafficModels: CarModelId[] = [
      'utilitaria',
      'berlina',
      'vespa',
      'taxi',
      'bus',
      'suv',
      'sportiva',
      'furgone',
      'wagon',
      'utilitaria',
      'vespa',
      'berlina',
    ];
    const nearLanes = this.layout.lanes.filter(
      (ln) => distXZ((ln.ax + ln.bx) * 0.5, (ln.az + ln.bz) * 0.5, sp.x, sp.z) < 260,
    );
    const spawnLanes = nearLanes.length >= 8 ? nearLanes : this.layout.lanes;
    for (let i = 0; i < 34; i++) {
      const lane = spawnLanes[(i * 3) % spawnLanes.length];
      if (!lane) continue;
      const t = 0.2 + ((i * 0.37) % 0.65);
      const cx = lane.ax + lane.dx * lane.len * t;
      const cz = lane.az + lane.dz * lane.len * t;
      if (distXZ(cx, cz, sp.x, sp.z) < 16) continue;
      const model = trafficModels[i % trafficModels.length];
      const car = this.spawnCar(model, cx, cz, Math.atan2(lane.dx, lane.dz), 'traffic');
      car.laneId = lane.id;
    }

    // Shop clerks standing inside each shopfront
    for (const shop of this.layout.shops) {
      this.spawnPed('civ', shop.insideX, shop.insideZ, shop.yaw, false, shop.id);
    }

    // Ambient Neapolitan pedestrians strolling sidewalks near the player
    const nearNodes = this.layout.walkNodes.filter((n) => distXZ(n.x, n.z, sp.x, sp.z) < 180);
    const spawnNodes = nearNodes.length >= 10 ? nearNodes : this.layout.walkNodes;
    for (let i = 0; i < 42; i++) {
      const node = spawnNodes[(i * 2) % spawnNodes.length];
      if (!node) continue;
      const px = node.x + ((i % 3) - 1) * 1.4;
      const pz = node.z + (((i + 1) % 3) - 1) * 1.4;
      const ped = this.spawnPed('civ', px, pz, (i * 1.3) % (Math.PI * 2), false, -1);
      ped.nodeId = node.id;
      ped.nextNodeId = node.neighbors.length > 0 ? node.neighbors[0] : node.id;
      ped.state = 'walk';
    }

    // World pickups (health, armor, weapons, ammo)
    const fixedPickups: Array<{ kind: PickupEntity['kind']; x: number; z: number; amount: number }> = [
      { kind: 'health', x: -34, z: 78, amount: 50 },
      { kind: 'armor', x: -6, z: 54, amount: 100 },
      { kind: 'smg', x: -66, z: 104, amount: 60 },
      { kind: 'shotgun', x: 64, z: 112, amount: 18 },
      { kind: 'ammo', x: 14, z: 68, amount: 0 },
      { kind: 'health', x: 56, z: -20, amount: 50 },
      { kind: 'armor', x: 0, z: -140, amount: 100 },
      { kind: 'health', x: 100, z: 120, amount: 50 },
    ];
    for (const fp of fixedPickups) {
      this.spawnPickup(fp.kind, fp.x, fp.z, fp.amount, -1, 0);
    }

    // 20 hidden stashes
    this.layout.stashes.forEach((st, idx) => {
      this.spawnPickup('stash', st.x, st.z, 200 + (idx % 4) * 75, idx, 0);
    });

    // Permanent City Markers
    this.markers.set('mission', {
      slot: 'mission',
      x: this.layout.donTotoPos.x,
      y: 0,
      z: this.layout.donTotoPos.z,
      kind: 'mission',
      label: 'Don Totò',
    });
    this.markers.set('shop', {
      slot: 'shop',
      x: this.layout.gunShopPos.x,
      y: 0,
      z: this.layout.gunShopPos.z,
      kind: 'shop',
      label: 'Armeria Da Gennaro',
    });
    this.markers.set('respray', {
      slot: 'respray',
      x: this.layout.resprayPos.x,
      y: 0,
      z: this.layout.resprayPos.z,
      kind: 'respray',
      label: 'Rivernicia e Scappa',
    });
    this.markers.set('export', {
      slot: 'export',
      x: this.layout.exportPos.x,
      y: 0,
      z: this.layout.exportPos.z,
      kind: 'export',
      label: 'Esportazione Porto',
    });
  }

  private spawnCar(
    model: CarModelId,
    x: number,
    z: number,
    yaw: number,
    ai: CarEntity['ai'],
    paintOverride?: number,
  ): CarEntity {
    const paintHex =
      paintOverride ??
      (model === 'taxi'
        ? 0xf4f5f7
        : model === 'bus'
          ? 0xd65b28
          : model === 'sportiva'
            ? [0xb81d24, 0xd49c1a, 0x1c3c6e, 0xe4e5e8][this.nextCarId % 4]
            : model === 'polizia'
              ? 0x2c82c9
              : model === 'carabinieri'
                ? 0x162238
                : model === 'vespa'
                  ? VESPA_PAINTS[this.nextCarId % VESPA_PAINTS.length]
                  : CIV_PAINTS[this.nextCarId % CIV_PAINTS.length]);

    const visual = createCarVisual(model, paintHex);
    const y = Math.max(0, groundHeightAt(x, z));
    visual.group.position.set(x, y, z);
    visual.group.rotation.y = yaw;
    this.scene.add(visual.group);

    const car: CarEntity = {
      id: this.nextCarId++,
      model,
      ai,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw,
      speed: 0,
      steer: 0,
      pitchTilt: 0,
      rollTilt: 0,
      wheelSpin: 0,
      health: 1000,
      paintHex,
      driverId: -1,
      laneId: -1,
      siren: model === 'polizia' || model === 'carabinieri',
      fireTimer: 0,
      smokeTimer: 0,
      isPoliceUnit: ai === 'cop',
      missionOwned: false,
      visual,
    };
    this.cars.push(car);
    return car;
  }

  private removeCar(car: CarEntity): void {
    const idx = this.cars.indexOf(car);
    if (idx === -1) return;
    if (car.driverId === 0) {
      this.peds[0].carId = -1;
      this.peds[0].state = 'idle';
      this.peds[0].visual.group.visible = true;
    }
    this.scene.remove(car.visual.group);
    this.cars.splice(idx, 1);
  }

  private spawnPed(
    kind: 'civ' | 'cop',
    x: number,
    z: number,
    yaw: number,
    swat: boolean,
    shopId: number,
    homeCarId = -1,
  ): PedEntity {
    const shirtPal = [0x9c463d, 0x3a648a, 0xd4b67c, 0x456b4d, 0x5c5368, 0xc77746, 0x2d323a];
    const pantsPal = [0x262d38, 0x3b352f, 0x2f3b4a, 0x1f2226];
    const skinPal = [0xe0b28e, 0xd4a07a, 0xc68e68, 0xe8bfa0];
    const hairPal = [0x1c1714, 0x38281e, 0x544234, 0x706a64];

    const id = this.nextPedId++;
    const shirt = swat ? 0x1a1d22 : kind === 'cop' ? 0x234478 : shirtPal[id % shirtPal.length];
    const pants = swat ? 0x1d2026 : kind === 'cop' ? 0x18253a : pantsPal[id % pantsPal.length];
    const skin = skinPal[id % skinPal.length];
    const hair = hairPal[id % hairPal.length];

    const visual = createPedVisual(shirt, pants, skin, hair, swat ? 'swat' : kind, id);
    const y = Math.max(0, groundHeightAt(x, z));
    visual.group.position.set(x, y, z);
    visual.group.rotation.y = yaw;
    this.scene.add(visual.group);

    const weapon: WeaponId = kind === 'cop' ? (swat ? 2 : 1) : 0;
    setPedWeaponVisual(visual, weapon);

    const ped: PedEntity = {
      id,
      kind,
      swat,
      state: kind === 'cop' ? 'chase' : 'idle',
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      health: swat ? 130 : kind === 'cop' ? 95 : 65,
      armor: swat ? 65 : 0,
      carId: -1,
      weapon,
      ammo: [0, 99, 99, 99],
      clipAmmo: 12,
      storedClips: [0, 12, 30, 6],
      ownedWeapons: [true, true, swat, false],
      fireCd: 0,
      reloadTimer: 0,
      aiming: false,
      crouching: false,
      gaitPhase: 0,
      hitFlash: 0,
      koTimer: 0,
      nodeId: 0,
      nextNodeId: 0,
      shootCd: 0.7,
      strafeDir: id % 2 === 0 ? 1 : -1,
      strafeTimer: 0,
      burstCount: 0,
      callTimer: 0,
      callPts: 0,
      shopId,
      homeCarId,
      visual,
    };
    this.peds.push(ped);
    return ped;
  }

  private removePed(ped: PedEntity): void {
    const idx = this.peds.indexOf(ped);
    if (idx <= 0) return; // never remove player
    this.scene.remove(ped.visual.group);
    this.peds.splice(idx, 1);
  }

  private spawnPickup(
    kind: PickupEntity['kind'],
    x: number,
    z: number,
    amount: number,
    stashIndex: number,
    tempLife: number,
  ): void {
    const mesh = createPickupVisual(kind);
    const y = Math.max(0, groundHeightAt(x, z));
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.pickups.push({
      id: this.nextPickupId++,
      kind,
      x,
      y,
      z,
      amount,
      active: true,
      respawnTimer: 0,
      tempLife,
      stashIndex,
      mesh,
    });
  }

  private giveWeapon(w: WeaponId, rounds: number): void {
    const p = this.peds[0];
    const had = p.ownedWeapons[w];
    p.ownedWeapons[w] = true;
    if (!had) {
      const clip = Math.min(WEAPONS[w].clipSize, rounds);
      p.storedClips[w] = clip;
      p.ammo[w] += rounds - clip;
      if (p.weapon === 0) {
        this.selectWeapon(w);
      }
    } else {
      p.ammo[w] += rounds;
    }
  }

  // ---- MESSAGING & DIALOGUE ----

  private enqueueDialogue(speaker: string, nap: string, ita?: string): void {
    this.dialogueQueue.push({ speaker, nap, ita });
  }

  private showToast(msg: string, secs = 3.2): void {
    this.toast = msg;
    this.toastUntil = this.gameTime + secs;
  }

  private showBigBanner(title: string, sub = '', secs = 3.0): void {
    this.bigBanner = title;
    this.bigBannerSub = sub;
    this.bigBannerUntil = this.gameTime + secs;
  }

  // ---- PARTICLES & TRACERS (ZERO GC) ----

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    size: number,
    life: number,
    gravity = 9.8,
  ): void {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * speed;
      const hSpd = Math.random() * speed;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.z = z;
      pt.vx = Math.cos(a) * hSpd;
      pt.vy = Math.abs(elev) + speed * 0.25;
      pt.vz = Math.sin(a) * hSpd;
      pt.life = life * (0.65 + Math.random() * 0.5);
      pt.maxLife = pt.life;
      pt.size = size * (0.7 + Math.random() * 0.6);
      pt.gravity = gravity;
      pt.color.setHex(colorHex);
    }
  }

  private spawnTracer(ax: number, ay: number, az: number, bx: number, by: number, bz: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(ax, ay, az),
      new THREE.Vector3(bx, by, bz),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe29a, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.08 });
  }

  // ---- INPUT BINDING ----

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      if (e.code === 'Escape') {
        target.blur();
      }
      return;
    }

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    if (this.mode === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.mapOpen) {
        this.mapOpen = false;
        this.pushHudSnapshot();
      } else if (this.mode === 'playing' || this.mode === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (!this.keys.has(code)) {
      this.justPressed.add(code);
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing' || this.mapOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();
    if (e.button === 0) {
      this.mouseLeft = true;
      this.mouseLeftJust = true;
      // Enable drag-look fallback if pointer lock isn't engaged
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    } else if (e.button === 2) {
      this.mouseRight = true;
      this.isDraggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseLeft = false;
    if (e.button === 2) this.mouseRight = false;
    if (!this.mouseLeft && !this.mouseRight) this.isDraggingLook = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing' || this.mapOpen) return;
    if (this.pointerLocked) {
      this.lookDx += e.movementX * 0.0026;
      this.lookDy += e.movementY * 0.0022;
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.lookDx += dx * 0.0045;
      this.lookDy += dy * 0.0035;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    if (this.shopOpen) {
      this.shopSelected = (this.shopSelected + (e.deltaY > 0 ? 1 : -1) + SHOP_STOCK.length) % SHOP_STOCK.length;
      this.pushHudSnapshot();
      return;
    }
    this.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onBlur = (): void => {
    // Clear stuck keys without opening Pause modal (keeps headless verification unblocked)
    this.keys.clear();
    this.justPressed.clear();
    this.mouseLeft = false;
    this.mouseRight = false;
    this.isDraggingLook = false;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  // ---- MAIN RENDER / SIMULATION LOOP (SOFTWARE-WEBGL PACED!) ----

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameHandle = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameHandle = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameHandle = window.setTimeout(cb, 80);
      }
    };
    this.frameHandle = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameHandle = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    const dt = Math.min(rawDt, 0.05); // Clamped dt <= 0.05s
    this.fpsEstimate = this.fpsEstimate * 0.9 + (1 / rawDt) * 0.1;

    // Animate Golfo di Napoli sea waves (normal + bump) + gently bob wooden gozzi boats
    if (GRAPHICS_PRESETS[this.graphicsPreset].waterWaves) {
      this.textures.waterNormal.offset.x = (this.textures.waterNormal.offset.x + dt * 0.022) % 1;
      this.textures.waterNormal.offset.y = (this.textures.waterNormal.offset.y + dt * 0.015) % 1;
      this.textures.waterBump.offset.x = (this.textures.waterBump.offset.x + dt * 0.025) % 1;
      this.textures.waterBump.offset.y = (this.textures.waterBump.offset.y + dt * 0.018) % 1;
      const waveT = now * 0.0014;
      for (const b of this.world.boatNodes) {
        b.group.position.y = b.baseY + Math.sin(waveT + b.phase) * 0.14;
        b.group.rotation.z = Math.sin(waveT * 0.85 + b.phase) * 0.045;
        b.group.rotation.x = Math.cos(waveT * 0.65 + b.phase) * 0.03;
      }
    }

    // Cycle working street intersection traffic lights every 7.5 seconds
    if (this.world.trafficRedMat && this.world.trafficGreenMat) {
      const greenPhase = Math.floor(now * 0.000133) % 2 === 0;
      this.world.trafficGreenMat.emissiveIntensity = greenPhase ? 2.4 : 0.12;
      this.world.trafficRedMat.emissiveIntensity = greenPhase ? 0.12 : 2.4;
    }

    // Animate light Mediterranean rain streaks around player/camera when weather === 'pioggia'
    if (this.rainMesh && this.rainMesh.visible) {
      const anchorX = this.mode === 'title' ? this.camera.position.x : (this.peds[0]?.x ?? 0);
      const anchorZ = this.mode === 'title' ? this.camera.position.z : (this.peds[0]?.z ?? 0);
      const count = this.rainMesh.count;
      for (let i = 0; i < count; i++) {
        let ry = this.rainOffsets[i * 3 + 1] - dt * 26;
        if (ry < 0) ry += 26;
        this.rainOffsets[i * 3 + 1] = ry;
        this.dummyObj.position.set(
          anchorX + this.rainOffsets[i * 3],
          ry,
          anchorZ + this.rainOffsets[i * 3 + 2],
        );
        this.dummyObj.rotation.set(0, 0, 0.08);
        this.dummyObj.scale.set(1, 1, 1);
        this.dummyObj.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummyObj.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.mode === 'title') {
      this.updateTitleCamera(dt);
      this.updateAmbientTrafficOnly(dt);
      this.audio.updateContinuous(dt, false, false, 0, false, false, 0);
    } else if (this.mode === 'paused') {
      this.audio.updateContinuous(dt, false, false, 0, false, false, 0);
    } else {
      // Hitstop freeze pauses sim physics briefly while trauma/particles keep ticking
      let simDt = dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        simDt = 0;
      }
      if (simDt > 0) {
        this.stepSimulation(simDt);
      }
      this.updateParticlesAndTracers(dt);
      this.updateGameplayCamera(dt);
    }

    this.justPressed.clear();
    this.mouseLeftJust = false;
    this.lookDx = 0;
    this.lookDy = 0;

    // Keep directional sun shadow frustum centered near camera target for crisp local shadows
    if (this.sunLight.castShadow) {
      const fx = this.peds[0]?.x ?? 0;
      const fz = this.peds[0]?.z ?? 0;
      this.sunLight.position.set(fx + 90, 125, fz + 75);
      this.sunLight.target.position.set(fx, 0, fz);
      this.sunLight.target.updateMatrixWorld();
    }

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD updates (<= 10 Hz) so React never reconciles at 60Hz
    this.hudPushAcc += dt;
    if (this.hudPushAcc >= 0.1) {
      this.hudPushAcc = 0;
      this.pushHudSnapshot();
    }

    this.scheduleNextFrame();
  };

  private updateTitleCamera(dt: number): void {
    this.titleAngle += dt * 0.1;
    const zoneId = this.layout.isContinuousWorld ? this.activeContinuousZoneId : this.layout.zoneMeta.id;
    const hero = this.layout.landmarks[0];

    if (zoneId === 'napoli_centro') {
      // Unobstructed postcard vista across Piazza del Plebiscito framing the
      // Basilica di S. Francesco di Paola Doric colonnade, twin domes, clearcoat Sportiva GT & Vespa
      const sway = Math.sin(this.titleAngle) * 8;
      const cx = 36 + Math.cos(this.titleAngle * 0.6) * 5;
      const cz = 18 + sway;
      const cy = 12.8 + Math.sin(this.titleAngle * 0.5) * 1.6;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(-36, 11.5, -14);
      return;
    }

    if (this.layout.isContinuousWorld && CONTINUOUS_ANCHORS[zoneId]) {
      const anc = CONTINUOUS_ANCHORS[zoneId];
      // Find closest hero landmark to this continuous anchor
      let targetX = anc.x;
      let targetZ = anc.z;
      let bestD = 260;
      for (const lm of this.layout.landmarks) {
        const d = distXZ(anc.x, anc.z, lm.x, lm.z);
        if (d < bestD) {
          bestD = d;
          targetX = lm.x;
          targetZ = lm.z;
        }
      }
      const sway = Math.sin(this.titleAngle) * 16;
      this.camera.position.set(anc.x + sway * 0.5, 18 + Math.sin(this.titleAngle * 0.5) * 2.5, anc.z + 28);
      this.camera.lookAt(targetX, 11, targetZ);
      return;
    }

    if (zoneId === 'caserta_reggia') {
      // Unobstructed grand axial sweep down Viale Carlo III toward the monumental Reggia di Caserta
      const sway = Math.sin(this.titleAngle) * 14;
      this.camera.position.set(-14 + sway, 18 + Math.sin(this.titleAngle * 0.6) * 2.5, 48);
      this.camera.lookAt(6, 12, -48);
      return;
    }

    // Dynamic orbital vista centered on the active city's hero monument or historic piazza
    const targetX = hero ? hero.x + 4 : 0;
    const targetZ = hero ? hero.z : -10;
    const cx = targetX + 18 + Math.sin(this.titleAngle) * 26;
    const cz = targetZ + 38 + Math.cos(this.titleAngle * 0.75) * 14;
    const cy = 19 + Math.sin(this.titleAngle * 0.5) * 3;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(targetX, 9, targetZ);
  }

  private updateAmbientTrafficOnly(dt: number): void {
    const cfg = GRAPHICS_PRESETS[this.graphicsPreset];
    let count = 0;
    for (const c of this.cars) {
      if (c.ai !== 'traffic') continue;
      count++;
      if (count > cfg.maxTraffic) continue;
      this.stepTrafficCar(c, dt);
      this.syncCarVisual(c, dt);
    }
  }

  // ---- CORE SIMULATION ----

  private stepSimulation(dt: number): void {
    this.gameTime += dt;
    this.shotAge += dt;
    this.resprayCd = Math.max(0, this.resprayCd - dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.4);

    // Dialogue queue playback
    if (this.activeDialogue && this.gameTime > this.activeDialogue.until) {
      this.activeDialogue = null;
    }
    if (!this.activeDialogue && this.dialogueQueue.length > 0) {
      const next = this.dialogueQueue.shift()!;
      this.activeDialogue = {
        id: this.dialogueIdCounter++,
        speaker: next.speaker,
        napoletano: next.nap,
        italiano: next.ita,
        until: this.gameTime + 4.4,
      };
    }

    // Handle one-shot utility keys
    if (this.justPressed.has('KeyM')) this.toggleMap();
    if (this.justPressed.has('KeyV')) {
      this.camDistMode = (this.camDistMode + 1) % 3;
      this.audio.play('ui', 0.35, 1.1);
      const camLabel = this.camDistMode === 0 ? 'Ravvicinata' : this.camDistMode === 1 ? 'Panoramica' : 'Cofano / 1ª Persona';
      this.showToast(`Telecamera: ${camLabel}`, 1.8);
    }
    if (this.justPressed.has('KeyL')) {
      this.headlightsOn = !this.headlightsOn;
      this.audio.play('ui', 0.35, this.headlightsOn ? 1.25 : 0.85);
      this.showToast(this.headlightsOn ? 'Fari veicoli: ACCESI' : 'Fari veicoli: AUTO', 1.8);
    }
    if (this.justPressed.has('Tab')) this.toggleRadio();

    // Handle dead / busted countdown & automatic respawn
    if (this.mode === 'dead' || this.mode === 'busted') {
      this.endModeTimer += dt;
      if (this.endModeTimer >= 4.2) {
        this.respawnPlayer(this.mode === 'dead');
      }
      this.audio.updateContinuous(dt, false, false, 0, false, false, 0);
      return;
    }

    if (this.mapOpen) {
      this.audio.updateContinuous(dt, false, false, 0, false, false, 0);
      return;
    }

    this.stepPlayer(dt);
    this.stepCars(dt);
    this.stepPedsAndCops(dt);
    this.stepHeli(dt);
    this.stepPickupsAndShops(dt);
    this.stepMissions(dt);
    this.stepSideJobs(dt);

    // Seamless district / comune arrival banner as you explore across Campania!
    const p = this.peds[0];
    const px = p.carId >= 0 ? this.getCarById(p.carId)?.x ?? p.x : p.x;
    const pz = p.carId >= 0 ? this.getCarById(p.carId)?.z ?? p.z : p.z;
    const dist = this.getZoneDistrict(px, pz);
    if (dist !== this.lastDistrict) {
      const hadPrev = this.lastDistrict.length > 0;
      this.lastDistrict = dist;
      if (hadPrev && this.gameTime > 2.5 && !this.bigBanner) {
        const prov = this.layout.isContinuousWorld
          ? `PROVINCIA DI ${getCampaniaContinuousDistrict(px, pz).province.toUpperCase()}`
          : this.layout.zoneMeta.province.toUpperCase();
        this.showBigBanner(dist.toUpperCase(), prov, 2.4);
      }
    }

    // Periodically keep ambient traffic & pedestrians populated near the player across the 1.5km world
    this.trafficRecycleAcc += dt;
    if (this.layout.isContinuousWorld && this.trafficRecycleAcc >= 1.8) {
      this.trafficRecycleAcc = 0;
      this.recycleEntitiesAround(px, pz, false);
    }

    // Continuous spatial audio update (engine gearbox, tire drift, sea surf, rain, horn, siren)
    const car = p.carId >= 0 ? this.getCarById(p.carId) : undefined;
    let sirenInt = 0;
    if (this.heat > 0) {
      let nearestCopD = 120;
      for (const c of this.cars) {
        if (c.siren) {
          const d = distXZ(c.x, c.z, px, pz);
          if (d < nearestCopD) nearestCopD = d;
        }
      }
      sirenInt = clamp(1 - nearestCopD / 115, 0, 1);
    }
    if (car?.siren) sirenInt = Math.max(sirenInt, 0.7);

    // Horn reacts with nearby pedestrians!
    this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    const hornHeld = Boolean(car) && this.keys.has('KeyH');
    if (hornHeld && this.hornCooldown <= 0) {
      this.hornCooldown = 1.6;
      for (let i = 1; i < this.peds.length; i++) {
        const ped = this.peds[i];
        if (ped.kind === 'civ' && ped.state === 'walk' && distXZ(ped.x, ped.z, px, pz) < 16) {
          this.audio.play('v_watch', 0.45, 0.95 + Math.random() * 0.12);
          break;
        }
      }
    }

    const coastDist = this.layout.isContinuousWorld
      ? Math.max(0, campaniaCoastZ(px) - pz)
      : this.layout.coastMode === 'inland'
        ? 400
        : Math.max(0, 145 - pz);
    const seaProximity = clamp(1 - coastDist / 260, 0, 1);
    const rainIntensity = this.weather === 'pioggia' ? 1 : 0;

    let driftSlip = 0;
    if (car) {
      const sp = Math.hypot(car.vx, car.vz);
      if (sp > 6.5) {
        const lateral = Math.abs(car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw));
        driftSlip = clamp((lateral - 1.6) / 6.5 + (this.keys.has('Space') && sp > 7 ? 0.55 : 0), 0, 1);
      }
    }

    this.audio.updateContinuous(
      dt,
      true,
      Boolean(car),
      car ? Math.abs(car.speed) / CAR_SPECS[car.model].maxSpeed : 0,
      car?.model === 'vespa',
      hornHeld,
      sirenInt,
      {
        seaProximity,
        rainIntensity,
        driftSlip,
        isBus: car?.model === 'bus',
        isSport: car?.model === 'sportiva',
      },
    );
  }

  private recycleEntitiesAround(px: number, pz: number, forceAll: boolean): void {
    const nearLanes = this.layout.lanes.filter((ln) => {
      const mx = (ln.ax + ln.bx) * 0.5;
      const mz = (ln.az + ln.bz) * 0.5;
      const d = distXZ(mx, mz, px, pz);
      return d > 42 && d < 220;
    });
    if (nearLanes.length > 0) {
      let laneCursor = 0;
      for (const c of this.cars) {
        if (c.ai !== 'traffic' || c.driverId === 0) continue;
        const d = distXZ(c.x, c.z, px, pz);
        if (forceAll || d > 275) {
          const ln = nearLanes[laneCursor++ % nearLanes.length];
          const t = 0.25 + ((c.id * 0.31) % 0.55);
          c.x = ln.ax + ln.dx * ln.len * t;
          c.z = ln.az + ln.dz * ln.len * t;
          c.y = Math.max(0, groundHeightAt(c.x, c.z));
          c.yaw = Math.atan2(ln.dx, ln.dz);
          c.laneId = ln.id;
          c.speed = ln.speed * 0.55;
          c.vx = Math.sin(c.yaw) * c.speed;
          c.vz = Math.cos(c.yaw) * c.speed;
        }
      }
    }

    const nearNodes = this.layout.walkNodes.filter((n) => {
      const d = distXZ(n.x, n.z, px, pz);
      return d > 24 && d < 125;
    });
    if (nearNodes.length > 0) {
      let nodeCursor = 0;
      for (let i = 1; i < this.peds.length; i++) {
        const ped = this.peds[i];
        if (ped.kind !== 'civ' || ped.shopId >= 0 || ped.state !== 'walk') continue;
        if (forceAll || distXZ(ped.x, ped.z, px, pz) > 155) {
          const n = nearNodes[nodeCursor++ % nearNodes.length];
          ped.x = n.x + ((ped.id % 3) - 1) * 1.2;
          ped.z = n.z + (((ped.id + 1) % 3) - 1) * 1.2;
          ped.y = Math.max(0, groundHeightAt(ped.x, ped.z));
          ped.nodeId = n.id;
          ped.nextNodeId = n.neighbors.length > 0 ? n.neighbors[0] : n.id;
        }
      }
    }
  }

  private stepPlayer(dt: number): void {
    const p = this.peds[0];
    p.fireCd = Math.max(0, p.fireCd - dt);
    this.punchComboTimer = Math.max(0, this.punchComboTimer - dt);

    if (p.hitFlash > 0) {
      p.hitFlash = Math.max(0, p.hitFlash - dt);
      const em = p.hitFlash > 0 ? 0.55 : 0;
      for (const m of p.visual.flashMaterials) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = em;
      }
    }

    // Enter / exit car on F or Enter (unless standing at Armeria counter)
    if (this.justPressed.has('KeyF') || (!this.shopOpen && this.justPressed.has('Enter'))) {
      if (p.carId >= 0) {
        this.exitVehicle(p);
      } else {
        const near = this.findNearestCar(p.x, p.z, 4.4);
        if (near && near.ai !== 'wreck') {
          this.enterVehicle(p, near);
        }
      }
    }

    // If inside a car, player movement controls the car
    if (p.carId >= 0) {
      const car = this.getCarById(p.carId);
      if (!car) {
        p.carId = -1;
        p.visual.group.visible = true;
        return;
      }
      p.x = car.x;
      p.y = car.y;
      p.z = car.z;
      p.yaw = car.yaw;
      p.aiming = false;
      this.stepPlayerCarControls(car, dt);
      return;
    }

    // ---- ON FOOT ----
    if (this.shopOpen) {
      if (this.justPressed.has('KeyE') || this.justPressed.has('ArrowDown')) {
        this.shopSelected = (this.shopSelected + 1) % SHOP_STOCK.length;
        this.audio.play('ui', 0.35, 1.15);
      }
      if (this.justPressed.has('KeyQ') || this.justPressed.has('ArrowUp')) {
        this.shopSelected = (this.shopSelected - 1 + SHOP_STOCK.length) % SHOP_STOCK.length;
        this.audio.play('ui', 0.35, 0.95);
      }
      if (this.justPressed.has('Enter')) {
        this.buyShopItem(this.shopSelected);
      }
    } else {
      if (this.justPressed.has('KeyE')) this.cycleWeapon(1);
      if (this.justPressed.has('KeyQ')) this.cycleWeapon(-1);
      if (this.justPressed.has('Digit1')) this.selectWeapon(0);
      if (this.justPressed.has('Digit2')) this.selectWeapon(1);
      if (this.justPressed.has('Digit3')) this.selectWeapon(2);
      if (this.justPressed.has('Digit4')) this.selectWeapon(3);
    }

    // Reload
    if (this.justPressed.has('KeyR')) this.startPlayerReload();
    if (p.reloadTimer > 0) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloadTimer = 0;
        const spec = WEAPONS[p.weapon];
        const res = calculateReload(p.clipAmmo, p.ammo[p.weapon], spec.clipSize);
        p.clipAmmo = res.clipAmmo;
        p.ammo[p.weapon] = res.reserveAmmo;
      }
    }

    // Crouch
    if (this.justPressed.has('KeyC') || this.justPressed.has('ControlLeft')) {
      p.crouching = !p.crouching;
    }

    // Camera yaw/pitch from mouse
    this.camYaw -= this.lookDx;
    this.camPitch = clamp(this.camPitch - this.lookDy, -0.85, 0.55);

    // Movement vector relative to camera heading
    let mx = 0;
    let mz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;

    p.aiming = this.mouseRight && p.weapon !== 0 && p.reloadTimer <= 0;
    const wantSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      !p.aiming &&
      !p.crouching &&
      (mx !== 0 || mz !== 0);
    const sprint = wantSprint && this.stamina > 2;
    if (sprint) {
      this.stamina = Math.max(0, this.stamina - dt * 19);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (mx === 0 && mz === 0 ? 22 : 11));
    }
    const maxSpeed = p.crouching ? 2.6 : p.aiming ? 3.2 : sprint ? 7.8 : 4.8;

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    let wishX = fwdX * mz + rightX * mx;
    let wishZ = fwdZ * mz + rightZ * mx;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.01) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const accel = 1 - Math.exp(-14 * dt);
    p.vx += (wishX * maxSpeed - p.vx) * accel;
    p.vz += (wishZ * maxSpeed - p.vz) * accel;

    // Jump with coyote time & input buffer
    const gy = groundHeightAt(p.x, p.z);
    const onGround = p.y <= gy + 0.04 && p.vy <= 0.1;
    if (onGround) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.justPressed.has('Space')) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      p.vy = 6.2;
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      p.crouching = false;
      this.audio.play('step', 0.4, 1.25);
    }

    p.vy -= 18.5 * dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.y += p.vy * dt;

    // Prevent walking into sea water (layout-aware for coastal / island / inland)
    if (this.isPointInWater(p.x, p.z)) {
      p.x -= p.vx * dt * 1.15;
      p.z -= p.vz * dt * 1.15;
      p.vx *= -0.2;
      p.vz *= -0.2;
    }

    // Clamp to outer Campania continuous open-world perimeter
    const bounds = this.getWorldBounds();
    p.x = clamp(p.x, -bounds.halfX, bounds.halfX);
    p.z = clamp(p.z, bounds.minZ, bounds.maxZ);

    // Building & car collision pushout
    const pushed = resolveCircleBoxes(p.x, p.z, 0.45, this.layout.boxes);
    p.x = pushed.x;
    p.z = pushed.z;

    for (const c of this.cars) {
      const spc = CAR_SPECS[c.model];
      const r = Math.max(spc.width, spc.length) * 0.42;
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.001 && d < r + 0.42) {
        const push = r + 0.42 - d;
        p.x += (dx / d) * push;
        p.z += (dz / d) * push;
      }
    }

    const newGy = Math.max(-0.5, groundHeightAt(p.x, p.z));
    if (p.y < newGy) {
      p.y = newGy;
      p.vy = 0;
    }

    // Player facing & gait animation
    const horizSpeed = Math.hypot(p.vx, p.vz);
    if (p.aiming) {
      p.yaw += angleDiff(p.yaw, this.camYaw) * (1 - Math.exp(-16 * dt));
    } else if (horizSpeed > 0.35) {
      const targetYaw = Math.atan2(p.vx, p.vz);
      p.yaw += angleDiff(p.yaw, targetYaw) * (1 - Math.exp(-12 * dt));
    }
    p.state = horizSpeed > 0.35 ? 'walk' : 'idle';
    if (horizSpeed > 0.35 && onGround) {
      const prevPhase = p.gaitPhase;
      p.gaitPhase += horizSpeed * dt * 2.1;
      if (Math.floor(p.gaitPhase / Math.PI) !== Math.floor(prevPhase / Math.PI)) {
        this.audio.play('step', 0.25, sprint ? 1.15 : 0.95);
      }
    }

    // Combat: Fists melee combo OR Gunfire
    if (p.weapon === 0) {
      if (this.mouseLeftJust && p.fireCd <= 0) {
        this.performPlayerPunch();
      }
    } else if (this.mouseLeft && p.fireCd <= 0 && p.reloadTimer <= 0) {
      this.performPlayerShot();
    }

    this.syncPedVisual(p, dt);
  }

  private cycleWeapon(dir: number): void {
    const p = this.peds[0];
    let w = p.weapon;
    for (let k = 0; k < 4; k++) {
      w = (((w + dir) % 4) + 4) % 4 as WeaponId;
      if (p.ownedWeapons[w]) break;
    }
    this.selectWeapon(w);
  }

  private startPlayerReload(): void {
    const p = this.peds[0];
    const spec = WEAPONS[p.weapon];
    if (p.weapon === 0 || p.reloadTimer > 0 || p.clipAmmo >= spec.clipSize || p.ammo[p.weapon] <= 0) return;
    p.reloadTimer = spec.reloadSec;
    this.audio.play('reload', 0.75, 1.0);
  }

  private performPlayerPunch(): void {
    const p = this.peds[0];
    if (this.punchComboTimer > 0) this.punchCombo++;
    else this.punchCombo = 0;
    this.punchComboTimer = 1.1;
    const heavy = this.punchCombo % 3 === 2;
    p.fireCd = heavy ? 0.56 : 0.36;
    p.yaw = this.camYaw;

    // Find closest target in melee arc
    let best: PedEntity | null = null;
    let bestD = 2.4;
    for (let i = 1; i < this.peds.length; i++) {
      const q = this.peds[i];
      if (q.state === 'dead' || q.state === 'in_car') continue;
      const d = distXZ(p.x, p.z, q.x, q.z);
      if (d < bestD) {
        const a = Math.atan2(q.x - p.x, q.z - p.z);
        if (Math.abs(angleDiff(p.yaw, a)) < 1.25) {
          bestD = d;
          best = q;
        }
      }
    }

    if (best) {
      const dmg = heavy ? 28 : 14;
      this.damagePed(best, dmg, p, 0, Math.sin(p.yaw) * (heavy ? 8 : 3.5), Math.cos(p.yaw) * (heavy ? 8 : 3.5));
      this.audio.play('hit', 0.85, heavy ? 0.85 : 1.05);
      this.spawnParticles(best.x, best.y + 1.3, best.z, heavy ? 8 : 4, 0xc92a2a, 4, 0.09, 0.45);
      this.trauma = Math.min(1, this.trauma + (heavy ? 0.25 : 0.08));
      if (heavy) this.hitstopTimer = 0.04;
    } else {
      this.audio.play('punch', 0.5, 1.1);
    }
  }

  private performPlayerShot(): void {
    const p = this.peds[0];
    const spec = WEAPONS[p.weapon];
    if (p.clipAmmo <= 0) {
      if (p.ammo[p.weapon] > 0) {
        this.startPlayerReload();
      } else if (this.mouseLeftJust) {
        this.audio.play('empty', 0.7, 1.0);
        this.showToast('Caricatore vuoto! Compra munizioni da Gennaro (G).', 2.2);
      }
      return;
    }

    p.clipAmmo--;
    p.fireCd = 1 / spec.fireRate;
    this.shotAge = 0;
    p.yaw = this.camYaw;

    const sfxKey = p.weapon === 1 ? 'pistol' : p.weapon === 2 ? 'smg' : 'shotgun';
    this.audio.play(sfxKey, 0.9, 1.0);
    this.trauma = Math.min(1, this.trauma + (p.weapon === 3 ? 0.34 : p.weapon === 2 ? 0.08 : 0.14));

    const fromX = p.x + Math.sin(p.yaw) * 0.55;
    const fromY = p.y + (p.crouching ? 1.05 : 1.42);
    const fromZ = p.z + Math.cos(p.yaw) * 0.55;

    // Base aim direction from camera forward
    const camFwd = this.tmpVec.set(
      Math.sin(this.camYaw) * Math.cos(this.camPitch),
      Math.sin(this.camPitch),
      Math.cos(this.camYaw) * Math.cos(this.camPitch),
    ).normalize();

    this.spawnParticles(fromX, fromY, fromZ, 4, 0xffcc55, 3, 0.11, 0.1, 0);
    this.alarmNearbyPeds(fromX, fromZ, 42);
    if (this.hasCiviliansNear(fromX, fromZ, 38)) {
      this.reportCrime('shots', fromX, fromZ, -1);
    }

    for (let k = 0; k < spec.pellets; k++) {
      const spread = spec.spread * (p.aiming ? 0.7 : 1.6);
      const dx = camFwd.x + (Math.random() - 0.5) * spread * 2;
      const dy = camFwd.y + (Math.random() - 0.5) * spread * 1.5;
      const dz = camFwd.z + (Math.random() - 0.5) * spread * 2;
      const len = Math.hypot(dx, dy, dz) || 1;
      const ndx = dx / len;
      const ndy = dy / len;
      const ndz = dz / len;

      const hit = this.raycastWorldAndEntities(fromX, fromY, fromZ, ndx, ndy, ndz, spec.range, 0, -1);
      const endX = hit ? hit.x : fromX + ndx * spec.range;
      const endY = hit ? hit.y : fromY + ndy * spec.range;
      const endZ = hit ? hit.z : fromZ + ndz * spec.range;
      if (k === 0 || p.weapon === 3) {
        this.spawnTracer(fromX, fromY, fromZ, endX, endY, endZ);
      }

      if (!hit) continue;
      if (hit.kind === 'ped' && hit.ped) {
        const dmg = calculateWeaponDamage(p.weapon, hit.dist, hit.headshot);
        this.damagePed(hit.ped, dmg, p, p.weapon, ndx * 5, ndz * 5);
        this.spawnParticles(hit.x, hit.y, hit.z, hit.headshot ? 10 : 5, 0xc92a2a, 4.5, 0.08, 0.45);
        if (hit.headshot) this.hitstopTimer = 0.04;
      } else if (hit.kind === 'car' && hit.car) {
        this.damageCar(hit.car, spec.damage * 4.5, p);
        this.spawnParticles(hit.x, hit.y, hit.z, 6, 0xffd266, 5.5, 0.08, 0.35);
        if (Math.random() < 0.3) this.audio.play('ricochet', 0.45, 1.0);
      } else {
        this.spawnParticles(hit.x, hit.y, hit.z, 4, 0xd8c8a8, 3.5, 0.07, 0.3);
      }
    }
  }

  private raycastWorldAndEntities(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxDist: number,
    ignorePedId: number,
    ignoreCarId: number,
  ): {
    kind: 'world' | 'car' | 'ped';
    dist: number;
    x: number;
    y: number;
    z: number;
    ped?: PedEntity;
    car?: CarEntity;
    headshot: boolean;
  } | null {
    let bestDist = maxDist;
    let bestKind: 'world' | 'car' | 'ped' | null = null;
    let bestPed: PedEntity | undefined;
    let bestCar: CarEntity | undefined;
    let headshot = false;

    // 1) World building AABBs
    for (const b of this.layout.boxes) {
      const t = rayIntersectsBox(ox, oy, oz, dx, dy, dz, bestDist, b);
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        bestKind = 'world';
      }
    }

    // 2) Cars (bounding box approx)
    for (const c of this.cars) {
      if (c.id === ignoreCarId) continue;
      const sp = CAR_SPECS[c.model];
      const rad = Math.max(sp.width, sp.length) * 0.52;
      const t = rayIntersectsBox(ox, oy, oz, dx, dy, dz, bestDist, {
        minX: c.x - rad,
        minY: c.y,
        minZ: c.z - rad,
        maxX: c.x + rad,
        maxY: c.y + sp.height,
        maxZ: c.z + rad,
        kind: 'prop',
      });
      if (t >= 0 && t < bestDist) {
        bestDist = t;
        bestKind = 'car';
        bestCar = c;
      }
    }

    // 3) Peds (body + head check)
    for (const ped of this.peds) {
      if (ped.id === ignorePedId || ped.state === 'dead' || ped.state === 'in_car') continue;
      const t = rayIntersectsBox(ox, oy, oz, dx, dy, dz, bestDist, {
        minX: ped.x - 0.36,
        minY: ped.y,
        minZ: ped.z - 0.36,
        maxX: ped.x + 0.36,
        maxY: ped.y + 1.75,
        maxZ: ped.z + 0.36,
        kind: 'prop',
      });
      if (t >= 0 && t < bestDist) {
        const hitY = oy + dy * t;
        bestDist = t;
        bestKind = 'ped';
        bestPed = ped;
        headshot = hitY >= ped.y + 1.4;
      }
    }

    if (!bestKind) return null;
    return {
      kind: bestKind,
      dist: bestDist,
      x: ox + dx * bestDist,
      y: oy + dy * bestDist,
      z: oz + dz * bestDist,
      ped: bestPed,
      car: bestCar,
      headshot,
    };
  }

  private damagePed(
    target: PedEntity,
    dmg: number,
    attacker: PedEntity | null,
    _weapon: WeaponId,
    impX: number,
    impZ: number,
  ): void {
    if (target.state === 'dead') return;
    target.hitFlash = 0.08;
    let remaining = dmg;
    if (target.armor > 0) {
      const absorbed = Math.min(target.armor, remaining * 0.65);
      target.armor -= absorbed;
      remaining -= absorbed;
    }
    target.health -= remaining;
    target.vx += impX;
    target.vz += impZ;

    if (target.id === 0) {
      this.trauma = Math.min(1, this.trauma + 0.28);
      if (target.health <= 0) {
        target.health = 0;
        target.state = 'dead';
        this.mode = 'dead';
        this.endModeTimer = 0;
        this.endFee = 500;
        document.exitPointerLock?.();
        this.setBodyState('gameover');
        this.failActiveMission("Si' fernuto all'ospedale. Don Totò nun t'aspetta.");
      }
      return;
    }

    const died = target.health <= 0;
    if (died) {
      target.health = 0;
      target.state = 'dead';
      target.koTimer = 0;
      this.audio.play('scream', 0.65, 1.0);
      // Drop cash or ammo loot
      if (target.kind === 'cop') {
        this.spawnPickup('ammo', target.x, target.z, 0, -1, 60);
      } else if (Math.random() < 0.6) {
        this.spawnPickup('cash', target.x, target.z, 25 + Math.floor(Math.random() * 65), -1, 60);
      }
    } else if (target.kind === 'civ' && target.shopId < 0) {
      target.state = 'flee';
    }

    if (attacker?.id === 0) {
      const crime: CrimeKind =
        target.kind === 'cop'
          ? died
            ? 'cop_murder'
            : 'cop_assault'
          : died
            ? 'murder'
            : 'assault';
      this.reportCrime(crime, target.x, target.z, target.id);
    }
  }

  private damageCar(car: CarEntity, dmg: number, attacker: PedEntity | null): void {
    if (car.ai === 'wreck') return;
    car.health = Math.max(0, car.health - dmg);
    if (attacker?.id === 0 && (car.isPoliceUnit || car.model === 'polizia' || car.model === 'carabinieri')) {
      this.reportCrime('cop_assault', car.x, car.z, -1);
    }
    if (car.health <= 0) {
      this.explodeCar(car, attacker);
    }
  }

  private explodeCar(car: CarEntity, attacker: PedEntity | null): void {
    car.ai = 'wreck';
    car.health = 0;
    car.siren = false;
    car.speed = 0;
    car.vx = 0;
    car.vz = 0;
    for (const m of car.visual.paintMaterials) {
      m.color.setHex(0x262628);
      m.roughness = 0.95;
    }

    this.audio.play('explosion', 1.0, 0.95);
    this.hitstopTimer = 0.06;
    this.trauma = Math.min(1, this.trauma + 0.85);
    this.spawnParticles(car.x, car.y + 1.0, car.z, 28, 0xff7b22, 13, 0.42, 0.95, 11);
    this.spawnParticles(car.x, car.y + 1.4, car.z, 18, 0x2a2c30, 8, 0.65, 1.4, -1.5);
    this.alarmNearbyPeds(car.x, car.z, 85);

    // Blast damage to nearby peds & chain damage to nearby cars
    for (const ped of this.peds) {
      if (ped.state === 'dead') continue;
      const d = distXZ(ped.x, ped.z, car.x, car.z);
      if (d < 11) {
        const k = 1 - d / 11;
        this.damagePed(ped, 160 * k, attacker, 0, ((ped.x - car.x) / (d || 1)) * 12, ((ped.z - car.z) / (d || 1)) * 12);
      }
    }
    for (const other of this.cars) {
      if (other.id === car.id || other.ai === 'wreck') continue;
      const d = distXZ(other.x, other.z, car.x, car.z);
      if (d < 10) {
        other.health = Math.max(0, other.health - 550 * (1 - d / 10));
      }
    }
    if (attacker?.id === 0) {
      this.reportCrime('destroy_car', car.x, car.z, -1);
    }
  }

  // ---- VEHICLES ----

  private findNearestCar(x: number, z: number, maxR: number): CarEntity | null {
    let best: CarEntity | null = null;
    let bestD = maxR;
    for (const c of this.cars) {
      if (!c.visual.group.visible) continue;
      const d = distXZ(c.x, c.z, x, z);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  private getCarById(id: number): CarEntity | undefined {
    return this.cars.find((c) => c.id === id);
  }

  private enterVehicle(ped: PedEntity, car: CarEntity): void {
    const wasTrafficOrCop = car.ai === 'traffic' || car.ai === 'cop';
    if (car.driverId > 0) {
      const oldDriver = this.peds.find((q) => q.id === car.driverId);
      if (oldDriver) {
        oldDriver.carId = -1;
        oldDriver.state = 'flee';
        oldDriver.x = car.x - Math.cos(car.yaw) * 2.1;
        oldDriver.z = car.z + Math.sin(car.yaw) * 2.1;
        oldDriver.visual.group.visible = true;
      }
    }
    car.driverId = ped.id;
    car.ai = 'none';
    ped.carId = car.id;
    ped.state = 'in_car';
    ped.visual.group.visible = false;
    this.audio.play('door', 0.75, 1.0);
    if (ped.id === 0) {
      if (wasTrafficOrCop) {
        this.reportCrime('carjack', car.x, car.z, -1);
        this.enqueueDialogue('Passante', "Uè! Che faje, m'arrubbe 'a machina?!", "Ehi! Che fai, mi rubi l'auto?!");
      }
      if (car.model === 'taxi') {
        this.showToast('Taxi Napoli: aspetta un cliente che ti chiama sul marciapiede!');
      } else if (car.model === 'vespa') {
        this.showToast('Vespa 150: agile nei vicoli dei Quartieri Spagnoli!');
      }
    }
  }

  private exitVehicle(ped: PedEntity): void {
    const car = this.getCarById(ped.carId);
    ped.carId = -1;
    ped.state = 'idle';
    ped.visual.group.visible = true;
    if (car) {
      car.driverId = -1;
      car.ai = car.health <= 0 ? 'wreck' : 'parked';
      const sideX = -Math.cos(car.yaw) * (CAR_SPECS[car.model].width * 0.5 + 1.05);
      const sideZ = Math.sin(car.yaw) * (CAR_SPECS[car.model].width * 0.5 + 1.05);
      ped.x = car.x + sideX;
      ped.z = car.z + sideZ;
      ped.y = Math.max(0, groundHeightAt(ped.x, ped.z));
      ped.vx = car.vx * 0.25;
      ped.vz = car.vz * 0.25;
    }
    this.audio.play('door', 0.7, 0.92);
  }

  private stepPlayerCarControls(car: CarEntity, dt: number): void {
    const spec = CAR_SPECS[car.model];
    const gas = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerIn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const handbrake = this.keys.has('Space');

    car.steer += (steerIn - car.steer) * (1 - Math.exp(-10 * dt));

    const fwdX = Math.sin(car.yaw);
    const fwdZ = Math.cos(car.yaw);
    let forwardSpeed = car.vx * fwdX + car.vz * fwdZ;

    // Acceleration / Braking / Reverse
    if (gas > 0) {
      forwardSpeed += spec.accel * dt * (1 - clamp(forwardSpeed / spec.maxSpeed, 0, 0.92));
    } else if (gas < 0) {
      if (forwardSpeed > 1) {
        forwardSpeed = Math.max(0, forwardSpeed - spec.accel * 1.9 * dt);
      } else {
        forwardSpeed = Math.max(-spec.maxSpeed * 0.35, forwardSpeed - spec.accel * 0.8 * dt);
      }
    } else {
      forwardSpeed *= Math.exp(-1.5 * dt);
    }

    if (handbrake) {
      forwardSpeed *= Math.exp(-4.2 * dt);
    }

    // Speed-proportional turning with realistic inertial drift
    const speedFactor = clamp(Math.abs(forwardSpeed) / 6.5, 0, 1);
    const turnDir = forwardSpeed >= -0.2 ? 1 : -1;
    const turnRate = (spec.isMoto ? 2.55 : 2.05) * (handbrake ? 1.38 : 1.0) * speedFactor;
    car.yaw += car.steer * turnRate * turnDir * dt;

    // Blend velocity vector toward new heading (lateral grip vs drift)
    const newFwdX = Math.sin(car.yaw);
    const newFwdZ = Math.cos(car.yaw);
    const grip = handbrake ? 2.1 : 6.5 * spec.grip;
    const targetVx = newFwdX * forwardSpeed;
    const targetVz = newFwdZ * forwardSpeed;
    const blend = 1 - Math.exp(-grip * dt);
    car.vx += (targetVx - car.vx) * blend;
    car.vz += (targetVz - car.vz) * blend;
    car.speed = forwardSpeed;

    // Realistic suspension pitch & body roll tilt!
    const targetPitch = -gas * 0.045;
    const targetRoll = spec.isMoto
      ? -car.steer * speedFactor * 0.38 // Vespa leans into corners!
      : car.steer * speedFactor * 0.065;
    car.pitchTilt += (targetPitch - car.pitchTilt) * (1 - Math.exp(-9 * dt));
    car.rollTilt += (targetRoll - car.rollTilt) * (1 - Math.exp(-9 * dt));

    // Tire smoke particles on handbrake drift or hard high-speed cornering
    if ((handbrake || Math.abs(car.steer) > 0.72) && Math.abs(forwardSpeed) > 8.5 && Math.random() < dt * 26) {
      const rearX = car.x - newFwdX * (spec.length * 0.36);
      const rearZ = car.z - newFwdZ * (spec.length * 0.36);
      this.spawnParticles(rearX, car.y + 0.16, rearZ, 2, 0xd8dce2, 1.4, 0.24, 0.45, -0.7);
    }
  }

  private stepCars(dt: number): void {
    const cfg = GRAPHICS_PRESETS[this.graphicsPreset];
    let activeTraffic = 0;

    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      if (c.ai === 'traffic') {
        activeTraffic++;
        c.visual.group.visible = activeTraffic <= cfg.maxTraffic;
        if (c.visual.group.visible) {
          this.stepTrafficCar(c, dt);
        }
      } else if (c.ai === 'cop') {
        this.stepCopCar(c, dt);
      } else if (c.ai === 'flee') {
        this.stepFleeCar(c, dt);
      } else if (c.ai === 'parked') {
        c.vx *= Math.exp(-5 * dt);
        c.vz *= Math.exp(-5 * dt);
        c.speed = Math.hypot(c.vx, c.vz);
      }

      if (c.ai !== 'wreck' && c.visual.group.visible) {
        // Integrate position
        const nextX = c.x + c.vx * dt;
        const nextZ = c.z + c.vz * dt;
        const sp = CAR_SPECS[c.model];
        const colR = sp.width * 0.52;

        // Sea check (layout-aware)
        if (this.isPointInWater(nextX, nextZ)) {
          c.vx *= -0.3;
          c.vz *= -0.3;
          c.speed *= -0.3;
        } else {
          const pushed = resolveCircleBoxes(nextX, nextZ, colR, this.layout.boxes);
          if (pushed.hit) {
            const impact = Math.hypot(c.vx, c.vz);
            if (impact > 6) {
              this.damageCar(c, impact * 8, c.driverId === 0 ? this.peds[0] : null);
              if (c.driverId === 0) {
                this.audio.play(impact > 15 ? 'crash_big' : 'crash_small', 0.85, 1.0);
                this.trauma = Math.min(1, this.trauma + clamp(impact / 28, 0.12, 0.55));
                this.spawnParticles(c.x, c.y + 0.7, c.z, 8, 0xffd266, 5, 0.08, 0.35);
              }
            }
            c.vx *= 0.25;
            c.vz *= 0.25;
            c.speed *= 0.25;
          }
          const bounds = this.getWorldBounds();
          c.x = clamp(pushed.x, -bounds.halfX, bounds.halfX);
          c.z = clamp(pushed.z, bounds.minZ, bounds.maxZ);
          c.y = Math.max(0, groundHeightAt(c.x, c.z));
        }

        // Car-to-car collisions
        for (let j = i - 1; j >= 0; j--) {
          const o = this.cars[j];
          if (!o.visual.group.visible) continue;
          const minD = (CAR_SPECS[c.model].width + CAR_SPECS[o.model].width) * 0.62;
          const dx = c.x - o.x;
          const dz = c.z - o.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001 && d < minD) {
            const nx = dx / d;
            const nz = dz / d;
            const overlap = (minD - d) * 0.52;
            c.x += nx * overlap;
            c.z += nz * overlap;
            o.x -= nx * overlap;
            o.z -= nz * overlap;
            const relV = Math.hypot(c.vx - o.vx, c.vz - o.vz);
            if (relV > 5.5) {
              const dmg = relV * 7;
              this.damageCar(c, dmg, o.driverId === 0 ? this.peds[0] : null);
              this.damageCar(o, dmg, c.driverId === 0 ? this.peds[0] : null);
              if (c.driverId === 0 || o.driverId === 0) {
                this.audio.play(relV > 14 ? 'crash_big' : 'crash_small', 0.85, 1.0);
                this.trauma = Math.min(1, this.trauma + clamp(relV / 30, 0.1, 0.45));
                this.spawnParticles((c.x + o.x) * 0.5, c.y + 0.7, (c.z + o.z) * 0.5, 8, 0xffd266, 5, 0.08, 0.35);
              }
            }
            const avgVx = (c.vx + o.vx) * 0.45;
            const avgVz = (c.vz + o.vz) * 0.45;
            c.vx = avgVx + nx * 1.5;
            c.vz = avgVz + nz * 1.5;
            o.vx = avgVx - nx * 1.5;
            o.vz = avgVz - nz * 1.5;
          }
        }

        // Running over pedestrians at speed
        const speedMag = Math.hypot(c.vx, c.vz);
        if (speedMag > 4.5) {
          for (const ped of this.peds) {
            if (ped.state === 'dead' || ped.state === 'in_car' || ped.id === c.driverId) continue;
            const d = distXZ(c.x, c.z, ped.x, ped.z);
            if (d < sp.width * 0.6 + 0.35) {
              this.damagePed(
                ped,
                speedMag * 6.5,
                c.driverId === 0 ? this.peds[0] : null,
                0,
                c.vx * 0.9,
                c.vz * 0.9,
              );
              if (c.driverId === 0 && ped.id !== 0) {
                this.reportCrime('hit_ped', ped.x, ped.z, ped.id);
              }
            }
          }
        }

        // Damage smoke & engine fire countdown
        if (c.health < 400 && c.health > 0) {
          c.smokeTimer -= dt;
          if (c.smokeTimer <= 0) {
            c.smokeTimer = c.health < 160 ? 0.08 : 0.18;
            const hoodX = c.x + Math.sin(c.yaw) * (sp.length * 0.36);
            const hoodZ = c.z + Math.cos(c.yaw) * (sp.length * 0.36);
            this.spawnParticles(hoodX, c.y + 0.9, hoodZ, 1, c.health < 160 ? 0xff6a1a : 0x55585e, 1.5, 0.36, 0.8, -1.8);
          }
          if (c.health < 160) {
            c.fireTimer += dt;
            if (c.fireTimer > 3.6) {
              this.explodeCar(c, c.driverId === 0 ? this.peds[0] : null);
            }
          }
        }
      }

      this.syncCarVisual(c, dt);
    }
  }

  private stepTrafficCar(c: CarEntity, dt: number): void {
    if (c.laneId < 0 || c.laneId >= this.layout.lanes.length) {
      c.laneId = Math.floor(Math.random() * this.layout.lanes.length);
    }
    const lane = this.layout.lanes[c.laneId];
    const distToEnd = distXZ(c.x, c.z, lane.bx, lane.bz);
    if (distToEnd < 4.5) {
      if (lane.next.length > 0) {
        c.laneId = lane.next[Math.floor(Math.random() * lane.next.length)];
      } else {
        c.laneId = (c.laneId + 1) % this.layout.lanes.length;
      }
      return;
    }

    // Slow down if another car or player is right in front
    let targetSpeed = lane.speed * 0.72;
    const fwdX = Math.sin(c.yaw);
    const fwdZ = Math.cos(c.yaw);
    for (const o of this.cars) {
      if (o.id === c.id || !o.visual.group.visible) continue;
      const dx = o.x - c.x;
      const dz = o.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < 10 && dx * fwdX + dz * fwdZ > d * 0.75) {
        targetSpeed = 0;
        break;
      }
    }

    const wantYaw = Math.atan2(lane.bx - c.x, lane.bz - c.z);
    c.yaw += angleDiff(c.yaw, wantYaw) * (1 - Math.exp(-5.5 * dt));
    c.speed += (targetSpeed - c.speed) * (1 - Math.exp(-3.5 * dt));
    c.vx = Math.sin(c.yaw) * c.speed;
    c.vz = Math.cos(c.yaw) * c.speed;
  }

  private stepCopCar(c: CarEntity, dt: number): void {
    const p = this.peds[0];
    const px = p.carId >= 0 ? this.getCarById(p.carId)?.x ?? p.x : p.x;
    const pz = p.carId >= 0 ? this.getCarById(p.carId)?.z ?? p.z : p.z;
    const goalX = this.seenTimer < 6 ? px : this.lastSeenX;
    const goalZ = this.seenTimer < 6 ? pz : this.lastSeenZ;
    const d = distXZ(c.x, c.z, goalX, goalZ);

    // Bail out on foot when close to player!
    if (d < 16 && this.heat > 0) {
      c.ai = 'parked';
      c.speed = 0;
      c.vx = 0;
      c.vz = 0;
      const numCops = this.heat >= 2 ? 2 : 1;
      for (let k = 0; k < numCops; k++) {
        if (this.countActiveCops() >= 10) break;
        const side = k === 0 ? -1 : 1;
        const sx = c.x + Math.cos(c.yaw) * side * 2.1;
        const sz = c.z - Math.sin(c.yaw) * side * 2.1;
        this.spawnPed('cop', sx, sz, Math.atan2(px - sx, pz - sz), this.heat >= 4, -1, c.id);
      }
      return;
    }

    const wantYaw = Math.atan2(goalX - c.x, goalZ - c.z);
    c.yaw += angleDiff(c.yaw, wantYaw) * (1 - Math.exp(-4.5 * dt));
    const maxSpd = Math.min(34, 17 + this.heat * 3.2);
    c.speed += (maxSpd - c.speed) * (1 - Math.exp(-2.8 * dt));
    c.vx = Math.sin(c.yaw) * c.speed;
    c.vz = Math.cos(c.yaw) * c.speed;
  }

  private stepFleeCar(c: CarEntity, dt: number): void {
    // Ray/Ciro fleeing car in Mission 5 — races north toward Caserta along open streets!
    const p = this.peds[0];
    const d = distXZ(c.x, c.z, p.x, p.z);
    const goalX = Math.sin(this.gameTime * 0.25) * 90;
    const goalZ = -152 + Math.cos(this.gameTime * 0.18) * 60;
    const wantYaw = Math.atan2(goalX - c.x, goalZ - c.z);
    c.yaw += angleDiff(c.yaw, wantYaw) * (1 - Math.exp(-3.8 * dt));
    const targetSpd = d < 35 ? 21 : 15;
    c.speed += (targetSpd - c.speed) * (1 - Math.exp(-2.5 * dt));
    c.vx = Math.sin(c.yaw) * c.speed;
    c.vz = Math.cos(c.yaw) * c.speed;
  }

  private syncCarVisual(c: CarEntity, dt: number): void {
    const v = c.visual;
    v.group.position.set(c.x, c.y, c.z);
    v.group.rotation.y = c.yaw;
    v.bodyGroup.rotation.x = c.pitchTilt;
    v.bodyGroup.rotation.z = c.rollTilt;

    // Spin wheels proportionally to forward distance & turn front wheel steering pivots
    c.wheelSpin += c.speed * dt * 2.8;
    for (const w of v.wheels) {
      w.rotation.x = c.wheelSpin;
    }
    if (v.frontWheelPivots) {
      const steerAngle = clamp(c.steer * 0.42, -0.45, 0.45);
      for (const piv of v.frontWheelPivots) {
        piv.rotation.y = steerAngle;
      }
    }

    // Headlight ground cones & lens emissive glow (active at night/tramonto or when toggled with [L])
    const wantBeams =
      c.ai !== 'wreck' &&
      (this.headlightsOn || this.timeOfDay === 'notte' || this.timeOfDay === 'tramonto') &&
      (c.driverId === 0 || c.ai === 'traffic' || c.ai === 'cop');
    if (v.headlightBeams) {
      v.headlightBeams.visible = wantBeams;
    }
    if (v.headlights) {
      v.headlights.emissiveIntensity = wantBeams ? 2.2 : 0.7;
    }

    // Dynamic brake light intensity when player brakes or traffic stops
    if (v.taillights) {
      const isBraking =
        (c.driverId === 0 && (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('Space'))) ||
        (c.ai === 'traffic' && Math.abs(c.speed) < 0.8);
      v.taillights.emissiveIntensity = isBraking ? 2.4 : wantBeams ? 1.15 : 0.45;
    }

    // Flashing Italian police LED lightbars!
    if (v.sirenBlue && v.sirenRed) {
      const bm = v.sirenBlue.material as THREE.MeshStandardMaterial;
      const rm = v.sirenRed.material as THREE.MeshStandardMaterial;
      if (c.siren && c.ai !== 'wreck') {
        const phase = Math.floor(this.gameTime * 8) % 2 === 0;
        bm.emissiveIntensity = phase ? 2.6 : 0.25;
        rm.emissiveIntensity = phase ? 0.25 : 2.6;
      } else {
        bm.emissiveIntensity = 0.2;
        rm.emissiveIntensity = 0.2;
      }
    }
  }

  // ---- PEDESTRIANS, WITNESSES & POLICE AI (3+ DISTINCT ARCHETYPES) ----

  private reportCrime(kind: CrimeKind, x: number, z: number, victimId: number): void {
    const pts = CRIME_POINTS[kind];
    if (pts <= 0) return;
    const instant = kind === 'robbery' || kind === 'cop_assault' || kind === 'cop_murder';

    let copNearby = false;
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.kind === 'cop' && ped.state !== 'dead' && distXZ(ped.x, ped.z, x, z) < 48) {
        copNearby = true;
        break;
      }
    }

    if (instant || copNearby || this.heat > 0) {
      this.addHeat(pts, x, z);
      return;
    }

    // Find a nearby civilian witness to call 112
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.kind !== 'civ' || ped.id === victimId || ped.state === 'dead' || ped.state === 'calling') continue;
      if (distXZ(ped.x, ped.z, x, z) < 34) {
        ped.state = 'calling';
        ped.callTimer = 5.5;
        ped.callPts = pts;
        this.showToast('Un testimone sta chiamando il 112! Puntalo o scappa.', 3.2);
        return;
      }
    }
  }

  private addHeat(pts: number, x: number, z: number): void {
    const before = this.heat;
    this.crimeScore += pts;
    const lv = scoreToHeat(this.crimeScore);
    if (lv > this.heat) {
      this.heat = lv;
      if (before === 0) {
        this.copSpawnCd = 1.0;
        this.enqueueDialogue(
          'Centrale 112',
          "A tutte le volanti, sospetto segnalato in zona. Intervenire!",
        );
      } else if (lv === 4) {
        this.enqueueDialogue('Centrale 112', 'Livello 4: inviare Squadra Speciale e Gazzelle!');
      } else if (lv === 5) {
        this.enqueueDialogue('Centrale 112', "Livello 5: alzate l'elicottero sul Golfo!");
      }
    }
    this.lastSeenX = x;
    this.lastSeenZ = z;
    this.seenTimer = 0;
    this.heatSearch = 0;
  }

  private clearHeat(announce: boolean): void {
    this.heat = 0;
    this.crimeScore = 0;
    this.heatSearch = 0;
    this.arrestTimer = 0;
    this.heliActive = false;
    this.heliVisual.group.visible = false;
    // Stand down active police units
    for (let i = this.peds.length - 1; i >= 1; i--) {
      if (this.peds[i].kind === 'cop') {
        this.removePed(this.peds[i]);
      }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      if (this.cars[i].isPoliceUnit && this.cars[i].driverId !== 0) {
        this.removeCar(this.cars[i]);
      }
    }
    if (announce) {
      this.showToast('Hai seminato la polizia!', 3.2);
      this.enqueueDialogue('Tu', "Stavota m'è juta bbona...", 'Stavolta mi è andata bene...');
    }
  }

  private countActiveCops(): number {
    let n = 0;
    for (let i = 1; i < this.peds.length; i++) {
      if (this.peds[i].kind === 'cop' && this.peds[i].state !== 'dead') n++;
    }
    return n;
  }

  private alarmNearbyPeds(x: number, z: number, radius: number): void {
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.kind !== 'civ' || ped.shopId >= 0 || ped.state === 'dead' || ped.state === 'calling') continue;
      if (distXZ(ped.x, ped.z, x, z) < radius) {
        ped.state = 'flee';
      }
    }
  }

  private hasCiviliansNear(x: number, z: number, radius: number): boolean {
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.state !== 'dead' && distXZ(ped.x, ped.z, x, z) < radius) return true;
    }
    return false;
  }

  private stepPedsAndCops(dt: number): void {
    const p = this.peds[0];
    const px = p.carId >= 0 ? this.getCarById(p.carId)?.x ?? p.x : p.x;
    const pz = p.carId >= 0 ? this.getCarById(p.carId)?.z ?? p.z : p.z;
    const pSpd = p.carId >= 0 ? Math.abs(this.getCarById(p.carId)?.speed ?? 0) : Math.hypot(p.vx, p.vz);

    // Police spawning & search cooldown
    if (this.heat > 0) {
      this.copSpawnCd -= dt;
      let anySees = false;
      for (let i = 1; i < this.peds.length; i++) {
        const c = this.peds[i];
        if (c.kind === 'cop' && c.state !== 'dead' && distXZ(c.x, c.z, px, pz) < 62) {
          anySees = true;
          break;
        }
      }
      for (const car of this.cars) {
        if (car.isPoliceUnit && car.ai === 'cop' && distXZ(car.x, car.z, px, pz) < 68) {
          anySees = true;
          break;
        }
      }
      if (this.heliActive && distXZ(this.heliPos.x, this.heliPos.z, px, pz) < 88) {
        anySees = true;
      }

      if (anySees) {
        this.seenTimer = 0;
        this.lastSeenX = px;
        this.lastSeenZ = pz;
        this.heatSearch = 0;
      } else {
        this.seenTimer += dt;
        if (this.seenTimer > 5.0 && this.heatSearch <= 0) {
          this.heatSearch = 12 + this.heat * 4;
          this.showToast('Fuori visuale! Resta nascosto per azzerare i livelli.', 3.2);
        }
      }

      if (this.heatSearch > 0) {
        this.heatSearch -= dt;
        if (this.heatSearch <= 0) {
          this.clearHeat(true);
        }
      }

      // Spawn Polizia / Carabinieri pursuit units up to heat budget
      const wantCars = Math.min(4, this.heat);
      const curCopCars = this.cars.filter((c) => c.isPoliceUnit && c.ai === 'cop').length;
      if (this.copSpawnCd <= 0 && curCopCars < wantCars && this.countActiveCops() < 10) {
        this.spawnPoliceUnit(px, pz);
        this.copSpawnCd = Math.max(2.5, 5.5 - this.heat * 0.6);
      }
    }

    let copNearArrest = false;

    for (let i = this.peds.length - 1; i >= 1; i--) {
      const ped = this.peds[i];
      ped.fireCd = Math.max(0, ped.fireCd - dt);
      ped.shootCd = Math.max(0, ped.shootCd - dt);

      if (ped.hitFlash > 0) {
        ped.hitFlash = Math.max(0, ped.hitFlash - dt);
        for (const m of ped.visual.flashMaterials) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = ped.hitFlash > 0 ? 0.65 : 0;
        }
      }

      if (ped.state === 'dead') {
        ped.koTimer += dt;
        this.syncPedVisual(ped, dt);
        if (ped.koTimer > 28 && distXZ(ped.x, ped.z, px, pz) > 40) {
          this.removePed(ped);
        }
        continue;
      }

      if (ped.state === 'in_car') continue;

      if (ped.kind === 'civ') {
        if (ped.state === 'calling') {
          ped.vx = 0;
          ped.vz = 0;
          // Aiming a gun at witness scares them off the phone!
          if (p.aiming && distXZ(ped.x, ped.z, px, pz) < 16) {
            ped.state = 'flee';
            this.showToast('Il testimone ha mollato il telefono!');
          } else {
            ped.callTimer -= dt;
            if (ped.callTimer <= 0) {
              this.addHeat(ped.callPts, ped.x, ped.z);
              this.showToast('Un testimone ha chiamato la Polizia!', 3.0);
              ped.state = 'walk';
            }
          }
        } else if (ped.state === 'flee') {
          const dx = ped.x - px;
          const dz = ped.z - pz;
          const d = Math.hypot(dx, dz) || 1;
          ped.vx = (dx / d) * 5.2;
          ped.vz = (dz / d) * 5.2;
          ped.yaw = Math.atan2(ped.vx, ped.vz);
          if (d > 65) ped.state = 'walk';
        } else if (ped.state === 'walk' && ped.shopId < 0) {
          const targetNode = this.layout.walkNodes[ped.nextNodeId];
          if (targetNode) {
            const dx = targetNode.x - ped.x;
            const dz = targetNode.z - ped.z;
            const d = Math.hypot(dx, dz);
            if (d < 2.2) {
              ped.nodeId = targetNode.id;
              if (targetNode.neighbors.length > 0) {
                ped.nextNodeId = targetNode.neighbors[Math.floor(Math.random() * targetNode.neighbors.length)];
              }
            } else {
              ped.vx = (dx / d) * 1.65;
              ped.vz = (dz / d) * 1.65;
              ped.yaw = Math.atan2(ped.vx, ped.vz);
            }
          }
        } else {
          ped.vx *= 0.85;
          ped.vz *= 0.85;
          if (ped.state === 'hands_up') {
            ped.yaw = Math.atan2(px - ped.x, pz - ped.z);
          }
        }
      } else if (ped.kind === 'cop') {
        // Distinct Police Archetypes:
        // 1) Patrol Officer (closes in to arrest at 1-star, fires pistol at 2+ stars)
        // 2) SWAT Tactical (armored, strafes & flanks while firing SMG bursts at 4+ stars)
        const d = distXZ(ped.x, ped.z, px, pz);
        if (d < 3.0 && this.heat > 0) copNearArrest = true;

        const wantAim = this.heat >= 2 || this.shotAge < 3.0 || p.aiming;
        const toX = px - ped.x;
        const toZ = pz - ped.z;
        ped.yaw = Math.atan2(toX, toZ);

        if (ped.swat && d < 28 && d > 8) {
          // SWAT tactical strafing flanker
          ped.strafeTimer -= dt;
          if (ped.strafeTimer <= 0) {
            ped.strafeTimer = 1.6 + Math.random();
            ped.strafeDir *= -1;
          }
          const sideX = -toZ / (d || 1);
          const sideZ = toX / (d || 1);
          ped.vx = sideX * ped.strafeDir * 3.1 + (toX / (d || 1)) * 1.4;
          ped.vz = sideZ * ped.strafeDir * 3.1 + (toZ / (d || 1)) * 1.4;
        } else if (d > (wantAim ? 12 : 2.1)) {
          const spd = ped.swat ? 5.1 : 4.7;
          ped.vx = (toX / (d || 1)) * spd;
          ped.vz = (toZ / (d || 1)) * spd;
        } else {
          ped.vx *= 0.8;
          ped.vz *= 0.8;
        }

        ped.aiming = wantAim && d < 36;
        if (ped.aiming && ped.shootCd <= 0 && d < 36) {
          this.copShootPlayer(ped);
          if (ped.swat && ped.burstCount < 3) {
            ped.burstCount++;
            ped.shootCd = 0.12;
          } else {
            ped.burstCount = 0;
            ped.shootCd = ped.swat ? 0.95 : 1.15;
          }
        }
      }

      // Move & collide
      ped.x += ped.vx * dt;
      ped.z += ped.vz * dt;
      const pushed = resolveCircleBoxes(ped.x, ped.z, 0.4, this.layout.boxes);
      ped.x = pushed.x;
      ped.z = pushed.z;
      ped.y = Math.max(0, groundHeightAt(ped.x, ped.z));

      const spd = Math.hypot(ped.vx, ped.vz);
      if (spd > 0.25) ped.gaitPhase += spd * dt * 2.2;
      this.syncPedVisual(ped, dt);
    }

    // Arrest check when cop is right next to slow/compliant player
    if (copNearArrest && pSpd < 2.2 && this.shotAge > 2.0 && !p.aiming) {
      this.arrestTimer += dt;
      if (this.arrestTimer > 1.8) {
        this.mode = 'busted';
        this.endModeTimer = 0;
        this.endFee = 250;
        document.exitPointerLock?.();
        this.setBodyState('gameover');
        this.failActiveMission('Fermato dalla Polizia. Don Totò non risponde al telefono.');
      }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt * 1.5);
    }
  }

  private spawnPoliceUnit(px: number, pz: number): void {
    // Pick a road lane 55..110m from player
    for (let tries = 0; tries < 24; tries++) {
      const lane = this.layout.lanes[Math.floor(Math.random() * this.layout.lanes.length)];
      const sx = (lane.ax + lane.bx) * 0.5;
      const sz = (lane.az + lane.bz) * 0.5;
      const d = distXZ(sx, sz, px, pz);
      if (d < 48 || d > 125 || this.isPointInWater(sx, sz)) continue;
      const model: CarModelId = this.heat >= 3 && Math.random() < 0.5 ? 'carabinieri' : 'polizia';
      const car = this.spawnCar(model, sx, sz, Math.atan2(px - sx, pz - sz), 'cop');
      car.siren = true;
      car.isPoliceUnit = true;
      return;
    }
  }

  private copShootPlayer(cop: PedEntity): void {
    const p = this.peds[0];
    const fromX = cop.x + Math.sin(cop.yaw) * 0.45;
    const fromY = cop.y + 1.4;
    const fromZ = cop.z + Math.cos(cop.yaw) * 0.45;
    const tx = p.x + (Math.random() - 0.5) * 1.4;
    const ty = p.y + 1.2 + (Math.random() - 0.5) * 0.5;
    const tz = p.z + (Math.random() - 0.5) * 1.4;
    const dx = tx - fromX;
    const dy = ty - fromY;
    const dz = tz - fromZ;
    const len = Math.hypot(dx, dy, dz) || 1;
    this.audio.play(cop.swat ? 'smg' : 'pistol', 0.55, 1.0);
    this.spawnTracer(fromX, fromY, fromZ, tx, ty, tz);
    const hit = this.raycastWorldAndEntities(fromX, fromY, fromZ, dx / len, dy / len, dz / len, 45, cop.id, -1);
    if (hit && hit.kind === 'ped' && hit.ped?.id === 0) {
      this.damagePed(p, cop.swat ? 7.5 : 6.0, cop, cop.weapon, 0, 0);
    } else if (hit && hit.kind === 'car' && hit.car && hit.car.driverId === 0) {
      this.damageCar(hit.car, 22, cop);
    }
  }

  private stepHeli(dt: number): void {
    const p = this.peds[0];
    if (!this.heliActive) {
      if (this.heat >= 5) {
        this.heliActive = true;
        this.heliVisual.group.visible = true;
        this.heliPos.set(p.x + 120, 42, p.z + 120);
      }
      return;
    }

    if (this.heat < 4) {
      this.heliPos.x += 24 * dt;
      this.heliPos.y += 6 * dt;
      if (distXZ(this.heliPos.x, this.heliPos.z, p.x, p.z) > 260) {
        this.heliActive = false;
        this.heliVisual.group.visible = false;
      }
    } else {
      this.heliOrbit += dt * 0.45;
      const gx = p.x + Math.cos(this.heliOrbit) * 28;
      const gz = p.z + Math.sin(this.heliOrbit) * 28;
      this.heliVel.x += ((gx - this.heliPos.x) * 0.65 - this.heliVel.x) * (1 - Math.exp(-2 * dt));
      this.heliVel.z += ((gz - this.heliPos.z) * 0.65 - this.heliVel.z) * (1 - Math.exp(-2 * dt));
      this.heliPos.x += this.heliVel.x * dt;
      this.heliPos.z += this.heliVel.z * dt;
      this.heliPos.y = 34 + Math.sin(this.gameTime * 0.7) * 2.5;
      this.heliYaw = Math.atan2(p.x - this.heliPos.x, p.z - this.heliPos.z);
    }

    this.heliVisual.group.position.copy(this.heliPos);
    this.heliVisual.group.rotation.y = this.heliYaw;
    this.heliVisual.mainRotor.rotation.y += dt * 22;
    this.heliVisual.tailRotor.rotation.x += dt * 28;
  }

  private syncPedVisual(ped: PedEntity, dt: number): void {
    const v = ped.visual;
    v.group.position.set(ped.x, ped.y, ped.z);
    v.group.rotation.y = ped.yaw;

    if (ped.state === 'dead') {
      // Smooth 0.35s KO topple transition
      const t = clamp(ped.koTimer / 0.35, 0, 1);
      v.bodyPivot.rotation.x = (-Math.PI / 2) * t;
      v.bodyPivot.position.y = 0.16 * t;
      return;
    }

    v.bodyPivot.rotation.x = 0;
    v.bodyPivot.position.y = ped.crouching ? -0.35 : 0;

    const spd = Math.hypot(ped.vx, ped.vz);
    const strideAmp = spd > 0.25 ? clamp(spd / 5.5, 0.24, 0.88) : 0;
    const swing = strideAmp > 0 ? Math.sin(ped.gaitPhase) * strideAmp : 0;
    v.legL.rotation.x = swing;
    v.legR.rotation.x = -swing;

    // Articulated knee bend on stride lift + natural torso forward lean & breathing!
    if (v.shinL && v.shinR) {
      v.shinL.rotation.x = strideAmp > 0 ? Math.max(0, -Math.cos(ped.gaitPhase)) * strideAmp * 0.9 : 0;
      v.shinR.rotation.x = strideAmp > 0 ? Math.max(0, Math.cos(ped.gaitPhase)) * strideAmp * 0.9 : 0;
    }
    if (v.torsoGroup) {
      v.torsoGroup.rotation.x = ped.crouching ? 0.26 : spd > 5.2 ? 0.14 : spd > 0.25 ? 0.05 : 0;
      v.torsoGroup.position.y =
        0.95 + (spd > 0.25 ? Math.abs(Math.sin(ped.gaitPhase)) * 0.035 : Math.sin(this.gameTime * 2.2 + ped.id) * 0.008);
    }

    if (ped.state === 'hands_up') {
      v.armL.rotation.x = -Math.PI * 0.88;
      v.armR.rotation.x = -Math.PI * 0.88;
      if (v.forearmL && v.forearmR) {
        v.forearmL.rotation.x = -0.35;
        v.forearmR.rotation.x = -0.35;
      }
    } else if (ped.aiming) {
      v.armR.rotation.x = -Math.PI * 0.5;
      v.armL.rotation.x = -Math.PI * 0.32;
      if (v.forearmL && v.forearmR) {
        v.forearmR.rotation.x = -0.12;
        v.forearmL.rotation.x = -0.45;
      }
    } else if (ped.state === 'calling') {
      v.armR.rotation.x = -Math.PI * 0.72;
      v.armL.rotation.x = 0;
      if (v.forearmR) v.forearmR.rotation.x = -0.95;
    } else {
      v.armL.rotation.x = -swing * 0.72;
      v.armR.rotation.x = swing * 0.72;
      if (v.forearmL && v.forearmR) {
        const elbow = spd > 5.2 ? -0.82 : spd > 0.25 ? -0.32 : -0.14;
        v.forearmL.rotation.x = elbow - Math.max(0, -swing) * 0.3;
        v.forearmR.rotation.x = elbow - Math.max(0, swing) * 0.3;
      }
    }
    void dt;
  }

  // ---- PICKUPS, SHOPS & ROBBERIES ----

  private stepPickupsAndShops(dt: number): void {
    const p = this.peds[0];
    const onFoot = p.carId < 0;

    // Spin & collect pickups / stashes
    let nearestStash: PickupEntity | null = null;
    let nearestStashD = 26;

    for (const pk of this.pickups) {
      if (!pk.active) {
        if (pk.tempLife <= 0 && pk.stashIndex < 0) {
          pk.respawnTimer -= dt;
          if (pk.respawnTimer <= 0) {
            pk.active = true;
            pk.mesh.visible = true;
          }
        }
        continue;
      }
      if (pk.tempLife > 0) {
        pk.tempLife -= dt;
        if (pk.tempLife <= 0) {
          pk.active = false;
          pk.mesh.visible = false;
          continue;
        }
      }

      const spinObj = pk.mesh.getObjectByName('spinItem');
      if (spinObj) {
        spinObj.rotation.y += dt * 1.8;
        spinObj.position.y = 0.62 + Math.sin(this.gameTime * 2.5 + pk.id) * 0.08;
      }

      const d = distXZ(p.x, p.z, pk.x, pk.z);
      if (pk.kind === 'stash' && d < nearestStashD) {
        nearestStashD = d;
        nearestStash = pk;
      }

      if (onFoot && d < 1.65) {
        let collected = false;
        if (pk.kind === 'health' && p.health < 100) {
          p.health = Math.min(100, p.health + pk.amount);
          this.showToast(`Salute +${pk.amount}`);
          collected = true;
        } else if (pk.kind === 'armor' && p.armor < 100) {
          p.armor = 100;
          this.showToast('Giubbotto antiproiettile equipaggiato');
          collected = true;
        } else if (pk.kind === 'pistol') {
          this.giveWeapon(1, 24);
          this.showToast('Pistola 9mm raccolta');
          collected = true;
        } else if (pk.kind === 'smg') {
          this.giveWeapon(2, 60);
          this.showToast('Mitraglietta raccolta');
          collected = true;
        } else if (pk.kind === 'shotgun') {
          this.giveWeapon(3, 18);
          this.showToast('Fucile a pompa raccolto');
          collected = true;
        } else if (pk.kind === 'ammo') {
          for (let w = 1 as WeaponId; w <= 3; w = (w + 1) as WeaponId) {
            if (p.ownedWeapons[w]) p.ammo[w] += WEAPONS[w].clipSize * 2;
          }
          this.showToast('Munizioni raccolte');
          collected = true;
        } else if (pk.kind === 'cash') {
          this.cash += pk.amount;
          this.audio.play('cash', 0.7, 1.0);
          this.showToast(`+€${pk.amount}`);
          pk.active = false;
          pk.mesh.visible = false;
          continue;
        } else if (pk.kind === 'stash') {
          this.stashesFound++;
          this.cash += pk.amount;
          this.audio.play('cash', 0.8, 1.1);
          this.showToast(`Nascondiglio ${this.stashesFound}/20: +€${pk.amount}!`, 3.5);
          if (this.stashesFound === this.layout.stashes.length) {
            this.cash += 1000;
            this.showBigBanner('TUTTI I NASCONDIGLI', '+€1.000 bonus', 4.0);
          }
          pk.active = false;
          pk.mesh.visible = false;
          continue;
        }
        if (collected) {
          this.audio.play('pickup', 0.75, 1.0);
          pk.active = false;
          pk.mesh.visible = false;
          pk.respawnTimer = 90;
        }
      }
    }

    if (nearestStash) {
      this.markers.set('stash', {
        slot: 'stash',
        x: nearestStash.x,
        y: nearestStash.y,
        z: nearestStash.z,
        kind: 'stash',
      });
    } else {
      this.markers.delete('stash');
    }

    // Armeria Da Gennaro proximity check
    const atGunShop = onFoot && distXZ(p.x, p.z, this.layout.gunShopPos.x, this.layout.gunShopPos.z) < 3.4;
    if (atGunShop && !this.shopOpen) {
      this.shopSelected = 0;
      this.enqueueDialogue(
        'Gennaro (Armeria)',
        "Trase, guagliò. Sceglie chello ca te serve, ccà nisciuno parla.",
        'Entra, ragazzo. Scegli quello che ti serve, qui nessuno parla.',
      );
    }
    this.shopOpen = atGunShop;

    // Shop robbery system (point gun at clerk inside any shop!)
    if (this.robberyAlarmTimer > 0) {
      this.robberyAlarmTimer -= dt;
      if (this.robberyAlarmTimer <= 0 && this.robberyAlarmShopId >= 0) {
        const sh = this.layout.shops[this.robberyAlarmShopId];
        this.reportCrime('robbery', sh.doorX, sh.doorZ, -1);
        this.showToast('Allarme silenzioso scattato! Arrivano le volanti.', 3.2);
        this.robberyAlarmShopId = -1;
      }
    }

    const armedAim = onFoot && p.aiming && p.weapon !== 0;
    let activelyRobbing = false;
    for (const shop of this.layout.shops) {
      const clerk = this.peds.find((q) => q.shopId === shop.id && q.state !== 'dead');
      if (!clerk) continue;
      const d = distXZ(p.x, p.z, clerk.x, clerk.z);
      const angleToClerk = Math.atan2(clerk.x - p.x, clerk.z - p.z);
      const aimingAtClerk = armedAim && d < 11 && Math.abs(angleDiff(this.camYaw, angleToClerk)) < 0.35;

      if (this.robberyShopId === shop.id) {
        activelyRobbing = true;
        clerk.state = 'hands_up';
        if (aimingAtClerk) {
          this.robberyLostTimer = 0;
          this.robberyGot += this.robberyTotal * (dt / 4.2);
          if (this.robberyGot >= this.robberyTotal) {
            const loot = Math.round(this.robberyTotal);
            this.cash += loot;
            shop.robbedAt = this.gameTime;
            this.audio.play('cash', 0.9, 1.0);
            this.showToast(`Presi €${loot} da ${shop.name}! Scappa!`, 3.5);
            this.robberyShopId = -1;
            this.robberyAlarmShopId = shop.id;
            this.robberyAlarmTimer = 3.5;
            clerk.state = 'cower';
          }
        } else {
          this.robberyLostTimer += dt;
          if (this.robberyLostTimer > 0.9) {
            this.robberyShopId = -1;
            clerk.state = 'idle';
            this.robberyAlarmShopId = shop.id;
            this.robberyAlarmTimer = 2.8;
            this.showToast('Il cassiere ha premuto il pulsante di allarme!');
          }
        }
      } else if (this.robberyShopId < 0 && aimingAtClerk && this.gameTime - shop.robbedAt > 180) {
        this.robberyShopId = shop.id;
        this.robberyGot = 0;
        this.robberyTotal = 220 + Math.floor(Math.random() * 480);
        this.robberyLostTimer = 0;
        clerk.state = 'hands_up';
        this.enqueueDialogue(
          `Cassiere (${shop.name})`,
          "Fermo, nun sparà! Piglia tutta 'a cassa!",
          'Fermo, non sparare! Prendi tutta la cassa!',
        );
      }
    }
    if (!activelyRobbing && this.robberyShopId >= 0) {
      this.robberyShopId = -1;
    }
  }

  // ---- 5 STORY MISSIONS ("I LAVORI DI DON TOTÒ") ----

  private startMission(): void {
    this.missionStep = 1;
    this.missionStartTime = this.gameTime;
    this.missionWasHot = false;
    this.missionPinTimer = 0;
    const title = MISSION_TITLES[this.missionCur];
    this.showBigBanner(title, `Compenso €${MISSION_PAYS[this.missionCur]}`, 3.2);
    this.markers.delete('mission');

    if (this.missionCur === 0) {
      // TERZO GIORNO: Take Don Totò's white van to Molo Beverello
      const van = this.spawnCar('furgone', this.layout.donTotoPos.x + 8, this.layout.donTotoPos.z + 4, Math.PI * 0.5, 'parked', 0xdedad0);
      van.missionOwned = true;
      this.missionCarId = van.id;
      this.enqueueDialogue(
        'Don Totò',
        "Tre juorne fora e si' venuto subbeto ccà. Bravo. Piglia 'o furgone e portalo ô Molo Beverello.",
        'Tre giorni fuori e sei venuto subito qui. Bravo. Prendi il furgone e portalo al Molo Beverello.',
      );
    } else if (this.missionCur === 1) {
      // LA STATION DI MIMMO: Green wagon in Spaccanapoli -> back to Don Totò
      const wagon = this.spawnCar('wagon', 22, 16, Math.PI * 0.5, 'parked', 0x356e48);
      wagon.missionOwned = true;
      this.missionCarId = wagon.id;
      this.enqueueDialogue(
        'Don Totò',
        "Mimmo nun paga cchiù 'a quota. 'A station verde soja sta a Spaccanapoli. Portamella ccà.",
        'Mimmo non paga più la quota. La sua station verde è a Spaccanapoli. Portamela qui.',
      );
    } else if (this.missionCur === 2) {
      // CENTRIFUGA: Rob Lavanderia Corso Umberto and lose the cops
      this.enqueueDialogue(
        'Don Totò',
        "'A lavanderia 'ncopp'ô Corso me deve l'affitto. Fatti dare 'a cassa e semina 'e volanti.",
        "La lavanderia sul Corso mi deve l'affitto. Fatti dare la cassa e semina le volanti.",
      );
    } else if (this.missionCur === 3) {
      // MERCE D'ESPORTAZIONE: Red SUV on Lungomare -> Export docks
      const suv = this.spawnCar('suv', -28, 128, Math.PI * 0.5, 'parked', 0xba262c);
      suv.missionOwned = true;
      this.missionCarId = suv.id;
      this.enqueueDialogue(
        'Don Totò',
        "Stasera parte 'na nave d'o Porto. Serve nu SUV russo parcheggiato ô Lungomare.",
        'Stasera parte una nave dal Porto. Serve un SUV rosso parcheggiato sul Lungomare.',
      );
    } else {
      // CIRO SCAPPA: Intercept Ciro's fleeing blue hatchback heading toward Caserta
      const ciroCar = this.spawnCar('utilitaria', 0, -34, Math.PI, 'flee', 0x2a54b8);
      ciroCar.missionOwned = true;
      this.missionCarId = ciroCar.id;
      this.enqueueDialogue(
        'Don Totò',
        "Ciro tene 'a busta mia e sta scappanno verso Caserta cu 'na machina blu. Fermalo!",
        'Ciro ha la mia busta e sta scappando verso Caserta con un auto blu. Fermalo!',
      );
    }
  }

  private finishMission(napLine: string, itaLine: string): void {
    const pay = MISSION_PAYS[this.missionCur];
    this.cash += pay;
    this.audio.play('cash', 0.9, 1.0);
    this.showBigBanner('LAVORO COMPLETATO', `+€${pay}`, 3.4);
    this.enqueueDialogue('Don Totò', napLine, itaLine);
    this.missionCur++;
    this.missionStep = 0;
    this.missionCarId = -1;
    this.markers.delete('target');
    this.objective = '';
    if (this.missionCur < MISSION_TITLES.length) {
      this.markers.set('mission', {
        slot: 'mission',
        x: this.layout.donTotoPos.x,
        y: 0,
        z: this.layout.donTotoPos.z,
        kind: 'mission',
        label: 'Don Totò',
      });
    }
  }

  private failActiveMission(reason: string): void {
    if (this.missionStep === 0) return;
    this.showBigBanner('LAVORO SALTATO', reason, 3.4);
    this.missionStep = 0;
    this.missionCarId = -1;
    this.markers.delete('target');
    this.objective = '';
    if (this.missionCur < MISSION_TITLES.length) {
      this.markers.set('mission', {
        slot: 'mission',
        x: this.layout.donTotoPos.x,
        y: 0,
        z: this.layout.donTotoPos.z,
        kind: 'mission',
        label: 'Don Totò',
      });
    }
  }

  private stepMissions(dt: number): void {
    const p = this.peds[0];
    if (this.missionCur >= MISSION_TITLES.length) return;

    if (this.missionStep === 0) {
      if (p.carId < 0 && distXZ(p.x, p.z, this.layout.donTotoPos.x, this.layout.donTotoPos.z) < 3.0) {
        this.startMission();
      }
      return;
    }

    const mCar = this.missionCarId >= 0 ? this.getCarById(this.missionCarId) : undefined;
    const inMCar = Boolean(mCar && p.carId === mCar.id);

    if (this.missionCur === 0 || this.missionCur === 1 || this.missionCur === 3) {
      if (!mCar || mCar.ai === 'wreck') {
        this.failActiveMission("L'hai sfasciata. Don Totò la voleva intera.");
        return;
      }
      const dest =
        this.missionCur === 0
          ? this.layout.exportPos
          : this.missionCur === 1
            ? this.layout.donTotoPos
            : this.layout.exportPos;
      if (!inMCar) {
        this.objective =
          this.missionCur === 0
            ? 'Sali sul furgone di Don Totò'
            : this.missionCur === 1
              ? 'Trova la Station verde di Mimmo a Spaccanapoli'
              : 'Ruba il SUV rosso sul Lungomare Caracciolo';
        this.markers.set('target', { slot: 'target', x: mCar.x, y: 0, z: mCar.z, kind: 'target' });
      } else {
        this.objective =
          this.missionCur === 1 ? "Porta la Station all'officina di Don Totò" : 'Consegna il mezzo al Molo Beverello';
        this.markers.set('target', { slot: 'target', x: dest.x, y: 0, z: dest.z, kind: 'target' });
        if (distXZ(mCar.x, mCar.z, dest.x, dest.z) < 12 && Math.abs(mCar.speed) < 5) {
          if (this.missionCur === 0) {
            this.finishMission(
              "O' scaricatore ha firmato senza leggere. Ecco 'a parte toja.",
              'Lo scaricatore ha firmato senza leggere. Ecco la tua parte.',
            );
          } else if (this.missionCur === 1) {
            this.finishMission(
              "Mo Mimmo me deve 'e meno. Nun me dicere che steva dint'ô cruscotto.",
              'Ora Mimmo mi deve di meno. Non dirmi cosa c era nel cruscotto.',
            );
          } else {
            this.finishMission(
              "O' gruista nun guarda mai 'e targhe. Simmo quasi pari.",
              'Il gruista non guarda mai le targhe. Siamo quasi pari.',
            );
          }
        }
      }
    } else if (this.missionCur === 2) {
      // CENTRIFUGA: Rob Lavanderia (shop 0), then lose cops
      const lav = this.layout.shops[0];
      if (lav.robbedAt < this.missionStartTime) {
        this.objective = 'Rapina la Lavanderia Corso Umberto (punta la pistola al cassiere)';
        this.markers.set('target', { slot: 'target', x: lav.doorX, y: 0, z: lav.doorZ, kind: 'target' });
      } else {
        this.markers.delete('target');
        this.objective = 'Semina le volanti della Polizia';
        if (this.heat > 0) this.missionWasHot = true;
        if ((this.missionWasHot && this.heat === 0) || this.gameTime - lav.robbedAt > 35) {
          this.finishMission(
            "Pulito pulito! E' munete te le può tené, io me piglio 'e biglietti.",
            'Pulito pulito! Le monete puoi tenertele, io prendo le banconote.',
          );
        }
      }
    } else {
      // CIRO SCAPPA: Stop or damage Ciro's blue hatchback
      if (!mCar) {
        this.failActiveMission('Ciro è scappato verso Caserta.');
        return;
      }
      this.objective = "Ferma l'utilitaria blu di Ciro (speronala o danneggiala)";
      this.markers.set('target', { slot: 'target', x: mCar.x, y: 0, z: mCar.z, kind: 'target' });
      const d = distXZ(mCar.x, mCar.z, p.x, p.z);
      if (d < 24 && Math.abs(mCar.speed) < 3.5) {
        this.missionPinTimer += dt;
      } else {
        this.missionPinTimer = 0;
      }
      if (mCar.health < 650 || this.missionPinTimer > 2.2) {
        mCar.ai = 'parked';
        mCar.speed = 0;
        this.finishMission(
          "Ciro ha cacciato 'a busta d'o finestrino. Simmo pari, guagliò. Ci vediamo venerdì!",
          'Ciro ha passato la busta dal finestrino. Siamo pari, ragazzo. Ci vediamo venerdì!',
        );
      }
    }
  }

  // ---- SIDE JOBS (RESPRAY, EXPORT, TAXI) ----

  private stepSideJobs(dt: number): void {
    const p = this.peds[0];
    const car = p.carId >= 0 ? this.getCarById(p.carId) : undefined;

    // 1) Carrozzeria Rivernicia e Scappa
    if (car && this.resprayCd <= 0 && distXZ(car.x, car.z, this.layout.resprayPos.x, this.layout.resprayPos.z) < 6.5) {
      this.resprayCd = 5;
      if (this.heat === 0) {
        this.showToast('La vernice è a posto. Torna quando ti cerca la polizia.');
      } else {
        const fee = calculateResprayFee(this.heat);
        if (this.cash < fee) {
          this.showToast(`Riverniciatura: €${fee}. Hai solo €${this.cash}.`);
        } else {
          this.cash -= fee;
          const col = RESPRAY_PAINTS[Math.floor(Math.random() * RESPRAY_PAINTS.length)];
          car.paintHex = col;
          for (const m of car.visual.paintMaterials) m.color.setHex(col);
          car.health = 1000;
          this.audio.play('cash', 0.8, 1.0);
          this.clearHeat(false);
          this.showToast(`Nuova vernice (-€${fee})! Nessuno ti riconosce più.`, 3.8);
        }
      }
    }

    // 2) Dock Export (Molo Beverello)
    if (
      car &&
      !car.missionOwned &&
      distXZ(car.x, car.z, this.layout.exportPos.x, this.layout.exportPos.z) < 7.5 &&
      Math.abs(car.speed) < 3
    ) {
      if (this.exportWanted.includes(car.model)) {
        const payout = calculateExportPayout(car.model, car.health);
        if (payout > 0) {
          this.cash += payout;
          this.audio.play('cash', 0.85, 1.0);
          this.showToast(`Esportazione ${CAR_SPECS[car.model].name}: +€${payout}!`, 3.8);
          this.exitVehicle(p);
          this.removeCar(car);
          const pool: CarModelId[] = ['utilitaria', 'berlina', 'vespa', 'furgone', 'suv', 'wagon'];
          this.exportWanted = [
            pool[Math.floor(Math.random() * pool.length)],
            pool[(Math.floor(Math.random() * pool.length) + 2) % pool.length],
            pool[(Math.floor(Math.random() * pool.length) + 4) % pool.length],
          ];
        }
      }
    }

    // 3) Taxi Napoli fares
    const drivingTaxi = Boolean(car && car.model === 'taxi' && this.heat === 0 && this.missionStep === 0);
    if (!drivingTaxi) {
      if (this.taxiState !== 'none') {
        this.taxiState = 'none';
        this.markers.delete('taxi');
        if (this.missionStep === 0) this.objective = '';
      }
      this.taxiCd = 3;
      return;
    }

    if (this.taxiState === 'none') {
      this.taxiCd -= dt;
      if (this.taxiCd <= 0) {
        const node = this.layout.walkNodes[Math.floor(Math.random() * this.layout.walkNodes.length)];
        if (node && distXZ(node.x, node.z, car!.x, car!.z) > 25) {
          const farePed = this.spawnPed('civ', node.x, node.z, 0, false, -1);
          farePed.state = 'hands_up';
          this.taxiPedId = farePed.id;
          this.taxiState = 'wait';
          this.markers.set('taxi', { slot: 'taxi', x: node.x, y: 0, z: node.z, kind: 'target' });
          this.objective = 'Taxi: carica il cliente che ti saluta';
          this.showToast('Un cliente ti sta chiamando sul marciapiede!');
        }
      }
    } else if (this.taxiState === 'wait') {
      const farePed = this.peds.find((q) => q.id === this.taxiPedId);
      if (!farePed || farePed.state === 'dead') {
        this.taxiState = 'none';
        this.markers.delete('taxi');
        return;
      }
      if (distXZ(car!.x, car!.z, farePed.x, farePed.z) < 7.5 && Math.abs(car!.speed) < 3) {
        this.removePed(farePed);
        const destNode = this.layout.walkNodes[Math.floor(Math.random() * this.layout.walkNodes.length)];
        this.taxiFromX = car!.x;
        this.taxiFromZ = car!.z;
        this.taxiToX = destNode.x;
        this.taxiToZ = destNode.z;
        this.taxiElapsed = 0;
        this.taxiState = 'ride';
        this.markers.set('taxi', { slot: 'taxi', x: destNode.x, y: 0, z: destNode.z, kind: 'target' });
        this.objective = `Taxi: porta il cliente a ${this.getZoneDistrict(destNode.x, destNode.z)}`;
        const quote = TAXI_QUOTES[Math.floor(Math.random() * TAXI_QUOTES.length)];
        this.enqueueDialogue('Passeggero', quote.nap, quote.ita);
      }
    } else if (this.taxiState === 'ride') {
      this.taxiElapsed += dt;
      if (distXZ(car!.x, car!.z, this.taxiToX, this.taxiToZ) < 10 && Math.abs(car!.speed) < 4) {
        const dist = distXZ(this.taxiFromX, this.taxiFromZ, this.taxiToX, this.taxiToZ);
        const { base, tip } = calculateTaxiPayout(dist, this.taxiElapsed);
        this.cash += base + tip;
        this.audio.play('cash', 0.8, 1.0);
        this.showToast(`Corsa Taxi: €${base} + mancia €${tip}!`, 3.5);
        this.taxiState = 'none';
        this.taxiCd = 6;
        this.markers.delete('taxi');
        this.objective = '';
      }
    }
  }

  private respawnPlayer(atHospital: boolean): void {
    this.cash = Math.max(0, this.cash - this.endFee);
    this.clearHeat(false);
    const p = this.peds[0];
    if (p.carId >= 0) this.exitVehicle(p);
    const dest = atHospital ? this.layout.hospitalPos : this.layout.questuraPos;
    p.x = dest.x;
    p.y = 0;
    p.z = dest.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.health = 100;
    p.armor = 0;
    p.state = 'idle';
    this.mode = 'playing';
    this.setBodyState('playing');
    this.showToast(atHospital ? 'Dimesso dall Ospedale Pellegrini' : 'Rilasciato dalla Questura di Napoli', 3.5);
    this.pushHudSnapshot();
  }

  // ---- CAMERA & PARTICLES ----

  private updateGameplayCamera(dt: number): void {
    const p = this.peds[0];
    const car = p.carId >= 0 ? this.getCarById(p.carId) : undefined;
    const distTable = [3.6, 5.2, 7.4];

    if (car) {
      const sp = CAR_SPECS[car.model];
      const speed = Math.abs(car.speed);
      if (this.camDistMode === 2) {
        // Immersive Hood / First-Person Cockpit Driving Camera!
        const hoodDist = sp.length * 0.18;
        const hoodY = car.y + sp.height * 0.82 + 0.14;
        const fwdX = Math.sin(car.yaw);
        const fwdZ = Math.cos(car.yaw);
        this.camPos.set(car.x + fwdX * hoodDist, hoodY, car.z + fwdZ * hoodDist);
        this.camTarget.set(car.x + fwdX * 26, hoodY - 0.15, car.z + fwdZ * 26);
        this.camYaw = car.yaw;
      } else {
        // Smoothly align camera behind moving vehicle when user isn't dragging mouse
        if (!this.isDraggingLook && !this.pointerLocked && speed > 1.5) {
          const targetYaw = car.speed < -2 ? car.yaw + Math.PI : car.yaw;
          this.camYaw += angleDiff(this.camYaw, targetYaw) * (1 - Math.exp(-3.6 * dt));
        }
        const dist = (sp.length * 0.6 + distTable[this.camDistMode]) * (sp.isMoto ? 0.78 : 1.0);
        const lookX = car.x;
        const lookY = car.y + sp.height * 0.75 + 0.4;
        const lookZ = car.z;
        const desiredX = lookX - Math.sin(this.camYaw) * dist;
        const desiredY = lookY + 2.3 + Math.min(1.1, speed * 0.03);
        const desiredZ = lookZ - Math.cos(this.camYaw) * dist;

        const damp = 1 - Math.exp(-7.5 * dt);
        this.camPos.x += (desiredX - this.camPos.x) * damp;
        this.camPos.y += (desiredY - this.camPos.y) * damp;
        this.camPos.z += (desiredZ - this.camPos.z) * damp;
        this.camTarget.set(lookX + Math.sin(car.yaw) * 2.5, lookY, lookZ + Math.cos(car.yaw) * 2.5);
      }
      const targetFov = (this.camDistMode === 2 ? 68 : 60) + clamp(speed / 36, 0, 1) * 14;
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    } else {
      const dist = p.aiming ? 2.2 : distTable[this.camDistMode] * 0.78;
      const shoulder = p.aiming ? 0.65 : 0.3;
      const pivotX = p.x - Math.cos(this.camYaw) * shoulder;
      const pivotY = p.y + (p.crouching ? 1.15 : 1.58);
      const pivotZ = p.z + Math.sin(this.camYaw) * shoulder;

      const dirX = Math.sin(this.camYaw) * Math.cos(this.camPitch);
      const dirY = Math.sin(this.camPitch);
      const dirZ = Math.cos(this.camYaw) * Math.cos(this.camPitch);

      // Wall pull-in raycast so camera never clips inside Neapolitan palazzi!
      let clearDist = dist;
      for (const b of this.layout.boxes) {
        const t = rayIntersectsBox(pivotX, pivotY, pivotZ, -dirX, -dirY, -dirZ, clearDist + 0.35, b);
        if (t >= 0 && t - 0.35 < clearDist) {
          clearDist = Math.max(0.6, t - 0.35);
        }
      }

      const desiredX = pivotX - dirX * clearDist;
      const desiredY = Math.max(groundHeightAt(pivotX - dirX * clearDist, pivotZ - dirZ * clearDist) + 0.45, pivotY - dirY * clearDist);
      const desiredZ = pivotZ - dirZ * clearDist;

      const damp = 1 - Math.exp(-12 * dt);
      this.camPos.x += (desiredX - this.camPos.x) * damp;
      this.camPos.y += (desiredY - this.camPos.y) * damp;
      this.camPos.z += (desiredZ - this.camPos.z) * damp;

      this.camTarget.set(pivotX + dirX * 16, pivotY + dirY * 16, pivotZ + dirZ * 16);
      const targetFov = p.aiming ? 46 : 60;
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-9 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma^2 camera shake
    const shake = this.trauma * this.trauma * 0.45;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.camTarget);
  }

  private updateParticlesAndTracers(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      anyChanged = true;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        this.dummyObj.position.set(0, -999, 0);
        this.dummyObj.scale.set(0.001, 0.001, 0.001);
        this.dummyObj.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummyObj.matrix);
        continue;
      }
      pt.vy -= pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      if (pt.y < 0.05) {
        pt.y = 0.05;
        pt.vy *= -0.3;
        pt.vx *= 0.6;
        pt.vz *= 0.6;
      }
      const s = pt.size * clamp(pt.life / pt.maxLife, 0.1, 1);
      this.dummyObj.position.set(pt.x, pt.y, pt.z);
      this.dummyObj.scale.set(s, s, s);
      this.dummyObj.rotation.set(pt.life * 4, pt.life * 3, 0);
      this.dummyObj.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummyObj.matrix);
      this.particleMesh.setColorAt(i, pt.color);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.scene.remove(this.tracers[i].line);
        this.tracers[i].line.geometry.dispose();
        (this.tracers[i].line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  // ---- HUD SNAPSHOT ----

  private pushHudSnapshot(): void {
    const p = this.peds[0];
    if (!p) return;
    const car = p.carId >= 0 ? this.getCarById(p.carId) : undefined;
    const px = car ? car.x : p.x;
    const pz = car ? car.z : p.z;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);

    // Project 3D world beacons cleanly (guarded by NDC z in [-1, 1])
    const markers = Array.from(this.markers.values());
    const beacons: ProjectedBeacon[] = [];
    if (this.mode === 'playing') {
      for (const mk of markers) {
        const d = distXZ(px, pz, mk.x, mk.z);
        if (mk.kind !== 'mission' && mk.kind !== 'target' && d > 130) continue;
        this.tmpVec2.set(mk.x, mk.y + 3.4, mk.z).project(this.camera);
        if (this.tmpVec2.z >= -1 && this.tmpVec2.z <= 1) {
          const sx = (this.tmpVec2.x * 0.5 + 0.5) * w;
          const sy = (-this.tmpVec2.y * 0.5 + 0.5) * h;
          if (sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) {
            beacons.push({ slot: mk.slot, x: sx, y: sy, distM: Math.round(d), kind: mk.kind });
          }
        }
      }
    }

    // Radar blips
    const blips: RadarBlip[] = [
      { x: this.layout.questuraPos.x, z: this.layout.questuraPos.z, kind: 'questura' },
      { x: this.layout.hospitalPos.x, z: this.layout.hospitalPos.z, kind: 'hospital' },
    ];
    for (const sh of this.layout.shops) {
      blips.push({ x: sh.doorX, z: sh.doorZ, kind: 'shop', cooled: this.gameTime - sh.robbedAt < 180 });
    }
    for (const pk of this.pickups) {
      if (!pk.active || pk.kind === 'cash' || pk.kind === 'stash') continue;
      blips.push({
        x: pk.x,
        z: pk.z,
        kind: pk.kind === 'health' ? 'pickup_hp' : pk.kind === 'armor' ? 'pickup_armor' : 'pickup_gun',
      });
    }
    for (let i = 1; i < this.peds.length; i++) {
      const ped = this.peds[i];
      if (ped.kind === 'cop' && ped.state !== 'dead') {
        blips.push({ x: ped.x, z: ped.z, kind: 'cop', yaw: ped.yaw, searching: this.heatSearch > 0 });
      }
    }
    for (const c of this.cars) {
      if (c.isPoliceUnit && c.ai === 'cop') {
        blips.push({ x: c.x, z: c.z, kind: 'cop', yaw: c.yaw, searching: this.heatSearch > 0 });
      }
    }
    if (this.heliActive) {
      blips.push({ x: this.heliPos.x, z: this.heliPos.z, kind: 'heli' });
    }

    const radio = this.audio.getRadioState();
    const spec = WEAPONS[p.weapon];
    const nearCar = !car && Boolean(this.findNearestCar(p.x, p.z, 4.4));

    const dynDist = this.layout.isContinuousWorld ? getCampaniaContinuousDistrict(px, pz) : null;
    const cameraModeLabel =
      this.camDistMode === 0 ? 'Ravvicinata' : this.camDistMode === 1 ? 'Panoramica' : 'Cofano 1ªP';

    this.onHudUpdate({
      mode: this.mode,
      health: Math.round(p.health),
      armor: Math.round(p.armor),
      stamina: Math.round(this.stamina),
      cash: Math.round(this.cash),
      heat: this.heat,
      heatSearch: Math.max(0, this.heatSearch),
      lastSeenX: this.lastSeenX,
      lastSeenZ: this.lastSeenZ,
      weapon: p.weapon,
      weaponName: spec.name,
      clipAmmo: p.clipAmmo,
      reserveAmmo: p.ammo[p.weapon],
      reloadProgress: p.reloadTimer > 0 && spec.reloadSec > 0 ? 1 - p.reloadTimer / spec.reloadSec : 0,
      ownedWeapons: [...p.ownedWeapons],
      aiming: p.aiming,
      aimOverTarget: false,
      inCar: Boolean(car),
      carName: car ? CAR_SPECS[car.model].name : '',
      carSpeedKmh: car ? Math.round(Math.abs(car.speed) * 3.6) : 0,
      carHealthPct: car ? Math.round(clamp(car.health / 10, 0, 100)) : 100,
      carOnFire: Boolean(car && car.health < 160 && car.health > 0),
      headlightsOn: this.headlightsOn || this.timeOfDay === 'notte' || this.timeOfDay === 'tramonto',
      cameraModeLabel,
      nearCarPrompt: nearCar,
      district: dynDist ? dynDist.name : this.getZoneDistrict(px, pz),
      currentStreet: findNearestStreetName(
        px,
        pz,
        this.layout.osmRoads,
        this.layout.plazas,
        dynDist ? dynDist.name : this.layout.zoneMeta.shortLabel,
      ),
      objective: this.objective,
      bigBanner: this.gameTime < this.bigBannerUntil ? this.bigBanner : '',
      bigBannerSub: this.gameTime < this.bigBannerUntil ? this.bigBannerSub : '',
      dialogue: this.activeDialogue,
      toast: this.gameTime < this.toastUntil ? this.toast : '',
      robberyActive: this.robberyShopId >= 0,
      robberyFrac: this.robberyTotal > 0 ? clamp(this.robberyGot / this.robberyTotal, 0, 1) : 0,
      robberyCash: Math.round(this.robberyGot),
      shopOpen: this.shopOpen,
      shopSelected: this.shopSelected,
      mapOpen: this.mapOpen,
      radioOn: radio.on,
      radioStation: radio.station,
      muted: this.audio.isMuted(),
      graphicsPreset: this.graphicsPreset,
      playerX: px,
      playerZ: pz,
      playerYaw: car ? car.yaw : p.yaw,
      camYaw: this.camYaw,
      markers,
      beacons,
      blips,
      missionsDone: this.missionCur,
      totalMissions: MISSION_TITLES.length,
      stashesFound: this.stashesFound,
      totalStashes: this.layout.stashes.length,
      endFee: this.endFee,
      fpsEstimate: Math.round(this.fpsEstimate),
      zoneId: this.layout.isContinuousWorld ? this.activeContinuousZoneId : this.layout.zoneMeta.id,
      zoneName: dynDist ? dynDist.name : this.layout.zoneMeta.name,
      zoneProvince: dynDist ? dynDist.province : this.layout.zoneMeta.province,
      osmStatus: this.osmStatus,
      osmTileLabel: this.layout.isContinuousWorld
        ? 'MONDO CONTINUO CAMPANIA'
        : `z${this.layout.zoneMeta.tileCoord.z}/${this.layout.zoneMeta.tileCoord.x}/${this.layout.zoneMeta.tileCoord.y}`,
      osmStreetCount: this.layout.osmStats.streets,
      osmBuildingCount: this.layout.osmStats.buildings,
      osmPoiCount: this.layout.osmStats.pois,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      gpsRoute: this.gpsRoute,
      tourActiveIndex: this.tourActiveIndex,
      continuousWorld: Boolean(this.layout.isContinuousWorld),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.frameHandle);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
