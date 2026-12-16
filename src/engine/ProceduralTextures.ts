import * as THREE from 'three';

export interface PbrMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

export interface TextureLibrary {
  warmStone: PbrMaterialMaps;
  darkStone: PbrMaterialMaps;
  wetCobble: PbrMaterialMaps;
  interiorMarble: PbrMaterialMaps;
  verdigrisCopper: PbrMaterialMaps;
  cathedralDoor: PbrMaterialMaps;
  stainedGlass: PbrMaterialMaps;
  woodPlank: PbrMaterialMaps;
  slateRoof: PbrMaterialMaps;
  warmWindowMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  mapleLeafMap: THREE.CanvasTexture;
  foliageClusterMap: THREE.CanvasTexture;
  darkFoliageMap: THREE.CanvasTexture;
  softGlowMap: THREE.CanvasTexture;
  starGlintMap: THREE.CanvasTexture;
  clothMap: THREE.CanvasTexture;
  clothNormal: THREE.CanvasTexture;
  envMap: THREE.Texture;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a crisp OpenGL tangent-space Normal Map via Sobel filter.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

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
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * 1024x1024 Weathered Gothic Ashlar Masonry PBR (Color + Sobel Normal + Damp Moss Roughness)
 */
function createGothicStonePbr(baseHex: [number, number, number], seed: number): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(seed);

  // Deep recessed mortar bed
  ctx.fillStyle = `rgb(${Math.max(12, baseHex[0] - 58)}, ${Math.max(14, baseHex[1] - 54)}, ${Math.max(16, baseHex[2] - 50)})`;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#141414';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#d4d4d4'; // rough dry mortar
  rctx.fillRect(0, 0, size, size);

  const rows = 10;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = r % 3 === 0 ? 5 : 4;
    const colW = size / cols;
    const off = (r % 2) * (colW * 0.46);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + off;
      const y = r * rowH;
      const pad = 5;
      const bw = colW - pad * 2;
      const bh = rowH - pad * 2;

      const shade = (rand() - 0.5) * 30;
      const warm = (rand() - 0.5) * 14;
      const rr = Math.min(255, Math.max(18, Math.round(baseHex[0] + shade + warm)));
      const gg = Math.min(255, Math.max(18, Math.round(baseHex[1] + shade)));
      const bb = Math.min(255, Math.max(20, Math.round(baseHex[2] + shade - warm * 0.35)));

