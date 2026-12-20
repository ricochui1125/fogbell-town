import { RimLightInfo } from './GlennRig';

export type DWMoveKind = 'light' | 'heavy';

export type DWPoseProfile =
  | 'flick_horiz'
  | 'reverse_up'
  | 'twin_scissor'
  | 'low_sweep'
  | 'step_jab'
  | 'flurry_3hit'
  | 'feint_step'
  | 'vault_slash'
  | 'whirl_spin'
  | 'rising_fang'
  | 'blink_cut'
  | 'throw_kunai'
  | 'heavy_cleave'
  | 'heavy_iai'
  | 'heavy_skewer'
  | 'heavy_guillotine'
  | 'heavy_double_rend'
  | 'heavy_backflip_break'
  | 'heavy_execution_spin'
  | 'heavy_surge_wave';

export type DWState =
  | 'idle'
  | 'stalk'
  | 'dash_in'
  | 'backstep'
  | 'attack'
  | 'hurt'
  | 'stunned'
  | 'dying'
  | 'dead';

export interface ActiveWaterSlash {
  x: number;
  y: number;
  facing: 1 | -1;
  angle: number;
  scale: number;
  style: 'arc' | 'thrust';
  heavy: boolean;
  age: number;
  maxAge: number;
}

export interface WaterProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  kind: 'kunai' | 'surge_wave';
  spin: number;
  age: number;
  maxAge: number;
  deflected: boolean;
  hitPlayer: boolean;
}

export interface ActiveIssenBurst {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  scale: number;
}

export interface DrownedWalkerRenderParams {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  state: DWState;
  stateTimer: number;
  stateDuration: number;
  moveProfile: DWPoseProfile;
  moveKind: DWMoveKind;
  moveWeapon: 'dagger' | 'longblade';
  moveWindup: number;
  moveActiveStart: number;
  moveActiveEnd: number;
  /** True during the brief Onimusha (`一闪`) white-light counter timing frame on Heavy Attacks! */
  issenTellActive: boolean;
  /** 0..1 progress through the brief white-flash tell frame */
  issenTellProgress: number;
  hurtFlash: number;
  stunRemaining: number;
  walkPhase: number;
  cloakAngle: number;
  dissolveAlpha: number;
  realElapsed: number;
  rimLight: RimLightInfo;
  slashes: ActiveWaterSlash[];
  projectiles: WaterProjectile[];
  issenBursts: ActiveIssenBurst[];
}

type DWPartKey =
  | 'hood'
  | 'torso'
  | 'cloak_back'
  | 'sash_front'
  | 'arm_upper'
  | 'arm_forearm'
  | 'leg_thigh'
  | 'leg_boot'
  | 'water_dagger'
  | 'water_longblade'
  | 'water_slash_arc'
  | 'water_slash_thrust'
  | 'issen_tell_flash'
  | 'issen_counter_burst'
  | 'issen_stun_halo';

interface PartAsset {
  img: HTMLImageElement;
  loaded: boolean;
  w: number;
  h: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface LimbSolution {
  upperAngle: number;
  lowerAngle: number;
  mid: Vec2;
  end: Vec2;
}

interface DWPose {
  hipX: number;
  hipY: number;
  torsoLean: number;
  hoodTilt: number;
  scaleX: number;
  scaleY: number;
  spinScaleX: number;
  cloakRot: number;
  sashRot: number;
  backFoot: Vec2;
  frontFoot: Vec2;
  backBootTilt: number;
  frontBootTilt: number;
  backHand: Vec2;
  backArmBendForward: boolean;
  frontHand: Vec2;
  frontArmBendForward: boolean;
  backBladeAngle: number;
  frontBladeAngle: number;
  frontWeapon: 'dagger' | 'longblade';
  showFrontBlade: boolean;
  showBackBlade: boolean;
  tellAnchor: Vec2;
}

interface RigAfterimage {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

const RIG_BUF_W = 540;
const RIG_BUF_H = 540;
const RIG_PPU = 128;
const DW_VISUAL_SCALE = 1.18;
const RIG_ORIGIN_X = RIG_BUF_W * 0.5;
const RIG_ORIGIN_Y = 432;

const THIGH_LEN = 0.50;
const SHIN_LEN = 0.52;
const UPPER_ARM_LEN = 0.37;
const FOREARM_LEN = 0.38;
const TORSO_H = 0.74;
const TORSO_W = 0.52;

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function solveTwoBoneIK(root: Vec2, target: Vec2, len1: number, len2: number, bendForward: boolean): LimbSolution {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.02;
  const maxDist = len1 + len2 - 0.008;
  const dist = clamp(rawDist, minDist, maxDist);

  const baseAngle = Math.atan2(-dx, -dy);
  const cosAlpha = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const upperAngle = bendForward ? baseAngle - alpha : baseAngle + alpha;

  const mid: Vec2 = {
    x: root.x - Math.sin(upperAngle) * len1,
    y: root.y - Math.cos(upperAngle) * len1,
  };
  const endX = rawDist > maxDist && rawDist > 1e-5 ? root.x + (dx / rawDist) * maxDist : target.x;
  const endY = rawDist > maxDist && rawDist > 1e-5 ? root.y + (dy / rawDist) * maxDist : target.y;
  const lowerAngle = Math.atan2(-(endX - mid.x), -(endY - mid.y));

  return { upperAngle, lowerAngle, mid, end: { x: endX, y: endY } };
}

/**
 * 60 FPS High-DPI Image-Based Articulated Skeletal Rig for Boss #1 / First Enemy:
 * **THE DROWNED WALKER (`溺亡行者`)** — Hooded Sea-Assassin wielding compressed-water knives.
 *
 * - 100% hand-painted PNG cutout parts (`public/assets/enemies/drowned_walker/*.png`), ZERO coded blocks/limbs!
 * - Renders all 20 distinct Light & Heavy assassin move choreographies, dual water-daggers morphing into an extended
 *   water-longblade on Heavy Attacks, flowing tattered cloak inertia, dash afterimages, Onimusha (`一闪`) white-flash
 *   counter glint (`issen_tell_flash.png`), critical counter shockburst (`issen_counter_burst.png`), and spinning
 *   stun halo (`issen_stun_halo.png`).
 */
export class DrownedWalkerRig {
  private readonly parts: Record<DWPartKey, PartAsset>;
  private readonly offCanvas: HTMLCanvasElement;
  private readonly offCtx: CanvasRenderingContext2D;
  private readonly afterimages: RigAfterimage[] = [];
  private afterimageCooldown = 0;

