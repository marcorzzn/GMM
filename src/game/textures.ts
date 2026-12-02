import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  basolato: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  travertine: THREE.CanvasTexture;
  tuffFacade: THREE.CanvasTexture;
  terracottaFacade: THREE.CanvasTexture;
  limestoneFacade: THREE.CanvasTexture;
  capriFacade: THREE.CanvasTexture;
  procidaFacade: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  fortressStone: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  containerMetal: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  bumpNoise: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x512 High-craft Campanian / Neapolitan architectural facade texture.
 * Designed for world-space UV tiling (~1 tile = 9m wide x 10.5m tall = 3 bays x 3 floors).
 */
function buildNeapolitanFacadeTexture(
  baseHex: string,
  plasterAltHex: string,
  trimHex: string,
  shutterHex: string,
  anisotropy: number,
  options?: { isGlass?: boolean; archedWindows?: boolean; weathered?: boolean },
): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  const isGlass = Boolean(options?.isGlass);
  const arched = Boolean(options?.archedWindows);
  const weathered = options?.weathered !== false;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  // Subtle horizontal stucco/stone variation bands & mottled limewash
  for (let i = 0; i < 4200; i++) {
    const x = (i * 101 + (i >> 4) * 37) % S;
    const y = (i * 193 + (i >> 3) * 19) % S;
    const w = 3 + (i % 7);
    const h = 3 + ((i >> 2) % 6);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255,255,255,0.032)'
        : i % 3 === 1
          ? 'rgba(24,16,10,0.04)'
          : plasterAltHex + '14';
    ctx.fillRect(x, y, w, h);
  }

  // Vertical pilasters / rusticated stone quoins
  if (!isGlass) {
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, 0, 10, S);
    ctx.fillRect(S - 10, 0, 10, S);
  }

  const rows = 3;
  const cols = 3;
  const rowH = S / rows;
  const colW = S / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;

    // Stringcourse (marcapiano) cornice molding + cast shadow
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, y0, S, isGlass ? 10 : 8);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, y0, S, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, y0 + (isGlass ? 10 : 8), S, 4);

    if (weathered && !isGlass) {
      // Subtle rain-drip patina under stringcourse
      const dripGrad = ctx.createLinearGradient(0, y0 + 12, 0, y0 + 28);
      dripGrad.addColorStop(0, 'rgba(30,22,15,0.12)');
      dripGrad.addColorStop(1, 'rgba(30,22,15,0)');
      ctx.fillStyle = dripGrad;
      ctx.fillRect(0, y0 + 12, S, 16);
    }

    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;

      if (isGlass) {
        const gx = x0 + 10;
        const gy = y0 + 18;
        const gw = colW - 20;
        const gh = rowH - 28;
        const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
        grad.addColorStop(0, '#5f87a6');
        grad.addColorStop(0.45, '#3b5870');
        grad.addColorStop(1, '#263a4d');
        ctx.fillStyle = grad;
        ctx.fillRect(gx, gy, gw, gh);
        // Sunlit diagonal reflection highlight
        ctx.fillStyle = 'rgba(255, 232, 195, 0.22)';
        ctx.beginPath();
        ctx.moveTo(gx + 4, gy + 4);
        ctx.lineTo(gx + gw * 0.65, gy + 4);
        ctx.lineTo(gx + gw * 0.25, gy + gh - 4);
        ctx.lineTo(gx + 4, gy + gh - 4);
        ctx.closePath();
        ctx.fill();
        // Mullions
        ctx.strokeStyle = '#25323d';
        ctx.lineWidth = 4;
        ctx.strokeRect(gx, gy, gw, gh);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx + gw * 0.5, gy);
        ctx.lineTo(gx + gw * 0.5, gy + gh);
        ctx.stroke();
      } else {
        // Tall Neapolitan French Balcony Door / Window with Piperno/Travertine frame & louvered shutters
        const wx = x0 + 44;
        const wy = y0 + 28;
        const ww = colW - 88;
        const wh = rowH - 46;

        // Carved stone architrave / window surround
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 7, wy - 8, ww + 14, wh + 14);
        // Triangular or flat baroque pediment cornice above window
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 14, wy - 14, ww + 28, 7);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(wx - 12, wy - 7, ww + 24, 3);

        // Open louvered wooden shutters (persiane napoletane)
        const shutW = 20;
        const drawShutter = (sx: number) => {
          ctx.fillStyle = shutterHex;
          ctx.fillRect(sx, wy, shutW, wh);
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx, wy, shutW, wh);
          for (let ly = wy + 6; ly < wy + wh - 4; ly += 6) {
            ctx.fillStyle = 'rgba(0,0,0,0.26)';
            ctx.fillRect(sx + 3, ly, shutW - 6, 2);
            ctx.fillStyle = 'rgba(255,255,255,0.1)';
            ctx.fillRect(sx + 3, ly + 2, shutW - 6, 1);
          }
        };
        drawShutter(wx - shutW - 4);
        drawShutter(wx + ww + 4);

        // Deep shadowed window recess & glass panes
        ctx.fillStyle = '#1b222c';
        if (arched) {
          ctx.beginPath();
          ctx.arc(wx + ww * 0.5, wy + ww * 0.5, ww * 0.5, Math.PI, 0);
          ctx.lineTo(wx + ww, wy + wh);
          ctx.lineTo(wx, wy + wh);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(wx, wy, ww, wh);
        }

        // Interior curtains / warm golden room glow or sky reflection
        const seed = r * 11 + col * 17;
        if (seed % 4 === 0) {
          const glow = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          glow.addColorStop(0, 'rgba(255, 206, 128, 0.42)');
          glow.addColorStop(1, 'rgba(180, 120, 60, 0.14)');
          ctx.fillStyle = glow;
          ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
        } else {
          const skyRefl = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          skyRefl.addColorStop(0, 'rgba(145, 185, 220, 0.28)');
          skyRefl.addColorStop(0.55, 'rgba(60, 82, 102, 0.14)');
          skyRefl.addColorStop(1, 'rgba(20, 26, 34, 0.35)');
          ctx.fillStyle = skyRefl;
          ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
        }

        // White wood window muntin bars (cross panes)
        ctx.fillStyle = '#d9d3c7';
        ctx.fillRect(wx + ww * 0.5 - 1.5, wy + 2, 3, wh - 4);
        ctx.fillRect(wx + 2, wy + wh * 0.36, ww - 4, 2.5);
        ctx.fillRect(wx + 2, wy + wh * 0.68, ww - 4, 2.5);

        // Stone balcony sill & corbels
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 16, wy + wh + 2, ww + 32, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(wx - 14, wy + wh + 10, ww + 28, 4);
        // Stone brackets (mensole)
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 10, wy + wh + 10, 7, 10);
        ctx.fillRect(wx + ww + 3, wy + wh + 10, 7, 10);

        // Wrought-iron balcony railing (ringhiera in ferro battuto)
        const railTop = wy + wh - 24;
        ctx.fillStyle = '#181a1f';
        ctx.fillRect(wx - 14, railTop, ww + 28, 3);
        ctx.fillRect(wx - 14, wy + wh - 1, ww + 28, 2.5);
        const bars = 8;
        for (let b = 0; b <= bars; b++) {
          const bx = wx - 13 + (b / bars) * (ww + 26);
          ctx.fillRect(bx, railTop, 2, 24);
        }
      }
    }
  }

  return finalizeTexture(c, true, anisotropy);
}