      const grad = ctx.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${Math.min(255, rr + 16)}, ${Math.min(255, gg + 14)}, ${Math.min(255, bb + 11)})`);
      grad.addColorStop(0.55, `rgb(${rr}, ${gg}, ${bb})`);
      grad.addColorStop(1, `rgb(${Math.max(10, rr - 22)}, ${Math.max(10, gg - 20)}, ${Math.max(12, bb - 18)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + pad, y + pad, bw, bh);

      // Chiseled ashlar top highlight + shadow groove
      ctx.strokeStyle = 'rgba(255,248,232,0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + pad + 2, y + pad + 2, bw - 4, bh - 4);

      // Height block with beveled edge for sharp normal-map relief
      const hVal = 180 + Math.floor((rand() - 0.5) * 44);
      const hGrad = hctx.createLinearGradient(x + pad, y + pad, x + pad, y + pad + bh);
      hGrad.addColorStop(0, `rgb(${Math.min(255, hVal + 24)},${Math.min(255, hVal + 24)},${Math.min(255, hVal + 24)})`);
      hGrad.addColorStop(0.85, `rgb(${hVal},${hVal},${hVal})`);
      hGrad.addColorStop(1, `rgb(${Math.max(40, hVal - 55)},${Math.max(40, hVal - 55)},${Math.max(40, hVal - 55)})`);
      hctx.fillStyle = hGrad;
      hctx.fillRect(x + pad, y + pad, bw, bh);

      // Damp stone roughness (~0.68..0.85 -> 173..218)
      const rVal = 172 + Math.floor(rand() * 48);
      rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rctx.fillRect(x + pad, y + pad, bw, bh);

      // Subtle hairline cracks & chisel marks
      if (rand() > 0.58) {
        const cx = x + pad + rand() * bw;
        const cy = y + pad + rand() * bh;
        ctx.strokeStyle = 'rgba(18,22,28,0.28)';
        hctx.strokeStyle = 'rgba(30,30,30,0.6)';
        ctx.lineWidth = 1.6;
        hctx.lineWidth = 2.0;
        ctx.beginPath();
        hctx.beginPath();
        ctx.moveTo(cx, cy);
        hctx.moveTo(cx, cy);
        const nx = cx + (rand() - 0.5) * 58;
        const ny = cy + (rand() - 0.5) * 34;
        ctx.lineTo(nx, ny);
        hctx.lineTo(nx, ny);
        ctx.stroke();
        hctx.stroke();
      }
    }
  }

  // Fine mineral pitting across stone surface
  for (let i = 0; i < 6500; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const w = 2 + rand() * 4;
    const dark = rand() > 0.45;
    ctx.fillStyle = dark ? `rgba(18,22,26,${0.05 + rand() * 0.1})` : `rgba(240,235,222,${0.04 + rand() * 0.07})`;
    ctx.fillRect(px, py, w, 2 + rand() * 3);
    hctx.fillStyle = dark ? 'rgba(60,60,60,0.25)' : 'rgba(235,235,235,0.22)';
    hctx.fillRect(px, py, w, w);
  }

  // Damp moss & rain-runoff streaks (wetter sheen in roughnessMap!)
  for (let i = 0; i < 64; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const h = 80 + rand() * 260;
    const w = 6 + rand() * 18;
    const isMoss = rand() > 0.55;
    const g = ctx.createLinearGradient(sx, sy, sx, sy + h);
    g.addColorStop(0, isMoss ? 'rgba(26, 48, 36, 0.28)' : 'rgba(22, 30, 40, 0.24)');
    g.addColorStop(1, 'rgba(22, 30, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, w, h);

    // Rain runoff streaks are noticeably glossier (lower roughness = darker)
    const rg = rctx.createLinearGradient(sx, sy, sx, sy + h);
    rg.addColorStop(0, 'rgba(65, 65, 65, 0.65)');
    rg.addColorStop(1, 'rgba(65, 65, 65, 0)');
    rctx.fillStyle = rg;
    rctx.fillRect(sx, sy, w, h);
  }

  const normalCanvas = heightCanvasToNormalCanvas(hc, 2.8);
  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(normalCanvas, 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Wet Reflective Cobblestones PBR:
 * Irregular stone pavers (roughness ~0.76) contrasted sharply against mirror-like rainwater puddles (roughness ~0.10)!
 */
function createWetCobblestonePbr(): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(404);

  // Dark water-filled mortar seams (very low roughness = ~0.10 -> #1a1a1a)
  ctx.fillStyle = '#141922';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#0c0c0c';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#181818';
  rctx.fillRect(0, 0, size, size);

  const rows = 16;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 10;
    const colW = size / cols;
    const off = (r % 2) * (colW * 0.48);
    for (let col = -1; col <= cols; col++) {
      const cx = col * colW + off + colW * 0.5 + (rand() - 0.5) * 8;
      const cy = r * rowH + rowH * 0.5 + (rand() - 0.5) * 5;
      const w = colW * (0.8 + rand() * 0.12);
      const h = rowH * (0.74 + rand() * 0.14);

      const base = 54 + Math.floor(rand() * 38);
      const blue = 10 + Math.floor(rand() * 18);
      const grad = ctx.createRadialGradient(cx - w * 0.16, cy - h * 0.16, 4, cx, cy, w * 0.65);
      grad.addColorStop(0, `rgb(${base + 28}, ${base + 28}, ${base + blue + 30})`);
      grad.addColorStop(0.68, `rgb(${base}, ${base + 3}, ${base + blue})`);
      grad.addColorStop(1, `rgb(${Math.max(10, base - 26)}, ${Math.max(10, base - 24)}, ${Math.max(14, base + blue - 20)})`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 14);
      ctx.fill();

      // Damp cobble dome height for rich normal map specular grazing light!
      const hGrad = hctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.6);
      hGrad.addColorStop(0, '#f4f4f4');
      hGrad.addColorStop(0.75, '#a8a8a8');
      hGrad.addColorStop(1, '#262626');
      hctx.fillStyle = hGrad;
      hctx.beginPath();
      hctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 14);
      hctx.fill();

      // Damp un-submerged stones: roughness ~0.72..0.82 (184..210)
      const rVal = 178 + Math.floor(rand() * 34);
      rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rctx.beginPath();
      rctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 14);
      rctx.fill();
    }
  }

  // Large organic standing rainwater puddles: mirror-smooth roughness (~0.08..0.12 -> #161616) + flat water normal!
  for (let i = 0; i < 8; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rx = 120 + rand() * 170;
    const ry = 95 + rand() * 140;

    rctx.save();
    const rGrad = rctx.createRadialGradient(px, py, 10, px, py, rx);
    rGrad.addColorStop(0, 'rgba(20, 20, 20, 0.98)'); // roughness ~0.08!
    rGrad.addColorStop(0.65, 'rgba(28, 28, 28, 0.92)');
    rGrad.addColorStop(1, 'rgba(28, 28, 28, 0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();

    // Flatten cobble height smoothly inside puddle so reflection behaves like still water!
    const fGrad = hctx.createRadialGradient(px, py, 10, px, py, rx);
    fGrad.addColorStop(0, 'rgba(130, 130, 130, 0.92)');
    fGrad.addColorStop(0.68, 'rgba(130, 130, 130, 0.7)');
    fGrad.addColorStop(1, 'rgba(130, 130, 130, 0)');
    hctx.fillStyle = fGrad;
    hctx.beginPath();
    hctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    hctx.fill();

    // Slight cool dark rainwater tint over submerged cobbles
    const cGrad = ctx.createRadialGradient(px, py, 10, px, py, rx);
    cGrad.addColorStop(0, 'rgba(18, 28, 42, 0.42)');
    cGrad.addColorStop(1, 'rgba(18, 28, 42, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const normalCanvas = heightCanvasToNormalCanvas(hc, 3.2);
  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(normalCanvas, 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Polished Gothic Cathedral Marble / Flagstone Floor PBR
 */
function createInteriorMarblePbr(): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(888);

  ctx.fillStyle = '#1b202b';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#404040';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#888888';
  rctx.fillRect(0, 0, size, size);

  const tiles = 8;
  const tw = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const dark = (x + y) % 2 === 0;
      const base = dark ? 34 : 74;
      const tone = Math.floor((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${base + tone}, ${base + tone + 4}, ${base + tone + 12})`;
      ctx.fillRect(x * tw + 3, y * tw + 3, tw - 6, tw - 6);

      // Subtle marble veins
      ctx.strokeStyle = dark ? 'rgba(140,155,180,0.12)' : 'rgba(220,216,204,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x * tw + rand() * tw, y * tw + 3);
      ctx.bezierCurveTo(
        x * tw + rand() * tw, y * tw + tw * 0.4,
        x * tw + rand() * tw, y * tw + tw * 0.7,
        x * tw + rand() * tw, y * tw + tw - 3
      );
      ctx.stroke();

      hctx.fillStyle = '#d4d4d4';
      hctx.fillRect(x * tw + 3, y * tw + 3, tw - 6, tw - 6);
      // Polished cathedral floor (low roughness 0.24..0.38 so stained glass glows across the floor!)
      const rv = 62 + Math.floor(rand() * 34);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x * tw + 3, y * tw + 3, tw - 6, tw - 6);
    }
  }

  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 2.0), 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Glowing Leaded Blue-and-Violet Stained Glass PBR (Color + Emissive + Lead Normal + Roughness)
 */
function createStainedGlassPbr(): PbrMaterialMaps {
  const w = 512;
  const h = 1024;
  const [c, ctx] = makeCanvas(w, h);
  const [ec, ectx] = makeCanvas(w, h);
  const [hc, hctx] = makeCanvas(w, h);
  const [rc, rctx] = makeCanvas(w, h);
  const rand = seededRand(777);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#6a44ea');
  bg.addColorStop(0.3, '#4670ff');
  bg.addColorStop(0.65, '#3490ff');
  bg.addColorStop(1, '#2244c0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ectx.fillStyle = bg;
  ectx.fillRect(0, 0, w, h);

  hctx.fillStyle = '#505050';
  hctx.fillRect(0, 0, w, h);
  rctx.fillStyle = '#242424'; // glossy glass panes
  rctx.fillRect(0, 0, w, h);

  const stepX = 64;
  const stepY = 96;
  const palette = ['#5a88ff', '#805bff', '#3bb8ff', '#9b74ff', '#4966ec', '#70cbff', '#6242d4'];

  for (let y = -stepY; y <= h + stepY; y += stepY) {
    for (let x = -stepX; x <= w + stepX; x += stepX) {
      const cx = x + (((y / stepY) & 1) ? stepX * 0.5 : 0);
      const cy = y;
      const col = palette[Math.floor(rand() * palette.length)];

      const drawDiamond = (g: CanvasRenderingContext2D) => {
        g.beginPath();
        g.moveTo(cx, cy - stepY * 0.5);
        g.lineTo(cx + stepX * 0.5, cy);
        g.lineTo(cx, cy + stepY * 0.5);
        g.lineTo(cx - stepX * 0.5, cy);
        g.closePath();
      };

      const cellGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, stepY * 0.56);
      cellGrad.addColorStop(0, '#d8eeff');
      cellGrad.addColorStop(0.38, col);
      cellGrad.addColorStop(1, '#1e2876');

      drawDiamond(ctx);
      ctx.fillStyle = cellGrad;
      ctx.fill();
      ctx.strokeStyle = '#111624';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      drawDiamond(ectx);
      ectx.fillStyle = cellGrad;
      ectx.fill();
      ectx.strokeStyle = '#000000'; // lead cames emit zero light!
      ectx.lineWidth = 7;
      ectx.stroke();

      drawDiamond(hctx);
      hctx.strokeStyle = '#f0f0f0'; // raised lead cames
      hctx.lineWidth = 7;
      hctx.stroke();

      drawDiamond(rctx);
      rctx.strokeStyle = '#c8c8c8'; // rough lead cames
      rctx.lineWidth = 7;
      rctx.stroke();
    }
  }

  // Ornate central Gothic tracery medallion & vertical mullions
  const drawTracery = (g: CanvasRenderingContext2D, col: string, lw: number) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.beginPath();
    g.moveTo(w * 0.5, 0);
    g.lineTo(w * 0.5, h);
    g.moveTo(0, h * 0.34);
    g.lineTo(w, h * 0.34);
    g.moveTo(0, h * 0.67);
    g.lineTo(w, h * 0.67);
    g.arc(w * 0.5, h * 0.22, 92, 0, Math.PI * 2);
    g.stroke();
  };
  drawTracery(ctx, '#121722', 14);
  drawTracery(ectx, '#000000', 16);
  drawTracery(hctx, '#ffffff', 16);

  return {
    map: toTexture(c, 1, 1, true),
    emissiveMap: toTexture(ec, 1, 1, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 2.2), 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Carved Oak Double Cathedral Doors with Gothic Tracery & Wrought-Iron Hinges
 */
function createCathedralDoorPbr(): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#2a2426');
  grad.addColorStop(0.5, '#211c1e');
  grad.addColorStop(1, '#161316');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#909090';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b4b4b4';
  rctx.fillRect(0, 0, size, size);

  // Heavy vertical oak planks with carved wood grain
  for (let x = 0; x <= size; x += 64) {
    ctx.strokeStyle = 'rgba(8,6,8,0.75)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, size); ctx.stroke();
    hctx.strokeStyle = '#181818';
    hctx.lineWidth = 6;
    hctx.beginPath(); hctx.moveTo(x, 0); hctx.lineTo(x, size); hctx.stroke();
  }

  // Recessed carved Gothic pointed-arch panels on left & right leaves
  for (const leafX of [size * 0.25, size * 0.75]) {
    for (const py of [220, 620]) {
      const pw = 310;
      const ph = 310;
      const drawPanel = (g: CanvasRenderingContext2D) => {
        g.beginPath();
        g.moveTo(leafX - pw / 2, py + ph / 2);
        g.lineTo(leafX - pw / 2, py - ph * 0.12);
        g.quadraticCurveTo(leafX - pw * 0.35, py - ph * 0.48, leafX, py - ph * 0.56);
        g.quadraticCurveTo(leafX + pw * 0.35, py - ph * 0.48, leafX + pw / 2, py - ph * 0.12);
        g.lineTo(leafX + pw / 2, py + ph / 2);
        g.closePath();
      };
      drawPanel(ctx);
      ctx.fillStyle = 'rgba(14,12,16,0.42)';
      ctx.fill();
      ctx.strokeStyle = '#473e39';
      ctx.lineWidth = 14;
      ctx.stroke();

      drawPanel(hctx);
      hctx.fillStyle = '#484848';
      hctx.fill();
      hctx.strokeStyle = '#e0e0e0';
      hctx.lineWidth = 14;
      hctx.stroke();
    }
  }

  // Center double-door astragal bar
  ctx.fillStyle = '#0e0c10';
  ctx.fillRect(size * 0.5 - 10, 0, 20, size);
  hctx.fillStyle = '#101010';
  hctx.fillRect(size * 0.5 - 10, 0, 20, size);

  // Ornate wrought-iron fleur-de-lis strap hinges
  for (const hy of [220, 512, 810]) {
    for (const g of [ctx, hctx, rctx]) {
      g.strokeStyle = g === ctx ? '#3b4657' : g === hctx ? '#f5f5f5' : '#4a4a4a';
      g.lineWidth = 18;
      g.beginPath();
      g.moveTo(24, hy); g.lineTo(size * 0.5 - 42, hy);
      g.moveTo(size - 24, hy); g.lineTo(size * 0.5 + 42, hy);
      g.stroke();

      g.lineWidth = 9;
      for (const dir of [-1, 1]) {
        const tx = size * 0.5 + dir * 64;
        g.beginPath();
        g.moveTo(tx, hy); g.lineTo(tx + dir * 55, hy - 38);
        g.moveTo(tx, hy); g.lineTo(tx + dir * 55, hy + 38);
        g.moveTo(tx + dir * 96, hy); g.lineTo(tx + dir * 145, hy - 48);
        g.moveTo(tx + dir * 96, hy); g.lineTo(tx + dir * 145, hy + 48);
        g.stroke();
      }
    }
  }

  // Ornate brass ring knockers
  for (const kx of [size * 0.5 - 78, size * 0.5 + 78]) {
    ctx.strokeStyle = '#c4a46a'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(kx, 585, 34, 0, Math.PI * 2); ctx.stroke();
    hctx.strokeStyle = '#ffffff'; hctx.lineWidth = 12;
    hctx.beginPath(); hctx.arc(kx, 585, 34, 0, Math.PI * 2); hctx.stroke();
    rctx.strokeStyle = '#383838'; rctx.lineWidth = 12;
    rctx.beginPath(); rctx.arc(kx, 585, 34, 0, Math.PI * 2); rctx.stroke();
  }

  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 3.0), 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Oxidized Verdigris-Green Scalloped Copper Roof Shingles PBR
 */
function createVerdigrisCopperPbr(): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(909);

  ctx.fillStyle = '#18544e';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#202020';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#787878';
  rctx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 16;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = rows; r >= -1; r--) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cx = col * rw + off + rw * 0.5;
      const cy = r * rh + rh * 0.5;
      const v = rand();
      const rr = Math.round(28 + v * 38);
      const gg = Math.round(112 + v * 62);
      const bb = Math.round(98 + v * 48);

      const g = ctx.createRadialGradient(cx, cy - rh * 0.2, 4, cx, cy, rw * 0.72);
      g.addColorStop(0, `rgb(${rr + 36}, ${gg + 46}, ${bb + 38})`);
      g.addColorStop(0.65, `rgb(${rr}, ${gg}, ${bb})`);
      g.addColorStop(1, `rgb(${Math.max(10, rr - 14)}, ${Math.max(28, gg - 42)}, ${Math.max(28, bb - 36)})`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, rw * 0.56, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = 'rgba(190, 158, 94, 0.38)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy, rw * 0.53, 0.14 * Math.PI, 0.86 * Math.PI); ctx.stroke();

      const hg = hctx.createRadialGradient(cx, cy, 4, cx, cy, rw * 0.58);
      hg.addColorStop(0, '#f4f4f4'); hg.addColorStop(0.8, '#888888'); hg.addColorStop(1, '#141414');
      hctx.fillStyle = hg;
      hctx.beginPath(); hctx.arc(cx, cy, rw * 0.55, 0, Math.PI * 2); hctx.fill();

      const rv = 70 + Math.floor(rand() * 55);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.beginPath(); rctx.arc(cx, cy, rw * 0.54, 0, Math.PI * 2); rctx.fill();
    }
  }

  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 2.8), 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

/**
 * 1024x1024 Weathered Timber Plank PBR
 */
function createWoodPlankPbr(): PbrMaterialMaps {
  const size = 1024;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(303);

  ctx.fillStyle = '#2d2119';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#222222';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#b0b0b0';
  rctx.fillRect(0, 0, size, size);

  const planks = 10;
  const ph = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const tone = (rand() - 0.5) * 24;
    ctx.fillStyle = `rgb(${Math.round(62 + tone)}, ${Math.round(46 + tone * 0.8)}, ${Math.round(35 + tone * 0.6)})`;
    ctx.fillRect(0, y + 4, size, ph - 8);
    hctx.fillStyle = `rgb(${165 + Math.floor(tone)},${165 + Math.floor(tone)},${165 + Math.floor(tone)})`;
    hctx.fillRect(0, y + 4, size, ph - 8);
    const rv = 140 + Math.floor(rand() * 58);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y + 4, size, ph - 8);

    for (let g = 0; g < 26; g++) {
      const gy = y + 6 + rand() * (ph - 12);
      ctx.strokeStyle = `rgba(18, 12, 8, ${0.18 + rand() * 0.24})`;
      ctx.lineWidth = 1.5 + rand() * 3;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 10, size * 0.66, gy + (rand() - 0.5) * 10, size, gy);
      ctx.stroke();

      hctx.strokeStyle = 'rgba(70,70,70,0.35)';
      hctx.lineWidth = 2;
      hctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(size, gy); hctx.stroke();
    }
  }

  return {
    map: toTexture(c, 1, 1, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 2.5), 1, 1, false),
    roughnessMap: toTexture(rc, 1, 1, false),
  };
}

function createSlateRoofPbr(): PbrMaterialMaps {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const rand = seededRand(812);

  ctx.fillStyle = '#1b2330';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#303030';
  hctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#666666';
  rctx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 10;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const s = 26 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${s}, ${s + 8}, ${s + 18})`;
      ctx.fillRect(col * rw + off + 2, r * rh + 2, rw - 4, rh - 4);
      hctx.fillStyle = '#d0d0d0';
      hctx.fillRect(col * rw + off + 2, r * rh + 2, rw - 4, rh - 4);
      const rv = 88 + Math.floor(rand() * 48);
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(col * rw + off + 2, r * rh + 2, rw - 4, rh - 4);
    }
  }

  return {
    map: toTexture(c, 2, 2, true),
    normalMap: toTexture(heightCanvasToNormalCanvas(hc, 2.2), 2, 2, false),
    roughnessMap: toTexture(rc, 2, 2, false),
  };
}

function createClothTextures(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [hc, hctx] = makeCanvas(size, size);
  ctx.fillStyle = '#161b25';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(184,155,106,0.06)' : 'rgba(255,255,255,0.025)';
    ctx.fillRect(x, 0, 1, size);
    hctx.fillStyle = x % 12 === 0 ? '#989898' : '#707070';
    hctx.fillRect(x, 0, 2, size);
  }
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, size, 1);
  }
  return {
    map: toTexture(c, 2, 2, true),
    normal: toTexture(heightCanvasToNormalCanvas(hc, 1.4), 2, 2, false),
  };
}

function createMapleLeafTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  ctx.save();
  ctx.translate(size * 0.5, size * 0.56);
  const grad = ctx.createRadialGradient(0, -8, 4, 0, -4, 52);
  grad.addColorStop(0, '#ff4738');
  grad.addColorStop(0.55, '#cf2222');
  grad.addColorStop(1, '#7c1118');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 32); ctx.lineTo(-4, 14); ctx.lineTo(-34, 20); ctx.lineTo(-22, 4);
  ctx.lineTo(-48, -10); ctx.lineTo(-20, -14); ctx.lineTo(-26, -36); ctx.lineTo(-9, -24);
  ctx.lineTo(0, -56); ctx.lineTo(9, -24); ctx.lineTo(26, -36); ctx.lineTo(20, -14);
  ctx.lineTo(48, -10); ctx.lineTo(22, 4); ctx.lineTo(34, 20); ctx.lineTo(4, 14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5c1214'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(0, -34); ctx.moveTo(0, 4); ctx.lineTo(-26, -8); ctx.moveTo(0, 4); ctx.lineTo(26, -8); ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFoliageClusterTexture(crimson: boolean): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(crimson ? 515 : 616);
  for (let i = 0; i < 95; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.65) * 96;
    const x = size * 0.5 + Math.cos(angle) * dist;
    const y = size * 0.5 + Math.sin(angle) * dist;
    const r = 10 + rand() * 16;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI * 2);
    const cols = crimson
      ? ['#a81a24', '#c92626', '#db3c2e', '#7e121b', '#e3553a', '#631018']
      : ['#1c2832', '#26363f', '#152028', '#2e3f45', '#1b2b2c'];
    ctx.fillStyle = cols[Math.floor(rand() * cols.length)];
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.32, -r * 0.25); ctx.lineTo(r * 0.9, -r * 0.15);
    ctx.lineTo(r * 0.35, r * 0.28); ctx.lineTo(r * 0.5, r * 0.85); ctx.lineTo(0, r * 0.42);
    ctx.lineTo(-r * 0.5, r * 0.85); ctx.lineTo(-r * 0.35, r * 0.28); ctx.lineTo(-r * 0.9, -r * 0.15);
    ctx.lineTo(-r * 0.32, -r * 0.25); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 250, 232, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 224, 165, 0.72)');
  g.addColorStop(0.55, 'rgba(255, 185, 105, 0.22)');
  g.addColorStop(1, 'rgba(255, 160, 70, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStarGlintTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  g.addColorStop(0, 'rgba(255, 248, 215, 1)');
  g.addColorStop(0.25, 'rgba(255, 222, 145, 0.7)');
  g.addColorStop(1, 'rgba(255, 200, 100, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255, 252, 235, 0.95)';
  ctx.beginPath();
  ctx.moveTo(half, 4); ctx.lineTo(half + 4, half - 4); ctx.lineTo(size - 4, half); ctx.lineTo(half + 4, half + 4);
  ctx.lineTo(half, size - 4); ctx.lineTo(half - 4, half + 4); ctx.lineTo(4, half); ctx.lineTo(half - 4, half - 4);
  ctx.closePath(); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createWarmWindowTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ffe09b');
  g.addColorStop(0.55, '#f2aa4e');
  g.addColorStop(1, '#c86c28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#181a22';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h * 0.33); ctx.lineTo(w, h * 0.33);
  ctx.moveTo(0, h * 0.66); ctx.lineTo(w, h * 0.66);
  ctx.stroke();
  return toTexture(c, 1, 1, true);
}

function createBarkTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(212);
  ctx.fillStyle = '#2a211d';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(14,10,8,0.48)' : 'rgba(86,72,62,0.24)';
    ctx.lineWidth = 2 + rand() * 5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 20, size * 0.33, x + (rand() - 0.5) * 20, size * 0.66, x, size);
    ctx.stroke();
  }
  return toTexture(c, 1, 2, true);
}

