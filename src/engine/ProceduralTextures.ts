import * as THREE from 'three';

export interface TextureLibrary {
  masonryMap: THREE.CanvasTexture;
  masonryBump: THREE.CanvasTexture;
  darkMasonryMap: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleRoughness: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  stainedGlassMap: THREE.CanvasTexture;
  verdigrisCopperMap: THREE.CanvasTexture;
  verdigrisCopperBump: THREE.CanvasTexture;
  cathedralDoorMap: THREE.CanvasTexture;
  woodPlankMap: THREE.CanvasTexture;
  woodPlankBump: THREE.CanvasTexture;
  mapleLeafMap: THREE.CanvasTexture;
  foliageClusterMap: THREE.CanvasTexture;
  darkFoliageMap: THREE.CanvasTexture;
  softGlowMap: THREE.CanvasTexture;
  starGlintMap: THREE.CanvasTexture;
  clothMap: THREE.CanvasTexture;
  slateRoofMap: THREE.CanvasTexture;
  warmWindowMap: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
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
  const ctx = canvas.getContext('2d')!;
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

function createMasonryTextures(
  baseHex: [number, number, number],
  seed: number
): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(seed);

  // Mortar base
  ctx.fillStyle = `rgb(${Math.max(15, baseHex[0] - 48)}, ${Math.max(15, baseHex[1] - 46)}, ${Math.max(18, baseHex[2] - 42)})`;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#202020';
  bctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = r * rowH;
      const shade = (rand() - 0.5) * 26;
      const warm = (rand() - 0.5) * 10;
      const rr = Math.min(255, Math.max(20, Math.round(baseHex[0] + shade + warm)));
      const gg = Math.min(255, Math.max(20, Math.round(baseHex[1] + shade)));
      const bb = Math.min(255, Math.max(20, Math.round(baseHex[2] + shade - warm * 0.4)));

      const pad = 3;
      const grad = ctx.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${Math.min(255, rr + 14)},${Math.min(255, gg + 12)},${Math.min(255, bb + 10)})`);
      grad.addColorStop(0.5, `rgb(${rr},${gg},${bb})`);
      grad.addColorStop(1, `rgb(${Math.max(10, rr - 18)},${Math.max(10, gg - 18)},${Math.max(10, bb - 16)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);

      // Subtle bevel highlight
      ctx.strokeStyle = `rgba(255,248,235,0.12)`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + pad + 1, y + pad + 1, colW - pad * 2 - 2, rowH - pad * 2 - 2);

      // Bump block
      const bVal = 175 + Math.floor((rand() - 0.5) * 40);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(x + pad + 1, y + pad + 1, colW - pad * 2 - 2, rowH - pad * 2 - 2);
    }
  }

  // Stone grain & rain weathering streaks
  for (let i = 0; i < 2400; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const alpha = 0.04 + rand() * 0.08;
    ctx.fillStyle = rand() > 0.5 ? `rgba(20,22,28,${alpha})` : `rgba(235,228,215,${alpha * 0.6})`;
    ctx.fillRect(px, py, 2 + rand() * 3, 2 + rand() * 2);
  }
  // Vertical damp rain streaks
  for (let i = 0; i < 36; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const h = 40 + rand() * 140;
    const g = ctx.createLinearGradient(sx, sy, sx, sy + h);
    g.addColorStop(0, 'rgba(28, 38, 42, 0.16)');
    g.addColorStop(1, 'rgba(28, 38, 42, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, 3 + rand() * 8, h);
  }

  return {
    map: toTexture(c, 1, 1, true),
    bump: toTexture(bc, 1, 1, false),
  };
}

