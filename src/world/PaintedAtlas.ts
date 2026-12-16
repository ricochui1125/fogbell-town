/**
 * 2x Retina Hand-Painted Sprite & Architecture Studio
 * Inspired by Hollow Knight: Silksong & Nine Sols (九日):
 * - Crisp dark Gothic ink linework (#0b0f17)
 * - Textured gouache color washes, ashlar stone stippling, damp moss/rain streaks
 * - Directional cool-moonlight & warm-lantern rim highlights
 * - Every sprite uses exact ground-baseline anchoring (bottom edge == y = 0 / groundY)
 *   so ZERO buildings, trees, lamps, or benches can ever float or clip!
 */

export interface PaintedSprite {
  canvas: HTMLCanvasElement;
  worldW: number; // width in world meters
  worldH: number; // height in world meters
}

export interface PaintedAtlas {
  cathedral: PaintedSprite;
  gazebo: PaintedSprite;
  townhouseTall0: PaintedSprite;
  townhouseTall1: PaintedSprite;
  townhouseWide0: PaintedSprite;
  townhouseWide1: PaintedSprite;
  tenementEnterable: PaintedSprite;
  warehouse0: PaintedSprite;
  warehouse1: PaintedSprite;
  aqueductBay0: PaintedSprite;
  aqueductBay1: PaintedSprite;
  bellTower: PaintedSprite;
  cliffArch: PaintedSprite;
  mapleCrimson: PaintedSprite;
  mapleDark: PaintedSprite;
  lampSingle: PaintedSprite;
  lampDouble: PaintedSprite;
  lampEmerald: PaintedSprite;
  benchStreet: PaintedSprite;
  benchFg: PaintedSprite;
  liliesFg: PaintedSprite;
  cobbleTile: HTMLCanvasElement;
  woodPierTile: HTMLCanvasElement;
  marbleTile: HTMLCanvasElement;
  mapleLeaf: HTMLCanvasElement;
}

const INK = '#0c1018';
const INK_SOFT = 'rgba(12, 16, 24, 0.72)';

function seeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeSpriteCanvas(worldW: number, worldH: number, pxPerMeter = 88): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  u: number;
} {
  const w = Math.round(worldW * pxPerMeter);
  const h = Math.round(worldH * pxPerMeter);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { canvas, ctx, w, h, u: pxPerMeter };
}

/**
 * Painterly ashlar Gothic stone fill with mortar courses, chisel bevels, granite grain & rain staining.
 */
function paintAshlarWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseRgb: [number, number, number],
  seed: number,
  courseH = 26
): void {
  const rand = seeded(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base weathered stone gradient
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, `rgb(${baseRgb[0] + 18},${baseRgb[1] + 16},${baseRgb[2] + 14})`);
  grad.addColorStop(0.55, `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`);
  grad.addColorStop(1, `rgb(${Math.max(12, baseRgb[0] - 32)},${Math.max(12, baseRgb[1] - 30)},${Math.max(16, baseRgb[2] - 26)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Hand-painted staggered stone blocks
  const rows = Math.ceil(h / courseH);
  for (let r = 0; r < rows; r++) {
    const ry = y + r * courseH;
    const bw = courseH * (1.75 + (r % 2) * 0.25);
    const offset = (r % 2) * (bw * 0.48);
    for (let bx = x - bw; bx < x + w + bw; bx += bw) {
      const px = bx + offset;
      const shade = (rand() - 0.5) * 26;
      const warm = (rand() - 0.5) * 10;
      ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, baseRgb[0] + shade + warm))},${Math.max(0, Math.min(255, baseRgb[1] + shade))},${Math.max(0, Math.min(255, baseRgb[2] + shade - warm * 0.4))},0.55)`;
      ctx.fillRect(px + 1.5, ry + 1.5, bw - 3, courseH - 3);

      // Subtle cool rim-light along top edge of each block
      ctx.fillStyle = 'rgba(235, 240, 250, 0.08)';
      ctx.fillRect(px + 2, ry + 1.5, bw - 4, 2);

      // Inked mortar groove
      ctx.strokeStyle = 'rgba(12, 16, 24, 0.44)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 1, ry + 1, bw - 2, courseH - 2);
    }
  }

  // Painterly stone grain stipple & damp vertical rain streaks
  for (let i = 0; i < Math.floor((w * h) / 360); i++) {
    const gx = x + rand() * w;
    const gy = y + rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(10,14,22,0.12)' : 'rgba(240,234,220,0.09)';
    ctx.fillRect(gx, gy, 2 + rand() * 3, 2 + rand() * 2);
  }
  for (let i = 0; i < Math.max(4, Math.floor(w / 32)); i++) {
    const sx = x + rand() * w;
    const sy = y + rand() * (h * 0.65);
    const sh = 35 + rand() * (h * 0.4);
    const isMoss = rand() > 0.62;
    const sg = ctx.createLinearGradient(sx, sy, sx, sy + sh);
    sg.addColorStop(0, isMoss ? 'rgba(26,56,42,0.28)' : 'rgba(16,22,34,0.28)');
    sg.addColorStop(1, 'rgba(16,22,34,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx, sy, 4 + rand() * 10, sh);
  }

  // Ground-contact damp darkening right along the base (anchoring cleanly to wet street!)
  const baseGrad = ctx.createLinearGradient(0, y + h - 42, 0, y + h);
  baseGrad.addColorStop(0, 'rgba(8,12,20,0)');
  baseGrad.addColorStop(1, 'rgba(8,12,20,0.58)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(x, y + h - 42, w, 42);

  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x, y, w, h);
}

/**
 * Draws a crisp pointed Gothic arch path (base at y = baseY, peak at y = baseY - h).
 */
function tracePointedArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number
): void {
  const hw = w / 2;
  const springY = baseY - h * 0.6;
  ctx.beginPath();
  ctx.moveTo(cx - hw, baseY);
  ctx.lineTo(cx - hw, springY);
  ctx.quadraticCurveTo(cx - hw * 0.86, baseY - h * 0.88, cx, baseY - h);
  ctx.quadraticCurveTo(cx + hw * 0.86, baseY - h * 0.88, cx + hw, springY);
  ctx.lineTo(cx + hw, baseY);
  ctx.closePath();
}

