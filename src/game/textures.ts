import * as THREE from 'three';

export interface ProceduralTextures {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  basolato: THREE.CanvasTexture;
  basolatoNormal: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  travertine: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  tuffFacade: THREE.CanvasTexture;
  terracottaFacade: THREE.CanvasTexture;
  limestoneFacade: THREE.CanvasTexture;
  capriFacade: THREE.CanvasTexture;
  procidaFacade: THREE.CanvasTexture;
  glassFacade: THREE.CanvasTexture;
  shopfrontFacade: THREE.CanvasTexture;
  fortressStone: THREE.CanvasTexture;
  facadeBump: THREE.CanvasTexture;
  facadeNormal: THREE.CanvasTexture;
  containerMetal: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  bumpNoise: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function hash2d(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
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
 * Generates a real tangent-space RGB Normal Map from a grayscale height canvas using Sobel convolution.
 * Gives crisp directional sunlight bevels on basolato stones, windows, cornices, ashlar, and sea waves.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hctx = heightCanvas.getContext('2d')!;
  const src = hctx.getImageData(0, 0, w, h).data;

  const [nc, nctx] = makeCanvas(w, h);
  const dst = nctx.createImageData(w, h);

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst.data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst.data[idx + 3] = 255;
    }
  }
  nctx.putImageData(dst, 0, 0);
  return finalizeTexture(nc, false, anisotropy, repeatX, repeatY);
}