  constructor() {
    this.offCanvas = document.createElement('canvas');
    this.offCanvas.width = RIG_BUF_W;
    this.offCanvas.height = RIG_BUF_H;
    const octx = this.offCanvas.getContext('2d');
    if (!octx) throw new Error('Failed to create DrownedWalkerRig offscreen canvas');
    this.offCtx = octx;

    const load = (path: string, w: number, h: number): PartAsset => {
      const img = new Image();
      const asset: PartAsset = { img, loaded: false, w, h };
      img.decoding = 'async';
      img.onload = () => {
        asset.loaded = true;
        if (img.naturalWidth > 0) asset.w = img.naturalWidth;
        if (img.naturalHeight > 0) asset.h = img.naturalHeight;
      };
      img.src = path;
      return asset;
    };

    const base = './assets/enemies/drowned_walker';
    this.parts = {
      hood: load(`${base}/hood.png`, 226, 255),
      torso: load(`${base}/torso.png`, 217, 329),
      cloak_back: load(`${base}/cloak_back.png`, 387, 277),
      sash_front: load(`${base}/sash_front.png`, 300, 335),
      arm_upper: load(`${base}/arm_upper.png`, 95, 270),
      arm_forearm: load(`${base}/arm_forearm.png`, 90, 258),
      leg_thigh: load(`${base}/leg_thigh.png`, 160, 479),
      leg_boot: load(`${base}/leg_boot.png`, 219, 443),
      water_dagger: load(`${base}/water_dagger.png`, 143, 329),
      water_longblade: load(`${base}/water_longblade.png`, 139, 633),
      water_slash_arc: load(`${base}/water_slash_arc.png`, 269, 291),
      water_slash_thrust: load(`${base}/water_slash_thrust.png`, 218, 369),
      issen_tell_flash: load('./assets/vfx/issen_tell_flash.png', 413, 434),
      issen_counter_burst: load('./assets/vfx/issen_counter_burst.png', 449, 453),
      issen_stun_halo: load('./assets/vfx/issen_stun_halo.png', 337, 211),
    };
  }

  public updateAfterimages(dt: number): void {
    if (this.afterimageCooldown > 0) this.afterimageCooldown -= dt;
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].age += dt;
      if (this.afterimages[i].age >= this.afterimages[i].maxAge) {
        this.afterimages.splice(i, 1);
      }
    }
  }

  public clearAfterimages(): void {
    this.afterimages.length = 0;
  }