/**
 * Matching grayscale bump map for architectural relief (window recesses, cornices, shutter grooves).
 */
function buildFacadeBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, S, S);

  // Subtle plaster micro-grain
  for (let i = 0; i < 2000; i++) {
    const x = (i * 59) % S;
    const y = (i * 113) % S;
    ctx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#848484';
    ctx.fillRect(x, y, 2, 2);
  }

  const rows = 3;
  const cols = 3;
  const rowH = S / rows;
  const colW = S / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    // Raised cornice
    ctx.fillStyle = '#dedede';
    ctx.fillRect(0, y0, S, 5);
    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;
      const wx = x0 + 22;
      const wy = y0 + 14;
      const ww = colW - 44;
      const wh = rowH - 23;
      // Raised window frame & shutters
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(wx - 14, wy - 7, ww + 28, wh + 14);
      // Recessed window opening
      ctx.fillStyle = '#383838';
      ctx.fillRect(wx, wy, ww, wh);
      // Protruding sill
      ctx.fillStyle = '#f0f0f0';
      ctx.fillRect(wx - 8, wy + wh + 1, ww + 16, 4);
    }
  }
  return finalizeTexture(c, false, anisotropy);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1) Crisp Dark Aggregate Asphalt
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#2d3036';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const x = (i * 53 + (i >> 5) * 13) % 256;
    const y = (i * 97 + (i >> 4) * 29) % 256;
    const b = 38 + ((i * 31) % 26);
    actx.fillStyle = `rgb(${b},${b + 1},${b + 4})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear lanes
  actx.fillStyle = 'rgba(15, 17, 20, 0.28)';
  actx.fillRect(42, 0, 34, 256);
  actx.fillRect(180, 0, 34, 256);
  const asphalt = finalizeTexture(ac, true, aniso, 1, 1);

  // 2) Authentic Neapolitan Vesuvian Basolato (Large Lava-Stone Slabs)
  const [bc, bctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#3c3f46';
  bctx.fillRect(0, 0, 256, 256);
  const slabH = 32;
  const slabW = 64;
  for (let row = 0; row < 256 / slabH; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col <= 256 / slabW; col++) {
      const x = col * slabW + off;
      const y = row * slabH;
      const v = 64 + ((row * 29 + col * 43 + 17) % 24);
      bctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      bctx.fillRect(x + 2, y + 2, slabW - 4, slabH - 4);
      // Warm specular edge along top of stone slab
      bctx.fillStyle = 'rgba(215, 220, 232, 0.14)';
      bctx.fillRect(x + 2, y + 2, slabW - 4, 2);
      bctx.fillStyle = 'rgba(12, 14, 18, 0.45)';
      bctx.fillRect(x + 2, y + slabH - 3, slabW - 4, 2);
    }
  }
  const basolato = finalizeTexture(bc, true, aniso, 1, 1);

  // 3) Sidewalk / Urban Ground Paving (Warm Campanian Stone)
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#a89f91';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const off = ((y / 32) % 2) * 16;
    for (let x = -16; x < 256; x += 32) {
      const shade = 158 + ((x * 7 + y * 13 + 31) % 24);
      sctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 15})`;
      sctx.fillRect(x + off + 1, y + 1, 30, 30);
    }
  }
  sctx.strokeStyle = 'rgba(42, 36, 30, 0.32)';
  sctx.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 32) {
    sctx.beginPath();
    sctx.moveTo(0, y);
    sctx.lineTo(256, y);
    sctx.stroke();
  }
  const sidewalk = finalizeTexture(sc, true, aniso, 28, 28);

  // 4) Piazza Travertine / Monumental Stone Flagstones
  const [tc, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#d4cab8';
  tctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 64) {
      const off = ((y / 32) % 2) * 32;
      const v = 202 + ((x * 5 + y * 11) % 22);
      tctx.fillStyle = `rgb(${v},${v - 7},${v - 18})`;
      tctx.fillRect((x + off) % 256 + 1, y + 1, 62, 30);
    }
  }
  // Subtle travertine diagonal grid lines like Piazza del Plebiscito
  tctx.strokeStyle = 'rgba(85, 76, 66, 0.25)';
  tctx.lineWidth = 1.5;
  tctx.strokeRect(1, 1, 254, 254);
  const travertine = finalizeTexture(tc, true, aniso, 6, 6);

  // 5) 512x512 Architectural Facades
  const tuffFacade = buildNeapolitanFacadeTexture('#dfc295', '#c9a672', '#f0e4cf', '#395744', aniso, {
    weathered: true,
  });
  const terracottaFacade = buildNeapolitanFacadeTexture('#c87658', '#a85a40', '#efe0cc', '#344c40', aniso, {
    weathered: true,
  });
  const limestoneFacade = buildNeapolitanFacadeTexture('#e2dacb', '#cfc4b0', '#f4efe6', '#465460', aniso, {
    archedWindows: true,
  });
  const capriFacade = buildNeapolitanFacadeTexture('#f5f1e7', '#e7e0d0', '#ffffff', '#2e6f8e', aniso, {
    archedWindows: true,
    weathered: false,
  });
  const procidaFacade = buildNeapolitanFacadeTexture('#f0d8be', '#e8c4a4', '#fff6eb', '#3b6b59', aniso, {
    archedWindows: true,
    weathered: false,
  });
  const glassFacade = buildNeapolitanFacadeTexture('#4a6274', '#394f60', '#9ab0bf', '#2a3c48', aniso, {
    isGlass: true,
  });
  const facadeBump = buildFacadeBumpTexture(aniso);

  // 6) Fortress Ashlar Stone (Castel dell'Ovo, Maschio Angioino, Castello Aragonese)
  const [fc, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#8b7555';
  fctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const off = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + off;
      const v = 128 + ((row * 31 + col * 19) % 36);
      fctx.fillStyle = `rgb(${v},${Math.round(v * 0.85)},${Math.round(v * 0.64)})`;
      fctx.fillRect(x + 1, y + 1, 30, 14);
      fctx.fillStyle = 'rgba(255,240,210,0.12)';
      fctx.fillRect(x + 1, y + 1, 30, 2);
    }
  }
  const fortressStone = finalizeTexture(fc, true, aniso, 2, 2);

  // 7) Shipping Container Corrugated Metal
  const [cc, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#d4d8dc';
  cctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    cctx.fillStyle = 'rgba(0,0,0,0.22)';
    cctx.fillRect(x, 0, 3, 128);
    cctx.fillStyle = 'rgba(255,255,255,0.16)';
    cctx.fillRect(x + 3, 0, 2, 128);
  }
  cctx.strokeStyle = 'rgba(0,0,0,0.35)';
  cctx.lineWidth = 4;
  cctx.strokeRect(2, 2, 124, 124);
  const containerMetal = finalizeTexture(cc, true, aniso, 1, 1);

  // 8) Terracotta Mediterranean Roof Tiles (Coppi Napoletani)
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#9a4a33';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 20) {
    for (let x = 0; x < 256; x += 16) {
      const shade = 144 + ((x * 5 + y * 9) % 34);
      rctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.49)},${Math.round(shade * 0.34)})`;
      rctx.fillRect(x + 1, y + 1, 13, 17);
      rctx.fillStyle = 'rgba(255,210,175,0.16)';
      rctx.fillRect(x + 3, y + 1, 4, 16);
      rctx.fillStyle = 'rgba(0,0,0,0.26)';
      rctx.fillRect(x, y + 17, 16, 3);
    }
  }
  const roofTile = finalizeTexture(rc, true, aniso, 2, 2);

  // 9) Linear Bump / Wave Normal-Relief Texture for Golfo di Napoli Sea
  const [wc, wctx] = makeCanvas(256, 256);
  const wimg = wctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const w1 = Math.sin(u * 4 + Math.cos(v * 3) * 0.7);
      const w2 = Math.cos(v * 6 - Math.sin(u * 5) * 0.5);
      const w3 = Math.sin((u + v) * 9) * 0.45;
      const val = Math.floor(((w1 + w2 + w3) / 4.9 + 0.5) * 255);
      const idx = (y * 256 + x) * 4;
      wimg.data[idx] = val;
      wimg.data[idx + 1] = val;
      wimg.data[idx + 2] = val;
      wimg.data[idx + 3] = 255;
    }
  }
  wctx.putImageData(wimg, 0, 0);
  const waterBump = finalizeTexture(wc, false, aniso, 28, 28);

  // 10) Generic micro-relief linear bump noise
  const [nc, nctx] = makeCanvas(128, 128);
  const nimg = nctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const v = 100 + ((i * 2654435761) >>> 25);
    nimg.data[i * 4] = v;
    nimg.data[i * 4 + 1] = v;
    nimg.data[i * 4 + 2] = v;
    nimg.data[i * 4 + 3] = 255;
  }
  nctx.putImageData(nimg, 0, 0);
  const bumpNoise = finalizeTexture(nc, false, aniso, 6, 6);

  return {
    asphalt,
    basolato,
    sidewalk,
    travertine,
    tuffFacade,
    terracottaFacade,
    limestoneFacade,
    capriFacade,
    procidaFacade,
    glassFacade,
    fortressStone,
    facadeBump,
    containerMetal,
    roofTile,
    waterBump,
    bumpNoise,
    dispose: () => {
      asphalt.dispose();
      basolato.dispose();
      sidewalk.dispose();
      travertine.dispose();
      tuffFacade.dispose();
      terracottaFacade.dispose();
      limestoneFacade.dispose();
      capriFacade.dispose();
      procidaFacade.dispose();
      glassFacade.dispose();
      fortressStone.dispose();
      facadeBump.dispose();
      containerMetal.dispose();
      roofTile.dispose();
      waterBump.dispose();
      bumpNoise.dispose();
    },
  };
}