/**
 * 512x512 Photorealistic Campanian / Neapolitan Architectural Facade Texture.
 * Features weathered limewash stucco patina, baked ambient occlusion under cornices & balconies,
 * deeply recessed reflective glass windows, weathered wooden persiane shutters, and piperno stone trim.
 * Mapped in world meters (~1 tile = 9m wide x 10.5m tall = 3 bays x 3 stories).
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

  // 1) Natural mottled Mediterranean limewash stucco + aged mineral stains
  for (let i = 0; i < 6500; i++) {
    const x = (i * 101 + (i >> 4) * 37) % S;
    const y = (i * 193 + (i >> 3) * 19) % S;
    const w = 2 + (i % 9);
    const h = 2 + ((i >> 2) % 8);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(255,250,242,0.036)'
        : i % 4 === 1
          ? 'rgba(32,20,12,0.048)'
          : i % 4 === 2
            ? plasterAltHex + '1d'
            : 'rgba(18,16,14,0.025)';
    ctx.fillRect(x, y, w, h);
  }

  // Subtle vertical weathered plaster streaking & corner rustication (bugnato)
  if (!isGlass) {
    for (let x = 0; x < S; x += 16) {
      const a = 0.015 + hash2d(x, 7) * 0.03;
      ctx.fillStyle = `rgba(38,28,20,${a.toFixed(3)})`;
      ctx.fillRect(x, 0, 5, S);
    }
    // Corner rusticated piperno quoins
    for (let y = 0; y < S; y += 22) {
      const qW = (y / 22) % 2 === 0 ? 12 : 8;
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, qW, 20);
      ctx.fillRect(S - qW, y, qW, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, qW, 2);
      ctx.fillRect(S - qW, y, qW, 2);
    }
  }

  const rows = 3;
  const cols = 3;
  const rowH = S / rows;
  const colW = S / cols;

  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;

    // Carved stringcourse (marcapiano) cornice molding + deep baked AO cast shadow
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, y0, S, isGlass ? 10 : 9);
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fillRect(0, y0, S, 2);
    ctx.fillStyle = 'rgba(15,12,10,0.34)';
    ctx.fillRect(0, y0 + (isGlass ? 10 : 9), S, 5);

    if (weathered && !isGlass) {
      const dripGrad = ctx.createLinearGradient(0, y0 + 13, 0, y0 + 38);
      dripGrad.addColorStop(0, 'rgba(32,24,18,0.16)');
      dripGrad.addColorStop(1, 'rgba(32,24,18,0)');
      ctx.fillStyle = dripGrad;
      ctx.fillRect(0, y0 + 13, S, 25);
    }

    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;
      const seed = r * 19 + col * 31;

      if (isGlass) {
        const gx = x0 + 9;
        const gy = y0 + 16;
        const gw = colW - 18;
        const gh = rowH - 24;
        const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
        grad.addColorStop(0, '#5a7e99');
        grad.addColorStop(0.45, '#30495e');
        grad.addColorStop(1, '#1c2b3a');
        ctx.fillStyle = grad;
        ctx.fillRect(gx, gy, gw, gh);
        // Subtle interior ceiling strip & reflections
        ctx.fillStyle = 'rgba(255, 228, 185, 0.16)';
        ctx.fillRect(gx + 6, gy + 10, gw - 12, 8);
        ctx.fillStyle = 'rgba(195, 224, 248, 0.18)';
        ctx.beginPath();
        ctx.moveTo(gx + 3, gy + 3);
        ctx.lineTo(gx + gw * 0.62, gy + 3);
        ctx.lineTo(gx + gw * 0.22, gy + gh - 3);
        ctx.lineTo(gx + 3, gy + gh - 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1f2832';
        ctx.lineWidth = 4;
        ctx.strokeRect(gx, gy, gw, gh);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx + gw * 0.5, gy);
        ctx.lineTo(gx + gw * 0.5, gy + gh);
        ctx.stroke();
      } else {
        // Tall Neapolitan French Balcony Door / Window with carved Piperno surround & louvered shutters
        const wx = x0 + 44;
        const wy = y0 + 28;
        const ww = colW - 88;
        const wh = rowH - 46;

        // Baked soft AO shadow around stone surround
        ctx.fillStyle = 'rgba(14,10,8,0.18)';
        ctx.fillRect(wx - 11, wy - 10, ww + 24, wh + 20);

        // Carved stone architrave / window surround
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 7, wy - 8, ww + 14, wh + 14);
        // Baroque pediment cornice above window + deep underside shadow
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 15, wy - 15, ww + 30, 7);
        ctx.fillStyle = 'rgba(12,8,6,0.32)';
        ctx.fillRect(wx - 13, wy - 8, ww + 26, 4);

        // Open or half-closed louvered wooden shutters (persiane napoletane)
        const shutW = 21;
        const drawShutter = (sx: number, closedFrac = 0) => {
          const wActual = closedFrac > 0 ? ww * 0.48 : shutW;
          ctx.fillStyle = shutterHex;
          ctx.fillRect(sx, wy, wActual, wh);
          ctx.strokeStyle = 'rgba(0,0,0,0.42)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx, wy, wActual, wh);
          for (let ly = wy + 5; ly < wy + wh - 4; ly += 5) {
            ctx.fillStyle = 'rgba(0,0,0,0.30)';
            ctx.fillRect(sx + 3, ly, wActual - 6, 2);
            ctx.fillStyle = 'rgba(255,255,255,0.09)';
            ctx.fillRect(sx + 3, ly + 2, wActual - 6, 1);
          }
        };

        const shutterClosed = seed % 7 === 0;
        if (shutterClosed) {
          drawShutter(wx, 1);
          drawShutter(wx + ww * 0.52, 1);
        } else {
          drawShutter(wx - shutW - 4);
          drawShutter(wx + ww + 4);

          // Deep shadowed window recess & reflective glass panes
          ctx.fillStyle = '#141920';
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

          // Realistic depth: interior room / warm lamp / Mediterranean sky reflection
          if (seed % 5 === 0) {
            const glow = ctx.createLinearGradient(wx, wy, wx, wy + wh);
            glow.addColorStop(0, 'rgba(255, 202, 122, 0.44)');
            glow.addColorStop(0.7, 'rgba(145, 92, 46, 0.22)');
            glow.addColorStop(1, 'rgba(35, 22, 14, 0.42)');
            ctx.fillStyle = glow;
            ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
          } else {
            const skyRefl = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
            skyRefl.addColorStop(0, 'rgba(138, 178, 212, 0.30)');
            skyRefl.addColorStop(0.5, 'rgba(42, 60, 78, 0.16)');
            skyRefl.addColorStop(1, 'rgba(14, 18, 24, 0.46)');
            ctx.fillStyle = skyRefl;
            ctx.fillRect(wx + 4, wy + 4, ww - 8, wh - 8);
            // Subtle white linen curtain edge inside some windows
            if (seed % 3 === 0) {
              ctx.fillStyle = 'rgba(235, 228, 215, 0.22)';
              ctx.fillRect(wx + 4, wy + 4, ww * 0.24, wh - 8);
            }
          }

          // Aged wood window muntin bars (cross panes)
          ctx.fillStyle = '#cfc6b8';
          ctx.fillRect(wx + ww * 0.5 - 1.5, wy + 2, 3, wh - 4);
          ctx.fillRect(wx + 2, wy + wh * 0.35, ww - 4, 2.5);
          ctx.fillRect(wx + 2, wy + wh * 0.68, ww - 4, 2.5);
        }

        // Stone balcony sill & corbels + dark AO shadow cast downward on stucco!
        const balcShadow = ctx.createLinearGradient(0, wy + wh + 8, 0, wy + wh + 28);
        balcShadow.addColorStop(0, 'rgba(15,10,8,0.34)');
        balcShadow.addColorStop(1, 'rgba(15,10,8,0)');
        ctx.fillStyle = balcShadow;
        ctx.fillRect(wx - 16, wy + wh + 8, ww + 32, 20);

        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 16, wy + wh + 2, ww + 32, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.fillRect(wx - 14, wy + wh + 10, ww + 28, 4);
        // Stone brackets (mensole)
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 10, wy + wh + 10, 7, 10);
        ctx.fillRect(wx + ww + 3, wy + wh + 10, 7, 10);

        // Wrought-iron balcony railing (ringhiera in ferro battuto)
        const railTop = wy + wh - 24;
        ctx.fillStyle = '#15171b';
        ctx.fillRect(wx - 14, railTop, ww + 28, 3);
        ctx.fillRect(wx - 14, wy + wh - 1, ww + 28, 2.5);
        const bars = 9;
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
 * Ground-floor Neapolitan street-level storefront / piperno plinth texture:
 * Arched stone shop portals, warm illuminated cafés/pizzerie, rolled shutters,
 * striped fabric awnings, and heavy contact ambient occlusion at sidewalk level.
 */
function buildShopfrontTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S, S);
  // Piperno volcanic stone ashlar base
  ctx.fillStyle = '#5e5a54';
  ctx.fillRect(0, 0, S, S);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 10; col++) {
      const x = col * 64 + off;
      const v = 88 + Math.floor(hash2d(col + 10, row) * 26);
      ctx.fillStyle = `rgb(${v},${v - 3},${v - 7})`;
      ctx.fillRect(x + 2, y + 2, 60, 28);
      ctx.fillStyle = 'rgba(255,248,238,0.08)';
      ctx.fillRect(x + 2, y + 2, 60, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x + 2, y + 28, 60, 2);
    }
  }

  // 3 street-level bays: [0] Warm Bar/Pizzeria window, [1] Grand wooden palazzo portone, [2] Bottega with awning
  const colW = S / 3;
  const awningColors = ['#8f2b24', '#244b3c', '#1f3d64'];
  for (let i = 0; i < 3; i++) {
    const x0 = i * colW + 18;
    const w = colW - 36;
    const topY = 96;
    const h = S - topY - 12;

    // Carved stone arch frame
    ctx.fillStyle = '#c8bfb0';
    ctx.fillRect(x0 - 8, topY - 10, w + 16, h + 10);

    if (i === 1) {
      // Grand Neapolitan dark-oak wooden palazzo carriage door (portone)
      ctx.fillStyle = '#3a271b';
      ctx.fillRect(x0, topY, w, h);
      ctx.strokeStyle = '#22150d';
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + 6, topY + 10, w * 0.5 - 9, h - 18);
      ctx.strokeRect(x0 + w * 0.5 + 3, topY + 10, w * 0.5 - 9, h - 18);
      // Brass knockers & stone keystone
      ctx.fillStyle = '#b9934c';
      ctx.fillRect(x0 + w * 0.5 - 12, topY + h * 0.55, 6, 12);
      ctx.fillRect(x0 + w * 0.5 + 6, topY + h * 0.55, 6, 12);
    } else {
      // Warm illuminated shop/bar vitrine
      const g = ctx.createLinearGradient(x0, topY, x0, topY + h);
      g.addColorStop(0, '#ffd48a');
      g.addColorStop(0.45, '#b87a3b');
      g.addColorStop(1, '#302116');
      ctx.fillStyle = g;
      ctx.fillRect(x0, topY, w, h);
      // Window mullions & glass glare
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x0 + 8, topY + 12, w * 0.25, h - 24);
      ctx.strokeStyle = '#1b1d20';
      ctx.lineWidth = 5;
      ctx.strokeRect(x0, topY, w, h);
      // Striped shop fabric awning (tenda da sole)
      const awnH = 44;
      for (let sx = 0; sx < w + 12; sx += 14) {
        ctx.fillStyle = (sx / 14) % 2 === 0 ? awningColors[i] : '#f2eadc';
        ctx.fillRect(x0 - 6 + sx, topY - 6, 14, awnH);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(x0 - 6, topY + awnH - 6, w + 12, 10);
    }
  }

  // Heavy sidewalk contact ambient occlusion along the bottom edge
  const ao = ctx.createLinearGradient(0, S - 70, 0, S);
  ao.addColorStop(0, 'rgba(0,0,0,0)');
  ao.addColorStop(1, 'rgba(10,8,6,0.52)');
  ctx.fillStyle = ao;
  ctx.fillRect(0, S - 70, S, 70);

  return finalizeTexture(c, true, anisotropy);
}