/**
 * Generates a rich procedural PMREM reflection environment cubemap containing overcast slate sky,
 * glowing amber gaslamp bands, and blue-violet stained-glass bounces so wet cobblestones (roughness 0.1),
 * copper shingles, silver rapier, and Glenn's gold monocle reflect crisp atmospheric light!
 */
function createProceduralEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const w = 512;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#1e2c44');
  sky.addColorStop(0.32, '#4a607a');
  sky.addColorStop(0.48, '#8da2ba');
  sky.addColorStop(0.55, '#2b3446');
  sky.addColorStop(1.0, '#0e131c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Warm amber streetlamp reflection lobes along horizon
  for (let i = 0; i < 7; i++) {
    const lx = (i + 0.5) * (w / 7);
    const ly = h * 0.44;
    const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 38);
    g.addColorStop(0, 'rgba(255, 224, 152, 0.95)');
    g.addColorStop(0.4, 'rgba(255, 178, 86, 0.45)');
    g.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 42, ly - 42, 84, 84);
  }
  // Sapphire-violet stained glass reflection pools
  for (const bx of [w * 0.28, w * 0.72]) {
    const bg = ctx.createRadialGradient(bx, h * 0.36, 4, bx, h * 0.36, 56);
    bg.addColorStop(0, 'rgba(130, 175, 255, 0.85)');
    bg.addColorStop(0.5, 'rgba(95, 110, 245, 0.36)');
    bg.addColorStop(1, 'rgba(60, 80, 200, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(bx - 60, h * 0.36 - 60, 120, 120);
  }

  const eqTex = new THREE.CanvasTexture(c);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT.texture;
}

export function createTextureLibrary(renderer: THREE.WebGLRenderer): TextureLibrary {
  const cloth = createClothTextures();
  return {
    warmStone: createGothicStonePbr([174, 165, 152], 101),
    darkStone: createGothicStonePbr([86, 94, 108], 202),
    wetCobble: createWetCobblestonePbr(),
    interiorMarble: createInteriorMarblePbr(),
    verdigrisCopper: createVerdigrisCopperPbr(),
    cathedralDoor: createCathedralDoorPbr(),
    stainedGlass: createStainedGlassPbr(),
    woodPlank: createWoodPlankPbr(),
    slateRoof: createSlateRoofPbr(),
    warmWindowMap: createWarmWindowTexture(),
    barkMap: createBarkTexture(),
    mapleLeafMap: createMapleLeafTexture(),
    foliageClusterMap: createFoliageClusterTexture(true),
    darkFoliageMap: createFoliageClusterTexture(false),
    softGlowMap: createSoftGlowTexture(),
    starGlintMap: createStarGlintTexture(),
    clothMap: cloth.map,
    clothNormal: cloth.normal,
    envMap: createProceduralEnvMap(renderer),
  };
}
