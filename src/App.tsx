import React, { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { TitleOverlay } from './components/TitleOverlay';
import type { CityLayout } from './game/cityLayout';
import { GmmEngine } from './game/engine';
import type {
  CampaniaSearchCandidate,
  GraphicsPreset,
  HudSnapshot,
  OsmZoneId,
  TimeOfDay,
  WeaponId,
  WeatherKind,
} from './game/types';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GmmEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [layout, setLayout] = useState<CityLayout | null>(null);

  // Mount WebGLRenderer and 3D world ONCE so HUD updates never tear down the canvas
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GmmEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      (nextLayout) => {
        setLayout(nextLayout);
      },
    );
    engineRef.current = engine;
    setLayout(engine.getCityLayout());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => engineRef.current?.startGame();
  const handleTogglePause = () => engineRef.current?.togglePause();
  const handleRestart = () => engineRef.current?.restartGame();
  const handleReturnTitle = () => engineRef.current?.returnToTitle();
  const handleContinueEnd = () => engineRef.current?.continueFromEndState();
  const handleToggleMap = () => engineRef.current?.toggleMap();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleToggleRadio = () => engineRef.current?.toggleRadio();
  const handleBuyShopItem = (index: number) => engineRef.current?.buyShopItem(index);
  const handleSelectWeapon = (w: WeaponId) => engineRef.current?.selectWeapon(w);
  const handleSelectPreset = (preset: GraphicsPreset) => engineRef.current?.applyGraphicsPreset(preset);
  const handleSelectZone = (zoneId: OsmZoneId, forceLive = false) => {
    void engineRef.current?.loadOsmZone(zoneId, forceLive);
  };
  const handleSelectCustomLocation = (candidate: CampaniaSearchCandidate) => {
    void engineRef.current?.loadCustomLocation(candidate);
  };
  const handleSetTimeOfDay = (tod: TimeOfDay) => engineRef.current?.setTimeOfDay(tod);
  const handleSetWeather = (weather: WeatherKind) => engineRef.current?.setWeather(weather);
  const handleNavigateLandmark = (idx: number) => engineRef.current?.navigateToLandmark(idx);
  const handleClearGps = () => engineRef.current?.clearGpsRoute();
  const handleJumpTourStop = (idx: number) => {
    void engineRef.current?.jumpToTourStop(idx);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0a0c10]">
      {/* Isolated WebGL canvas mount — sibling to all React HUD overlays */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {hud && hud.mode === 'title' && (
        <TitleOverlay
          graphicsPreset={hud.graphicsPreset}
          zoneId={hud.zoneId}
          zoneName={hud.zoneName}
          osmStatus={hud.osmStatus}
          osmTileLabel={hud.osmTileLabel}
          onStart={handleStart}
          onSelectPreset={handleSelectPreset}
          onSelectZone={handleSelectZone}
          onSelectCustomLocation={handleSelectCustomLocation}
        />
      )}

      {hud && layout && hud.mode !== 'title' && (
        <GameHud
          hud={hud}
          layout={layout}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
          onContinueEnd={handleContinueEnd}
          onToggleMap={handleToggleMap}
          onToggleMute={handleToggleMute}
          onToggleRadio={handleToggleRadio}
          onBuyShopItem={handleBuyShopItem}
          onSelectWeapon={handleSelectWeapon}
          onSelectPreset={handleSelectPreset}
          onSelectZone={handleSelectZone}
          onSelectCustomLocation={handleSelectCustomLocation}
          onSetTimeOfDay={handleSetTimeOfDay}
          onSetWeather={handleSetWeather}
          onNavigateLandmark={handleNavigateLandmark}
          onClearGps={handleClearGps}
          onJumpTourStop={handleJumpTourStop}
        />
      )}
    </main>
  );
};

export default App;
