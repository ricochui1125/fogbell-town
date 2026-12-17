import {
  CharacterActionState,
  UmbrellaGuardState,
  UmbrellaShieldGeometry,
} from '../types/game';

export interface RimLightInfo {
  /** Signed direction toward dominant warm/accent light (-1 = left, +1 = right) */
  dirX: number;
  /** 0..1 intensity based on proximity to streetlamps / warm cathedral windows / interior lights */
  intensity: number;
  /** RGB color of dominant rim light */
  color: [number, number, number];
}

export interface GlennRenderParams {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  /** Smooth 60 FPS turn-around transition (-1 = full left, +1 = full right) */
  turnBlend: number;
  turnWhip: number;
  action: CharacterActionState;
  actionTimer: number;
  actionDuration: number;
  guardState: UmbrellaGuardState;
  umbrellaOpenAmount: number;
  umbrellaAimAngle: number;
  isGrounded: boolean;
  isGliding: boolean;
  isDissolvedDodge: boolean;
  isPhantom: boolean;
  /** Dynamic horizontal lean (-1..+1) driven by player A/D steering during S pogo-skiff */
  skiffLean: number;
  /** Weighted landing knee-bend absorption (0..1) */
  landingAmount: number;
  /** Guard block/deflect recoil impulse (0..1) */
  guardRecoil: number;
  /** Hurt stagger intensity (0..1) */
  hurtAmount: number;
  /** Brief kinetic strike peak hit-stop accent */
  hitStopActive: boolean;
  coatLift: number;
  walkPhase: number;
  tailAngle: number;
  monocleFlash: number;
  realElapsed: number;
  rimLight: RimLightInfo;
}

type SheetKey = 'idleWalk' | 'combat' | 'actions';

interface FrameSelection {
  sheet: SheetKey;
  frameIndex: number; // 0..4
  scaleX: number;
  scaleY: number;
  rotRad: number;
  offsetX: number; // world meters
  offsetY: number; // world meters
  isOverheadGuard: boolean;
}

interface SpriteAfterimage {
  sheet: SheetKey;
  frameIndex: number;
  x: number;
  y: number;
  facing: 1 | -1;
  scaleX: number;
  scaleY: number;
  rotRad: number;
  age: number;
  maxAge: number;
}

// Uniform repacked transparent PNG cell geometry (2400x540 -> 5 exact 480x540 frames per sheet)
const CELL_W = 480;
const CELL_H = 540;
const ANCHOR_X = 210; // Glenn's head/torso center across all 15 frames!
const GROUND_Y = 512; // Exact boot-sole / idle umbrella-tip ground baseline!
const UPRIGHT_BODY_PX = 372; // Normalized top-of-hat-to-boot height across all 15 frames!
const GLENN_WORLD_HEIGHT_M = 2.38; // Crisp heroic 2.5D screen presence matching Sanctum Cathedral framing!

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Pure Hand-Painted Sprite-Sheet Renderer for Glenn Winston (格伦·温斯顿):
 * - ZERO procedural coded character blocks, polygons, limbs, or umbrellas!
 * - Renders exclusively via `ctx.drawImage(...)` from transparent sprite sheets:
 *     1. `public/assets/glenn_idle_walk.png` (Frame 0: Idle; Frames 1-4: Smooth Aristocratic Walk)
 *     2. `public/assets/glenn_combat.png`    (Frames 0-2: 3-Hit Diagonal Sweeps; Frame 3: Guard; Frame 4: S Pogo-Skiff)
 *     3. `public/assets/glenn_actions.png`   (Frame 0: Jump/Fall; Frame 1: Glide/High Guard; Frame 2: E Stomp; Frame 3: Heavy Thrust; Frame 4: Hurt)
 * - Subtle 60 FPS image-based squash/stretch, directional forward lean, fading real-sprite afterimages,
 *   warm ambient rim tinting (`source-atop` masked strictly to sprite alpha), and 50% opacity full-color Q phantom!
 * - ZERO white curve / crescent / shockwave line below or around the umbrella during S skill!
 */