  private captureAfterimage(x: number, y: number): void {
    if (this.afterimages.length >= 6) this.afterimages.shift();
    const copy = document.createElement('canvas');
    copy.width = RIG_BUF_W;
    copy.height = RIG_BUF_H;
    const cctx = copy.getContext('2d');
    if (!cctx) return;
    cctx.drawImage(this.offCanvas, 0, 0);
    cctx.globalCompositeOperation = 'source-atop';
    cctx.fillStyle = 'rgba(105, 195, 224, 0.45)';
    cctx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);
    this.afterimages.push({ canvas: copy, x, y, age: 0, maxAge: 0.22 });
  }

  private toBuf(lx: number, ly: number): [number, number] {
    return [RIG_ORIGIN_X + lx * RIG_PPU, RIG_ORIGIN_Y - ly * RIG_PPU];
  }

  private drawPart(
    ctx: CanvasRenderingContext2D,
    key: DWPartKey,
    lx: number,
    ly: number,
    worldW: number,
    worldH: number,
    rotRad: number,
    pivotXNorm: number,
    pivotYNorm: number,
    brightnessFilter?: string,
    flipX = false
  ): void {
    const p = this.parts[key];
    if (!p.loaded) return;
    const [bx, by] = this.toBuf(lx, ly);
    const pw = worldW * RIG_PPU;
    const ph = worldH * RIG_PPU;
    ctx.save();
    ctx.translate(bx, by);
    if (rotRad !== 0) ctx.rotate(rotRad);
    if (flipX) ctx.scale(-1, 1);
    if (brightnessFilter) ctx.filter = brightnessFilter;
    ctx.drawImage(p.img, -pw * pivotXNorm, -ph * pivotYNorm, pw, ph);
    ctx.restore();
  }

  private computePose(p: DrownedWalkerRenderParams): DWPose {
    const t = p.realElapsed;
    const breath = Math.sin(t * 3.1) * 0.022;
    const prog = p.stateDuration > 0 ? clamp(p.stateTimer / p.stateDuration, 0, 1) : 0;

    // Predatory crouched hooded assassin baseline
    const pose: DWPose = {
      hipX: 0,
      hipY: 0.90 + breath,
      torsoLean: 0.24,
      hoodTilt: -0.06,
      scaleX: 1,
      scaleY: 1,
      spinScaleX: 1,
      cloakRot: clamp(p.cloakAngle, -0.75, 0.85),
      sashRot: clamp(p.cloakAngle * 0.55, -0.45, 0.55),
      backFoot: { x: -0.32, y: 0 },
      frontFoot: { x: 0.34, y: 0 },
      backBootTilt: 0.14,
      frontBootTilt: -0.05,
      backHand: { x: -0.38, y: 1.02 + breath },
      backArmBendForward: false,
      frontHand: { x: 0.46, y: 1.08 + breath },
      frontArmBendForward: false,
      backBladeAngle: 1.95, // Reverse assassin dagger grip pointing backward-down
      frontBladeAngle: -1.18, // Forward angled water knife ready to strike
      frontWeapon: 'dagger',
      showFrontBlade: true,
      showBackBlade: true,
      tellAnchor: { x: 0.32, y: 1.48 },
    };

    if (p.state === 'stalk') {
      const ph = p.walkPhase;
      const stride = 0.42;
      const liftF = Math.max(0, Math.sin(ph)) * 0.14;
      const liftB = Math.max(0, Math.sin(ph + Math.PI)) * 0.14;
      pose.hipY = 0.88 + Math.abs(Math.cos(ph)) * 0.04;
      pose.torsoLean = 0.30 + Math.sin(ph * 2) * 0.03;
      pose.frontFoot = { x: Math.cos(ph) * stride + 0.08, y: liftF };
      pose.backFoot = { x: Math.cos(ph + Math.PI) * stride - 0.05, y: liftB };
      pose.frontHand = { x: 0.48 - Math.cos(ph) * 0.08, y: 1.04 + Math.sin(ph) * 0.04 };
      pose.backHand = { x: -0.42 + Math.cos(ph) * 0.10, y: 1.0 + Math.sin(ph + Math.PI) * 0.04 };
      pose.frontBladeAngle = -1.25;
      pose.backBladeAngle = 2.05;
      return pose;
    }

    if (p.state === 'dash_in') {
      pose.hipY = 0.78;
      pose.torsoLean = 0.56;
      pose.hoodTilt = -0.25;
      pose.frontFoot = { x: 0.48, y: 0.04 };
      pose.backFoot = { x: -0.58, y: 0.14 };
      pose.frontHand = { x: 0.36, y: 0.96 };
      pose.backHand = { x: -0.62, y: 0.92 };
      pose.frontBladeAngle = 1.65;
      pose.backBladeAngle = 2.15;
      pose.cloakRot = 0.72;
      return pose;
    }

    if (p.state === 'backstep') {
      const arc = Math.sin(prog * Math.PI);
      pose.hipY = 0.86 + arc * 0.18;
      pose.torsoLean = -0.14;
      pose.frontFoot = { x: 0.24, y: arc * 0.22 };
      pose.backFoot = { x: -0.42, y: arc * 0.10 };
      pose.frontHand = { x: 0.52, y: 1.24 };
      pose.backHand = { x: -0.34, y: 1.15 };
      pose.frontBladeAngle = -0.9;
      pose.cloakRot = -0.42;
      return pose;
    }

    if (p.state === 'hurt') {
      const k = Math.sin(prog * Math.PI);
      pose.hipY = 0.86 - k * 0.06;
      pose.torsoLean = -0.28 * k;
      pose.hoodTilt = 0.22 * k;
      pose.frontFoot = { x: 0.24, y: 0 };
      pose.backFoot = { x: -0.38, y: 0 };
      pose.frontHand = { x: 0.22, y: 1.28 };
      pose.backHand = { x: -0.48, y: 1.22 };
      pose.frontBladeAngle = -0.4;
      return pose;
    }

    if (p.state === 'stunned') {
      // Dramatic knelt/reeling Issen stagger posture — completely open for Glenn's punish combo!
      const sway = Math.sin(t * 7.5) * 0.045;
      pose.hipY = 0.64 + Math.sin(t * 4.5) * 0.02;
      pose.torsoLean = 0.42 + sway;
      pose.hoodTilt = 0.36;
      pose.frontFoot = { x: 0.38, y: 0 };
      pose.backFoot = { x: -0.34, y: 0.02 };
      pose.frontHand = { x: 0.36, y: 0.62 };
      pose.backHand = { x: -0.36, y: 0.68 };
      pose.frontBladeAngle = 0.25;
      pose.backBladeAngle = 0.45;
      pose.cloakRot = 0.12 + sway;
      return pose;
    }

    if (p.state === 'dying' || p.state === 'dead') {
      pose.hipY = lerp(0.84, 0.46, prog);
      pose.torsoLean = lerp(0.2, 0.72, prog);
      pose.hoodTilt = 0.45;
      pose.frontHand = { x: 0.28, y: lerp(0.95, 0.38, prog) };
      pose.backHand = { x: -0.30, y: lerp(0.95, 0.42, prog) };
      pose.showFrontBlade = prog < 0.55;
      pose.showBackBlade = prog < 0.45;
      return pose;
    }

    // === ATTACK CHOREOGRAPHIES (20 MOVES: 12 LIGHT + 8 HEAVY) ===
    const windupT = p.moveWindup > 0 ? clamp(p.stateTimer / p.moveWindup, 0, 1) : 1;
    const isWindup = p.stateTimer < p.moveActiveStart;
    const activeDur = Math.max(0.06, p.moveActiveEnd - p.moveActiveStart);
    const activeT = clamp((p.stateTimer - p.moveActiveStart) / activeDur, 0, 1);
    const isFollow = p.stateTimer > p.moveActiveEnd;
    const followT = isFollow
      ? clamp((p.stateTimer - p.moveActiveEnd) / Math.max(0.08, p.stateDuration - p.moveActiveEnd), 0, 1)
      : 0;

    pose.frontWeapon = p.moveWeapon;

    // Smooth strike-curve helper
    const strikeK = isWindup ? 0 : isFollow ? 1 - followT * 0.45 : smoothstep(activeT);

    switch (p.moveProfile) {
      case 'flick_horiz': {
        pose.torsoLean = isWindup ? lerp(0.18, -0.14, windupT) : lerp(-0.14, 0.44, strikeK);
        pose.frontHand = isWindup
          ? { x: lerp(0.35, -0.22, windupT), y: lerp(1.1, 1.32, windupT) }
          : { x: lerp(-0.22, 0.88, strikeK), y: lerp(1.32, 1.18, strikeK) };
        pose.frontBladeAngle = isWindup ? -2.4 : lerp(-2.4, -1.48, strikeK);
        pose.frontFoot = { x: lerp(0.34, 0.56, strikeK), y: 0 };
        break;
      }
      case 'reverse_up': {
        pose.hipY = lerp(0.84, 0.98, strikeK);
        pose.torsoLean = isWindup ? 0.38 : lerp(0.38, -0.06, strikeK);
        pose.frontHand = isWindup
          ? { x: -0.12, y: 0.72 }
          : { x: lerp(-0.12, 0.76, strikeK), y: lerp(0.72, 1.82, strikeK) };
        pose.frontBladeAngle = isWindup ? 0.6 : lerp(0.6, -2.55, strikeK);
        break;
      }
      case 'twin_scissor': {
        const wave = Math.sin(activeT * Math.PI * 2);
        pose.torsoLean = isWindup ? -0.12 : 0.42;
        pose.frontHand = isWindup
          ? { x: -0.20, y: 1.50 }
          : { x: 0.78 + wave * 0.14, y: 1.24 - wave * 0.25 };
        pose.backHand = isWindup
          ? { x: -0.28, y: 0.85 }
          : { x: 0.64 - wave * 0.18, y: 1.18 + wave * 0.28 };
        pose.frontBladeAngle = isWindup ? -2.3 : -1.35 + wave * 0.75;
        pose.backBladeAngle = isWindup ? 1.8 : -1.55 - wave * 0.75;
        break;
      }
      case 'low_sweep': {
        pose.hipY = isWindup ? lerp(0.88, 0.62, windupT) : lerp(0.62, 0.74, followT);
        pose.torsoLean = 0.58;
        pose.frontFoot = { x: 0.56, y: 0 };
        pose.backFoot = { x: -0.56, y: 0 };
        pose.frontHand = isWindup
          ? { x: -0.24, y: 0.64 }
          : { x: lerp(-0.24, 0.92, strikeK), y: 0.52 };
        pose.frontBladeAngle = isWindup ? 0.8 : -1.52;
        break;
      }
      case 'step_jab': {
        pose.hipY = 0.82;
        pose.torsoLean = isWindup ? 0.08 : 0.48;
        pose.frontFoot = { x: lerp(0.32, 0.64, strikeK), y: 0 };
        pose.backFoot = { x: lerp(-0.30, -0.52, strikeK), y: 0 };
        pose.frontHand = isWindup
          ? { x: -0.16, y: 1.06 }
          : { x: lerp(-0.16, 0.96, strikeK), y: 1.12 };
        pose.frontBladeAngle = -Math.PI * 0.5; // Razor-horizontal piercing dagger!
        break;
      }
      case 'flurry_3hit': {
        const beat = Math.sin(activeT * Math.PI * 3);
        pose.hipY = 0.82;
        pose.torsoLean = 0.42;
        pose.frontHand = isWindup
          ? { x: -0.22, y: 1.24 }
          : { x: 0.74 + Math.abs(beat) * 0.22, y: 1.16 + beat * 0.34 };
        pose.backHand = isWindup
          ? { x: -0.38, y: 1.08 }
          : { x: 0.58 - beat * 0.22, y: 1.12 - beat * 0.28 };
        pose.frontBladeAngle = -1.5 + beat * 0.85;
        pose.backBladeAngle = -1.5 - beat * 0.85;
        break;
      }
      case 'feint_step': {
        pose.hipY = isWindup ? 0.94 : 0.82;
        pose.torsoLean = isWindup ? -0.18 : 0.50;
        pose.frontHand = isWindup
          ? { x: -0.26, y: 1.44 }
          : { x: lerp(-0.26, 0.90, strikeK), y: lerp(1.44, 0.96, strikeK) };
        pose.frontBladeAngle = isWindup ? -2.6 : lerp(-2.6, -1.05, strikeK);
        break;
      }
      case 'vault_slash': {
        const air = p.y > 0.08;
        pose.hipY = air ? 0.98 : 0.84;
        pose.torsoLean = isWindup ? 0.16 : 0.54;
        if (air) {
          pose.frontFoot = { x: 0.36, y: 0.16 };
          pose.backFoot = { x: -0.34, y: 0.28 };
        }
        pose.frontHand = isWindup
          ? { x: 0.08, y: 1.88 }
          : { x: lerp(0.08, 0.84, strikeK), y: lerp(1.88, 0.68, strikeK) };
        pose.frontBladeAngle = isWindup ? -2.9 : lerp(-2.9, -0.75, strikeK);
        break;
      }
      case 'whirl_spin': {
        pose.spinScaleX = isWindup ? 1 : Math.cos(activeT * Math.PI * 2);
        pose.torsoLean = 0.26;
        pose.frontHand = { x: 0.86, y: 1.18 };
        pose.backHand = { x: -0.72, y: 1.14 };
        pose.frontBladeAngle = -Math.PI * 0.5;
        pose.backBladeAngle = Math.PI * 0.5;
        break;
      }
      case 'rising_fang': {
        pose.hipY = isWindup ? 0.68 : lerp(0.68, 1.06, strikeK);
        pose.torsoLean = isWindup ? 0.44 : lerp(0.44, -0.12, strikeK);
        pose.frontHand = isWindup
          ? { x: 0.12, y: 0.54 }
          : { x: lerp(0.12, 0.72, strikeK), y: lerp(0.54, 1.98, strikeK) };
        pose.frontBladeAngle = isWindup ? 0.5 : lerp(0.5, -2.75, strikeK);
        break;
      }
      case 'blink_cut': {
        pose.hipY = 0.76;
        pose.torsoLean = 0.62;
        pose.frontFoot = { x: 0.52, y: 0.02 };
        pose.backFoot = { x: -0.58, y: 0.10 };
        pose.frontHand = isWindup
          ? { x: -0.44, y: 1.02 }
          : { x: lerp(-0.44, 0.94, strikeK), y: 1.14 };
        pose.frontBladeAngle = isWindup ? 1.8 : -1.55;
        break;
      }
      case 'throw_kunai': {
        pose.torsoLean = isWindup ? -0.18 : 0.34;
        pose.frontHand = isWindup
          ? { x: -0.28, y: 1.56 }
          : { x: lerp(-0.28, 0.88, strikeK), y: lerp(1.56, 1.32, strikeK) };
        pose.showFrontBlade = isWindup; // Blade leaves hand once thrown!
        pose.frontBladeAngle = -2.2;
        break;
      }

      // === 8 HEAVY ATTACKS (EXTENDED WATER LONGBLADE + WHITE ISSEN FLASH TELL!) ===
      case 'heavy_cleave': {
        pose.hipY = isWindup ? lerp(0.90, 0.98, windupT) : lerp(0.98, 0.72, strikeK);
        pose.torsoLean = isWindup ? lerp(0.18, -0.28, windupT) : lerp(-0.28, 0.60, strikeK);
        pose.frontHand = isWindup
          ? { x: lerp(0.32, -0.18, windupT), y: lerp(1.2, 1.98, windupT) }
          : { x: lerp(-0.18, 0.94, strikeK), y: lerp(1.98, 0.52, strikeK) };
        pose.backHand = { x: pose.frontHand.x - 0.16, y: pose.frontHand.y - 0.08 };
        pose.frontBladeAngle = isWindup ? -3.05 : lerp(-3.05, -0.78, strikeK);
        pose.tellAnchor = { x: pose.frontHand.x + 0.14, y: pose.frontHand.y + 0.18 };
        break;
      }
      case 'heavy_iai': {
        // Low silent water-sheath crouch -> explosive Iaijutsu dash-through cleave!
        pose.hipY = isWindup ? lerp(0.88, 0.64, windupT) : lerp(0.64, 0.86, strikeK);
        pose.torsoLean = isWindup ? 0.52 : lerp(0.52, 0.36, strikeK);
        pose.frontFoot = { x: isWindup ? 0.46 : 0.62, y: 0 };
        pose.backFoot = { x: isWindup ? -0.44 : -0.58, y: 0 };
        pose.frontHand = isWindup
          ? { x: -0.28, y: 0.78 }
          : { x: lerp(-0.28, 0.98, strikeK), y: lerp(0.78, 1.32, strikeK) };
        pose.backHand = isWindup ? { x: -0.18, y: 0.82 } : { x: -0.52, y: 1.05 };
        pose.frontBladeAngle = isWindup ? 1.55 : lerp(1.55, -1.68, strikeK);
        pose.tellAnchor = { x: -0.16, y: 0.96 };
        break;
      }
      case 'heavy_skewer': {
        pose.hipY = isWindup ? 0.70 : 0.80;
        pose.torsoLean = isWindup ? 0.42 : 0.64;
        pose.frontFoot = { x: 0.62, y: 0 };
        pose.backFoot = { x: -0.58, y: 0 };
        pose.frontHand = isWindup
          ? { x: -0.42, y: 1.02 }
          : { x: lerp(-0.42, 1.02, strikeK), y: 1.08 };
        pose.frontBladeAngle = -Math.PI * 0.5;
        pose.tellAnchor = { x: -0.12, y: 1.12 };
        break;
      }
      case 'heavy_guillotine': {
        const air = p.y > 0.1;
        pose.hipY = air ? 1.04 : 0.68;
        pose.torsoLean = isWindup ? -0.20 : 0.58;
        if (air) {
          pose.frontFoot = { x: 0.28, y: 0.22 };
          pose.backFoot = { x: -0.34, y: 0.32 };
        }
        pose.frontHand = isWindup
          ? { x: -0.06, y: 2.02 }
          : { x: lerp(-0.06, 0.86, strikeK), y: lerp(2.02, 0.46, strikeK) };
        pose.backHand = { x: pose.frontHand.x - 0.14, y: pose.frontHand.y - 0.06 };
        pose.frontBladeAngle = isWindup ? -3.1 : lerp(-3.1, -0.52, strikeK);
        pose.tellAnchor = { x: 0.12, y: 1.96 };
        break;
      }
      case 'heavy_double_rend': {
        const phase2 = activeT > 0.5;
        pose.hipY = 0.82;
        pose.torsoLean = isWindup ? -0.22 : phase2 ? 0.52 : 0.34;
        pose.frontHand = isWindup
          ? { x: -0.32, y: 0.82 }
          : !phase2
            ? { x: lerp(-0.32, 0.94, activeT * 2), y: lerp(0.82, 1.72, activeT * 2) }
            : { x: lerp(0.94, 0.86, (activeT - 0.5) * 2), y: lerp(1.72, 0.66, (activeT - 0.5) * 2) };
        pose.frontBladeAngle = isWindup ? 0.85 : !phase2 ? -2.35 : -0.82;
        pose.tellAnchor = { x: -0.10, y: 1.08 };
        break;
      }
      case 'heavy_backflip_break': {
        pose.hipY = isWindup ? 0.96 : 0.78;
        pose.torsoLean = isWindup ? -0.26 : 0.58;
        pose.frontHand = isWindup
          ? { x: -0.22, y: 1.78 }
          : { x: lerp(-0.22, 0.96, strikeK), y: lerp(1.78, 0.84, strikeK) };
        pose.frontBladeAngle = isWindup ? -2.85 : lerp(-2.85, -1.18, strikeK);
        pose.tellAnchor = { x: 0.02, y: 1.66 };
        break;
      }
      case 'heavy_execution_spin': {
        pose.spinScaleX = isWindup ? 1 : Math.cos(activeT * Math.PI * 2.5);
        pose.hipY = isWindup ? 0.74 : 0.86;
        pose.torsoLean = isWindup ? 0.34 : 0.42;
        pose.frontHand = isWindup ? { x: -0.38, y: 1.18 } : { x: 0.96, y: 1.16 };
        pose.backHand = isWindup ? { x: -0.44, y: 1.04 } : { x: -0.78, y: 1.12 };
        pose.frontBladeAngle = -Math.PI * 0.5;
        pose.tellAnchor = { x: -0.16, y: 1.32 };
        break;
      }
      case 'heavy_surge_wave': {
        pose.hipY = isWindup ? 0.78 : 0.90;
        pose.torsoLean = isWindup ? -0.28 : 0.46;
        pose.frontHand = isWindup
          ? { x: -0.34, y: 1.84 }
          : { x: lerp(-0.34, 0.92, strikeK), y: lerp(1.84, 0.82, strikeK) };
        pose.frontBladeAngle = isWindup ? -2.95 : lerp(-2.95, -1.15, strikeK);
        pose.tellAnchor = { x: -0.06, y: 1.72 };
        break;
      }
    }

    return pose;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: DrownedWalkerRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    if (p.state === 'dead' || p.dissolveAlpha <= 0.01) {
      this.drawCombatOverlays(ctx, p, toScreen, ppu);
      return;
    }

    const pose = this.computePose(p);

    // 1. Render grounded contact shadow directly on cobblestone road (y = 0)
    const [shX, shY] = toScreen(p.x, 0);
    const heightScale = clamp(1 - p.y * 0.16, 0.35, 1.0);
    ctx.save();
    ctx.globalAlpha = p.dissolveAlpha * 0.62 * heightScale;
    const shR = 0.85 * ppu * heightScale;
    const sg = ctx.createRadialGradient(shX, shY + 2, 2, shX, shY + 2, shR);
    sg.addColorStop(0, 'rgba(3, 6, 12, 0.9)');
    sg.addColorStop(1, 'rgba(3, 6, 12, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(shX, shY + 2, shR, 0.15 * ppu * heightScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Render assassin shadow-dash afterimages
    for (const img of this.afterimages) {
      const a = Math.max(0, 1 - img.age / img.maxAge) * 0.34;
      const [ax, ay] = toScreen(img.x, img.y);
      const scale = (ppu / RIG_PPU) * DW_VISUAL_SCALE;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(
        img.canvas,
        ax - RIG_ORIGIN_X * scale,
        ay - RIG_ORIGIN_Y * scale,
        RIG_BUF_W * scale,
        RIG_BUF_H * scale
      );
      ctx.restore();
    }

    // 3. Compose complete 12-part articulated assassin rig into crisp offscreen buffer
    const octx = this.offCtx;
    octx.save();
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, RIG_BUF_W, RIG_BUF_H);

    // Mirror cleanly as one unified rig for Left (-1) vs Right (+1) + spin compression
    const netScaleX = p.facing * pose.scaleX * (Math.abs(pose.spinScaleX) < 0.12 ? (pose.spinScaleX >= 0 ? 0.12 : -0.12) : pose.spinScaleX);
    octx.translate(RIG_ORIGIN_X, RIG_ORIGIN_Y);
    octx.scale(netScaleX, pose.scaleY);
    octx.translate(-RIG_ORIGIN_X, -RIG_ORIGIN_Y);

    const hip: Vec2 = { x: pose.hipX, y: pose.hipY };
    const sinL = Math.sin(pose.torsoLean);
    const cosL = Math.cos(pose.torsoLean);
    const shoulderCenter: Vec2 = {
      x: hip.x + sinL * (TORSO_H * 0.86),
      y: hip.y + cosL * (TORSO_H * 0.86),
    };
    const neckBase: Vec2 = {
      x: hip.x + sinL * (TORSO_H * 0.98),
      y: hip.y + cosL * (TORSO_H * 0.98),
    };

    const backHip: Vec2 = { x: hip.x - 0.08, y: hip.y + 0.02 };
    const frontHip: Vec2 = { x: hip.x + 0.08, y: hip.y + 0.02 };
    const backShoulder: Vec2 = { x: shoulderCenter.x - 0.12, y: shoulderCenter.y - 0.02 };
    const frontShoulder: Vec2 = { x: shoulderCenter.x + 0.12, y: shoulderCenter.y - 0.01 };

    const backLeg = solveTwoBoneIK(backHip, pose.backFoot, THIGH_LEN, SHIN_LEN, true);
    const frontLeg = solveTwoBoneIK(frontHip, pose.frontFoot, THIGH_LEN, SHIN_LEN, true);
    const backArm = solveTwoBoneIK(backShoulder, pose.backHand, UPPER_ARM_LEN, FOREARM_LEN, pose.backArmBendForward);
    const frontArm = solveTwoBoneIK(frontShoulder, pose.frontHand, UPPER_ARM_LEN, FOREARM_LEN, pose.frontArmBendForward);

    // Layer 1: Flowing tattered back cloak behind body (flipX=true so collar sits at back shoulder and cape streams backward -X!)
    this.drawPart(
      octx,
      'cloak_back',
      shoulderCenter.x - 0.08,
      shoulderCenter.y + 0.06,
      1.18,
      0.86,
      pose.torsoLean * 0.4 + pose.cloakRot,
      0.20,
      0.16,
      'brightness(0.84)',
      true
    );

    // Layer 2: Back arm & back reverse-grip water dagger
    this.drawPart(octx, 'arm_upper', backShoulder.x, backShoulder.y, 0.21, 0.44, backArm.upperAngle, 0.5, 0.14, 'brightness(0.76)');
    this.drawPart(octx, 'arm_forearm', backArm.mid.x, backArm.mid.y, 0.20, 0.45, backArm.lowerAngle, 0.48, 0.12, 'brightness(0.78)');
    if (pose.showBackBlade) {
      this.drawPart(octx, 'water_dagger', backArm.end.x, backArm.end.y, 0.29, 0.66, pose.backBladeAngle, 0.5, 0.16, 'brightness(0.88)');
    }

    // Layer 3: Back leg (thigh + strapped waterproof assassin boot)
    this.drawPart(octx, 'leg_thigh', backHip.x, backHip.y, 0.26, 0.58, backLeg.upperAngle, 0.5, 0.12, 'brightness(0.75)');
    this.drawPart(octx, 'leg_boot', backLeg.mid.x, backLeg.mid.y, 0.34, 0.60, backLeg.lowerAngle + pose.backBootTilt, 0.38, 0.10, 'brightness(0.78)');

    // Layer 4: Front leg (thigh + boot)
    this.drawPart(octx, 'leg_thigh', frontHip.x, frontHip.y, 0.27, 0.58, frontLeg.upperAngle, 0.5, 0.12);
    this.drawPart(octx, 'leg_boot', frontLeg.mid.x, frontLeg.mid.y, 0.35, 0.60, frontLeg.lowerAngle + pose.frontBootTilt, 0.38, 0.10);

    // Layer 5: Tattered split assassin front sash / waist skirt
    this.drawPart(octx, 'sash_front', hip.x - 0.02, hip.y + 0.08, 0.72, 0.78, pose.torsoLean * 0.3 + pose.sashRot, 0.5, 0.12);

    // Layer 6: Weathered oilskin & leather cross-strapped torso
    this.drawPart(octx, 'torso', hip.x, hip.y - 0.02, TORSO_W, TORSO_H + 0.08, pose.torsoLean, 0.5, 0.92);

    // Layer 7: Sharp pointed black assassin hood with cold glowing cyan slit eyes
    this.drawPart(
      octx,
      'hood',
      neckBase.x + 0.02,
      neckBase.y - 0.04,
      0.56,
      0.62,
      pose.torsoLean * 0.45 + pose.hoodTilt,
      0.50,
      0.84
    );

    // Layer 8: Front arm + primary compressed-water blade (water_dagger for Light / extended water_longblade for Heavy!)
    this.drawPart(octx, 'arm_upper', frontShoulder.x, frontShoulder.y, 0.22, 0.44, frontArm.upperAngle, 0.5, 0.14);
    if (pose.showFrontBlade) {
      if (pose.frontWeapon === 'longblade') {
        this.drawPart(octx, 'water_longblade', frontArm.end.x, frontArm.end.y, 0.36, 1.48, pose.frontBladeAngle, 0.52, 0.15);
      } else {
        this.drawPart(octx, 'water_dagger', frontArm.end.x, frontArm.end.y, 0.32, 0.74, pose.frontBladeAngle, 0.50, 0.16);
      }
    }
    this.drawPart(octx, 'arm_forearm', frontArm.mid.x, frontArm.mid.y, 0.21, 0.45, frontArm.lowerAngle, 0.48, 0.12);

    // Layer 9: Dynamic rim lighting + Hurt flash / Onimusha White Flash silhouette highlight (`source-atop`)
    octx.globalCompositeOperation = 'source-atop';
    const [rr, rg, rb] = p.rimLight.color;
    const rimGrad = octx.createLinearGradient(
      RIG_ORIGIN_X + p.rimLight.dirX * 120,
      RIG_ORIGIN_Y - 240,
      RIG_ORIGIN_X - p.rimLight.dirX * 120,
      RIG_ORIGIN_Y - 40
    );
    rimGrad.addColorStop(0, `rgba(${rr},${rg},${rb},${(0.26 * p.rimLight.intensity).toFixed(3)})`);
    rimGrad.addColorStop(0.55, 'rgba(130, 215, 235, 0.07)');
    rimGrad.addColorStop(1, 'rgba(8, 12, 20, 0)');
    octx.fillStyle = rimGrad;
    octx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);

    // Brief white silhouette flash on Heavy-Attack Issen timing window OR hurt impact!
    if (p.issenTellActive) {
      const pulse = Math.sin(clamp(p.issenTellProgress, 0, 1) * Math.PI);
      octx.fillStyle = `rgba(255, 255, 255, ${(0.22 + pulse * 0.36).toFixed(3)})`;
      octx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);
    } else if (p.hurtFlash > 0.02) {
      octx.fillStyle = `rgba(255, 255, 255, ${(p.hurtFlash * 0.62).toFixed(3)})`;
      octx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);
    }
    octx.restore();

    // Capture shadow-dash / heavy-dash afterimages
    const isHighSpeed =
      p.state === 'dash_in' ||
      p.state === 'backstep' ||
      (p.state === 'attack' && Math.abs(p.vx) > 9.0);
    if (isHighSpeed && this.afterimageCooldown <= 0) {
      this.captureAfterimage(p.x, p.y);
      this.afterimageCooldown = 0.045;
    }

    // 4. Blit composited assassin rig onto main canvas
    const [sx, sy] = toScreen(p.x, p.y);
    const scale = (ppu / RIG_PPU) * DW_VISUAL_SCALE;
    ctx.save();
    ctx.globalAlpha = clamp(p.dissolveAlpha, 0, 1);
    ctx.drawImage(
      this.offCanvas,
      sx - RIG_ORIGIN_X * scale,
      sy - RIG_ORIGIN_Y * scale,
      RIG_BUF_W * scale,
      RIG_BUF_H * scale
    );
    ctx.restore();

    // 5. Spinning Stunned Halo (`issen_stun_halo.png`) above hood while Issen-stunned!
    if (p.state === 'stunned' && this.parts.issen_stun_halo.loaded) {
      const [hx, hy] = toScreen(p.x + p.facing * 0.25, p.y + 1.98);
      const hw = 1.18 * ppu;
      const hh = 0.72 * ppu;
      const wobble = Math.sin(p.realElapsed * 6.8) * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.92;
      ctx.translate(hx, hy);
      ctx.rotate(wobble);
      ctx.scale(0.95 + Math.sin(p.realElapsed * 9.0) * 0.08, 0.95);
      ctx.drawImage(this.parts.issen_stun_halo.img, -hw * 0.5, -hh * 0.5, hw, hh);
      ctx.restore();
    }

    // 6. ONIMUSHA HEAVY-ATTACK WHITE FLASH TELL (`issen_tell_flash.png`) — razor-sharp pure white star glint!
    if (p.issenTellActive && this.parts.issen_tell_flash.loaded) {
      const worldFlashX = p.x + pose.tellAnchor.x * p.facing;
      const worldFlashY = p.y + pose.tellAnchor.y;
      const [fx, fy] = toScreen(worldFlashX, worldFlashY);
      const tNorm = clamp(p.issenTellProgress, 0, 1);
      // Fast explosive pop-in & crisp hold so the white star flash is unmistakably cool!
      const pop = tNorm < 0.25 ? lerp(0.35, 1.38, tNorm / 0.25) : lerp(1.38, 0.88, (tNorm - 0.25) / 0.75);
      const alpha = tNorm < 0.85 ? 1.0 : lerp(1.0, 0.0, (tNorm - 0.85) / 0.15);
      const size = 2.55 * ppu * pop;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.translate(fx, fy);
      ctx.rotate(tNorm * 0.32);
      ctx.drawImage(this.parts.issen_tell_flash.img, -size * 0.5, -size * 0.5, size, size);
      // Extra crisp pure-white core intensity pass
      ctx.globalAlpha = alpha * 0.75;
      ctx.drawImage(this.parts.issen_tell_flash.img, -size * 0.34, -size * 0.34, size * 0.68, size * 0.68);
      ctx.restore();
    }

    // 7. Image-based Water-Knife Slashes, Projectiles & Issen Counter Bursts
    this.drawCombatOverlays(ctx, p, toScreen, ppu);
  }

  private drawCombatOverlays(
    ctx: CanvasRenderingContext2D,
    p: DrownedWalkerRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    // Active water-knife slash arcs (painted PNGs!)
    for (const sl of p.slashes) {
      const part = sl.style === 'thrust' ? this.parts.water_slash_thrust : this.parts.water_slash_arc;
      if (!part.loaded) continue;
      const t = clamp(sl.age / sl.maxAge, 0, 1);
      const alpha = t < 0.18 ? t / 0.18 : Math.pow(1 - (t - 0.18) / 0.82, 1.35);
      const [sx, sy] = toScreen(sl.x, sl.y);
      const w = (sl.heavy ? 3.2 : 2.35) * ppu * sl.scale;
      const h = (sl.heavy ? 2.85 : 2.1) * ppu * sl.scale;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(sl.facing, 1);
      if (sl.style === 'thrust') {
        // Align down-left spear tip of water_slash_thrust.png to point cleanly FORWARD (+X)
        ctx.scale(-1, 1);
        ctx.rotate(-0.68 - sl.angle);
      } else {
        ctx.rotate(sl.angle);
      }
      ctx.globalAlpha = alpha * (sl.heavy ? 0.96 : 0.86);
      ctx.drawImage(part.img, -w * 0.42, -h * 0.5, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.38;
      ctx.drawImage(part.img, -w * 0.42, -h * 0.5, w, h);
      ctx.restore();
    }

    // Thrown compressed-water knives & razor tide surge waves (painted PNGs!)
    for (const proj of p.projectiles) {
      const [px, py] = toScreen(proj.x, proj.y);
      if (proj.kind === 'kunai' && this.parts.water_dagger.loaded) {
        const w = 0.42 * ppu;
        const h = 0.96 * ppu;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(proj.spin);
        ctx.drawImage(this.parts.water_dagger.img, -w * 0.5, -h * 0.5, w, h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.32;
        ctx.drawImage(this.parts.water_dagger.img, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      } else if (proj.kind === 'surge_wave' && this.parts.water_slash_arc.loaded) {
        const w = 2.4 * ppu;
        const h = 2.75 * ppu;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(proj.facing, 1);
        ctx.drawImage(this.parts.water_slash_arc.img, -w * 0.5, -h * 0.5, w, h);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.46;
        ctx.drawImage(this.parts.water_slash_arc.img, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      }
    }

    // Explosive Onimusha Issen (`一闪`) counter-slash star burst!
    if (this.parts.issen_counter_burst.loaded) {
      for (const b of p.issenBursts) {
        const t = clamp(b.age / b.maxAge, 0, 1);
        const sc = (t < 0.2 ? lerp(0.35, 1.45, t / 0.2) : lerp(1.45, 1.85, (t - 0.2) / 0.8)) * b.scale;
        const alpha = t < 0.25 ? 1.0 : Math.pow(1 - (t - 0.25) / 0.75, 1.4);
        const [bx, by] = toScreen(b.x, b.y);
        const sz = 3.5 * ppu * sc;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha;
        ctx.translate(bx, by);
        ctx.rotate(t * 0.25);
        ctx.drawImage(this.parts.issen_counter_burst.img, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }
    }
  }
}
