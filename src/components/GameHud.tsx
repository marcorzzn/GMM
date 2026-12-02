import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CityLayout } from '../game/cityLayout';
import { CAMPANIA_LANDMARK_TOUR, OPEN_DATA_ATTRIBUTIONS } from '../game/geoTransform';
import {
  CAMPANIA_OSM_ZONES,
  OSM_ZONE_LIST,
  filterLocalCampaniaLocations,
  searchCampaniaLocationsLive,
} from '../game/osmService';
import { GRAPHICS_PRESETS, SHOP_STOCK, WEAPONS } from '../game/rules';
import type {
  CampaniaSearchCandidate,
  GraphicsPreset,
  HudSnapshot,
  OsmZoneCategory,
  OsmZoneId,
  TimeOfDay,
  WeaponId,
  WeatherKind,
} from '../game/types';
import { Minimap } from './Minimap';

interface GameHudProps {
  hud: HudSnapshot;
  layout: CityLayout;
  onTogglePause: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onContinueEnd: () => void;
  onToggleMap: () => void;
  onToggleMute: () => void;
  onToggleRadio: () => void;
  onBuyShopItem: (index: number) => void;
  onSelectWeapon: (w: WeaponId) => void;
  onSelectPreset: (preset: GraphicsPreset) => void;
  onSelectZone: (zoneId: OsmZoneId, forceLive?: boolean) => void;
  onSelectCustomLocation: (candidate: CampaniaSearchCandidate) => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onSetWeather: (weather: WeatherKind) => void;
  onNavigateLandmark: (landmarkIndex: number) => void;
  onClearGps: () => void;
  onJumpTourStop: (index: number) => void;
}

const PRESET_ORDER: GraphicsPreset[] = ['potato2014', 'balanced', 'ultra'];
const TIME_OPTIONS: Array<{ id: TimeOfDay; label: string }> = [
  { id: 'alba', label: 'Alba' },
  { id: 'giorno', label: 'Giorno' },
  { id: 'tramonto', label: 'Tramonto' },
  { id: 'notte', label: 'Notte' },
];
const WEATHER_OPTIONS: Array<{ id: WeatherKind; label: string }> = [
  { id: 'sereno', label: 'Sereno' },
  { id: 'foschia', label: 'Foschia' },
  { id: 'pioggia', label: 'Pioggia' },
];

const MAP_CATEGORY_TABS: Array<{ id: OsmZoneCategory; label: string }> = [
  { id: 'napoli', label: 'Napoli' },
  { id: 'provincia_napoli', label: 'Prov. Napoli' },
  { id: 'caserta', label: 'Caserta' },
  { id: 'provincia_caserta', label: 'Prov. Caserta' },
  { id: 'isole', label: 'Isole' },
];

