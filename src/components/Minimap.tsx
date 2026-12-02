import React, { useEffect, useRef } from 'react';
import { campaniaCoastZ } from '../game/campaniaWorld';
import type { CityLayout } from '../game/cityLayout';
import { WORLD_HALF, coastZAtX } from '../game/rules';
import type { HudSnapshot } from '../game/types';

interface MinimapProps {
  layout: CityLayout;
  hud: HudSnapshot;
  fullMap?: boolean;
}

export const Minimap: React.FC<MinimapProps> = ({ layout, hud, fullMap = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Base Tyrrhenian sea fill
    ctx.fillStyle = '#12324a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();

    const halfX = layout.worldHalfX ?? WORLD_HALF;
    const minZ = layout.worldMinZ ?? -WORLD_HALF;
    const maxZ = layout.worldMaxZ ?? WORLD_HALF;
    const spanX = halfX * 2;
    const spanZ = maxZ - minZ;
    const midZ = (minZ + maxZ) * 0.5;

    if (fullMap) {
      const pad = 24;
      const topBar = 24;
      const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2 - topBar) / spanZ);
      ctx.translate(w * 0.5, h * 0.5 + topBar * 0.45);
      ctx.scale(scale, scale);
      ctx.translate(0, -midZ);
    } else {
      const range = 148;
      const scale = (w * 0.5) / range;
      ctx.translate(w * 0.5, h * 0.5);
      // Rotate radar so player's camera forward is UP
      ctx.rotate(hud.camYaw - Math.PI);
      ctx.scale(scale, scale);
      ctx.translate(-hud.playerX, -hud.playerZ);
    }

    // Terrain fill by continuous Campania world or standalone coastMode
    if (layout.isContinuousWorld) {
      ctx.fillStyle = '#252b34';
      ctx.beginPath();
      ctx.moveTo(-halfX, minZ);
      ctx.lineTo(halfX, minZ);
      for (let x = halfX; x >= -halfX; x -= 24) {
        ctx.lineTo(x, campaniaCoastZ(x));
      }
      ctx.closePath();
      ctx.fill();

      // Castel dell'Ovo & Gulf Islands (Capri, Ischia, Procida) + scenic bridges
      const islands: Array<[number, number, number]> = [
        [-95, 224, 34],
        [160, 430, 86],
        [-360, 360, 74],
        [-560, 410, 92],
      ];
      ctx.fillStyle = '#2f3742';
      for (const [ix, iz, ir] of islands) {
        ctx.beginPath();
        ctx.arc(ix, iz, ir, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (layout.coastMode === 'island') {
      const r = layout.islandRadius ?? 168;
      ctx.fillStyle = '#2d333c';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b7e6a';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (layout.coastMode === 'inland') {
      ctx.fillStyle = '#252b34';
      ctx.fillRect(-WORLD_HALF, -WORLD_HALF, WORLD_HALF * 2, WORLD_HALF * 2);
    } else {
      ctx.fillStyle = '#252b34';
      ctx.beginPath();
      ctx.moveTo(-WORLD_HALF, -WORLD_HALF);
      ctx.lineTo(WORLD_HALF, -WORLD_HALF);
      for (let x = WORLD_HALF; x >= -WORLD_HALF; x -= 12) {
        ctx.lineTo(x, coastZAtX(x));
      }
      ctx.closePath();
      ctx.fill();
    }

    // OSM Parks
    if (layout.osmParks && layout.osmParks.length > 0) {
      ctx.fillStyle = '#2a4f38';
      for (const pk of layout.osmParks) {
        ctx.fillRect(pk.x - pk.w * 0.5, pk.z - pk.d * 0.5, pk.w, pk.d);
      }
    }

    // True 1:1 OpenStreetMap Piazze (travertine paving polygons)
    if (layout.plazas && layout.plazas.length > 0) {
      ctx.fillStyle = '#756c5d';
      ctx.strokeStyle = '#9b8f7a';
      ctx.lineWidth = 1.6;
      for (const pl of layout.plazas) {
        if (pl.footprint.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(pl.footprint[0].x, pl.footprint[0].z);
        for (let i = 1; i < pl.footprint.length; i++) {
          ctx.lineTo(pl.footprint[i].x, pl.footprint[i].z);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Legacy grid fallback roads (only when no OSM polylines)
    if (!layout.osmRoads || layout.osmRoads.length === 0) {
      ctx.fillStyle = '#404854';
      const rw = layout.roadHalfWidth * 2;
      for (const rx of layout.roadXs) {
        const cz = coastZAtX(rx);
        ctx.fillRect(rx - layout.roadHalfWidth, -WORLD_HALF, rw, cz + WORLD_HALF);
      }
      for (const rz of layout.roadZs) {
        ctx.fillRect(-WORLD_HALF, rz - layout.roadHalfWidth, WORLD_HALF * 2, rw);
      }
    }

    // Real 1:1 OpenStreetMap polylines (basolato, pedestrian & asphalt)
    if (layout.osmRoads && layout.osmRoads.length > 0) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of layout.osmRoads) {
        if (road.points.length < 2) continue;
        ctx.strokeStyle =
          road.surface === 'pedestrian'
            ? '#645d52'
            : road.surface === 'basolato'
              ? '#505763'
              : '#444d5b';
        ctx.lineWidth = Math.max(3.6, road.width);
        ctx.beginPath();
        ctx.moveTo(road.points[0].x, road.points[0].z);
        for (let i = 1; i < road.points.length; i++) {
          ctx.lineTo(road.points[i].x, road.points[i].z);
        }
        ctx.stroke();
      }
    }

    // True 1:1 Extruded Polygon Buildings
    for (const b of layout.buildings) {
      if (b.style === 'palace') ctx.fillStyle = '#c0a372';
      else if (b.style === 'fortress') ctx.fillStyle = '#85705a';
      else if (b.style === 'glass') ctx.fillStyle = '#4b6c88';
      else if (b.style === 'terracotta') ctx.fillStyle = '#8d5542';
      else if (b.style === 'capri_white') ctx.fillStyle = '#d8d2c7';
      else if (b.style === 'procida_pastel') ctx.fillStyle = '#d48a78';
      else if (b.style === 'limestone') ctx.fillStyle = '#a49b8c';
      else ctx.fillStyle = '#6c665d';

      if (b.footprint && b.footprint.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(b.footprint[0].x, b.footprint[0].z);
        for (let i = 1; i < b.footprint.length; i++) {
          ctx.lineTo(b.footprint[i].x, b.footprint[i].z);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
      }
    }

    // Glowing A* OSM GPS Navigation Route Polyline
    if (hud.gpsRoute && hud.gpsRoute.points.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = fullMap ? 4.5 : 3.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hud.gpsRoute.points[0].x, hud.gpsRoute.points[0].z);
      for (let i = 1; i < hud.gpsRoute.points.length; i++) {
        ctx.lineTo(hud.gpsRoute.points[i].x, hud.gpsRoute.points[i].z);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Hero Landmarks on Map (golden architectural diamonds)
    const iconScale = fullMap && layout.isContinuousWorld ? 2.4 : 1;
    for (const lm of layout.landmarks) {
      ctx.save();
      ctx.translate(lm.x, lm.z);
      ctx.fillStyle = '#f0b63a';
      ctx.strokeStyle = '#0a0c10';
      ctx.lineWidth = 1.6 * iconScale;
      const r = (fullMap ? 7 : 5) * iconScale;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Police search radius when heatSearch > 0
    if (hud.heat > 0 && hud.heatSearch > 0) {
      ctx.beginPath();
      ctx.arc(hud.lastSeenX, hud.lastSeenZ, 52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 130, 246, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.75)';
      ctx.lineWidth = fullMap ? 2.6 : 2.0;
      ctx.stroke();
    }

    // Blips (hospitals, questura, shops, pickups, cops, heli)
    for (const blip of hud.blips) {
      if (blip.kind === 'hospital') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(blip.x - 4.5, blip.z - 4.5, 9, 9);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(blip.x - 3.2, blip.z - 1.1, 6.4, 2.2);
        ctx.fillRect(blip.x - 1.1, blip.z - 3.2, 2.2, 6.4);
      } else if (blip.kind === 'questura') {
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(blip.x - 4.5, blip.z - 4.5, 9, 9);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(blip.x - 1.5, blip.z - 1.5, 3, 3);
      } else if (blip.kind === 'shop') {
        ctx.fillStyle = blip.cooled ? '#64748b' : '#22c55e';
        ctx.beginPath();
        ctx.arc(blip.x, blip.z, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.kind === 'cop') {
        ctx.fillStyle = blip.searching ? '#38bdf8' : '#ef4444';
        ctx.beginPath();
        ctx.arc(blip.x, blip.z, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (blip.kind === 'heli') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(blip.x, blip.z, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (fullMap) {
        ctx.fillStyle =
          blip.kind === 'pickup_hp'
            ? '#ef4444'
            : blip.kind === 'pickup_armor'
              ? '#38bdf8'
              : '#f59e0b';
        ctx.beginPath();
        ctx.arc(blip.x, blip.z, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Active world markers (mission M, target, gun shop, respray, export)
    for (const mk of hud.markers) {
      const col =
        mk.kind === 'mission'
          ? '#facc15'
          : mk.kind === 'target'
            ? '#ef4444'
            : mk.kind === 'shop'
              ? '#f97316'
              : mk.kind === 'respray'
                ? '#38bdf8'
                : '#4ade80';
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(mk.x, mk.z, fullMap ? 7.5 : 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0a0c10';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Player chevron
    ctx.save();
    ctx.translate(hud.playerX, hud.playerZ);
    ctx.rotate(-hud.playerYaw + Math.PI);
    const pScale = fullMap && layout.isContinuousWorld ? 2.8 : 1;
    ctx.scale(pScale, pScale);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0a0c10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Real Street, Piazza & Monument Labels on Full Map
    if (fullMap) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lblScale = layout.isContinuousWorld ? 3.2 : 1;

      if (!layout.isContinuousWorld && layout.osmRoads) {
        const seenRoads = new Set<string>();
        ctx.font = '700 8.5px "Barlow Condensed", sans-serif';
        for (const r of layout.osmRoads) {
          if (!r.name || seenRoads.has(r.name) || r.points.length < 2) continue;
          if (r.highway !== 'primary' && r.highway !== 'secondary' && seenRoads.size >= 8) continue;
          seenRoads.add(r.name);
          const mid = r.points[Math.floor(r.points.length / 2)];
          ctx.fillStyle = 'rgba(10,12,16,0.82)';
          ctx.fillText(r.name.toUpperCase(), mid.x + 1, mid.z + 1);
          ctx.fillStyle = '#cfd8e4';
          ctx.fillText(r.name.toUpperCase(), mid.x, mid.z);
        }
      }

      // Landmark names with clean non-overlapping offsets & subtle backing plate
      const fontPx = Math.round(9.5 * lblScale);
      ctx.font = `800 ${fontPx}px "Barlow Condensed", sans-serif`;
      for (const lm of layout.landmarks) {
        const label =
          lm.kind === 'plebiscito_basilica'
            ? 'PLEBISCITO'
            : lm.kind === 'palazzo_reale'
              ? 'PALAZZO REALE'
              : lm.name.split('—')[0].trim().toUpperCase();
        if (layout.isContinuousWorld && lm.kind === 'palazzo_reale') continue; // avoid overlap with Plebiscito
        const dy = (lm.kind === 'palazzo_reale' ? 16 : -14) * lblScale;
        const tw = ctx.measureText(label).width + 10 * lblScale;
        const th = 13 * lblScale;
        ctx.fillStyle = 'rgba(10, 12, 18, 0.86)';
        ctx.fillRect(lm.x - tw * 0.5, lm.z + dy - th * 0.5, tw, th);
        ctx.fillStyle = '#f8d477';
        ctx.fillText(label, lm.x, lm.z + dy);
      }

      // Zone header title drawn cleanly in screen-space top bar after ctx.restore()
    }

    ctx.restore();

    if (fullMap) {
      const zoneTitle = layout.isContinuousWorld
        ? 'MONDO CONTINUO CAMPANIA — NAPOLI · CASERTA · VESUVIO · ISOLE'
        : `${layout.zoneMeta.name.toUpperCase()} (${layout.zoneMeta.province.toUpperCase()})`;
      ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
      ctx.fillRect(0, 0, w, 24);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 12.5px "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#fff5e0';
      ctx.fillText(zoneTitle, w * 0.5, 12.5);
    }

    // North needle indicator on corner radar
    if (!fullMap) {
      const nx = w * 0.5 + Math.sin(hud.camYaw - Math.PI) * (w * 0.43);
      const ny = h * 0.5 - Math.cos(hud.camYaw - Math.PI) * (h * 0.43);
      ctx.fillStyle = '#0e1117';
      ctx.beginPath();
      ctx.arc(nx, ny, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d99a2b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#f0b63a';
      ctx.font = '700 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', nx, ny + 0.5);
    }
  }, [layout, hud, fullMap]);

  return (
    <canvas
      ref={canvasRef}
      width={fullMap ? 560 : 176}
      height={fullMap ? 560 : 176}
      className={fullMap ? 'w-full max-w-[540px] h-auto block bg-[#12324a]' : 'w-[164px] h-[164px] sm:w-[176px] sm:h-[176px] block bg-[#12324a]'}
      aria-label={fullMap ? 'Mappa tattica 1:1 Napoli e Caserta' : 'Radar stradale di quartiere'}
    />
  );
};