export class GlennRig {
  private readonly sheets: Record<SheetKey, { img: HTMLImageElement; loaded: boolean }>;
  private readonly tintCanvas: HTMLCanvasElement;
  private readonly tintCtx: CanvasRenderingContext2D;

  private lastShield: UmbrellaShieldGeometry = {
    active: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
    aimAngle: Math.PI * 0.5,
  };

  private readonly afterimages: SpriteAfterimage[] = [];
  private lastGhostTime = -1;
  private lastElapsed = 0;

  constructor() {
    this.sheets = {
      idleWalk: this.loadSheet('./assets/glenn_idle_walk.png'),
      combat: this.loadSheet('./assets/glenn_combat.png'),
      actions: this.loadSheet('./assets/glenn_actions.png'),
    };
    this.tintCanvas = document.createElement('canvas');
    this.tintCanvas.width = CELL_W;
    this.tintCanvas.height = CELL_H;
    this.tintCtx = this.tintCanvas.getContext('2d')!;
  }

  private loadSheet(src: string): { img: HTMLImageElement; loaded: boolean } {
    const img = new Image();
    const entry = { img, loaded: false };
    img.decoding = 'async';
    img.onload = () => {
      entry.loaded = true;
    };
    img.src = src;
    return entry;
  }

  public getRainShield(): UmbrellaShieldGeometry {
    return this.lastShield;
  }