const StarIcon: React.FC<{ lit: boolean; searching: boolean }> = ({ lit, searching }) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
    <path
      d="M12 2.4l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.4z"
      fill={lit ? (searching ? '#38bdf8' : '#ef4444') : 'rgba(18, 22, 30, 0.72)'}
      stroke={lit ? '#fef3c7' : '#525b6d'}
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    {lit && (
      <path
        d="M12 5.2l1.6 3.2 3.5.5-2.5 2.4.6 3.5L12 13.1"
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1"
      />
    )}
  </svg>
);

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  layout,
  onTogglePause,
  onRestart,
  onReturnTitle,
  onContinueEnd,
  onToggleMap,
  onToggleMute,
  onToggleRadio,
  onBuyShopItem,
  onSelectWeapon,
  onSelectPreset,
  onSelectZone,
  onSelectCustomLocation,
  onSetTimeOfDay,
  onSetWeather,
  onNavigateLandmark,
  onClearGps,
  onJumpTourStop,
}) => {
  // Trailing ghost health bar for weight-scaled damage feedback
  const [ghostHealth, setGhostHealth] = useState(hud.health);
  const ghostTimeoutRef = useRef<number | null>(null);
  const [attributionOpen, setAttributionOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  // Full Map Territory Browser State
  const [mapCategory, setMapCategory] = useState<OsmZoneCategory>(
    CAMPANIA_OSM_ZONES[hud.zoneId]?.category ?? 'napoli',
  );
  const [mapSearch, setMapSearch] = useState('');
  const [mapLiveResults, setMapLiveResults] = useState<CampaniaSearchCandidate[] | null>(null);
  const [mapSearching, setMapSearching] = useState(false);

  const mapCategoryZones = useMemo(
    () => OSM_ZONE_LIST.filter((z) => z.category === mapCategory),
    [mapCategory],
  );
  const mapLocalMatches = useMemo(() => {
    const q = mapSearch.trim();
    if (!q) return [];
    return filterLocalCampaniaLocations(q).slice(0, 8);
  }, [mapSearch]);
  const mapDisplayedSearch =
    mapLiveResults && mapSearch.trim().length >= 2 ? mapLiveResults : mapLocalMatches;

  const handleMapLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapSearch.trim();
    if (q.length < 2) return;
    setMapSearching(true);
    try {
      const res = await searchCampaniaLocationsLive(q);
      setMapLiveResults(res.slice(0, 8));
    } finally {
      setMapSearching(false);
    }
  };

  useEffect(() => {
    if (hud.health >= ghostHealth) {
      setGhostHealth(hud.health);
      return;
    }
    if (ghostTimeoutRef.current !== null) window.clearTimeout(ghostTimeoutRef.current);
    ghostTimeoutRef.current = window.setTimeout(() => {
      setGhostHealth(hud.health);
    }, 420);
    return () => {
      if (ghostTimeoutRef.current !== null) window.clearTimeout(ghostTimeoutRef.current);
    };
  }, [hud.health, ghostHealth]);

  const weaponSpec = WEAPONS[hud.weapon];
  const isPlaying = hud.mode === 'playing';
  const showCrosshair = isPlaying && !hud.inCar && !hud.mapOpen && !hud.shopOpen && (hud.aiming || hud.weapon > 0);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Critical low-health peripheral crimson vignette */}
      {isPlaying && hud.health <= 30 && hud.health > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px rgba(200, 32, 32, 0.55)',
          }}
        />
      )}

      {/* 3D Projected World Beacons */}
      {isPlaying && !hud.mapOpen && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {hud.beacons.map((b) => {
            const color =
              b.kind === 'mission'
                ? '#facc15'
                : b.kind === 'target'
                  ? '#ef4444'
                  : b.kind === 'shop'
                    ? '#f97316'
                    : b.kind === 'respray'
                      ? '#38bdf8'
                      : '#4ade80';
            const badge =
              b.kind === 'mission'
                ? 'M'
                : b.kind === 'target'
                  ? '!'
                  : b.kind === 'shop'
                    ? 'A'
                    : b.kind === 'respray'
                      ? 'V'
                      : 'E';
            return (
              <div
                key={b.slot}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{ left: `${Math.round(b.x)}px`, top: `${Math.round(b.y)}px` }}
              >
                <div
                  className="w-6 h-6 flex items-center justify-center font-extrabold text-xs text-[#0b0d12] border-2 border-[#0b0d12] shadow"
                  style={{ backgroundColor: color }}
                >
                  {badge}
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#fff8ed] bg-[#0b0d12]/80 px-1 mt-0.5">
                  {b.distM}m
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Center Reticle (exact 50% / 50% screen center) */}
      {showCrosshair && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className="w-9 h-9">
            <circle
              cx="18"
              cy="18"
              r={hud.aiming ? 2 : 1.6}
              fill={hud.aimOverTarget ? '#ef4444' : '#f8f4e8'}
              stroke="#0a0c10"
              strokeWidth="1"
            />
            <line x1="18" y1={hud.aiming ? 6 : 4} x2="18" y2="12" stroke="#f8f4e8" strokeWidth="2" />
            <line x1="18" y1="24" x2="18" y2={hud.aiming ? 30 : 32} stroke="#f8f4e8" strokeWidth="2" />
            <line x1={hud.aiming ? 6 : 4} y1="18" x2="12" y2="18" stroke="#f8f4e8" strokeWidth="2" />
            <line x1="24" y1="18" x2={hud.aiming ? 30 : 32} y2="18" stroke="#f8f4e8" strokeWidth="2" />
          </svg>
          {hud.reloadProgress > 0 && (
            <div className="w-12 h-1.5 bg-[#0e1117]/90 border border-[#f0b63a]/60 mx-auto mt-1">
              <div
                className="h-full bg-[#f0b63a]"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT CLUSTER: District Plate + Utility Icon Buttons + Active Objective */}
      <div className="fixed top-4 left-4 flex flex-col gap-2 max-w-[330px]">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Apri o chiudi Mappa (M)"
            title="Mappa [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMap();
            }}
            className={`cursor-pointer w-9 h-9 flex items-center justify-center border transition-colors ${
              hud.mapOpen
                ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                : 'bg-[#0e1117]/88 border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z" />
              <path d="M9 4v14M15 6v14" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.radioOn ? 'Cambia o spegni Radio (Tab)' : 'Accendi Radio Napoli (Tab)'}
            title="Radio Napoli [Tab]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleRadio();
            }}
            className={`cursor-pointer w-9 h-9 flex items-center justify-center border transition-colors ${
              hud.radioOn
                ? 'bg-[#c9462d] border-[#f0b63a] text-[#fff8ed]'
                : 'bg-[#0e1117]/88 border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="8" width="18" height="12" rx="1.5" />
              <path d="M7 8l9-4" />
              <circle cx="8.5" cy="14" r="2.2" />
              <path d="M14 12h4M14 15.5h4" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Attiva Audio' : 'Silenzia Audio'}
            title={hud.muted ? 'Attiva Audio' : 'Silenzia Audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className={`cursor-pointer w-9 h-9 flex items-center justify-center border transition-colors ${
              hud.muted
                ? 'bg-[#2a2f3a] border-[#64748b] text-[#94a3b8]'
                : 'bg-[#0e1117]/88 border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 10v4h4l5 4V6L8 10H4z" />
              {hud.muted ? (
                <path d="M17 9l4 6M21 9l-4 6" />
              ) : (
                <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pausa (Esc)"
            title="Pausa [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="cursor-pointer w-9 h-9 flex items-center justify-center bg-[#0e1117]/88 border border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" />
              <rect x="14" y="5" width="4" height="14" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Tour Landmark Campania"
            title="Tour Landmark Napoli, Caserta & Isole"
            onClick={(e) => {
              e.currentTarget.blur();
              setTourOpen((prev) => !prev);
              setAttributionOpen(false);
            }}
            className={`cursor-pointer w-9 h-9 flex items-center justify-center border transition-colors ${
              tourOpen
                ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                : 'bg-[#0e1117]/88 border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <polygon points="15.5,8.5 13.2,13.2 8.5,15.5 10.8,10.8" fill="currentColor" stroke="none" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Attribuzioni e Licenze Open Data"
            title="Attribuzioni OpenStreetMap, Overture, ISTAT, Copernicus"
            onClick={(e) => {
              e.currentTarget.blur();
              setAttributionOpen((prev) => !prev);
              setTourOpen(false);
            }}
            className={`cursor-pointer w-9 h-9 flex items-center justify-center border font-mono-num text-sm font-extrabold transition-colors ${
              attributionOpen
                ? 'bg-[#38bdf8] border-[#e0f2fe] text-[#0b111b]'
                : 'bg-[#0e1117]/88 border-[#d99a2b]/50 text-[#f2eadb] hover:border-[#f0b63a]'
            }`}
          >
            i
          </button>

          {/* Neapolitan Marble Street Plaque (Targa Stradale) */}
          <div className="bg-[#f4eee0]/95 border-2 border-[#232730] shadow-[0_6px_18px_rgba(0,0,0,0.45)] px-3 py-1">
            <div className="text-[10px] uppercase tracking-[0.16em] text-[#7c3723] font-extrabold leading-none">
              {hud.district}
            </div>
            <div
              data-testid="hud-district"
              className="text-base font-extrabold uppercase tracking-[0.06em] text-[#171b24] leading-tight"
            >
              {hud.currentStreet}
            </div>
          </div>
        </div>

        {/* Active GPS Route Banner */}
        {hud.gpsRoute && (
          <div className="bg-[#0e1117]/90 border-l-4 border-[#38bdf8] px-3 py-1.5 text-xs text-[#e0f2fe] flex items-center justify-between gap-2 pointer-events-auto">
            <div>
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#38bdf8] font-bold block leading-none">
                GPS OSM · {hud.gpsRoute.distanceM} M
              </span>
              <span className="font-bold">{hud.gpsRoute.targetName}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onClearGps();
              }}
              className="cursor-pointer px-1.5 py-0.5 text-[10px] font-bold uppercase bg-[#1b2738] border border-[#38bdf8]/50 text-[#bae6fd]"
            >
              Stop
            </button>
          </div>
        )}

        {/* Active Mission / Job Objective Strip */}
        {hud.objective && (
          <div
            data-testid="hud-objective"
            className="bg-[#0e1117]/88 border-l-4 border-[#e6a52e] px-3 py-2 text-sm text-[#fff6e4] tracking-wide shadow-[0_6px_16px_rgba(0,0,0,0.45)]"
          >
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#f0b63a] font-bold block leading-none mb-0.5">
              OBIETTIVO
            </span>
            {hud.objective}
          </div>
        )}
      </div>

      {/* TOP-RIGHT CLUSTER: Cash + Wanted Stars + Health/Armor + Weapon or Vehicle Telemetry */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
        {/* Cash + Wanted Stars Row */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-baseline gap-2 bg-[#0e1117]/86 border-r-4 border-[#52b86a] px-3.5 py-1.5">
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#9cb3a2] font-bold">
              CONTANTI
            </span>
            <span
              data-testid="hud-cash"
              className="font-mono-num text-3xl font-bold text-[#7be08f] hud-text-shadow leading-none"
            >
              €{Math.round(hud.cash)}
            </span>
          </div>

          {/* 5 Wanted Stars */}
          <div
            className="flex items-center gap-0.5 bg-[#0e1117]/78 px-2 py-1"
            aria-label={`Livello ricercato: ${hud.heat} su 5`}
          >
            {[1, 2, 3, 4, 5].map((star) => (
              <StarIcon
                key={star}
                lit={star <= hud.heat}
                searching={hud.heatSearch > 0}
              />
            ))}
          </div>
        </div>

        {/* Vitality Bars (Health with trailing ghost + Armor) */}
        <div className="w-[216px] bg-[#0e1117]/86 border border-[#d99a2b]/35 p-2.5 flex flex-col gap-1.5">
          {/* Health */}
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                d="M12 20.5s-7.5-4.8-9.2-9.2C1.6 8.1 3.7 5 6.9 5c1.9 0 3.7 1 5.1 2.7C13.4 6 15.2 5 17.1 5c3.2 0 5.3 3.1 4.1 6.3-1.7 4.4-9.2 9.2-9.2 9.2z"
                fill="#d94538"
                stroke="#0a0c10"
                strokeWidth="1.6"
              />
            </svg>
            <div className="relative flex-1 h-2.5 bg-[#1b2029] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#f0b63a]/70 transition-all duration-300"
                style={{ width: `${Math.max(0, Math.min(100, ghostHealth))}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#d94538]"
                style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
              />
            </div>
            <span
              data-testid="hud-health"
              className="font-mono-num text-xs font-bold text-[#f8f3e9] w-7 text-right"
            >
              {Math.round(hud.health)}
            </span>
          </div>

          {/* Armor */}
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path
                d="M12 2.5L4.5 5.6v5.8c0 4.7 3.2 8.7 7.5 10.1 4.3-1.4 7.5-5.4 7.5-10.1V5.6L12 2.5z"
                fill={hud.armor > 0 ? '#3b9cd6' : '#3a4352'}
                stroke="#0a0c10"
                strokeWidth="1.6"
              />
            </svg>
            <div className="relative flex-1 h-2 bg-[#1b2029] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#3b9cd6]"
                style={{ width: `${Math.max(0, Math.min(100, hud.armor))}%` }}
              />
            </div>
            <span className="font-mono-num text-xs font-bold text-[#9ecbe8] w-7 text-right">
              {Math.round(hud.armor)}
            </span>
          </div>

          {/* Stamina (shown cleanly when actively sprinting / recovering on foot) */}
          {!hud.inCar && hud.stamina < 99 && (
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#f0b63a] w-4 text-center">
                ⚡
              </span>
              <div className="relative flex-1 h-1.5 bg-[#1b2029] overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-[#f0b63a]"
                  style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                />
              </div>
              <span className="font-mono-num text-[10px] font-bold text-[#f0b63a] w-7 text-right">
                {Math.round(hud.stamina)}
              </span>
            </div>
          )}
        </div>

        {/* Driving Telemetry OR Weapon Loadout */}
        {hud.inCar ? (
          <div className="w-[216px] bg-[#0e1117]/88 border-r-4 border-[#e6a52e] p-2.5 flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-[0.16em] text-[#f0b63a] font-bold">
                {hud.carName}
              </span>
              <span className="font-mono-num text-[11px] text-[#b4becd]">
                INTEGRITÀ {hud.carHealthPct}%
              </span>
            </div>
            <div className="flex items-baseline justify-end gap-1.5">
              <span
                data-testid="hud-speed"
                className="font-mono-num text-4xl font-bold text-[#fff8ed] leading-none hud-text-shadow"
              >
                {hud.carSpeedKmh}
              </span>
              <span className="text-xs uppercase tracking-[0.18em] text-[#d99a2b] font-bold">
                KM/H
              </span>
            </div>
            <div className="h-1.5 bg-[#1b2029] overflow-hidden">
              <div
                className={hud.carOnFire ? 'h-full bg-[#ef4444]' : 'h-full bg-[#e6a52e]'}
                style={{ width: `${hud.carHealthPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-num uppercase tracking-wider text-[#b4becd]">
              <span className={hud.headlightsOn ? 'text-[#f8d477] font-bold' : ''}>
                [L] FARI {hud.headlightsOn ? 'ON' : 'AUTO'}
              </span>
              <span>[V] {hud.cameraModeLabel}</span>
            </div>
            {hud.carOnFire && (
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#ff6b57] text-right">
                MOTORE IN FIAMME — SCENDI [F]!
              </div>
            )}
          </div>
        ) : (
          <div className="w-[216px] bg-[#0e1117]/86 border border-[#d99a2b]/35 p-2.5 flex flex-col gap-1.5 pointer-events-auto">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-sm font-extrabold uppercase tracking-wider text-[#fff8ed] leading-tight">
                  {weaponSpec.name}
                </div>
                <div className="text-[11px] text-[#b4becd] leading-tight">{weaponSpec.role}</div>
              </div>
              {hud.weapon > 0 && (
                <div className="font-mono-num text-lg font-bold text-[#f0b63a] leading-none">
                  {hud.clipAmmo}
                  <span className="text-xs text-[#9ca7b8]">/{hud.reserveAmmo}</span>
                </div>
              )}
            </div>
            {/* Compact clickable weapon slots [1]-[4] */}
            <div className="grid grid-cols-4 gap-1">
              {([0, 1, 2, 3] as WeaponId[]).map((wId) => {
                const owned = hud.ownedWeapons[wId];
                const active = hud.weapon === wId;
                const short = wId === 0 ? 'MANI' : wId === 1 ? '9MM' : wId === 2 ? 'SMG' : 'POMPA';
                return (
                  <button
                    key={wId}
                    type="button"
                    tabIndex={-1}
                    disabled={!owned}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeapon(wId);
                    }}
                    className={`cursor-pointer py-1 text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                      active
                        ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                        : owned
                          ? 'bg-[#171c25] border-[#333c4d] text-[#d5dce6] hover:border-[#d99a2b]'
                          : 'bg-[#10131a] border-[#1f2530] text-[#495264] cursor-not-allowed'
                    }`}
                  >
                    [{wId + 1}] {short}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT CLUSTER: Minimap + Radio Ticker + Near Vehicle Prompt */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-2">
        {hud.nearCarPrompt && isPlaying && (
          <div className="self-start bg-[#0e1117]/90 border-l-4 border-[#e6a52e] px-3 py-1.5 text-sm font-bold uppercase tracking-wider text-[#fff8ed]">
            Premi <span className="text-[#f0b63a]">[F]</span> per salire
          </div>
        )}
        {hud.radioOn && (
          <div className="self-start bg-[#0e1117]/88 border-l-4 border-[#c9462d] px-2.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#f5e8cc]">
            RADIO · {hud.radioStation}
          </div>
        )}
        <div className="border-2 border-[#d99a2b]/75 bg-[#0e1117] p-1 shadow-[0_8px_22px_rgba(0,0,0,0.6)]">
          <Minimap layout={layout} hud={hud} />
          <div className="flex items-center justify-between px-1.5 pt-1 text-[10px] font-mono-num uppercase tracking-wider text-[#c2cad6]">
            <span>MISSIONI {hud.missionsDone}/{hud.totalMissions}</span>
            <span>PACCHI {hud.stashesFound}/{hud.totalStashes}</span>
          </div>
        </div>
      </div>

      {/* ACTIVE ROBBERY PROGRESS BAR */}
      {hud.robberyActive && isPlaying && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 w-[300px] bg-[#0e1117]/92 border-2 border-[#c9462d] p-3">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.16em] text-[#ff8e7a] mb-1.5">
            <span>RAPINA IN CORSO</span>
            <span className="font-mono-num text-[#7be08f]">+€{hud.robberyCash}</span>
          </div>
          <div className="h-2.5 bg-[#1b2029]">
            <div
              className="h-full bg-[#e6a52e]"
              style={{ width: `${Math.round(hud.robberyFrac * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* CINEMATIC BANNER (Mission Complete / Started / Stash Found) */}
      {hud.bigBanner && isPlaying && (
        <div className="fixed top-[22%] left-1/2 -translate-x-1/2 text-center pointer-events-none px-6 py-3 bg-[#0e1117]/88 border-y-2 border-[#e6a52e]">
          <div className="text-3xl sm:text-4xl font-extrabold uppercase tracking-[0.12em] text-[#f0b63a] hud-text-shadow">
            {hud.bigBanner}
          </div>
          {hud.bigBannerSub && (
            <div className="text-sm sm:text-base font-bold uppercase tracking-[0.16em] text-[#fff8ed] mt-0.5">
              {hud.bigBannerSub}
            </div>
          )}
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {hud.toast && isPlaying && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 bg-[#0e1117]/90 border border-[#d99a2b]/65 px-4 py-1.5 text-sm font-bold tracking-wide text-[#f8f3e9]">
          {hud.toast}
        </div>
      )}

      {/* NEAPOLITAN DIALOGUE SUBTITLE BAR (with Italian translation) */}
      {hud.dialogue && isPlaying && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[min(92vw,580px)] bg-[#0e1117]/92 border-l-4 border-[#e6a52e] px-4 py-2.5 shadow-[0_10px_24px_rgba(0,0,0,0.65)]">
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#f0b63a] font-extrabold">
            {hud.dialogue.speaker}
          </div>
          <div className="text-base sm:text-lg font-bold text-[#fff8ed] leading-snug">
            “{hud.dialogue.napoletano}”
          </div>
          {hud.dialogue.italiano && (
            <div className="text-xs text-[#b8c1d1] italic mt-0.5">
              {hud.dialogue.italiano}
            </div>
          )}
        </div>
      )}

      {/* ARMERIA / SHOP PANEL */}
      {hud.shopOpen && isPlaying && !hud.mapOpen && (
        <div className="fixed right-4 bottom-4 w-[310px] bg-[#0e1117]/95 border-2 border-[#e6a52e] p-3.5 pointer-events-auto shadow-[0_14px_32px_rgba(0,0,0,0.75)]">
          <div className="flex items-center justify-between border-b border-[#2e3645] pb-2 mb-2.5">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-[#f0b63a] font-bold">
                BOTTEGA CLANDESTINA
              </div>
              <div className="text-lg font-extrabold uppercase tracking-wider text-[#fff8ed]">
                ARMERIA DI NAPOLI
              </div>
            </div>
            <span className="font-mono-num text-sm font-bold text-[#7be08f]">€{hud.cash}</span>
          </div>
          <div className="flex flex-col gap-1.5">
            {SHOP_STOCK.map((item, idx) => {
              const selected = hud.shopSelected === idx;
              const canAfford = hud.cash >= item.price;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBuyShopItem(idx);
                  }}
                  className={`cursor-pointer w-full text-left px-2.5 py-2 border flex items-center justify-between transition-colors ${
                    selected
                      ? 'bg-[#262018] border-[#f0b63a]'
                      : 'bg-[#151a23] border-[#2a3140] hover:border-[#d99a2b]'
                  }`}
                >
                  <div>
                    <div className="text-sm font-extrabold uppercase tracking-wide text-[#fff8ed]">
                      [{idx + 1}] {item.name}
                    </div>
                    <div className="text-[11px] text-[#aeb8c7]">{item.role}</div>
                  </div>
                  <span
                    className={`font-mono-num text-sm font-bold ${
                      canAfford ? 'text-[#7be08f]' : 'text-[#ef6461]'
                    }`}
                  >
                    €{item.price}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 text-[11px] uppercase tracking-wider text-[#9ea8b8] text-center">
            Clicca o premi [1-5] per comprare · Allontanati per uscire
          </div>
        </div>
      )}

      {/* FULL CITY MAP & OPENSTREETMAP TERRITORY MODAL */}
      {hud.mapOpen && isPlaying && (
        <div className="fixed inset-0 z-30 bg-[#080a0f]/84 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-[#0e1117] border-2 border-[#d99a2b] p-4 max-w-[780px] w-full shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-[11px] uppercase tracking-[0.2em] text-[#f0b63a] font-bold">
                  MAPPA TATTICA OPENSTREETMAP · {hud.osmTileLabel}
                </div>
                <h2 className="text-2xl font-extrabold uppercase tracking-wider text-[#fff8ed] leading-none">
                  {hud.zoneName} ({hud.zoneProvince})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={hud.osmStatus === 'loading'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectZone(hud.zoneId, true);
                  }}
                  className="cursor-pointer bg-[#1a2634] hover:bg-[#233447] border border-[#38bdf8]/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#d9f2ff]"
                >
                  {hud.osmStatus === 'loading' ? 'Sincronizzazione...' : 'Aggiorna OSM Live'}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMap();
                  }}
                  className="cursor-pointer bg-[#1a202c] hover:bg-[#2a3345] border border-[#d99a2b] px-3.5 py-1.5 text-sm font-bold uppercase tracking-wider text-[#fff8ed]"
                >
                  Chiudi [M]
                </button>
              </div>
            </div>

            {/* Campania Territory Switcher: 5 Province/Island Tabs + Live Comune/Via Search */}
            <div className="mb-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="Province e Isole Campania">
                  {MAP_CATEGORY_TABS.map((tab) => {
                    const active = mapCategory === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setMapCategory(tab.id);
                          setMapSearch('');
                          setMapLiveResults(null);
                        }}
                        className={`cursor-pointer px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider border transition-colors ${
                          active
                            ? 'bg-[#c9462d] border-[#f0b63a] text-[#fff8ed]'
                            : 'bg-[#151a23] border-[#2e3645] text-[#aeb7c6] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleMapLiveSearch} className="flex-1 min-w-[210px] flex gap-1">
                  <input
                    type="text"
                    value={mapSearch}
                    onChange={(e) => {
                      setMapSearch(e.target.value);
                      setMapLiveResults(null);
                    }}
                    placeholder="Cerca comune, piazza o via (NA/CE)..."
                    aria-label="Cerca comune o via in Campania"
                    className="flex-1 bg-[#141922] border border-[#323c4e] focus:border-[#e6a52e] px-2.5 py-1 text-xs text-[#f4f6fa] placeholder-[#7c8799] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={mapSearching || mapSearch.trim().length < 2}
                    className="cursor-pointer px-2.5 py-1 text-xs font-bold uppercase tracking-wider bg-[#1c2838] border border-[#38bdf8]/60 text-[#d8f1ff] hover:bg-[#24354a] disabled:opacity-45"
                  >
                    {mapSearching ? '...' : 'Cerca OSM'}
                  </button>
                </form>
              </div>

              {mapSearch.trim().length > 0 ? (
                <div className="flex flex-wrap gap-1.5 max-h-[82px] overflow-y-auto">
                  {mapDisplayedSearch.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      disabled={hud.osmStatus === 'loading'}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectCustomLocation(cand);
                      }}
                      className="cursor-pointer px-2.5 py-1 text-xs font-bold bg-[#171d27] hover:bg-[#222b3a] border border-[#38bdf8]/50 text-[#e8f4ff]"
                    >
                      {cand.name} ({cand.province})
                    </button>
                  ))}
                  {mapDisplayedSearch.length === 0 && (
                    <span className="text-xs text-[#9aa5b6]">
                      Premi &ldquo;Cerca OSM&rdquo; per caricare qualsiasi strada o comune da OpenStreetMap.
                    </span>
                  )}
                </div>
              ) : (
                <div
                  className="flex flex-wrap gap-1 max-h-[82px] overflow-y-auto"
                  role="group"
                  aria-label="Cambia città Campania"
                >
                  {mapCategoryZones.map((z) => {
                    const active = hud.zoneId === z.id;
                    return (
                      <button
                        key={z.id}
                        type="button"
                        disabled={hud.osmStatus === 'loading'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectZone(z.id, false);
                        }}
                        className={`cursor-pointer px-2.5 py-1 text-xs font-bold uppercase tracking-wider border transition-colors ${
                          active
                            ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                            : 'bg-[#151a23] border-[#2e3645] text-[#cbd3df] hover:border-[#d99a2b]'
                        }`}
                      >
                        {z.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border border-[#2f394a] flex justify-center bg-[#12324a]">
              <Minimap layout={layout} hud={hud} fullMap />
            </div>

            {/* Time-of-Day, Light Weather & Quick GPS Landmark Controls */}
            <div className="mt-2.5 pt-2.5 border-t border-[#242c3b] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] uppercase tracking-wider text-[#9aa5b6] font-bold mr-1">
                  Ora:
                </span>
                {TIME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetTimeOfDay(t.id);
                    }}
                    className={`cursor-pointer px-2 py-0.5 text-[10px] font-bold uppercase border ${
                      hud.timeOfDay === t.id
                        ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                        : 'bg-[#151a23] border-[#2e3645] text-[#cbd3df]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <span className="text-[10px] uppercase tracking-wider text-[#9aa5b6] font-bold ml-2 mr-1">
                  Meteo:
                </span>
                {WEATHER_OPTIONS.map((wOpt) => (
                  <button
                    key={wOpt.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetWeather(wOpt.id);
                    }}
                    className={`cursor-pointer px-2 py-0.5 text-[10px] font-bold uppercase border ${
                      hud.weather === wOpt.id
                        ? 'bg-[#38bdf8] border-[#e0f2fe] text-[#0c1420]'
                        : 'bg-[#151a23] border-[#2e3645] text-[#cbd3df]'
                    }`}
                  >
                    {wOpt.label}
                  </button>
                ))}
              </div>

              {layout.landmarks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[#38bdf8] font-bold">
                    GPS:
                  </span>
                  {layout.landmarks.slice(0, 3).map((lm, idx) => (
                    <button
                      key={`${lm.kind}_${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onNavigateLandmark(idx);
                      }}
                      className="cursor-pointer px-2 py-0.5 text-[10px] font-bold uppercase bg-[#152536] border border-[#38bdf8]/60 text-[#d8f1ff] hover:bg-[#1d344c]"
                    >
                      {lm.name.split('—')[0].trim()}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider text-[#cfd6e2]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#facc15]" /> Missione (M)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#38bdf8]" /> GPS / Carrozzeria
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#f97316]" /> Armeria
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#4ade80]" /> Export
                </span>
              </div>
              <span className="font-mono-num text-[#f0b63a] font-bold">
                STRADE {hud.osmStreetCount} · EDIFICI {hud.osmBuildingCount} · POI {hud.osmPoiCount}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* GUIDED CAMPANIA LANDMARK TOUR MODAL */}
      {tourOpen && isPlaying && !hud.mapOpen && (
        <div className="fixed inset-0 z-30 bg-[#080a0f]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-[#0e1117] border-2 border-[#d99a2b] p-5 max-w-[660px] w-full shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between border-b border-[#2b3342] pb-2.5 mb-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#f0b63a] font-bold">
                  TOUR ARCHITETTONICO CAMPANIA 1:1
                </div>
                <h2 className="text-2xl font-extrabold uppercase tracking-wider text-[#fff8ed] leading-none mt-0.5">
                  LANDMARK OBBLIGATORI (NAPOLI · CASERTA · ISOLE)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTourOpen(false)}
                className="cursor-pointer bg-[#1a202c] hover:bg-[#2a3345] border border-[#d99a2b] px-3 py-1 text-xs font-bold uppercase text-[#fff8ed]"
              >
                Chiudi
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
              {CAMPANIA_LANDMARK_TOUR.map((stop, idx) => {
                const active = hud.tourActiveIndex === idx;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => {
                      onJumpTourStop(idx);
                      setTourOpen(false);
                    }}
                    className={`cursor-pointer text-left p-2.5 border transition-colors ${
                      active
                        ? 'bg-[#262016] border-[#f0b63a]'
                        : 'bg-[#151a23] border-[#2b3342] hover:border-[#d99a2b]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase text-[#f0b63a]">
                        {idx + 1}. {stop.title}
                      </span>
                      <span className="text-[10px] font-mono-num uppercase text-[#9eb0c4]">
                        {stop.province}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#c7cfdb] leading-snug mt-0.5">{stop.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MANDATORY OPEN-DATA & CC0 ATTRIBUTIONS MODAL */}
      {attributionOpen && isPlaying && !hud.mapOpen && (
        <div className="fixed inset-0 z-30 bg-[#080a0f]/82 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-[#0e1117] border-2 border-[#38bdf8] p-5 max-w-[600px] w-full shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
            <div className="flex items-center justify-between border-b border-[#2b3342] pb-2.5 mb-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-[#38bdf8] font-bold">
                  LICENZE &amp; FONTI GEOSPAZIALI APERTE
                </div>
                <h2 className="text-2xl font-extrabold uppercase tracking-wider text-[#fff8ed] leading-none mt-0.5">
                  ATTRIBUZIONI OBBLIGATORIE
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAttributionOpen(false)}
                className="cursor-pointer bg-[#1a202c] hover:bg-[#2a3345] border border-[#38bdf8] px-3 py-1 text-xs font-bold uppercase text-[#fff8ed]"
              >
                Chiudi
              </button>
            </div>
            <div className="flex flex-col gap-2">
              {OPEN_DATA_ATTRIBUTIONS.map((item) => (
                <div key={item.id} className="bg-[#151a23] border border-[#2a3140] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#fff8ed]">{item.source}</span>
                    <span className="font-mono-num text-[10px] font-bold uppercase text-[#f0b63a] bg-[#241f14] px-1.5 py-0.5 border border-[#d99a2b]/50">
                      {item.license}
                    </span>
                  </div>
                  <p className="text-xs text-[#c7cfdb] mt-0.5 leading-snug">{item.scope}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {hud.mode === 'paused' && (
        <div className="fixed inset-0 z-30 bg-[#080a0f]/78 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-[#0e1117] border-2 border-[#d99a2b] p-6 w-full max-w-[440px] shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex flex-col gap-5">
            <div className="border-b border-[#2b3342] pb-3">
              <div className="text-xs uppercase tracking-[0.22em] text-[#f0b63a] font-bold">
                GMM - GRAN MARIUOLO &apos;E MACHINE
              </div>
              <h2 className="text-4xl font-extrabold uppercase tracking-[0.1em] text-[#fff8ed] leading-none mt-1">
                GIOCO IN PAUSA
              </h2>
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-[0.16em] text-[#98a3b5] font-bold">
                  CONTANTI
                </div>
                <div className="font-mono-num text-xl font-bold text-[#7be08f]">€{hud.cash}</div>
              </div>
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-[0.16em] text-[#98a3b5] font-bold">
                  MISSIONI
                </div>
                <div className="font-mono-num text-xl font-bold text-[#f0b63a]">
                  {hud.missionsDone}/{hud.totalMissions}
                </div>
              </div>
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-[0.16em] text-[#98a3b5] font-bold">
                  PACCHI
                </div>
                <div className="font-mono-num text-xl font-bold text-[#fff8ed]">
                  {hud.stashesFound}/{hud.totalStashes}
                </div>
              </div>
            </div>

            {/* Live Graphics Preset Switcher */}
            <div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#d99a2b] font-bold mb-1.5">
                Profilo Grafico (cambia in tempo reale)
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PRESET_ORDER.map((id) => {
                  const cfg = GRAPHICS_PRESETS[id];
                  const selected = hud.graphicsPreset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectPreset(id);
                      }}
                      className={`cursor-pointer py-2 text-xs font-bold uppercase tracking-wider border ${
                        selected
                          ? 'bg-[#c9462d] border-[#f0b63a] text-[#fff8ed]'
                          : 'bg-[#171c25] border-[#2e3645] text-[#c2cad6] hover:border-[#d99a2b]'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#aeb8c7] mt-1.5">
                {GRAPHICS_PRESETS[hud.graphicsPreset].subtitle}
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                className="cursor-pointer w-full bg-[#e6a52e] hover:bg-[#f2b846] text-[#111318] font-extrabold text-lg uppercase tracking-[0.12em] py-2.5 border border-[#f8d78b]"
              >
                Riprendi Partita
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className="cursor-pointer bg-[#171c25] hover:bg-[#222938] text-[#fff8ed] font-bold text-sm uppercase tracking-wider py-2 border border-[#3a4457]"
                >
                  Ricomincia
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnTitle();
                  }}
                  className="cursor-pointer bg-[#171c25] hover:bg-[#222938] text-[#fff8ed] font-bold text-sm uppercase tracking-wider py-2 border border-[#3a4457]"
                >
                  Menu Principale
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DEAD / BUSTED MODAL */}
      {(hud.mode === 'dead' || hud.mode === 'busted') && (
        <div className="fixed inset-0 z-30 bg-[#080a0f]/80 flex items-center justify-center p-4 pointer-events-auto">
          <div className="bg-[#0e1117] border-2 border-[#c9462d] p-6 w-full max-w-[440px] shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex flex-col gap-4 text-center">
            <div className="text-xs uppercase tracking-[0.22em] text-[#f0b63a] font-bold">
              {hud.mode === 'dead' ? 'OSPEDALE CARDARELLI' : 'QUESTURA DI NAPOLI'}
            </div>
            <h2 className="text-5xl font-extrabold uppercase tracking-[0.12em] text-[#ef5350] leading-none">
              {hud.mode === 'dead' ? 'ATTONTATO' : 'ARRESTATO'}
            </h2>
            <p className="text-sm text-[#cfd6e2]">
              {hud.mode === 'dead'
                ? 'I medici ti hanno rimesso in piedi. Spese ospedaliere addebitate.'
                : 'La Polizia ti ha fermato e sequestrato le armi. Cauzione pagata.'}
            </p>
            <div className="grid grid-cols-3 gap-2 text-left">
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#98a3b5] font-bold">
                  MULTA / SPESE
                </div>
                <div className="font-mono-num text-lg font-bold text-[#ef6461]">-€{hud.endFee}</div>
              </div>
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#98a3b5] font-bold">
                  MISSIONI
                </div>
                <div className="font-mono-num text-lg font-bold text-[#f0b63a]">
                  {hud.missionsDone}/{hud.totalMissions}
                </div>
              </div>
              <div className="bg-[#151a23] border border-[#2a3140] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[#98a3b5] font-bold">
                  CONTANTI
                </div>
                <div className="font-mono-num text-lg font-bold text-[#7be08f]">€{hud.cash}</div>
              </div>
            </div>
            <div className="flex gap-2 mt-1">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onContinueEnd();
                }}
                className="cursor-pointer flex-1 bg-[#e6a52e] hover:bg-[#f2b846] text-[#111318] font-extrabold text-base uppercase tracking-wider py-2.5 border border-[#f8d78b]"
              >
                Continua Subito
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="cursor-pointer bg-[#171c25] hover:bg-[#222938] text-[#fff8ed] font-bold text-sm uppercase tracking-wider px-4 py-2.5 border border-[#3a4457]"
              >
                Ricomincia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
