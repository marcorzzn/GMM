import React, { useMemo, useState } from 'react';
import {
  CAMPANIA_OSM_ZONES,
  OSM_ZONE_LIST,
  filterLocalCampaniaLocations,
  searchCampaniaLocationsLive,
} from '../game/osmService';
import { GRAPHICS_PRESETS } from '../game/rules';
import type {
  CampaniaSearchCandidate,
  GraphicsPreset,
  OsmLoadStatus,
  OsmZoneCategory,
  OsmZoneId,
} from '../game/types';

interface TitleOverlayProps {
  graphicsPreset: GraphicsPreset;
  zoneId: OsmZoneId;
  zoneName: string;
  osmStatus: OsmLoadStatus;
  osmTileLabel: string;
  onStart: () => void;
  onSelectPreset: (preset: GraphicsPreset) => void;
  onSelectZone: (zoneId: OsmZoneId, forceLive?: boolean) => void;
  onSelectCustomLocation: (candidate: CampaniaSearchCandidate) => void;
}

const PRESET_ORDER: GraphicsPreset[] = ['potato2014', 'balanced', 'ultra'];

const CATEGORY_TABS: Array<{ id: OsmZoneCategory; label: string }> = [
  { id: 'napoli', label: 'Napoli' },
  { id: 'provincia_napoli', label: 'Prov. NA' },
  { id: 'caserta', label: 'Caserta' },
  { id: 'provincia_caserta', label: 'Prov. CE' },
  { id: 'isole', label: 'Isole' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  graphicsPreset,
  zoneId,
  zoneName,
  osmStatus,
  osmTileLabel,
  onStart,
  onSelectPreset,
  onSelectZone,
  onSelectCustomLocation,
}) => {
  const activeConfig = GRAPHICS_PRESETS[graphicsPreset];
  const activeZone = CAMPANIA_OSM_ZONES[zoneId];
  const [activeCategory, setActiveCategory] = useState<OsmZoneCategory>(
    activeZone?.category ?? 'napoli',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [liveResults, setLiveResults] = useState<CampaniaSearchCandidate[] | null>(null);
  const [searchingLive, setSearchingLive] = useState(false);

  const categoryZones = useMemo(
    () => OSM_ZONE_LIST.filter((z) => z.category === activeCategory),
    [activeCategory],
  );

  const localMatches = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];
    return filterLocalCampaniaLocations(trimmed).slice(0, 6);
  }, [searchQuery]);

  const displayedSearch = liveResults && searchQuery.trim().length >= 2 ? liveResults : localMatches;

  const handleLiveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    setSearchingLive(true);
    try {
      const results = await searchCampaniaLocationsLive(trimmed);
      setLiveResults(results.slice(0, 6));
    } finally {
      setSearchingLive(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8"
      style={{
        background:
          'linear-gradient(95deg, rgba(11,13,18,0.92) 0%, rgba(11,13,18,0.74) 38%, rgba(11,13,18,0.12) 68%, rgba(11,13,18,0.0) 100%)',
      }}
    >
      {/* Left-third Title Lockup & Actions */}
      <div className="my-auto max-w-[455px] pointer-events-auto flex flex-col gap-3">
        {/* Bespoke inline SVG Title Lockup: Vesuvio silhouette + GMM crest */}
        <div className="flex flex-col gap-1">
          <svg
            viewBox="0 0 420 144"
            className="w-full max-w-[395px] h-auto overflow-visible"
            role="img"
            aria-label="GMM - Gran Mariuolo 'e Machine"
          >
            <path
              d="M 4 16 L 22 4 L 398 4 L 414 18 L 414 108 L 392 128 L 18 128 L 4 114 Z"
              fill="rgba(14, 17, 23, 0.94)"
              stroke="#d99a2b"
              strokeWidth="2.5"
            />
            <path
              d="M 12 22 L 26 11 L 392 11 L 406 23 L 406 102 L 387 120 L 24 120 L 12 108 Z"
              fill="none"
              stroke="rgba(217, 154, 43, 0.35)"
              strokeWidth="1"
            />
            <path
              d="M 218 44 L 266 18 L 290 20 L 306 26 L 324 15 L 348 16 L 394 44 Z"
              fill="#b84a2d"
              fillOpacity="0.45"
            />
            <path
              d="M 218 44 L 266 18 L 290 20 L 306 26 L 324 15 L 348 16 L 394 44"
              fill="none"
              stroke="#e8a832"
              strokeWidth="1.6"
              strokeOpacity="0.88"
            />
            <circle cx="358" cy="25" r="8.5" fill="#f0b63a" fillOpacity="0.88" />
            <line x1="216" y1="48" x2="394" y2="48" stroke="#3c8db8" strokeWidth="2" />
            <line x1="242" y1="53" x2="386" y2="53" stroke="#3c8db8" strokeWidth="1" strokeOpacity="0.55" />

            <text
              x="22"
              y="82"
              fill="#f7f2e8"
              stroke="#0a0c10"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="800"
              fontSize="72"
              letterSpacing="4"
            >
              GMM
            </text>

            <rect x="24" y="89" width="168" height="4" fill="#c9462d" />
            <rect x="196" y="89" width="198" height="4" fill="#d99a2b" fillOpacity="0.5" />

            <text
              x="24"
              y="112"
              fill="#f0b63a"
              fontFamily="Barlow Condensed, sans-serif"
              fontWeight="700"
              fontSize="22"
              letterSpacing="3"
            >
              GRAN MARIUOLO &apos;E MACHINE
            </text>

            <text
              x="394"
              y="80"
              textAnchor="end"
              fill="#d7d2c8"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight="600"
              fontSize="10.5"
              letterSpacing="1.4"
            >
              NAPOLI · CASERTA · ISOLE 1:1
            </text>
          </svg>
        </div>

        {/* Primary CTA */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="cursor-pointer bg-[#e6a52e] hover:bg-[#f2b846] active:bg-[#d18f1c] text-[#111318] font-extrabold text-2xl tracking-[0.1em] uppercase px-8 py-2.5 border-2 border-[#f8d78b] shadow-[0_5px_0_#7d520e,0_12px_28px_rgba(0,0,0,0.6)] transition-transform active:translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f8d78b]"
          >
            Inizia Partita
          </button>
        </div>

        {/* OpenStreetMap 1:1 Campania Territory Selector (42 Cities + Live Search across NA/CE) */}
        <div className="bg-[#0e1117]/94 border border-[#d99a2b]/45 p-3 shadow-[0_10px_24px_rgba(0,0,0,0.6)]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs uppercase tracking-[0.16em] text-[#d99a2b] font-bold">
              Città OpenStreetMap 1:1 (NA · CE · Isole)
            </span>
            <span className="font-mono-num text-[10px] text-[#9eb0c4]">
              {osmStatus === 'loading' ? 'CARICAMENTO OSM...' : osmTileLabel}
            </span>
          </div>

          {/* 5 Category Tabs */}
          <div className="grid grid-cols-5 gap-1 mb-1.5" role="tablist" aria-label="Province e Isole">
            {CATEGORY_TABS.map((tab) => {
              const isTabActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setActiveCategory(tab.id);
                    setSearchQuery('');
                    setLiveResults(null);
                  }}
                  className={`cursor-pointer py-1 text-[10px] font-extrabold uppercase tracking-wider border transition-colors ${
                    isTabActive
                      ? 'bg-[#c9462d] border-[#f0b63a] text-[#fff8ed]'
                      : 'bg-[#151a23] border-[#2b3342] text-[#aeb7c6] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Live Search Bar for ANY Comune, Piazza, or Street in Napoli & Caserta */}
          <form onSubmit={handleLiveSearch} className="flex gap-1 mb-1.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setLiveResults(null);
              }}
              placeholder="Cerca qualsiasi comune o via di NA/CE (es. Sorrento, Aversa)..."
              aria-label="Cerca comune o strada in provincia di Napoli o Caserta"
              className="flex-1 bg-[#141922] border border-[#323c4e] focus:border-[#e6a52e] px-2 py-1 text-xs text-[#f4f6fa] placeholder-[#7c8799] focus:outline-none"
            />
            <button
              type="submit"
              disabled={searchingLive || searchQuery.trim().length < 2}
              className="cursor-pointer px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-[#1c2838] border border-[#38bdf8]/60 text-[#d8f1ff] hover:bg-[#24354a] disabled:opacity-45"
            >
              {searchingLive ? '...' : 'OSM'}
            </button>
          </form>

          {/* Search results OR scrollable category cities */}
          {searchQuery.trim().length > 0 ? (
            <div className="max-h-[96px] overflow-y-auto flex flex-col gap-1">
              {displayedSearch.length === 0 ? (
                <div className="text-[11px] text-[#9aa5b6] py-1 px-1">
                  Premi OSM per cercare strade reali su OpenStreetMap.
                </div>
              ) : (
                displayedSearch.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    disabled={osmStatus === 'loading'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectCustomLocation(cand);
                    }}
                    className="cursor-pointer text-left px-2 py-1 bg-[#171d27] hover:bg-[#222b3a] border border-[#2f3848] hover:border-[#e6a52e] flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-bold text-[#fff8ed] truncate">{cand.name}</span>
                    <span className="text-[10px] font-mono-num uppercase text-[#f0b63a] shrink-0">
                      {cand.province}
                    </span>
                  </button>
                ))
              )}
            </div>
          ) : (
            <div
              className="grid grid-cols-3 gap-1 max-h-[96px] overflow-y-auto pr-0.5"
              role="radiogroup"
              aria-label="Città e quartieri Campania"
            >
              {categoryZones.map((z) => {
                const selected = zoneId === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={osmStatus === 'loading'}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectZone(z.id, false);
                    }}
                    className={`cursor-pointer px-1.5 py-1 text-[11px] font-bold uppercase tracking-wide border truncate transition-colors ${
                      selected
                        ? 'bg-[#e6a52e] border-[#fef3c7] text-[#111318]'
                        : 'bg-[#171c25] border-[#2e3645] text-[#c7cfdb] hover:border-[#d99a2b]/70 hover:text-white'
                    }`}
                  >
                    {z.shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          <p className="mt-1.5 text-[11px] text-[#cfd5df] leading-snug">
            <span className="font-bold text-[#f0b63a]">{activeZone ? activeZone.name : zoneName}:</span>{' '}
            {activeZone
              ? activeZone.description
              : 'Mappa stradale ed edifici 1:1 generati da OpenStreetMap.'}
          </p>
        </div>

        {/* Graphics Preset Switcher (explicitly featuring Patata 2014 for low-end GPUs) */}
        <div className="bg-[#0e1117]/94 border border-[#d99a2b]/45 p-2.5 shadow-[0_10px_24px_rgba(0,0,0,0.55)]">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] uppercase tracking-[0.16em] text-[#d99a2b] font-bold">
              Profilo Grafico
            </span>
            <span className="font-mono-num text-[10px] text-[#a7b0bf]">
              {Math.round(activeConfig.renderScale * 100)}% SCALA · {activeConfig.shadows ? 'OMBRE ON' : 'OMBRE OFF'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Profilo Grafico">
            {PRESET_ORDER.map((id) => {
              const cfg = GRAPHICS_PRESETS[id];
              const selected = graphicsPreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectPreset(id);
                  }}
                  className={`cursor-pointer px-2 py-1 text-xs font-bold uppercase tracking-wider border transition-colors ${
                    selected
                      ? 'bg-[#c9462d] border-[#f0b63a] text-[#fff8ed]'
                      : 'bg-[#171c25] border-[#2e3645] text-[#c2cad6] hover:border-[#d99a2b]/70 hover:text-white'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-[#cfd5df] leading-snug tracking-wide">
            {activeConfig.subtitle}
          </p>
        </div>
      </div>

      {/* Control Hint + Mandatory Open-Data Attribution Bar */}
      <div className="w-full flex flex-col gap-1">
        <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-[0.13em] text-[#eef0f4]/90 hud-text-shadow">
          <span>
            WASD Muovi e Guida · Mouse Guarda · F Entra/Esci · Click Spara · Spazio Salta/Freno · M Mappa 1:1 · Tab Radio · Esc Pausa
          </span>
          <span className="font-mono-num text-[#f0b63a] font-semibold">
            INVIO / SPAZIO PER INIZIARE
          </span>
        </div>
        <div
          data-testid="open-data-attribution"
          className="text-[10px] text-[#c7d0de]/85 tracking-wide hud-text-shadow"
        >
          Dati mappa © OpenStreetMap contributors (ODbL) · Edifici/POI: Overture Maps Foundation (ODbL / CDLA 2.0) · Confini: ISTAT Prov. 063 NA / 061 CE (CC BY 4.0) · DEM: Copernicus GLO-30 (ESA/EU) · Audio: CC0
        </div>
      </div>
    </div>
  );
};