  private selectFrame(p: GlennRenderParams): FrameSelection {
    const dir = p.facing;
    const prog = p.actionDuration > 0 ? clamp(p.actionTimer / p.actionDuration, 0, 1) : 0;
    const spdRatio = clamp(Math.abs(p.vx) / 6.8, 0, 1);
    const landCurve = Math.sin(clamp(p.landingAmount, 0, 1) * Math.PI);

    // Subtle 60 FPS breathing & landing absorption squash/stretch (anchored strictly at groundY!)
    const breathe = Math.sin(p.realElapsed * 2.1);
    let scaleX = 1.0 - breathe * 0.005 + landCurve * 0.075;
    let scaleY = 1.0 + breathe * 0.009 - landCurve * 0.085;
    let rotRad = 0;
    let offsetX = 0;
    let offsetY = 0;
    let sheet: SheetKey = 'idleWalk';
    let frameIndex = 0;
    let isOverheadGuard = false;

    if (p.action === 'hurt') {
      sheet = 'actions';
      frameIndex = 4;
      const recoil = Math.sin(clamp(prog * 1.1, 0, 1) * Math.PI);
      scaleX = 1.04 - recoil * 0.05;
      scaleY = 0.96 + recoil * 0.04;
      rotRad = -dir * recoil * 0.09;
      offsetX = -dir * recoil * 0.14;
    } else if (p.action === 'skiff') {
      // S SKILL: Clean glenn_combat.png Frame 4 gliding smoothly with A/D steering & forward lean (ZERO white curve!)
      sheet = 'combat';
      frameIndex = 4;
      const hover = Math.sin(p.realElapsed * 5.0) * 0.03;
      const lean = clamp(p.skiffLean, -1, 1);
      scaleX = 1.0 + Math.abs(lean) * 0.025;
      scaleY = 1.0 - Math.abs(lean) * 0.02;
      rotRad = lean * 0.125; // Dynamic forward tilt in the steered A / D travel direction!
      offsetY = 0.12 + hover; // Skims cleanly just above wet cobblestones!
    } else if (p.action === 'timestop_cast') {
      // E SKILL: Deliberate 0.50s noble umbrella-tip stomp (actions[2])!
      sheet = 'actions';
      frameIndex = 2;
      if (prog < 0.37) {
        // Gentle aristocratic poise rise before planting
        const t = prog / 0.37;
        const e = 1 - Math.pow(1 - t, 2);
        scaleX = lerp(1.0, 0.96, e);
        scaleY = lerp(1.0, 1.045, e);
        rotRad = -dir * 0.03 * e;
      } else if (prog < 0.66) {
        // Crisp downward plant onto cobblestones at exact 0.50s!
        const t = (prog - 0.37) / 0.29;
        const slam = t * t * (3 - 2 * t);
        scaleX = lerp(0.96, 1.07, slam);
        scaleY = lerp(1.045, 0.935, slam);
        rotRad = dir * 0.045 * slam;
      } else {
        // Settle firmly grounded on groundY
        const t = (prog - 0.66) / 0.34;
        scaleX = lerp(1.07, 1.0, t);
        scaleY = lerp(0.935, 1.0, t);
        rotRad = dir * lerp(0.045, 0, t);
      }
    } else if (p.action === 'attack1') {
      // Light Attack 1 (glenn_combat.png Frame 0): diagonal upward sweep
      sheet = 'combat';
      frameIndex = 0;
      const snap = prog < 0.22 ? prog / 0.22 : 1 - clamp((prog - 0.58) / 0.42, 0, 1);
      scaleX = 1.0 + snap * 0.07;
      scaleY = 1.0 - snap * 0.04;
      rotRad = dir * lerp(-0.05, 0.075, clamp(prog / 0.55, 0, 1));
      offsetX = dir * snap * 0.22;
    } else if (p.action === 'attack2') {
      // Light Attack 2 (glenn_combat.png Frame 1): reverse diagonal downward cross-sweep
      sheet = 'combat';
      frameIndex = 1;
      const snap = prog < 0.2 ? prog / 0.2 : 1 - clamp((prog - 0.58) / 0.42, 0, 1);
      scaleX = 1.0 + snap * 0.075;
      scaleY = 1.0 - snap * 0.045;
      rotRad = dir * lerp(-0.06, 0.09, clamp(prog / 0.55, 0, 1));
      offsetX = dir * snap * 0.24;
    } else if (p.action === 'attack3') {
      // Light Attack 3 (glenn_combat.png Frame 2): spinning diagonal finisher sweep!
      sheet = 'combat';
      frameIndex = 2;
      const snap = prog < 0.24 ? prog / 0.24 : 1 - clamp((prog - 0.65) / 0.35, 0, 1);
      // Subtle quick horizontal spin compression on early windup -> explosive lunge stretch!
      const spinCompress = prog < 0.28 ? 0.52 + 0.48 * Math.abs(Math.cos((prog / 0.28) * Math.PI)) : 1.0;
      scaleX = (1.0 + snap * 0.09) * spinCompress;
      scaleY = 1.0 - snap * 0.05;
      rotRad = dir * lerp(-0.08, 0.1, clamp((prog - 0.18) / 0.42, 0, 1));
      offsetX = dir * snap * 0.32;
    } else if (p.action === 'heavy_thrust') {
      // Snap-Shut Heavy Fencing Lunge Thrust (glenn_actions.png Frame 3)!
      sheet = 'actions';
      frameIndex = 3;
      const snap = prog < 0.18 ? prog / 0.18 : 1 - clamp((prog - 0.65) / 0.35, 0, 1);
      scaleX = 1.0 + snap * 0.1;
      scaleY = 1.0 - snap * 0.06;
      rotRad = dir * 0.05 * snap;
      offsetX = dir * snap * 0.36;
    } else if (p.action === 'jump_anticipation') {
      // Crisp grounded launch crouch squash!
      sheet = 'idleWalk';
      frameIndex = 0;
      const coil = Math.sin(prog * Math.PI * 0.85);
      scaleX = 1.0 + coil * 0.08;
      scaleY = 1.0 - coil * 0.1;
      rotRad = dir * 0.04 * coil;
    } else if (p.isGliding) {
      // Mid-air Slow-Fall Open-Umbrella Glide (glenn_actions.png Frame 1)
      sheet = 'actions';
      frameIndex = 1;
      isOverheadGuard = true;
      scaleX = 0.99;
      scaleY = 1.02;
      rotRad = Math.sin(p.realElapsed * 3.1) * 0.045 + clamp(p.vx * 0.012, -0.09, 0.09);
    } else if (p.guardState !== 'closed') {
      // Hold Right Click: Guard / Open Umbrella (glenn_combat.png Frame 3 forward, glenn_actions.png Frame 1 high overhead!)
      const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);
      const localAim = dir > 0 ? safeAim : Math.PI - safeAim;
      const recoil = Math.sin(clamp(p.guardRecoil, 0, 1) * Math.PI);

      if (p.guardState === 'deploying' && p.umbrellaOpenAmount < 0.48) {
        // Brief 0.22s startup anticipation before canopy snaps open
        sheet = 'idleWalk';
        frameIndex = 0;
        const t = clamp(p.umbrellaOpenAmount / 0.48, 0, 1);
        scaleX = 1.0 + t * 0.05;
        scaleY = 1.0 - t * 0.05;
        rotRad = -dir * 0.05 * t;
      } else if (localAim > 1.06) {
        // Aiming high overhead: use overhead open-umbrella sprite!
        sheet = 'actions';
        frameIndex = 1;
        isOverheadGuard = true;
        const pop = p.guardState === 'deploying' ? 0.04 : 0;
        scaleX = 1.0 + pop + recoil * 0.06;
        scaleY = 1.0 - pop - recoil * 0.05;
        rotRad = dir * clamp((Math.PI * 0.5 - localAim) * 0.22, -0.14, 0.14) - dir * recoil * 0.06;
        offsetX = -dir * recoil * 0.12;
      } else {
        // Forward / diagonal shield guard (glenn_combat.png Frame 3)
        sheet = 'combat';
        frameIndex = 3;
        const pop = p.guardState === 'deploying' ? 0.05 : 0;
        scaleX = 1.0 + pop + recoil * 0.07;
        scaleY = 1.0 - pop - recoil * 0.06;
        rotRad = dir * clamp((0.36 - localAim) * 0.24, -0.18, 0.14) - dir * recoil * 0.07;
        offsetX = -dir * recoil * 0.14;
      }
    } else if (!p.isGrounded) {
      // Mid-air Jump Ascent & Fall (glenn_actions.png Frame 0)
      sheet = 'actions';
      frameIndex = 0;
      const stretch = clamp(Math.abs(p.vy) / 14, 0, 1) * 0.055;
      scaleX = 1.0 - stretch * 0.7;
      scaleY = 1.0 + stretch;
      rotRad = dir * clamp(-p.vy * 0.011, -0.12, 0.12);
    } else if (spdRatio > 0.06) {
      // Aristocratic Walk Cycle: glenn_idle_walk.png Frames 1, 2, 3, 4 looping smoothly (~7.5 fps synced to walkPhase)!
      sheet = 'idleWalk';
      const walkFrames = [1, 2, 3, 4];
      const stepIdx = ((Math.floor(p.walkPhase * 1.15) % walkFrames.length) + walkFrames.length) % walkFrames.length;
      frameIndex = walkFrames[stepIdx];
      // Subtle 60 FPS aristocratic forward carriage & micro stride cadence
      const cadence = Math.abs(Math.sin(p.walkPhase * 1.8));
      scaleX = 1.0 + landCurve * 0.06;
      scaleY = 1.0 + cadence * 0.012 - landCurve * 0.07;
      rotRad = dir * (0.032 * spdRatio);
      offsetY = cadence * 0.025 * spdRatio;
    } else {
      // Idle Stance: glenn_idle_walk.png Frame 0 (umbrella tip flush with boots at groundY!)
      sheet = 'idleWalk';
      frameIndex = 0;
    }