/**
 * Hand-painted glowing sapphire-and-violet leaded diamond stained-glass lancet window.
 */
function paintStainedGlassWindow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number
): void {
  ctx.save();
  // Recessed stone surround
  tracePointedArch(ctx, cx, baseY + 6, w + 24, h + 22);
  ctx.fillStyle = '#333a48';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  tracePointedArch(ctx, cx, baseY, w, h);
  ctx.clip();

  // Luminous sapphire-to-amethyst painted glow
  const g = ctx.createLinearGradient(cx, baseY - h, cx, baseY);
  g.addColorStop(0, '#724cf2');
  g.addColorStop(0.32, '#4a7aff');
  g.addColorStop(0.68, '#3d98ff');
  g.addColorStop(1, '#264ac8');
  ctx.fillStyle = g;
  ctx.fillRect(cx - w / 2, baseY - h, w, h);

  // Hand-colored diamond-quarry glass panes
  const rand = seeded(Math.round(cx * 17 + h));
  const dx = w / 4.5;
  const dy = dx * 1.48;
  const tones = ['#6e9cff', '#8e6aff', '#4bc5ff', '#a884ff', '#5472f2', '#7cd6ff'];
  for (let row = -1; row <= Math.ceil(h / dy) + 1; row++) {
    for (let col = -1; col <= 5; col++) {
      const qx = cx - w / 2 + col * dx + (row % 2) * (dx * 0.5);
      const qy = baseY - h + row * dy;
      ctx.beginPath();
      ctx.moveTo(qx, qy - dy * 0.5);
      ctx.lineTo(qx + dx * 0.5, qy);
      ctx.lineTo(qx, qy + dy * 0.5);
      ctx.lineTo(qx - dx * 0.5, qy);
      ctx.closePath();

      const cg = ctx.createRadialGradient(qx, qy, 2, qx, qy, dy * 0.55);
      cg.addColorStop(0, '#d6edff');
      cg.addColorStop(0.42, tones[Math.floor(rand() * tones.length)]);
      cg.addColorStop(1, '#202b7a');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = '#121828';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  // Gothic mullion crossbars & trefoil rose top
  ctx.strokeStyle = '#141926';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, baseY - h);
  ctx.moveTo(cx - w / 2, baseY - h * 0.34);
  ctx.lineTo(cx + w / 2, baseY - h * 0.34);
  ctx.moveTo(cx - w / 2, baseY - h * 0.66);
  ctx.lineTo(cx + w / 2, baseY - h * 0.66);
  ctx.stroke();

  ctx.restore();

  // Outer inked Gothic arch molding & stone sill
  tracePointedArch(ctx, cx, baseY, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.fillStyle = '#a9a295';
  ctx.fillRect(cx - w * 0.58, baseY - 2, w * 1.16, 12);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(cx - w * 0.58, baseY - 2, w * 1.16, 12);
}

/**
 * Hand-painted warm mullioned Victorian house window.
 */
function paintWarmWindow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  lit = true
): void {
  ctx.save();
  tracePointedArch(ctx, cx, baseY, w, h);
  if (lit) {
    const g = ctx.createLinearGradient(cx, baseY - h, cx, baseY);
    g.addColorStop(0, '#ffe39e');
    g.addColorStop(0.55, '#efa449');
    g.addColorStop(1, '#b65f26');
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = '#1a2334';
  }
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#141822';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, baseY - h);
  ctx.moveTo(cx - w / 2, baseY - h * 0.35);
  ctx.lineTo(cx + w / 2, baseY - h * 0.35);
  ctx.moveTo(cx - w / 2, baseY - h * 0.68);
  ctx.lineTo(cx + w / 2, baseY - h * 0.68);
  ctx.stroke();
  ctx.restore();

  tracePointedArch(ctx, cx, baseY, w, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = '#9e978b';
  ctx.fillRect(cx - w * 0.6, baseY - 1, w * 1.2, 8);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - w * 0.6, baseY - 1, w * 1.2, 8);
}

/**
 * Carved dark oak double Gothic door with pointed panels, wrought-iron hinges & brass knockers.
 */
function paintCarvedOakDoor(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
  isDouble = true
): void {
  ctx.save();
  ctx.fillStyle = '#251e20';
  ctx.fillRect(cx - w / 2, baseY - h, w, h);

  // Wood plank seams
  const planks = isDouble ? 10 : 5;
  ctx.strokeStyle = 'rgba(8,6,8,0.65)';
  ctx.lineWidth = 2;
  for (let i = 1; i < planks; i++) {
    const px = cx - w / 2 + (i / planks) * w;
    ctx.beginPath();
    ctx.moveTo(px, baseY - h);
    ctx.lineTo(px, baseY);
    ctx.stroke();
  }

  // Carved pointed panels
  const leaves = isDouble ? [cx - w * 0.25, cx + w * 0.25] : [cx];
  const pw = isDouble ? w * 0.34 : w * 0.62;
  for (const lx of leaves) {
    tracePointedArch(ctx, lx, baseY - h * 0.14, pw, h * 0.34);
    ctx.fillStyle = 'rgba(12,10,14,0.42)';
    ctx.fill();
    ctx.strokeStyle = '#473c38';
    ctx.lineWidth = 3;
    ctx.stroke();

    tracePointedArch(ctx, lx, baseY - h * 0.56, pw, h * 0.34);
    ctx.fillStyle = 'rgba(12,10,14,0.42)';
    ctx.fill();
    ctx.stroke();
  }

  // Wrought-iron fleur-de-lis hinges
  ctx.strokeStyle = '#536275';
  ctx.lineWidth = 4;
  for (const hy of [0.24, 0.52, 0.78]) {
    const yy = baseY - h * hy;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.48, yy);
    ctx.lineTo(cx - (isDouble ? 8 : -w * 0.24), yy);
    if (isDouble) {
      ctx.moveTo(cx + w * 0.48, yy);
      ctx.lineTo(cx + 8, yy);
    }
    ctx.stroke();
  }

  if (isDouble) {
    ctx.fillStyle = '#0c0d12';
    ctx.fillRect(cx - 3, baseY - h, 6, h);
    // Brass ring knockers
    for (const kx of [cx - w * 0.12, cx + w * 0.12]) {
      ctx.strokeStyle = '#cfa968';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(kx, baseY - h * 0.45, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#cfa968';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(cx + w * 0.28, baseY - h * 0.46, 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - w / 2, baseY - h, w, h);
  ctx.restore();
}

function paintFlutedPillar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number
): void {
  const grad = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  grad.addColorStop(0, '#78746c');
  grad.addColorStop(0.28, '#cbc4b6');
  grad.addColorStop(0.7, '#9f998d');
  grad.addColorStop(1, '#585652');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - w / 2, baseY - h, w, h);

  // Fluting lines
  ctx.strokeStyle = 'rgba(18,22,30,0.34)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 3; i++) {
    const fx = cx - w / 2 + (i / 4) * w;
    ctx.beginPath();
    ctx.moveTo(fx, baseY - h + 16);
    ctx.lineTo(fx, baseY - 22);
    ctx.stroke();
  }

  // Carved plinth base & capital
  ctx.fillStyle = '#aba498';
  ctx.fillRect(cx - w * 0.68, baseY - 24, w * 1.36, 24);
  ctx.fillRect(cx - w * 0.72, baseY - h - 8, w * 1.44, 18);

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(cx - w / 2, baseY - h, w, h);
  ctx.strokeRect(cx - w * 0.68, baseY - 24, w * 1.36, 24);
  ctx.strokeRect(cx - w * 0.72, baseY - h - 8, w * 1.44, 18);
}