function createCobblestoneTextures(): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [rc, rctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(404);

  // Dark wet puddle mortar
  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, size, size);
  // Puddles in seams are mirror-smooth (low roughness = dark)
  rctx.fillStyle = '#1a1a1a';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#181818';
  bctx.fillRect(0, 0, size, size);

  const rows = 12;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = size / cols;
    const off = (r % 2) * (colW * 0.48);
    for (let col = -1; col <= cols; col++) {
      const cx = col * colW + off + colW * 0.5 + (rand() - 0.5) * 4;
      const cy = r * rowH + rowH * 0.5 + (rand() - 0.5) * 2;
      const w = colW * (0.82 + rand() * 0.08);
      const h = rowH * (0.76 + rand() * 0.1);

      const base = 64 + Math.floor(rand() * 34);
      const blueTint = 10 + Math.floor(rand() * 14);
      const grad = ctx.createRadialGradient(cx - w * 0.15, cy - h * 0.15, 2, cx, cy, w * 0.65);
      grad.addColorStop(0, `rgb(${base + 24}, ${base + 25}, ${base + blueTint + 26})`);
      grad.addColorStop(0.7, `rgb(${base}, ${base + 2}, ${base + blueTint})`);
      grad.addColorStop(1, `rgb(${base - 24}, ${base - 22}, ${base + blueTint - 18})`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 8);
      ctx.fill();

      // Roughness: wet stones have glossy highlights (45-100 out of 255)
      const rVal = 42 + Math.floor(rand() * 68);
      rctx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rctx.beginPath();
      rctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 8);
      rctx.fill();

      // Bump: rounded cobble dome
      const bGrad = bctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.55);
      bGrad.addColorStop(0, '#e8e8e8');
      bGrad.addColorStop(1, '#444444');
      bctx.fillStyle = bGrad;
      bctx.beginPath();
      bctx.roundRect(cx - w * 0.5, cy - h * 0.5, w, h, 8);
      bctx.fill();
    }
  }

  // Glossy standing water puddle patches across the cobbles
  for (let i = 0; i < 5; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 55 + rand() * 85;
    const pGrad = rctx.createRadialGradient(px, py, 5, px, py, rad);
    pGrad.addColorStop(0, 'rgba(8, 8, 8, 0.92)');
    pGrad.addColorStop(0.65, 'rgba(18, 18, 18, 0.6)');
    pGrad.addColorStop(1, 'rgba(18, 18, 18, 0)');
    rctx.fillStyle = pGrad;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();

    // Subtle cool water tint on color map
    const cGrad = ctx.createRadialGradient(px, py, 5, px, py, rad);
    cGrad.addColorStop(0, 'rgba(42, 62, 88, 0.25)');
    cGrad.addColorStop(1, 'rgba(42, 62, 88, 0)');
    ctx.fillStyle = cGrad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: toTexture(c, 1, 1, true),
    roughness: toTexture(rc, 1, 1, false),
    bump: toTexture(bc, 1, 1, false),
  };
}

function createStainedGlassTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);
  const rand = seededRand(777);

  // Rich glowing blue-and-violet background gradient matching Screenshot #1
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#6a48e8');
  bg.addColorStop(0.28, '#4a6fff');
  bg.addColorStop(0.62, '#3a86ff');
  bg.addColorStop(1, '#2648c4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Diamond-quarry stained glass cells
  const stepX = 32;
  const stepY = 48;
  for (let y = -stepY; y <= h + stepY; y += stepY) {
    for (let x = -stepX; x <= w + stepX; x += stepX) {
      const cx = x + (((y / stepY) & 1) ? stepX * 0.5 : 0);
      const cy = y;
      const palette = [
        '#5a88ff',
        '#7d5cff',
        '#3db8ff',
        '#9075ff',
        '#4c66e8',
        '#6ec6ff',
        '#5c42cc',
      ];
      const col = palette[Math.floor(rand() * palette.length)];

      ctx.beginPath();
      ctx.moveTo(cx, cy - stepY * 0.5);
      ctx.lineTo(cx + stepX * 0.5, cy);
      ctx.lineTo(cx, cy + stepY * 0.5);
      ctx.lineTo(cx - stepX * 0.5, cy);
      ctx.closePath();

      const cellGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, stepY * 0.55);
      cellGrad.addColorStop(0, '#c8e4ff');
      cellGrad.addColorStop(0.35, col);
      cellGrad.addColorStop(1, '#222b7a');
      ctx.fillStyle = cellGrad;
      ctx.fill();

      // Lead cames
      ctx.strokeStyle = '#181e30';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }
  }

  // Ornate rose/lancet Gothic border & central medallion glow
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 12, w * 0.5, h * 0.42, w * 0.72);
  glow.addColorStop(0, 'rgba(180, 225, 255, 0.42)');
  glow.addColorStop(0.5, 'rgba(110, 145, 255, 0.16)');
  glow.addColorStop(1, 'rgba(18, 20, 48, 0.52)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Outer stone/iron frame & Gothic mullions
  ctx.strokeStyle = '#141926';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 0);
  ctx.lineTo(w * 0.5, h);
  ctx.moveTo(0, h * 0.35);
  ctx.lineTo(w, h * 0.35);
  ctx.moveTo(0, h * 0.68);
  ctx.lineTo(w, h * 0.68);
  ctx.stroke();

  return toTexture(c, 1, 1, true);
}

function createVerdigrisCopperTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(909);

  // Base oxidized teal-emerald copper matching Screenshot #2 gazebo dome
  ctx.fillStyle = '#1d5c55';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#303030';
  bctx.fillRect(0, 0, size, size);

  const rows = 14;
  const cols = 14;
  const rw = size / cols;
  const rh = size / rows;

  for (let r = rows; r >= -1; r--) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cx = col * rw + off + rw * 0.5;
      const cy = r * rh + rh * 0.5;
      const v = rand();
      const rr = Math.round(30 + v * 36);
      const gg = Math.round(115 + v * 58);
      const bb = Math.round(102 + v * 46);

      const g = ctx.createRadialGradient(cx, cy - rh * 0.2, 2, cx, cy, rw * 0.72);
      g.addColorStop(0, `rgb(${rr + 32}, ${gg + 44}, ${bb + 36})`);
      g.addColorStop(0.65, `rgb(${rr}, ${gg}, ${bb})`);
      g.addColorStop(1, `rgb(${Math.max(10, rr - 14)}, ${Math.max(30, gg - 40)}, ${Math.max(30, bb - 35)})`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rw * 0.56, 0, Math.PI * 2);
      ctx.fill();

      // Aged bronze / golden-copper rim catchlight
      ctx.strokeStyle = 'rgba(182, 152, 92, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rw * 0.53, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Bump scalloped tile
      const bg = bctx.createRadialGradient(cx, cy, 2, cx, cy, rw * 0.58);
      bg.addColorStop(0, '#f0f0f0');
      bg.addColorStop(0.8, '#888888');
      bg.addColorStop(1, '#181818');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.arc(cx, cy, rw * 0.55, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  return {
    map: toTexture(c, 1, 1, true),
    bump: toTexture(bc, 1, 1, false),
  };
}

function createCathedralDoorTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [c, ctx] = makeCanvas(w, h);

  // Dark slate-blue heavy timber doors (matching Screenshot #1!)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#2a364c');
  grad.addColorStop(0.5, '#222d40');
  grad.addColorStop(1, '#182130');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Vertical planks
  ctx.strokeStyle = 'rgba(10, 14, 22, 0.65)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Center double-door seam
  ctx.fillStyle = '#0d121c';
  ctx.fillRect(w * 0.5 - 4, 0, 8, h);

  // Ornate Gothic iron-and-silver filigree hinges across both doors
  const drawFiligreeStrap = (y: number) => {
    ctx.strokeStyle = '#536c8f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(w * 0.5 - 22, y);
    ctx.moveTo(w - 16, y);
    ctx.lineTo(w * 0.5 + 22, y);
    ctx.stroke();

    // Decorative arrow / fleur-de-lis finials
    ctx.strokeStyle = '#6f8bb3';
    ctx.lineWidth = 4;
    for (const dir of [-1, 1]) {
      const tipX = w * 0.5 + dir * 32;
      ctx.beginPath();
      ctx.moveTo(tipX, y);
      ctx.lineTo(tipX + dir * 24, y - 16);
      ctx.moveTo(tipX, y);
      ctx.lineTo(tipX + dir * 24, y + 16);
      ctx.moveTo(tipX + dir * 48, y);
      ctx.lineTo(tipX + dir * 70, y - 22);
      ctx.moveTo(tipX + dir * 48, y);
      ctx.lineTo(tipX + dir * 70, y + 22);
      ctx.stroke();
    }
  };
  drawFiligreeStrap(120);
  drawFiligreeStrap(265);
  drawFiligreeStrap(410);

  // Brass door knockers
  for (const dx of [w * 0.5 - 42, w * 0.5 + 42]) {
    ctx.strokeStyle = '#b89b6a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(dx, 295, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Framing border
  ctx.strokeStyle = '#141c29';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, w - 14, h - 14);

  return toTexture(c, 1, 1, true);
}

function createWoodPlankTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);
  const rand = seededRand(303);

  ctx.fillStyle = '#382a21';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, size, size);

  const planks = 8;
  const ph = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    const tone = (rand() - 0.5) * 20;
    ctx.fillStyle = `rgb(${Math.round(62 + tone)}, ${Math.round(47 + tone * 0.8)}, ${Math.round(38 + tone * 0.6)})`;
    ctx.fillRect(0, y + 2, size, ph - 4);
    bctx.fillStyle = `rgb(${150 + Math.floor(tone)},${150 + Math.floor(tone)},${150 + Math.floor(tone)})`;
    bctx.fillRect(0, y + 2, size, ph - 4);

    // Grain streaks
    for (let g = 0; g < 18; g++) {
      const gy = y + 4 + rand() * (ph - 8);
      ctx.strokeStyle = `rgba(22, 15, 10, ${0.15 + rand() * 0.2})`;
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 6, size * 0.66, gy + (rand() - 0.5) * 6, size, gy);
      ctx.stroke();
    }
  }

  return {
    map: toTexture(c, 1, 1, true),
    bump: toTexture(bc, 1, 1, false),
  };
}

function createMapleLeafTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size * 0.5, size * 0.56);

  // Crimson autumn maple leaf silhouette (matching Screenshot #1!)
  const grad = ctx.createRadialGradient(0, -8, 4, 0, -4, 52);
  grad.addColorStop(0, '#ff4738');
  grad.addColorStop(0.55, '#cf2222');
  grad.addColorStop(1, '#7c1118');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(-4, 14);
  ctx.lineTo(-34, 20);
  ctx.lineTo(-22, 4);
  ctx.lineTo(-48, -10);
  ctx.lineTo(-20, -14);
  ctx.lineTo(-26, -36);
  ctx.lineTo(-9, -24);
  ctx.lineTo(0, -56);
  ctx.lineTo(9, -24);
  ctx.lineTo(26, -36);
  ctx.lineTo(20, -14);
  ctx.lineTo(48, -10);
  ctx.lineTo(22, 4);
  ctx.lineTo(34, 20);
  ctx.lineTo(4, 14);
  ctx.closePath();
  ctx.fill();

  // Stem & subtle veins
  ctx.strokeStyle = '#5c1214';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, -34);
  ctx.moveTo(0, 4);
  ctx.lineTo(-26, -8);
  ctx.moveTo(0, 4);
  ctx.lineTo(26, -8);
  ctx.stroke();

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
  ctx.clearRect(0, 0, size, size);

  const count = 90;
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.pow(rand(), 0.65) * 96;
    const x = size * 0.5 + Math.cos(angle) * dist;
    const y = size * 0.5 + Math.sin(angle) * dist;
    const r = 10 + rand() * 16;
    const rot = rand() * Math.PI * 2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    if (crimson) {
      const colors = ['#a81a24', '#c92626', '#db3c2e', '#7e121b', '#e3553a', '#631018'];
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    } else {
      const colors = ['#1c2832', '#26363f', '#152028', '#2e3f45', '#1b2b2c'];
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    }

    // Star/maple-like leaf dab
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.32, -r * 0.25);
    ctx.lineTo(r * 0.9, -r * 0.15);
    ctx.lineTo(r * 0.35, r * 0.28);
    ctx.lineTo(r * 0.5, r * 0.85);
    ctx.lineTo(0, r * 0.42);
    ctx.lineTo(-r * 0.5, r * 0.85);
    ctx.lineTo(-r * 0.35, r * 0.28);
    ctx.lineTo(-r * 0.9, -r * 0.15);
    ctx.lineTo(-r * 0.32, -r * 0.25);
    ctx.closePath();
    ctx.fill();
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
  ctx.clearRect(0, 0, size, size);
  const half = size / 2;

  const g = ctx.createRadialGradient(half, half, 0, half, half, half * 0.65);
  g.addColorStop(0, 'rgba(255, 248, 215, 1)');
  g.addColorStop(0.25, 'rgba(255, 222, 145, 0.7)');
  g.addColorStop(1, 'rgba(255, 200, 100, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 4-point sharp monocle glint cross
  ctx.fillStyle = 'rgba(255, 252, 235, 0.95)';
  ctx.beginPath();
  ctx.moveTo(half, 4);
  ctx.lineTo(half + 4, half - 4);
  ctx.lineTo(size - 4, half);
  ctx.lineTo(half + 4, half + 4);
  ctx.lineTo(half, size - 4);
  ctx.lineTo(half - 4, half + 4);
  ctx.lineTo(4, half);
  ctx.lineTo(half - 4, half - 4);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createClothTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#171c26';
  ctx.fillRect(0, 0, size, size);

  // Fine Victorian wool herringbone / pinstripe weave
  for (let x = 0; x < size; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(184, 155, 106, 0.055)' : 'rgba(255,255,255,0.025)';
    ctx.fillRect(x, 0, 1, size);
  }
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, size, 1);
  }
  return toTexture(c, 2, 2, true);
}

function createSlateRoofTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(812);
  ctx.fillStyle = '#202836';
  ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rw = size / cols;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 28 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 20})`;
      ctx.fillRect(col * rw + off + 1, r * rh + 1, rw - 2, rh - 2);
    }
  }
  return toTexture(c, 2, 2, true);
}

function createWarmWindowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const [c, ctx] = makeCanvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#ffd88a');
  g.addColorStop(0.55, '#f2a84b');
  g.addColorStop(1, '#c96d28');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Mullions
  ctx.strokeStyle = '#1b1d24';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h * 0.33);
  ctx.lineTo(w, h * 0.33);
  ctx.moveTo(0, h * 0.66);
  ctx.lineTo(w, h * 0.66);
  ctx.stroke();

  return toTexture(c, 1, 1, true);
}

function createBarkTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const rand = seededRand(212);
  ctx.fillStyle = '#2d2420';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(16,12,10,0.45)' : 'rgba(85,72,62,0.22)';
    ctx.lineWidth = 1.5 + rand() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 14, size * 0.33, x + (rand() - 0.5) * 14, size * 0.66, x, size);
    ctx.stroke();
  }
  return toTexture(c, 1, 2, true);
}

export function createTextureLibrary(): TextureLibrary {
  const warmStone = createMasonryTextures([178, 169, 156], 101);
  const darkStone = createMasonryTextures([92, 99, 112], 202);
  const cobble = createCobblestoneTextures();
  const copper = createVerdigrisCopperTextures();
  const wood = createWoodPlankTextures();

  return {
    masonryMap: warmStone.map,
    masonryBump: warmStone.bump,
    darkMasonryMap: darkStone.map,
    cobbleMap: cobble.map,
    cobbleRoughness: cobble.roughness,
    cobbleBump: cobble.bump,
    stainedGlassMap: createStainedGlassTexture(),
    verdigrisCopperMap: copper.map,
    verdigrisCopperBump: copper.bump,
    cathedralDoorMap: createCathedralDoorTexture(),
    woodPlankMap: wood.map,
    woodPlankBump: wood.bump,
    mapleLeafMap: createMapleLeafTexture(),
    foliageClusterMap: createFoliageClusterTexture(true),
    darkFoliageMap: createFoliageClusterTexture(false),
    softGlowMap: createSoftGlowTexture(),
    starGlintMap: createStarGlintTexture(),
    clothMap: createClothTexture(),
    slateRoofMap: createSlateRoofTexture(),
    warmWindowMap: createWarmWindowTexture(),
    barkMap: createBarkTexture(),
  };
}