    return { sheet, frameIndex, scaleX, scaleY, rotRad, offsetX, offsetY, isOverheadGuard };
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    // Advance real-sprite afterimage ghosts
    const dtEst = clamp(p.realElapsed - this.lastElapsed, 0, 0.05);
    this.lastElapsed = p.realElapsed;
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].age += dtEst;
      if (this.afterimages[i].age >= this.afterimages[i].maxAge) {
        this.afterimages.splice(i, 1);
      }
    }

    // SPACE Water-Shift Dodge dissolves completely into clear rainwater droplets!
    if (p.isDissolvedDodge) {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      return;
    }

    const sel = this.selectFrame(p);
    const activeEntry = this.sheets[sel.sheet];

    // Emit crisp fading real-sprite afterimages during 3-hit combo, heavy lunge, and fast S steering!
    const isGhostable =
      p.action === 'attack1' ||
      p.action === 'attack2' ||
      p.action === 'attack3' ||
      p.action === 'heavy_thrust' ||
      (p.action === 'skiff' && Math.abs(p.vx) > 6.5);

    if (isGhostable && activeEntry.loaded && p.realElapsed - this.lastGhostTime >= 0.044) {
      this.lastGhostTime = p.realElapsed;
      this.afterimages.push({
        sheet: sel.sheet,
        frameIndex: sel.frameIndex,
        x: p.x + sel.offsetX,
        y: p.y + sel.offsetY,
        facing: p.facing,
        scaleX: sel.scaleX,
        scaleY: sel.scaleY,
        rotRad: sel.rotRad,
        age: 0,
        maxAge: p.action === 'heavy_thrust' || p.action === 'attack3' ? 0.2 : 0.15,
      });
      if (this.afterimages.length > 5) this.afterimages.shift();
    }

    // Export physical rain-deflection shield when open umbrella is raised (Guard or Slow-Fall Glide)
    if (p.guardState !== 'closed' && p.umbrellaOpenAmount > 0.45) {
      const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);
      const cx = sel.isOverheadGuard ? p.x + p.facing * 0.25 : p.x + p.facing * 0.85;
      const cy = sel.isOverheadGuard ? p.y + 2.45 : p.y + 1.55 + Math.sin(safeAim) * 0.55;
      this.lastShield = {
        active: true,
        centerX: cx,
        centerY: cy,
        radius: 0.96 * clamp(p.umbrellaOpenAmount, 0.5, 1),
        aimAngle: safeAim,
      };
    } else if (p.isGliding) {
      this.lastShield = {
        active: true,
        centerX: p.x + p.facing * 0.22,
        centerY: p.y + 2.48,
        radius: 1.0,
        aimAngle: Math.PI * 0.5,
      };
    } else {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
    }

    const [groundSx, groundSy] = toScreen(p.x + sel.offsetX, 0);
    const isSkiff = p.action === 'skiff';

    // Soft grounded contact shadow strictly on cobblestone plane y = groundY (ZERO curve/glow lines!)
    ctx.save();
    const liftH = p.y + sel.offsetY;
    const shadowScale = clamp(1 - liftH * 0.13, 0.32, 1);
    const shadowAlpha = (p.isPhantom ? 0.2 : 0.44) * shadowScale;
    const shadowRx = (isSkiff ? 0.72 : 0.54) * ppu * shadowScale;
    const shadowRy = 0.095 * ppu * shadowScale;
    const sg = ctx.createRadialGradient(groundSx, groundSy + 3, 2, groundSx, groundSy + 3, shadowRx);
    sg.addColorStop(0, `rgba(4, 6, 12, ${shadowAlpha.toFixed(3)})`);
    sg.addColorStop(0.65, `rgba(4, 6, 12, ${(shadowAlpha * 0.45).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(4, 6, 12, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(groundSx, groundSy + 3, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!activeEntry.loaded) return;

    const pxPerSpritePx = (GLENN_WORLD_HEIGHT_M * ppu) / UPRIGHT_BODY_PX;
    const drawW = CELL_W * pxPerSpritePx;
    const drawH = CELL_H * pxPerSpritePx;
    const anchorDrawX = ANCHOR_X * pxPerSpritePx;
    const anchorDrawY = GROUND_Y * pxPerSpritePx;

    // 1. Draw fading real-sprite afterimages cleanly behind Glenn
    for (const g of this.afterimages) {
      const gEntry = this.sheets[g.sheet];
      if (!gEntry.loaded) continue;
      const fade = 1 - g.age / g.maxAge;
      const alpha = fade * fade * (p.isPhantom ? 0.14 : 0.25);
      if (alpha < 0.02) continue;
      const [gx, gy] = toScreen(g.x, g.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(gx, gy);
      ctx.rotate(g.rotRad);
      ctx.scale(g.facing * g.scaleX, g.scaleY);
      ctx.drawImage(
        gEntry.img,
        g.frameIndex * CELL_W,
        0,
        CELL_W,
        CELL_H,
        -anchorDrawX,
        -anchorDrawY,
        drawW,
        drawH
      );
      ctx.restore();
    }

    // 2. Composite subtle ambient warm rim tint strictly onto the real sprite's opaque pixels (source-atop!)
    const sx = sel.frameIndex * CELL_W;
    const tCtx = this.tintCtx;
    tCtx.globalCompositeOperation = 'source-over';
    tCtx.clearRect(0, 0, CELL_W, CELL_H);
    tCtx.drawImage(activeEntry.img, sx, 0, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);

    // Ambient warm lantern/cathedral window rim tinting masked strictly to opaque sprite alpha!
    const rim = p.rimLight;
    const rimI = clamp(rim.intensity, 0.15, 1.0);
    // Transform world rim direction into sprite-local horizontal direction (since sprite faces Right natively!)
    const localRimDir = rim.dirX * p.facing;
    tCtx.globalCompositeOperation = 'source-atop';
    const rimGrad = tCtx.createLinearGradient(
      localRimDir >= 0 ? CELL_W * 0.92 : CELL_W * 0.08,
      CELL_H * 0.2,
      localRimDir >= 0 ? CELL_W * 0.28 : CELL_W * 0.72,
      CELL_H * 0.75
    );
    const [rr, rg, rb] = rim.color;
    rimGrad.addColorStop(0, `rgba(${Math.round(rr)}, ${Math.round(rg)}, ${Math.round(rb)}, ${(0.24 * rimI).toFixed(3)})`);
    rimGrad.addColorStop(0.55, `rgba(${Math.round(rr)}, ${Math.round(rg)}, ${Math.round(rb)}, ${(0.06 * rimI).toFixed(3)})`);
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    tCtx.fillStyle = rimGrad;
    tCtx.fillRect(0, 0, CELL_W, CELL_H);

    // Subtle crimson hurt impact tint masked strictly to sprite pixels when damaged
    if (p.action === 'hurt' && p.hurtAmount > 0.05) {
      tCtx.fillStyle = `rgba(215, 48, 62, ${(p.hurtAmount * 0.34).toFixed(3)})`;
      tCtx.fillRect(0, 0, CELL_W, CELL_H);
    }

    // 3. Draw the real, softly rim-lit sprite onto the main 2.5D stage!
    const [baseSx, baseSy] = toScreen(p.x + sel.offsetX, p.y + sel.offsetY);
    // Smooth subtle horizontal turn pivot clamped outside 0 so sprite flips cleanly & fluidly without disappearing
    const turnAbs = clamp(Math.abs(p.turnBlend), 0.32, 1.0);
    const turnSign = p.turnBlend >= 0 ? 1 : -1;

    ctx.save();
    // Q Skill: 50% Opacity keeping 100% original full sprite colors!
    if (p.isPhantom) {
      ctx.globalAlpha = 0.5;
    }
    ctx.translate(baseSx, baseSy);
    ctx.rotate(sel.rotRad);
    ctx.scale(turnSign * turnAbs * sel.scaleX, sel.scaleY);
    ctx.drawImage(
      this.tintCanvas,
      0,
      0,
      CELL_W,
      CELL_H,
      -anchorDrawX,
      -anchorDrawY,
      drawW,
      drawH
    );
    ctx.restore();
  }
}