function buildCathedralSprite(): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(22, 16.5, 76);
  const cx = w * 0.5;
  const baseY = h;

  // Flanking Gothic spire towers rising into the mist
  for (const side of [-1, 1]) {
    const tx = cx + side * 7.6 * u;
    paintAshlarWall(ctx, tx - 2.3 * u, baseY - 13.4 * u, 4.6 * u, 13.4 * u, [152, 146, 136], side > 0 ? 11 : 12, 24);
    // Steep inked slate spire
    ctx.fillStyle = '#1e2736';
    ctx.beginPath();
    ctx.moveTo(tx - 2.55 * u, baseY - 13.4 * u);
    ctx.lineTo(tx, baseY - 16.3 * u);
    ctx.lineTo(tx + 2.55 * u, baseY - 13.4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Rim highlight on spire edge
    ctx.strokeStyle = 'rgba(180,205,235,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx - 2.4 * u, baseY - 13.4 * u);
    ctx.lineTo(tx, baseY - 16.2 * u);
    ctx.stroke();
  }

  // Main monumental Sanctum Cathedral limestone nave wall
  paintAshlarWall(ctx, cx - 9.8 * u, baseY - 11.8 * u, 19.6 * u, 11.8 * u, [172, 164, 152], 77, 26);

  // Carved horizontal Gothic cornices
  for (const cy of [8.2, 11.7]) {
    ctx.fillStyle = '#bfb7a9';
    ctx.fillRect(cx - 10.1 * u, baseY - cy * u, 20.2 * u, 0.36 * u);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(cx - 10.1 * u, baseY - cy * u, 20.2 * u, 0.36 * u);
  }

  // Central Rose Window above portal
  const roseY = baseY - 10.0 * u;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, roseY, 1.35 * u, 0, Math.PI * 2);
  const rg = ctx.createRadialGradient(cx, roseY, 6, cx, roseY, 1.35 * u);
  rg.addColorStop(0, '#c8e4ff');
  rg.addColorStop(0.5, '#5a78ff');
  rg.addColorStop(1, '#36289a');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = '#b8b0a0';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, roseY);
    ctx.lineTo(cx + Math.cos(a) * 1.32 * u, roseY + Math.sin(a) * 1.32 * u);
    ctx.stroke();
  }
  ctx.restore();

  // Stepped Triple Nested Gothic Pointed Archivolts!
  const archTiers = [
    { aw: 7.4 * u, ah: 8.4 * u, fill: '#b9b1a2' },
    { aw: 6.1 * u, ah: 7.4 * u, fill: '#8e887d' },
    { aw: 4.8 * u, ah: 6.4 * u, fill: '#1a202c' },
  ];
  for (const tier of archTiers) {
    tracePointedArch(ctx, cx, baseY, tier.aw, tier.ah);
    ctx.fillStyle = tier.fill;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Gothic Tracery Tympanum Rings above doors
  ctx.strokeStyle = '#9a9386';
  ctx.lineWidth = 4.5;
  for (const [rx, ry, rr] of [[-0.95, 5.1, 0.36], [0, 5.5, 0.44], [0.95, 5.1, 0.36]]) {
    ctx.beginPath();
    ctx.arc(cx + rx * u, baseY - ry * u, rr * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = '#9a9386';
    ctx.lineWidth = 4.5;
  }

  // Grand Carved Recessed Oak Double Cathedral Doors!
  paintCarvedOakDoor(ctx, cx, baseY - 0.3 * u, 4.1 * u, 4.35 * u, true);

  // Broad Ground-Anchored Stone Entry Steps flush to groundY!
  for (let s = 0; s < 3; s++) {
    const sw = (5.2 + s * 1.3) * u;
    const sh = 0.14 * u;
    const sy = baseY - (3 - s) * sh;
    ctx.fillStyle = s === 0 ? '#c4bcb0' : s === 1 ? '#b2aa9c' : '#9c9487';
    ctx.fillRect(cx - sw / 2, sy, sw, sh);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - sw / 2, sy, sw, sh);
  }

  // Towering Fluted Gothic Stone Columns flanking portal
  for (const px of [-4.2, -3.35, 3.35, 4.2]) {
    paintFlutedPillar(ctx, cx + px * u, baseY, 0.62 * u, 8.2 * u);
  }

  // Radiant Flanking Blue-and-Violet Stained Glass Lancet Windows!
  paintStainedGlassWindow(ctx, cx - 6.8 * u, baseY - 1.15 * u, 2.75 * u, 5.95 * u);
  paintStainedGlassWindow(ctx, cx + 6.8 * u, baseY - 1.15 * u, 2.75 * u, 5.95 * u);

  // Twin Wall-Mounted Wrought-Iron Lantern Brackets flanking portal
  for (const side of [-1, 1]) {
    const lx = cx + side * 3.75 * u;
    const ly = baseY - 4.45 * u;
    ctx.fillStyle = '#141922';
    ctx.fillRect(lx - 5, ly - 24, 10, 48);
    ctx.fillStyle = '#fff5d4';
    ctx.beginPath();
    ctx.moveTo(lx - 11, ly - 14);
    ctx.lineTo(lx + 11, ly - 14);
    ctx.lineTo(lx + 7, ly + 16);
    ctx.lineTo(lx - 7, ly + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#151a24';
    ctx.beginPath();
    ctx.moveTo(lx - 15, ly - 14);
    ctx.lineTo(lx, ly - 29);
    ctx.lineTo(lx + 15, ly - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  return { canvas, worldW: 22, worldH: 16.5 };
}

function buildGazeboSprite(): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(10.8, 11.4, 84);
  const cx = w * 0.5;
  const baseY = h;
  const rad = 3.8 * u;
  const plinthH = 0.65 * u;
  const colH = 4.45 * u;
  const colTopY = baseY - plinthH - colH;

  // Stepped octagonal carved stone plinth strictly flush to baseY
  ctx.fillStyle = '#a8a092';
  ctx.fillRect(cx - rad * 1.16, baseY - 0.34 * u, rad * 2.32, 0.34 * u);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(cx - rad * 1.16, baseY - 0.34 * u, rad * 2.32, 0.34 * u);
  ctx.fillStyle = '#beb6a8';
  ctx.fillRect(cx - rad * 1.05, baseY - plinthH, rad * 2.1, 0.32 * u);
  ctx.strokeRect(cx - rad * 1.05, baseY - plinthH, rad * 2.1, 0.32 * u);

  // Back interior dark arch shadow depth
  ctx.fillStyle = 'rgba(14,20,32,0.55)';
  ctx.fillRect(cx - rad * 0.92, colTopY, rad * 1.84, colH);

  // Illuminated 3-Tier Carved Stone Water Fountain inside Gazebo!
  const fY = baseY - plinthH;
  ctx.fillStyle = '#b4ac9e';
  ctx.fillRect(cx - 1.75 * u, fY - 0.65 * u, 3.5 * u, 0.65 * u);
  ctx.strokeRect(cx - 1.75 * u, fY - 0.65 * u, 3.5 * u, 0.65 * u);
  ctx.fillRect(cx - 0.32 * u, fY - 3.25 * u, 0.64 * u, 2.65 * u);
  ctx.strokeRect(cx - 0.32 * u, fY - 3.25 * u, 0.64 * u, 2.65 * u);

  // Luminous translucent water sheets cascading between tiers
  const wGrad = ctx.createLinearGradient(0, fY - 3.1 * u, 0, fY - 0.65 * u);
  wGrad.addColorStop(0, 'rgba(148, 224, 232, 0.72)');
  wGrad.addColorStop(1, 'rgba(66, 174, 192, 0.58)');
  ctx.fillStyle = wGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 0.62 * u, fY - 3.05 * u);
  ctx.lineTo(cx + 0.62 * u, fY - 3.05 * u);
  ctx.lineTo(cx + 0.92 * u, fY - 1.95 * u);
  ctx.lineTo(cx - 0.92 * u, fY - 1.95 * u);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 1.18 * u, fY - 1.9 * u);
  ctx.lineTo(cx + 1.18 * u, fY - 1.9 * u);
  ctx.lineTo(cx + 1.48 * u, fY - 0.65 * u);
  ctx.lineTo(cx - 1.48 * u, fY - 0.65 * u);
  ctx.closePath();
  ctx.fill();

  // Fountain stone bowls
  ctx.fillStyle = '#c5bdb0';
  ctx.fillRect(cx - 1.25 * u, fY - 2.02 * u, 2.5 * u, 0.24 * u);
  ctx.strokeRect(cx - 1.25 * u, fY - 2.02 * u, 2.5 * u, 0.24 * u);
  ctx.fillRect(cx - 0.72 * u, fY - 3.15 * u, 1.44 * u, 0.2 * u);
  ctx.strokeRect(cx - 0.72 * u, fY - 3.15 * u, 1.44 * u, 0.2 * u);

  // Hand-Painted Oxidized Verdigris-Green Scalloped Copper Dome!
  const domeY = colTopY - 0.2 * u;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, domeY, rad * 0.98, Math.PI, 0);
  ctx.closePath();
  const dGrad = ctx.createRadialGradient(cx - rad * 0.28, domeY - rad * 0.45, 10, cx, domeY, rad * 1.05);
  dGrad.addColorStop(0, '#52c4b0');
  dGrad.addColorStop(0.45, '#257c70');
  dGrad.addColorStop(0.85, '#154e49');
  dGrad.addColorStop(1, '#0e3230');
  ctx.fillStyle = dGrad;
  ctx.fill();
  ctx.clip();

  // Painterly scalloped copper fish-scale roof shingles!
  const rows = 9;
  const shH = (rad * 0.98) / rows;
  for (let r = 0; r < rows; r++) {
    const sy = domeY - r * shH;
    const cols = 12;
    const shW = (rad * 2.1) / cols;
    const off = (r % 2) * (shW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const sx = cx - rad + c * shW + off;
      ctx.strokeStyle = 'rgba(12, 24, 24, 0.48)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sx, sy - shH * 0.35, shW * 0.52, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(198, 174, 114, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy - shH * 0.38, shW * 0.48, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Aged bronze dome ribs & finial spire
  ctx.beginPath();
  ctx.arc(cx, domeY, rad * 0.98, Math.PI, 0);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.strokeStyle = '#c5a466';
  ctx.lineWidth = 3;
  for (const f of [-0.56, 0, 0.56]) {
    ctx.beginPath();
    ctx.ellipse(cx, domeY, Math.abs(f) * rad + 4, rad * 0.97, 0, Math.PI, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#a88752';
  ctx.beginPath();
  ctx.moveTo(cx - 12, domeY - rad * 0.95);
  ctx.lineTo(cx, domeY - rad * 1.46);
  ctx.lineTo(cx + 12, domeY - rad * 0.95);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 4 Front Fluted Columns, Pointed Gothic Gables & Pinnacles!
  const cols = [-0.94, -0.34, 0.34, 0.94];
  for (const frac of cols) {
    const px = cx + frac * rad;
    paintFlutedPillar(ctx, px, fY, 0.46 * u, colH);
    // Spire pinnacle atop column
    ctx.fillStyle = '#c4bcb0';
    ctx.beginPath();
    ctx.moveTo(px - 0.26 * u, colTopY - 0.1 * u);
    ctx.lineTo(px, colTopY - 1.38 * u);
    ctx.lineTo(px + 0.26 * u, colTopY - 0.1 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Pointed Gothic stone gables spanning columns
  for (let i = 0; i < 3; i++) {
    const x0 = cx + cols[i] * rad;
    const x1 = cx + cols[i + 1] * rad;
    const xm = (x0 + x1) * 0.5;
    const span = x1 - x0;
    ctx.fillStyle = '#c9c1b2';
    ctx.beginPath();
    ctx.moveTo(x0, colTopY + 8);
    ctx.lineTo(xm, colTopY - 1.15 * u);
    ctx.lineTo(x1, colTopY + 8);
    ctx.lineTo(x1 - span * 0.12, colTopY + 8);
    ctx.quadraticCurveTo(xm, colTopY - 0.65 * u, x0 + span * 0.12, colTopY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  return { canvas, worldW: 10.8, worldH: 11.4 };
}

function buildTownhouseSprite(
  worldW: number,
  worldH: number,
  darkStone: boolean,
  isEnterable: boolean,
  seed: number
): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(worldW + 1.2, worldH + 4.2, 76);
  const cx = w * 0.5;
  const baseY = h;
  const bw = worldW * u;
  const bh = worldH * u;
  const roofH = 3.4 * u;

  // Brick/stone chimney stack
  paintAshlarWall(ctx, cx + bw * 0.22, baseY - bh - roofH * 0.92, 0.95 * u, 2.8 * u, [84, 88, 98], seed + 5, 16);

  // Steep pitched slate Gothic gable roof with inked tiles
  ctx.fillStyle = '#1c2432';
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.54, baseY - bh);
  ctx.lineTo(cx, baseY - bh - roofH);
  ctx.lineTo(cx + bw * 0.54, baseY - bh);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Slate ridge & moonlight edge rim
  ctx.strokeStyle = 'rgba(182,204,230,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.52, baseY - bh);
  ctx.lineTo(cx, baseY - bh - roofH + 2);
  ctx.stroke();

  // Main Gothic stone facade anchored flush to baseY!
  paintAshlarWall(
    ctx,
    cx - bw / 2,
    baseY - bh,
    bw,
    bh,
    darkStone ? [96, 102, 114] : [156, 148, 138],
    seed,
    24
  );

  // Cornices & corner stone quoins
  ctx.fillStyle = darkStone ? '#8c92a0' : '#c4bbb0';
  ctx.fillRect(cx - bw * 0.52, baseY - bh - 4, bw * 1.04, 14);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(cx - bw * 0.52, baseY - bh - 4, bw * 1.04, 14);

  // Mullioned warm Victorian windows
  const rand = seeded(seed + 99);
  const floors = Math.max(2, Math.floor(worldH / 3.4));
  const cols = Math.max(2, Math.floor(worldW / 3.0));
  for (let f = 1; f < floors; f++) {
    const wy = baseY - (f * 3.15 + 0.65) * u;
    if (wy < baseY - bh + 2.0 * u) continue;
    for (let c = 0; c < cols; c++) {
      const wx = cx - bw * 0.31 + (cols > 1 ? (c / (cols - 1)) * bw * 0.62 : 0);
      paintWarmWindow(ctx, wx, wy, 1.05 * u, 1.85 * u, rand() > 0.25);
    }
  }

  // Arched recessed ground-floor doorway flush to street!
  tracePointedArch(ctx, cx, baseY, 2.35 * u, 3.25 * u);
  ctx.fillStyle = '#b4aca0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.stroke();
  paintCarvedOakDoor(ctx, cx, baseY, 1.65 * u, 2.65 * u, isEnterable);

  // Warm illuminated transom light above enterable building doors!
  if (isEnterable) {
    ctx.fillStyle = '#ffe099';
    ctx.fillRect(cx - 0.68 * u, baseY - 2.95 * u, 1.36 * u, 0.26 * u);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 0.68 * u, baseY - 2.95 * u, 1.36 * u, 0.26 * u);
  }

  return { canvas, worldW: worldW + 1.2, worldH: worldH + 4.2 };
}

function buildAqueductBaySprite(variant: number): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(12, 13.5, 74);
  const baseY = h;

  // Massive vaulted weathered stone aqueduct wall
  paintAshlarWall(ctx, 0.4 * u, baseY - 12.6 * u, 11.2 * u, 12.6 * u, [90, 96, 108], 310 + variant, 26);

  // Recessed central stone cistern arch channel
  const cx = w * 0.5;
  tracePointedArch(ctx, cx, baseY, 5.4 * u, 9.6 * u);
  ctx.fillStyle = '#151d28';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Iron sluice bars at lower drainage opening
  ctx.strokeStyle = '#1e2632';
  ctx.lineWidth = 4;
  for (let bx = -1.8; bx <= 1.81; bx += 0.6) {
    ctx.beginPath();
    ctx.moveTo(cx + bx * u, baseY);
    ctx.lineTo(cx + bx * u, baseY - 3.2 * u);
    ctx.stroke();
  }

  // Heavy flanking stone buttress piers
  paintFlutedPillar(ctx, 1.2 * u, baseY, 1.5 * u, 12.5 * u);
  paintFlutedPillar(ctx, w - 1.2 * u, baseY, 1.5 * u, 12.5 * u);

  return { canvas, worldW: 12, worldH: 13.5 };
}

function buildBellTowerSprite(): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(12.5, 19.2, 72);
  const cx = w * 0.5;
  const baseY = h;

  // Lower weathered Gothic tower shaft
  paintAshlarWall(ctx, cx - 4.4 * u, baseY - 11.2 * u, 8.8 * u, 11.2 * u, [106, 110, 120], 501, 26);

  // Corner buttresses
  paintAshlarWall(ctx, cx - 5.1 * u, baseY - 9.8 * u, 1.1 * u, 9.8 * u, [142, 138, 130], 502, 22);
  paintAshlarWall(ctx, cx + 4.0 * u, baseY - 9.8 * u, 1.1 * u, 9.8 * u, [142, 138, 130], 503, 22);

  // Open Belfry Chamber arches (y = 11.2 .. 15.2)
  paintAshlarWall(ctx, cx - 4.2 * u, baseY - 15.2 * u, 1.4 * u, 4.0 * u, [146, 140, 132], 504, 22);
  paintAshlarWall(ctx, cx + 2.8 * u, baseY - 15.2 * u, 1.4 * u, 4.0 * u, [146, 140, 132], 505, 22);
  ctx.fillStyle = '#121824';
  ctx.fillRect(cx - 2.8 * u, baseY - 15.2 * u, 5.6 * u, 4.0 * u);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(cx - 2.8 * u, baseY - 15.2 * u, 5.6 * u, 4.0 * u);

  // Oxidized Verdigris Copper Belfry Spire
  ctx.fillStyle = '#1e665e';
  ctx.beginPath();
  ctx.moveTo(cx - 5.0 * u, baseY - 15.2 * u);
  ctx.lineTo(cx, baseY - 19.0 * u);
  ctx.lineTo(cx + 5.0 * u, baseY - 15.2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Narrow tall Gothic slit windows
  paintWarmWindow(ctx, cx, baseY - 6.2 * u, 1.2 * u, 2.8 * u, true);

  // Ground-anchored carved enterable oak door (`F`)!
  tracePointedArch(ctx, cx, baseY, 2.9 * u, 3.85 * u);
  ctx.fillStyle = '#b9b1a3';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  paintCarvedOakDoor(ctx, cx, baseY, 2.1 * u, 3.1 * u, true);

  return { canvas, worldW: 12.5, worldH: 19.2 };
}

function buildCliffArchSprite(): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(10.5, 9.2, 76);
  const cx = w * 0.5;
  const baseY = h;
  paintFlutedPillar(ctx, cx - 3.6 * u, baseY, 1.25 * u, 6.8 * u);
  paintFlutedPillar(ctx, cx + 3.6 * u, baseY, 1.25 * u, 6.8 * u);
  paintAshlarWall(ctx, cx - 4.4 * u, baseY - 8.1 * u, 8.8 * u, 1.35 * u, [152, 146, 138], 612, 20);
  return { canvas, worldW: 10.5, worldH: 9.2 };
}

/**
 * Hand-Painted Silksong/Nine Sols Style Crimson / Dark Maple Tree:
 * Flared gnarled roots strictly anchored at baseY, inked crooked limbs, and hundreds of layered brush-stroke maple clusters!
 */
function buildMapleTreeSprite(crimson: boolean, seed: number): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(9.2, 9.4, 82);
  const rand = seeded(seed);
  const cx = w * 0.5;
  const baseY = h;

  // Expressive inked gnarled trunk with flared roots planted strictly on groundY
  ctx.save();
  ctx.fillStyle = '#271f1d';
  ctx.beginPath();
  ctx.moveTo(cx - 0.55 * u, baseY);
  ctx.quadraticCurveTo(cx - 0.28 * u, baseY - 1.2 * u, cx - 0.24 * u, baseY - 4.6 * u);
  ctx.lineTo(cx + 0.22 * u, baseY - 4.6 * u);
  ctx.quadraticCurveTo(cx + 0.28 * u, baseY - 1.2 * u, cx + 0.58 * u, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle cool rim-light along left side of trunk bark
  ctx.strokeStyle = 'rgba(175,195,220,0.22)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 0.34 * u, baseY - 0.4 * u);
  ctx.quadraticCurveTo(cx - 0.22 * u, baseY - 2.5 * u, cx - 0.18 * u, baseY - 4.4 * u);
  ctx.stroke();

  // Forked gnarled boughs
  const boughs = [
    [-0.1, 4.1, -2.2, 6.2],
    [0.1, 4.3, 2.3, 6.1],
    [0, 4.5, -0.9, 7.2],
    [0, 4.6, 1.1, 7.1],
  ];
  ctx.strokeStyle = '#271f1d';
  for (const [x0, y0, x1, y1] of boughs) {
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx + x0 * u, baseY - y0 * u);
    ctx.quadraticCurveTo(cx + (x0 + x1) * 0.45 * u, baseY - (y0 + y1) * 0.54 * u, cx + x1 * u, baseY - y1 * u);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = '#271f1d';
  }

  // Painterly multi-layered maple foliage crown (deep shadows -> mid crimson -> glowing scarlet rim!)
  const clusters: [number, number, number][] = [
    [-2.4, 5.7, 1.55], [2.4, 5.6, 1.6], [-1.5, 6.9, 1.75], [1.55, 6.85, 1.75],
    [0, 7.6, 1.85], [0, 6.1, 1.65], [-3.1, 5.1, 1.15], [3.1, 5.05, 1.18],
  ];
  const shadowCols = crimson ? ['#4f0a12', '#6a1019', '#82141e'] : ['#0d141c', '#14202a', '#1b2a34'];
  const midCols = crimson ? ['#9e1a24', '#bc2228', '#d4322d'] : ['#1e2e3a', '#263a46', '#2c424d'];
  const rimCols = crimson ? ['#e44c38', '#f06848', '#d93d30'] : ['#3c5464', '#4a6476', '#334a58'];

  const paintLeafDabs = (palette: string[], yBias: number, density: number, sizeScale: number) => {
    for (const [ox, oy, rad] of clusters) {
      for (let i = 0; i < density; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.pow(rand(), 0.65) * rad * u;
        const lx = cx + ox * u + Math.cos(a) * d;
        const ly = baseY - oy * u + Math.sin(a) * d * 0.78 + yBias;
        const sz = (10 + rand() * 14) * sizeScale;
        const rot = rand() * Math.PI * 2;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
        // Crisp star-maple gouache leaf dab!
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.28, -sz * 0.25);
        ctx.lineTo(sz * 0.88, -sz * 0.14);
        ctx.lineTo(sz * 0.32, sz * 0.25);
        ctx.lineTo(sz * 0.5, sz * 0.8);
        ctx.lineTo(0, sz * 0.36);
        ctx.lineTo(-sz * 0.5, sz * 0.8);
        ctx.lineTo(-sz * 0.32, sz * 0.25);
        ctx.lineTo(-sz * 0.88, -sz * 0.14);
        ctx.lineTo(-sz * 0.28, -sz * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  };

  paintLeafDabs(shadowCols, 14, 24, 1.12);
  paintLeafDabs(midCols, 0, 26, 0.96);
  paintLeafDabs(rimCols, -14, 14, 0.78);
  ctx.restore();

  return { canvas, worldW: 9.2, worldH: 9.4 };
}

function buildStreetLampSprite(kind: 'single' | 'double' | 'emerald'): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(2.8, 5.8, 86);
  const cx = w * 0.5;
  const baseY = h;
  const poleH = (kind === 'double' ? 4.4 : 4.65) * u;

  // Fluted cast-iron base strictly anchored at baseY
  ctx.fillStyle = '#181e28';
  ctx.beginPath();
  ctx.moveTo(cx - 0.26 * u, baseY);
  ctx.lineTo(cx - 0.18 * u, baseY - 0.85 * u);
  ctx.lineTo(cx + 0.18 * u, baseY - 0.85 * u);
  ctx.lineTo(cx + 0.26 * u, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Slim iron post + subtle rim line
  ctx.fillRect(cx - 0.065 * u, baseY - poleH, 0.13 * u, poleH - 0.8 * u);
  ctx.strokeRect(cx - 0.065 * u, baseY - poleH, 0.13 * u, poleH - 0.8 * u);
  ctx.strokeStyle = 'rgba(175,195,215,0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 0.04 * u, baseY - 0.9 * u);
  ctx.lineTo(cx - 0.04 * u, baseY - poleH + 6);
  ctx.stroke();

  const drawHead = (hx: number, hy: number) => {
    const isEm = kind === 'emerald';
    ctx.fillStyle = isEm ? '#bcfff0' : '#fff5d6';
    ctx.beginPath();
    ctx.moveTo(hx - 13, hy - 18);
    ctx.lineTo(hx + 13, hy - 18);
    ctx.lineTo(hx + 9, hy + 18);
    ctx.lineTo(hx - 9, hy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Iron lantern ribs & pointed cap
    ctx.beginPath();
    ctx.moveTo(hx, hy - 18);
    ctx.lineTo(hx, hy + 18);
    ctx.stroke();
    ctx.fillStyle = '#151b24';
    ctx.beginPath();
    ctx.moveTo(hx - 18, hy - 18);
    ctx.lineTo(hx, hy - 35);
    ctx.lineTo(hx + 18, hy - 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  if (kind === 'double') {
    ctx.strokeStyle = '#181e28';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 0.72 * u, baseY - poleH + 10);
    ctx.quadraticCurveTo(cx, baseY - poleH - 12, cx + 0.72 * u, baseY - poleH + 10);
    ctx.stroke();
    drawHead(cx - 0.72 * u, baseY - poleH - 12);
    drawHead(cx + 0.72 * u, baseY - poleH - 12);
  } else {
    drawHead(cx, baseY - poleH - 18);
  }

  return { canvas, worldW: 2.8, worldH: 5.8 };
}

function buildBenchSprite(foreground: boolean): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(3.2, 1.45, 86);
  const baseY = h;
  const wood = foreground ? '#1c181b' : '#4a392e';
  const woodHi = foreground ? '#292329' : '#655041';

  // Slatted backrest & seat
  for (const [ry, rh] of [[1.16, 0.14], [0.94, 0.14], [0.58, 0.12]]) {
    ctx.fillStyle = wood;
    ctx.fillRect(0.18 * u, baseY - ry * u, 2.84 * u, rh * u);
    ctx.fillStyle = woodHi;
    ctx.fillRect(0.2 * u, baseY - ry * u, 2.8 * u, 3);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(0.18 * u, baseY - ry * u, 2.84 * u, rh * u);
  }
  // Scrolled cast-iron legs planted flush to baseY
  for (const lx of [0.36 * u, w - 0.36 * u]) {
    ctx.fillStyle = '#141922';
    ctx.fillRect(lx - 5, baseY - 1.24 * u, 10, 1.24 * u);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - 5, baseY - 1.24 * u, 10, 1.24 * u);
  }
  return { canvas, worldW: 3.2, worldH: 1.45 };
}

function buildCallaLiliesSprite(): PaintedSprite {
  const { canvas, ctx, w, h, u } = makeSpriteCanvas(4.4, 2.0, 84);
  const rand = seeded(808);
  const baseY = h;

  // Painterly dark hedge foliage anchored flush to baseY
  for (let i = 0; i < 38; i++) {
    const bx = 0.4 * u + rand() * 3.6 * u;
    const by = baseY - 0.22 * u - rand() * 0.72 * u;
    const br = (0.28 + rand() * 0.34) * u;
    ctx.fillStyle = i % 2 === 0 ? '#121b22' : '#1b2830';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  // Luminous ivory-white Calla Lilies rising gracefully from the dark foliage!
  for (let i = 0; i < 7; i++) {
    const fx = (0.65 + (i / 6) * 3.1) * u;
    const fy = baseY - (0.95 + (i % 3) * 0.22) * u;
    ctx.strokeStyle = '#243c34';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(fx, baseY);
    ctx.quadraticCurveTo(fx + ((i % 2) ? 10 : -10), fy + 36, fx, fy);
    ctx.stroke();

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(((i % 3) - 1) * 0.24);
    ctx.fillStyle = '#f3eee2';
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.bezierCurveTo(-16, 4, -14, -18, 0, -22);
    ctx.bezierCurveTo(14, -18, 16, 4, 0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK_SOFT;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Golden spadix center
    ctx.fillStyle = '#e6c56e';
    ctx.beginPath();
    ctx.ellipse(0, -4, 3, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return { canvas, worldW: 4.4, worldH: 2.0 };
}

function buildCobbleStripTile(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rand = seeded(404);

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#273140');
  bg.addColorStop(0.28, '#19212d');
  bg.addColorStop(1, '#0c1018');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Perspective-foreshortened European wet cobblestones receding smoothly from foreground to curb!
  const rows = 9;
  let curY = 8;
  for (let r = 0; r < rows; r++) {
    const rowH = 14 + r * 3.4;
    const cols = 20 - Math.floor(r * 0.6);
    const colW = 1024 / cols;
    const off = (r % 2) * (colW * 0.48);
    for (let col = -1; col <= cols; col++) {
      const px = col * colW + off;
      const tone = 44 + Math.floor(rand() * 28) - r * 2;
      ctx.fillStyle = `rgb(${tone}, ${tone + 6}, ${tone + 18})`;
      ctx.beginPath();
      ctx.roundRect(px + 2, curY + 2, colW - 4, rowH - 4, 5);
      ctx.fill();
      // Wet top specular edge catchlight
      ctx.fillStyle = 'rgba(190, 212, 236, 0.12)';
      ctx.fillRect(px + 5, curY + 3, colW - 10, 2);
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.68)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    curY += rowH;
  }

  // Crisp carved stone curb line right at y = 0..9
  ctx.fillStyle = '#5a6474';
  ctx.fillRect(0, 0, 1024, 9);
  ctx.fillStyle = 'rgba(220,232,245,0.22)';
  ctx.fillRect(0, 0, 1024, 2);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 8, 1024, 2);

  return c;
}

function buildWoodPierTile(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 180;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#241a15';
  ctx.fillRect(0, 0, 512, 180);
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#423026' : '#382820';
    ctx.fillRect(x + 2, 2, 28, 34);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, 2, 28, 34);
  }
  ctx.fillStyle = '#1b1410';
  ctx.fillRect(0, 36, 512, 16);
  return c;
}

function buildMarbleTile(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 220);
  bg.addColorStop(0, '#2a3345');
  bg.addColorStop(1, '#10151f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 220);

  const rows = 6;
  let y = 0;
  for (let r = 0; r < rows; r++) {
    const rh = 20 + r * 5;
    const cols = 8;
    const cw = 512 / cols;
    for (let col = 0; col < cols; col++) {
      const dark = (r + col) % 2 === 0;
      ctx.fillStyle = dark ? 'rgba(24,30,44,0.88)' : 'rgba(68,78,98,0.68)';
      ctx.fillRect(col * cw + 1, y + 1, cw - 2, rh - 2);
      ctx.strokeStyle = 'rgba(10,14,22,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(col * cw, y, cw, rh);
    }
    y += rh;
  }
  return c;
}

function buildMapleLeafSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.translate(32, 34);
  const g = ctx.createRadialGradient(0, -4, 2, 0, -2, 26);
  g.addColorStop(0, '#f24a38');
  g.addColorStop(0.6, '#c42224');
  g.addColorStop(1, '#6e0f16');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 16); ctx.lineTo(-2, 7); ctx.lineTo(-17, 10); ctx.lineTo(-11, 2);
  ctx.lineTo(-24, -5); ctx.lineTo(-10, -7); ctx.lineTo(-13, -18); ctx.lineTo(-4, -12);
  ctx.lineTo(0, -28); ctx.lineTo(4, -12); ctx.lineTo(13, -18); ctx.lineTo(10, -7);
  ctx.lineTo(24, -5); ctx.lineTo(11, 2); ctx.lineTo(17, 10); ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,8,10,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  return c;
}

export function createPaintedAtlas(): PaintedAtlas {
  return {
    cathedral: buildCathedralSprite(),
    gazebo: buildGazeboSprite(),
    townhouseTall0: buildTownhouseSprite(8.4, 11.4, false, false, 101),
    townhouseTall1: buildTownhouseSprite(8.6, 12.2, true, false, 102),
    townhouseWide0: buildTownhouseSprite(9.8, 10.6, false, false, 103),
    townhouseWide1: buildTownhouseSprite(10.0, 11.2, true, false, 104),
    tenementEnterable: buildTownhouseSprite(9.6, 11.6, false, true, 105),
    warehouse0: buildTownhouseSprite(11.0, 9.2, true, false, 106),
    warehouse1: buildTownhouseSprite(10.2, 9.8, false, false, 107),
    aqueductBay0: buildAqueductBaySprite(0),
    aqueductBay1: buildAqueductBaySprite(1),
    bellTower: buildBellTowerSprite(),
    cliffArch: buildCliffArchSprite(),
    mapleCrimson: buildMapleTreeSprite(true, 701),
    mapleDark: buildMapleTreeSprite(false, 702),
    lampSingle: buildStreetLampSprite('single'),
    lampDouble: buildStreetLampSprite('double'),
    lampEmerald: buildStreetLampSprite('emerald'),
    benchStreet: buildBenchSprite(false),
    benchFg: buildBenchSprite(true),
    liliesFg: buildCallaLiliesSprite(),
    cobbleTile: buildCobbleStripTile(),
    woodPierTile: buildWoodPierTile(),
    marbleTile: buildMarbleTile(),
    mapleLeaf: buildMapleLeafSprite(),
  };
}