/**
 * Matching grayscale height canvas for architectural relief (used for both bump and Sobel Normal Map).
 */
function buildFacadeHeightCanvas(): HTMLCanvasElement {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#929292';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 2400; i++) {
    const x = (i * 59) % S;
    const y = (i * 113) % S;
    ctx.fillStyle = i % 2 === 0 ? '#9f9f9f' : '#858585';
    ctx.fillRect(x, y, 2, 2);
  }

  const rows = 3;
  const cols = 3;
  const rowH = S / rows;
  const colW = S / cols;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rowH;
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, y0, S, 5);
    for (let col = 0; col < cols; col++) {
      const x0 = col * colW;
      const wx = x0 + 22;
      const wy = y0 + 14;
      const ww = colW - 44;
      const wh = rowH - 23;
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(wx - 14, wy - 7, ww + 28, wh + 14);
      ctx.fillStyle = '#242424';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = '#f8f8f8';
      ctx.fillRect(wx - 8, wy + wh + 1, ww + 16, 4);
    }
  }
  return c;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1) Photorealistic Dark Aggregate Asphalt + Sobel Normal Map
  const [ac, actx] = makeCanvas(512, 512);
  const [ahc, ahctx] = makeCanvas(256, 256);
  actx.fillStyle = '#282b30';
  actx.fillRect(0, 0, 512, 512);
  ahctx.fillStyle = '#808080';
  ahctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    const x = (i * 73 + (i >> 5) * 19) % 512;
    const y = (i * 131 + (i >> 4) * 37) % 512;
    const b = 32 + ((i * 31) % 30);
    actx.fillStyle = `rgb(${b},${b + 1},${b + 3})`;
    actx.fillRect(x, y, 2, 2);
    if (i < 6000) {
      const hv = 104 + ((i * 29) % 48);
      ahctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      ahctx.fillRect(x >> 1, y >> 1, 2, 2);
    }
  }
  // Subtle wheel track darkening + asphalt hairline cracks
  actx.fillStyle = 'rgba(12, 14, 17, 0.30)';
  actx.fillRect(88, 0, 74, 512);
  actx.fillRect(350, 0, 74, 512);
  actx.strokeStyle = 'rgba(10,11,13,0.45)';
  actx.lineWidth = 1.5;
  for (let k = 0; k < 4; k++) {
    actx.beginPath();
    let cx = 60 + k * 125;
    let cy = k * 80;
    actx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (hash2d(k, s) - 0.5) * 28;
      cy += 22;
      actx.lineTo(cx, cy);
    }
    actx.stroke();
  }
  const asphalt = finalizeTexture(ac, true, aniso, 1, 1);
  const asphaltNormal = heightCanvasToNormalTexture(ahc, 1.35, aniso, 1, 1);

  // 2) Authentic High-Density Neapolitan Vesuvian Basolato (1:1 realistic volcanic lava slabs + Normal Map!)
  const [bc, bctx] = makeCanvas(512, 512);
  const [bhc, bhctx] = makeCanvas(256, 256);
  bctx.fillStyle = '#25272b';
  bctx.fillRect(0, 0, 512, 512);
  bhctx.fillStyle = '#1c1c1c';
  bhctx.fillRect(0, 0, 256, 256);
  const slabH = 32; // 16 rows per 512px -> realistic ~0.35m x 0.65m lava slabs!
  const slabW = 64;
  for (let row = 0; row < 512 / slabH; row++) {
    const off = (row % 2) * 32;
    for (let col = -1; col <= 512 / slabW; col++) {
      const x = col * slabW + off;
      const y = row * slabH;
      const n = hash2d(col + 20, row + 5);
      const v = 56 + Math.floor(n * 26);
      bctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      bctx.fillRect(x + 2, y + 2, slabW - 4, slabH - 4);
      // Subtle porous basalt speckles
      for (let sp = 0; sp < 6; sp++) {
        const sx = x + 4 + ((sp * 11 + row * 7) % (slabW - 10));
        const sy = y + 4 + ((sp * 9 + col * 5) % (slabH - 8));
        bctx.fillStyle = sp % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.16)';
        bctx.fillRect(sx, sy, 4, 3);
      }
      // Sunlit bevel edge
      bctx.fillStyle = 'rgba(220, 224, 236, 0.14)';
      bctx.fillRect(x + 2, y + 2, slabW - 4, 2);
      bctx.fillStyle = 'rgba(8, 10, 14, 0.45)';
      bctx.fillRect(x + 2, y + slabH - 3, slabW - 4, 2);

      // Height map slab
      const hv = 195 + Math.floor(n * 40);
      bhctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bhctx.fillRect((x >> 1) + 1, (y >> 1) + 1, (slabW >> 1) - 2, (slabH >> 1) - 2);
    }
  }
  const basolato = finalizeTexture(bc, true, aniso, 1, 1);
  const basolatoNormal = heightCanvasToNormalTexture(bhc, 2.4, aniso, 1, 1);

  // 3) Sidewalk / Urban Ground Paving (Warm Campanian Travertine & Basalt Flagstones)
  const [sc, sctx] = makeCanvas(512, 512);
  sctx.fillStyle = '#9e9587';
  sctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const off = ((y / 32) % 2) * 16;
    for (let x = -16; x < 512; x += 32) {
      const shade = 148 + Math.floor(hash2d(x, y) * 28);
      sctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 15})`;
      sctx.fillRect(x + off + 1, y + 1, 30, 30);
    }
  }
  sctx.strokeStyle = 'rgba(36, 30, 24, 0.34)';
  sctx.lineWidth = 1.5;
  for (let y = 0; y <= 512; y += 32) {
    sctx.beginPath();
    sctx.moveTo(0, y);
    sctx.lineTo(512, y);
    sctx.stroke();
  }
  const sidewalk = finalizeTexture(sc, true, aniso, 40, 40);

  // 4) Weathered Monumental Travertine Stone (for Basilica, Palazzo Reale, Reggia di Caserta, Acquedotto) + Normal Map
  const [tc, tctx] = makeCanvas(512, 512);
  const [thc, thctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#cfc4b0';
  tctx.fillRect(0, 0, 512, 512);
  thctx.fillStyle = '#484848';
  thctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 10; col++) {
      const x = col * 64 + off;
      const n = hash2d(col + 31, row + 11);
      const v = 194 + Math.floor(n * 26);
      tctx.fillStyle = `rgb(${v},${v - 9},${v - 22})`;
      tctx.fillRect(x + 1, y + 1, 62, 30);
      // Organic travertine pores & rain weathering
      tctx.fillStyle = 'rgba(72,62,48,0.09)';
      tctx.fillRect(x + 6, y + 10 + Math.floor(n * 10), 22, 3);
      tctx.fillStyle = 'rgba(255,250,242,0.16)';
      tctx.fillRect(x + 1, y + 1, 62, 2);

      const hv = 190 + Math.floor(n * 42);
      thctx.fillStyle = `rgb(${hv},${hv},${hv})`;
      thctx.fillRect((x >> 1) + 1, (y >> 1) + 1, 30, 14);
    }
  }
  const travertine = finalizeTexture(tc, true, aniso, 4, 4);
  const stoneNormal = heightCanvasToNormalTexture(thc, 2.0, aniso, 4, 4);

  // 5) 512x512 Photorealistic Architectural Facades + Ground-Floor Storefronts + Sobel Facade Normal Map
  const tuffFacade = buildNeapolitanFacadeTexture('#d9ba8c', '#bfa06e', '#ece0ca', '#2f4b3a', aniso, {
    weathered: true,
  });
  const terracottaFacade = buildNeapolitanFacadeTexture('#be6e50', '#9c5238', '#eadcc7', '#2b4236', aniso, {
    weathered: true,
  });
  const limestoneFacade = buildNeapolitanFacadeTexture('#dcd3c2', '#c4b8a2', '#f0e9de', '#3d4c58', aniso, {
    archedWindows: true,
  });
  const capriFacade = buildNeapolitanFacadeTexture('#f2ede2', '#e2dac8', '#faf7f0', '#26617e', aniso, {
    archedWindows: true,
    weathered: false,
  });
  const procidaFacade = buildNeapolitanFacadeTexture('#ebd0b4', '#e0b996', '#f9efe3', '#325f4e', aniso, {
    archedWindows: true,
    weathered: false,
  });
  const glassFacade = buildNeapolitanFacadeTexture('#3d5466', '#2e4354', '#8ea5b6', '#223340', aniso, {
    isGlass: true,
  });
  const shopfrontFacade = buildShopfrontTexture(aniso);
  const facadeHeightCanvas = buildFacadeHeightCanvas();
  const facadeBump = finalizeTexture(facadeHeightCanvas, false, aniso);
  const facadeNormal = heightCanvasToNormalTexture(facadeHeightCanvas, 2.6, aniso);

  // 6) Fortress Ashlar Stone (Castel dell'Ovo, Maschio Angioino, Castel Sant'Elmo, Acquedotto)
  const [fc, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#7b674c';
  fctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 24; row++) {
    const y = row * 22;
    const off = (row % 2) * 24;
    for (let col = -1; col < 12; col++) {
      const x = col * 48 + off;
      const n = hash2d(col + 7, row + 19);
      const v = 114 + Math.floor(n * 42);
      fctx.fillStyle = `rgb(${v},${Math.round(v * 0.85)},${Math.round(v * 0.66)})`;
      fctx.fillRect(x + 2, y + 2, 44, 18);
      fctx.fillStyle = 'rgba(255,244,224,0.12)';
      fctx.fillRect(x + 2, y + 2, 44, 2);
      fctx.fillStyle = 'rgba(18,14,10,0.30)';
      fctx.fillRect(x + 2, y + 18, 44, 2);
    }
  }
  const fortressStone = finalizeTexture(fc, true, aniso, 2, 2);

  // 7) Shipping Container Corrugated Metal
  const [cc, cctx] = makeCanvas(128, 128);
  cctx.fillStyle = '#d4d8dc';
  cctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    cctx.fillStyle = 'rgba(0,0,0,0.24)';
    cctx.fillRect(x, 0, 3, 128);
    cctx.fillStyle = 'rgba(255,255,255,0.16)';
    cctx.fillRect(x + 3, 0, 2, 128);
  }
  cctx.strokeStyle = 'rgba(0,0,0,0.38)';
  cctx.lineWidth = 4;
  cctx.strokeRect(2, 2, 124, 124);
  const containerMetal = finalizeTexture(cc, true, aniso, 1, 1);

  // 8) Terracotta Mediterranean Roof Tiles (Coppi Napoletani)
  const [rc, rctx] = makeCanvas(256, 256);
  rctx.fillStyle = '#8b412c';
  rctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 20) {
    for (let x = 0; x < 256; x += 16) {
      const shade = 132 + Math.floor(hash2d(x, y) * 38);
      rctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.48)},${Math.round(shade * 0.33)})`;
      rctx.fillRect(x + 1, y + 1, 13, 17);
      rctx.fillStyle = 'rgba(255,212,175,0.16)';
      rctx.fillRect(x + 3, y + 1, 4, 16);
      rctx.fillStyle = 'rgba(0,0,0,0.28)';
      rctx.fillRect(x, y + 17, 16, 3);
    }
  }
  const roofTile = finalizeTexture(rc, true, aniso, 2, 2);

  // 9) Multi-Octave Wave Height + True Normal Map for Golfo di Napoli Sea
  const [wc, wctx] = makeCanvas(256, 256);
  const wimg = wctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const w1 = Math.sin(u * 3 + Math.cos(v * 2) * 0.8);
      const w2 = Math.cos(v * 5 - Math.sin(u * 4) * 0.6);
      const w3 = Math.sin((u + v) * 8) * 0.42;
      const w4 = Math.cos((u * 13 - v * 11)) * 0.22;
      const val = Math.max(0, Math.min(255, Math.floor(((w1 + w2 + w3 + w4) / 5.4 + 0.5) * 255)));
      const idx = (y * 256 + x) * 4;
      wimg.data[idx] = val;
      wimg.data[idx + 1] = val;
      wimg.data[idx + 2] = val;
      wimg.data[idx + 3] = 255;
    }
  }
  wctx.putImageData(wimg, 0, 0);
  const waterBump = finalizeTexture(wc, false, aniso, 46, 46);
  const waterNormal = heightCanvasToNormalTexture(wc, 2.2, aniso, 46, 46);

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

  // 11) Mediterranean Stone Pine / Palm Bark Texture
  const [bkc, bkctx] = makeCanvas(128, 128);
  bkctx.fillStyle = '#4e3b2d';
  bkctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 6) {
    const v = 64 + Math.floor(hash2d(x, 3) * 32);
    bkctx.fillStyle = `rgb(${v + 14},${v},${v - 12})`;
    bkctx.fillRect(x, 0, 4, 128);
    bkctx.fillStyle = 'rgba(0,0,0,0.28)';
    bkctx.fillRect(x + 4, 0, 2, 128);
  }
  const bark = finalizeTexture(bkc, true, aniso, 2, 4);

  return {
    asphalt,
    asphaltNormal,
    basolato,
    basolatoNormal,
    sidewalk,
    travertine,
    stoneNormal,
    tuffFacade,
    terracottaFacade,
    limestoneFacade,
    capriFacade,
    procidaFacade,
    glassFacade,
    shopfrontFacade,
    fortressStone,
    facadeBump,
    facadeNormal,
    containerMetal,
    roofTile,
    waterBump,
    waterNormal,
    bumpNoise,
    bark,
    dispose: () => {
      asphalt.dispose();
      asphaltNormal.dispose();
      basolato.dispose();
      basolatoNormal.dispose();
      sidewalk.dispose();
      travertine.dispose();
      stoneNormal.dispose();
      tuffFacade.dispose();
      terracottaFacade.dispose();
      limestoneFacade.dispose();
      capriFacade.dispose();
      procidaFacade.dispose();
      glassFacade.dispose();
      shopfrontFacade.dispose();
      fortressStone.dispose();
      facadeBump.dispose();
      facadeNormal.dispose();
      containerMetal.dispose();
      roofTile.dispose();
      waterBump.dispose();
      waterNormal.dispose();
      bumpNoise.dispose();
      bark.dispose();
    },
  };
}
