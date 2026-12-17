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

type PartKey =
  | 'hat'
  | 'monocle'
  | 'mustache'
  | 'torso'
  | 'coat_tail_back'
  | 'coat_tail_front'
  | 'arm_upper'
  | 'arm_forearm'
  | 'leg_thigh'
  | 'leg_boot'
  | 'umbrella_closed'
  | 'umbrella_open';

interface PartAsset {
  img: HTMLImageElement;
  loaded: boolean;
  /** Native pixel dimensions (fallbacks used until onload completes) */
  w: number;
  h: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface LimbSolution {
  upperAngle: number; // radians clockwise from +Y (downward in canvas space)
  lowerAngle: number; // radians clockwise from +Y (downward in canvas space)
  mid: Vec2;
  end: Vec2;
}

interface RigPose {
  /** Root hip coordinates in local rig meters (+X = forward/facing, +Y = UP from groundY = 0) */
  hipX: number;
  hipY: number;
  /** Torso lean clockwise (positive leans forward toward +X) */
  torsoLean: number;
  /** Subtle overall silhouette squash/stretch */
  scaleX: number;
  scaleY: number;
  /** Whole-character spin compression during Attack 3 */
  spinScaleX: number;
  /** Coat-tail angles (positive swings backward toward -X) */
  backCoatRot: number;
  frontCoatRot: number;
  coatScaleY: number;

  /** Back leg target foot (or direct angles when airborne) */
  backFoot: Vec2;
  frontFoot: Vec2;
  backBootTilt: number;
  frontBootTilt: number;

  /** Back arm hand target */
  backHand: Vec2;
  backArmBendForward: boolean;
  /** Front arm hand target */
  frontHand: Vec2;
  frontArmBendForward: boolean;

  /** Umbrella rendering mode: STRICTLY closed during Idle/Walk/Jump/LMB 1-3/Thrust/E; OPEN on RMB Guard/Glide & S Pogo */
  umbrellaMode: 'closed' | 'opening' | 'open';
  umbrellaOpenT: number; // 0..1 canopy unfurl width scale
  /** World-local pivot of umbrella grip/handle in rig meters (+X forward, +Y up) */
  umbrellaGrip: Vec2;
  /** Angle of umbrella shaft in canvas-clockwise radians: 0 = pointing DOWN (closed cane vertical), PI = pointing UP */
  umbrellaShaftRot: number;
  /** Whether umbrella renders behind torso/front-arm or in front */
  umbrellaLayer: 'front' | 'behind_front_arm' | 'skiff_under';

  /** Extra floating head-cluster accents (hat, monocle, mustache) */
  hatExtraY: number;
  hatExtraRot: number;
  monocleExtraX: number;
  monocleExtraY: number;
  stacheExtraY: number;
}

interface RigAfterimage {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

// Offscreen rig composite buffer (high-DPI crisp 60 fps rendering, unified Q 50% opacity & warm rim tint!)
const RIG_BUF_W = 540;
const RIG_BUF_H = 540;
const RIG_PPU = 128; // Internal high-resolution pixels per world meter inside offscreen rig buffer
const RIG_ORIGIN_X = RIG_BUF_W * 0.5;
const RIG_ORIGIN_Y = 432; // Ground baseline y = 0 inside rig buffer (plenty of room above for overhead umbrella & below for inverted S skiff!)

// Anatomical segment dimensions in world meters (Heroic slender ~2.38m gentleman matching Cathedral framing)
const THIGH_LEN = 0.48;
const SHIN_LEN = 0.52;
const UPPER_ARM_LEN = 0.36;
const FOREARM_LEN = 0.38;
const TORSO_H = 0.72;
const TORSO_W = 0.47;
const CLOSED_UMBRELLA_H = 1.24;
const CLOSED_UMBRELLA_W = 0.266;
const OPEN_UMBRELLA_W = 1.38;
const OPEN_UMBRELLA_H = 1.3;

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

/**
 * Analytical 2-Bone Inverse Kinematics in rig-local meters (+X right/forward, +Y UP).
 * Returns joint angles measured clockwise from straight DOWN (`(0, -1)`), matching how our vertical
 * limb PNG assets (`arm_upper`, `arm_forearm`, `leg_thigh`, `leg_boot`) are painted top-to-bottom!
 */
function solveTwoBoneIK(
  root: Vec2,
  target: Vec2,
  len1: number,
  len2: number,
  bendForward: boolean
): LimbSolution {
  const dx = target.x - root.x;
  const dy = target.y - root.y; // +Y is UP
  const rawDist = Math.hypot(dx, dy);
  const minDist = Math.abs(len1 - len2) + 0.02;
  const maxDist = len1 + len2 - 0.008;
  const dist = clamp(rawDist, minDist, maxDist);

  // Convert into canvas-down space where +Y is DOWN, angle 0 = straight DOWN `(0, 1)`
  // A limb pointing at angle `a` clockwise from straight DOWN has vector `(-sin(a), +cos(a))` in canvas-down,
  // which in rig-UP coords is `(-sin(a), -cos(a))`! Wait: check canvas `ctx.rotate(a)` applied to `(0, +L)`:
  //   x' = -L * sin(a)
  //   y' = +L * cos(a)  (in canvas +Y down -> rig -Y)
  // So in rig-UP coordinates (+X right, +Y up):
  //   dx = -L * sin(a)  =>  sin(a) = -dx / L
  //   dy = -L * cos(a)  =>  cos(a) = -dy / L
  //   Therefore: a = atan2(-dx, -dy)!
  // Let's verify:
  //   - Point straight DOWN (dx=0, dy=-1): atan2(0, 1) = 0 rad!
  //   - Point straight RIGHT/FORWARD (dx=+1, dy=0): atan2(-1, 0) = -PI/2 rad! (CCW 90 deg rotates +Y_down to +X_right!)
  //   - Point straight UP (dx=0, dy=+1): atan2(0, -1) = PI rad!
  const baseAngle = Math.atan2(-dx, -dy);

  const cosAlpha = clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
  const alpha = Math.acos(cosAlpha);

  // bendForward = true bends knee/elbow toward +X (smaller/more-negative angle in canvas-CW)
  const upperAngle = bendForward ? baseAngle - alpha : baseAngle + alpha;

  const mid: Vec2 = {
    x: root.x - Math.sin(upperAngle) * len1,
    y: root.y - Math.cos(upperAngle) * len1,
  };

  const endX = rawDist > maxDist && rawDist > 1e-5 ? root.x + (dx / rawDist) * maxDist : target.x;
  const endY = rawDist > maxDist && rawDist > 1e-5 ? root.y + (dy / rawDist) * maxDist : target.y;
  const lowerAngle = Math.atan2(-(endX - mid.x), -(endY - mid.y));

  return {
    upperAngle,
    lowerAngle,
    mid,
    end: { x: endX, y: endY },
  };
}

/**
 * 60 FPS Articulated 2D Cutout Skeletal Rig for Headless Gentleman Glenn Winston (格伦·温斯顿):
 * - ZERO coded character blocks, sticks, or polygon limbs! Every body part is a freshly generated
 *   high-DPI hand-painted transparent PNG in `public/assets/rig/*.png` rendered via `ctx.drawImage(...)`.
 * - Strictly Headless Silhouette: ZERO human head, neck, or face — only three floating elements with
 *   damped 60 fps spring-inertia lag above the crisp high-collared Victorian coat:
 *     1. Tall sleek glossy black silk top hat (`hat.png`)
 *     2. Small subtle gold-rimmed monocle with translucent glass (`monocle.png`)
 *     3. Bold curled white-silver handlebar mustache (`mustache.png`)
 * - Strict Closed-vs-Open Umbrella Rules:
 *     * Idle, Walk (rock-steady, ZERO jiggle!), Jump, ALL 3 Light Attacks, Heavy Thrust, & E Stomp:
 *       STRICTLY `umbrella_closed.png` (and in Idle & E Stomp impact, silver tip rests flush at `y = groundY`!)
 *     * Hold Right Click Guard / Midair Glide: smooth 0.22s unfurl to 360° ground-clamped `umbrella_open.png` (ZERO white arc!)
 *     * S Pogo-Skiff Glide: inverted `umbrella_open.png` beneath boots in vertical pogo-stick balance posture (ZERO white curve / yellow lines!)
 * - Unified offscreen compositing guarantees seamless 50% full-color Q phantom (zero dark joint seams!)
 *   and dynamic warm amber rim-lighting masked cleanly via `source-atop`.
 */
export class GlennRig {
  private readonly parts: Record<PartKey, PartAsset>;
  private readonly rigCanvas: HTMLCanvasElement;
  private readonly rigCtx: CanvasRenderingContext2D;

  private lastShield: UmbrellaShieldGeometry = {
    active: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
    aimAngle: Math.PI * 0.5,
  };

  // Secondary 60 fps damped spring state for floating Top Hat, Monocle, Mustache & Umbrella smoothing
  private hatSpringX = 0;
  private hatSpringY = 0;
  private hatVelX = 0;
  private hatVelY = 0;
  private hatSpringRot = 0;
  private hatRotVel = 0;

  private stacheSpringX = 0;
  private stacheSpringY = 0;
  private stacheVelX = 0;
  private stacheVelY = 0;

  private prevVx = 0;
  private prevVy = 0;
  private lastElapsed = 0;

  // Fading real-cutout motion afterimages during combo / thrust / fast S gliding
  private readonly afterimages: RigAfterimage[] = [];
  private lastGhostTime = -1;

  constructor() {
    this.parts = {
      hat: this.loadPart('./assets/rig/hat.png', 220, 190),
      monocle: this.loadPart('./assets/rig/monocle.png', 86, 121),
      mustache: this.loadPart('./assets/rig/mustache.png', 185, 61),
      torso: this.loadPart('./assets/rig/torso.png', 229, 349),
      coat_tail_back: this.loadPart('./assets/rig/coat_tail_back.png', 311, 338),
      coat_tail_front: this.loadPart('./assets/rig/coat_tail_front.png', 193, 317),
      arm_upper: this.loadPart('./assets/rig/arm_upper.png', 81, 226),
      arm_forearm: this.loadPart('./assets/rig/arm_forearm.png', 83, 272),
      leg_thigh: this.loadPart('./assets/rig/leg_thigh.png', 96, 259),
      leg_boot: this.loadPart('./assets/rig/leg_boot.png', 134, 295),
      umbrella_closed: this.loadPart('./assets/rig/umbrella_closed.png', 72, 336),
      umbrella_open: this.loadPart('./assets/rig/umbrella_open.png', 352, 332),
    };

    this.rigCanvas = document.createElement('canvas');
    this.rigCanvas.width = RIG_BUF_W;
    this.rigCanvas.height = RIG_BUF_H;
    this.rigCtx = this.rigCanvas.getContext('2d')!;
  }

  private loadPart(src: string, fallbackW: number, fallbackH: number): PartAsset {
    const img = new Image();
    const asset: PartAsset = { img, loaded: false, w: fallbackW, h: fallbackH };
    img.decoding = 'async';
    img.onload = () => {
      asset.loaded = true;
      asset.w = img.naturalWidth || fallbackW;
      asset.h = img.naturalHeight || fallbackH;
    };
    img.src = src;
    return asset;
  }

  private isReady(): boolean {
    return (
      this.parts.torso.loaded &&
      this.parts.hat.loaded &&
      this.parts.mustache.loaded &&
      this.parts.leg_boot.loaded &&
      this.parts.umbrella_closed.loaded
    );
  }

  public getRainShield(): UmbrellaShieldGeometry {
    return this.lastShield;
  }

  private stepSprings(dt: number, p: GlennRenderParams): void {
    if (dt <= 0) return;

    // Acceleration impulses drive silky-smooth floating drag on top hat, monocle & white mustache!
    const ax = clamp((p.vx - this.prevVx) / Math.max(dt, 0.008), -45, 45);
    const ay = clamp((p.vy - this.prevVy) / Math.max(dt, 0.008), -45, 45);
    this.prevVx = p.vx;
    this.prevVy = p.vy;

    const localVx = p.vx * p.facing;
    const localAx = ax * p.facing;

    // Target floating trail offsets (local +X forward, +Y up)
    const targetHatX = clamp(-localVx * 0.011 - localAx * 0.0022 - p.turnWhip * 0.04, -0.14, 0.14);
    const targetHatY =
      clamp(-p.vy * 0.011 - ay * 0.0018, -0.12, 0.14) +
      Math.sin(p.realElapsed * 2.35) * 0.022;
    const targetHatRot =
      -0.065 +
      clamp(-localVx * 0.015 - p.turnWhip * 0.09, -0.22, 0.22) +
      Math.sin(p.realElapsed * 1.9 + 0.5) * 0.025;

    // Hat spring (lighter, airy float)
    const hk = 76;
    const hd = 11.5;
    this.hatVelX += ((targetHatX - this.hatSpringX) * hk - this.hatVelX * hd) * dt;
    this.hatVelY += ((targetHatY - this.hatSpringY) * hk - this.hatVelY * hd) * dt;
    this.hatSpringX = clamp(this.hatSpringX + this.hatVelX * dt, -0.18, 0.18);
    this.hatSpringY = clamp(this.hatSpringY + this.hatVelY * dt, -0.15, 0.18);

    this.hatRotVel += ((targetHatRot - this.hatSpringRot) * 68 - this.hatRotVel * 10.5) * dt;
    this.hatSpringRot = clamp(this.hatSpringRot + this.hatRotVel * dt, -0.32, 0.28);

    // Mustache & monocle spring (slightly tighter, crisp noble drift)
    const targetStacheX = clamp(-localVx * 0.0075 - localAx * 0.0015 - p.turnWhip * 0.025, -0.09, 0.09);
    const targetStacheY =
      clamp(-p.vy * 0.008, -0.08, 0.09) +
      Math.sin(p.realElapsed * 2.35 - 0.6) * 0.014;
    const sk = 112;
    const sd = 14.0;
    this.stacheVelX += ((targetStacheX - this.stacheSpringX) * sk - this.stacheVelX * sd) * dt;
    this.stacheVelY += ((targetStacheY - this.stacheSpringY) * sk - this.stacheVelY * sd) * dt;
    this.stacheSpringX = clamp(this.stacheSpringX + this.stacheVelX * dt, -0.12, 0.12);
    this.stacheSpringY = clamp(this.stacheSpringY + this.stacheVelY * dt, -0.11, 0.12);
  }

  private computePose(p: GlennRenderParams): RigPose {
    const dir = p.facing;
    const prog = p.actionDuration > 0 ? clamp(p.actionTimer / p.actionDuration, 0, 1) : 0;
    const spdRatio = clamp(Math.abs(p.vx) / 6.8, 0, 1);
    const landCurve = Math.sin(clamp(p.landingAmount, 0, 1) * Math.PI);
    const breathe = Math.sin(p.realElapsed * 2.15);

    // Default Aristocratic Idle baseline (upright poise, closed umbrella vertical with tip flush on y = 0!)
    const pose: RigPose = {
      hipX: 0,
      hipY: 0.94 + breathe * 0.012 - landCurve * 0.12,
      torsoLean: 0.03 + landCurve * 0.12,
      scaleX: 1.0 + landCurve * 0.045,
      scaleY: 1.0 - landCurve * 0.055,
      spinScaleX: 1.0,
      backCoatRot: clamp(-p.tailAngle * 0.55 + p.coatLift * 0.35, -0.65, 0.95),
      frontCoatRot: clamp(-p.tailAngle * 0.72 + p.coatLift * 0.42, -0.55, 1.05),
      coatScaleY: 1.0 + clamp(p.coatLift * 0.06, -0.08, 0.12),

      backFoot: { x: -0.14, y: 0 },
      frontFoot: { x: 0.15, y: 0 },
      backBootTilt: 0,
      frontBootTilt: 0,

      backHand: { x: -0.15, y: 0.96 },
      backArmBendForward: true,
      // Front hand rests smoothly on the curved handle of the vertical closed umbrella (tip at y = 0!)
      frontHand: { x: 0.29, y: CLOSED_UMBRELLA_H * 0.86 },
      frontArmBendForward: true,

      umbrellaMode: 'closed',
      umbrellaOpenT: 0,
      // Handle grip sits at 0.14 from top of closed umbrella -> grip.y = 0.86 * CLOSED_UMBRELLA_H puts silver ferrule at EXACT y = 0.00!
      umbrellaGrip: { x: 0.29, y: CLOSED_UMBRELLA_H * 0.86 },
      umbrellaShaftRot: 0, // Strictly vertical!
      umbrellaLayer: 'front',

      hatExtraY: 0,
      hatExtraRot: 0,
      monocleExtraX: 0,
      monocleExtraY: 0,
      stacheExtraY: 0,
    };

    const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);
    const localAim = dir > 0 ? safeAim : Math.PI - safeAim; // 0 = forward (+X), PI/2 = straight UP, PI = backward (-X)

    // =========================================================================
    // 1. HURT / STAGGER
    // =========================================================================
    if (p.action === 'hurt') {
      const r = Math.sin(clamp(prog * 1.15, 0, 1) * Math.PI);
      pose.hipX = -0.14 * r;
      pose.hipY = 0.89 - 0.05 * r;
      pose.torsoLean = -0.26 * r;
      pose.backFoot = { x: -0.24 - 0.08 * r, y: 0 };
      pose.frontFoot = { x: 0.14, y: 0.06 * r };
      pose.frontBootTilt = -0.18 * r;
      pose.backHand = { x: -0.34, y: 1.18 + 0.12 * r };
      pose.frontHand = { x: 0.24, y: 1.05 + 0.14 * r };
      pose.umbrellaGrip = { ...pose.frontHand };
      pose.umbrellaShaftRot = -0.52 * r;
      pose.backCoatRot = -0.32 * r;
      pose.frontCoatRot = -0.24 * r;
      pose.hatExtraY = 0.08 * r;
      pose.hatExtraRot = -0.28 * r;
      return pose;
    }

    // =========================================================================
    // 2. S SKILL — CONTROLLABLE INVERTED OPEN-UMBRELLA POGO-SKIFF GLIDE
    //    (OPEN inverted umbrella beneath boots, pogo-stick posture, A/D lean, ZERO white curve / yellow lines!)
    // =========================================================================
    if (p.action === 'skiff') {
      const hover = Math.sin(p.realElapsed * 5.2) * 0.025;
      const localLean = clamp(p.skiffLean * dir, -1, 1);
      const canopyBaseY = 0.14 + hover; // Skims cleanly right above wet cobblestones!

      // Inverted OPEN umbrella: canopy bowl at bottom (`y = canopyBaseY`), curved hook handle straight UP!
      pose.umbrellaMode = 'open';
      pose.umbrellaOpenT = 1.0;
      pose.umbrellaLayer = 'skiff_under';
      // Shaft axis rotated by PI (+ slight travel tilt): canopy points DOWN, handle points UP!
      const skiffTilt = localLean * 0.13;
      pose.umbrellaShaftRot = Math.PI + skiffTilt;
      // Handle sits at 1.14m above silver tip -> handleY = canopyBaseY + 1.18 skims tip cleanly above wet stones!
      const handleX = 0.16 + Math.sin(skiffTilt) * 0.38;
      const handleY = canopyBaseY + 1.18;
      pose.umbrellaGrip = { x: handleX, y: handleY };

      // Glenn crouches gracefully atop the inverted canopy in vertical pogo-stick balance posture!
      pose.hipX = -0.08 + localLean * 0.05;
      pose.hipY = canopyBaseY + 1.04;
      pose.torsoLean = 0.2 + localLean * 0.12;

      // Both boots perched cleanly inside the inverted canopy bowl with athletic bent pogo-stick knees
      pose.frontFoot = { x: 0.16 + localLean * 0.04, y: canopyBaseY + 0.44 };
      pose.backFoot = { x: -0.14 + localLean * 0.04, y: canopyBaseY + 0.46 };
      pose.frontBootTilt = 0.14;
      pose.backBootTilt = 0.2;

      // BOTH gloved hands gripping the upright umbrella shaft & curved hook handle (pogo-stick balance!)
      pose.frontHand = { x: handleX - 0.01, y: handleY - 0.02 };
      pose.backHand = { x: handleX - Math.sin(skiffTilt) * 0.14, y: handleY - 0.17 };
      pose.frontArmBendForward = false;
      pose.backArmBendForward = false;

      // Coat-tails stream smoothly behind travel direction!
      const speedTrail = clamp(Math.abs(p.vx) / 10.6, 0.25, 1.0);
      pose.backCoatRot = 0.55 + speedTrail * 0.42;
      pose.frontCoatRot = 0.65 + speedTrail * 0.45;
      pose.hatExtraRot = localLean * 0.08;
      return pose;
    }

    // =========================================================================
    // 3. E SKILL — DELIBERATE 0.50s UMBRELLA-TIP GROUND STOMP (CLOSED UMBRELLA!)
    // =========================================================================
    if (p.action === 'timestop_cast') {
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      pose.backFoot = { x: -0.18, y: 0 };
      pose.frontFoot = { x: 0.2, y: 0 };
      pose.backHand = { x: -0.22, y: 1.02 };

      if (prog < 0.38) {
        // Aristocratic deliberate lift of closed umbrella ~0.46m above cobblestones
        const e = smoothstep(prog / 0.38);
        pose.hipY = lerp(0.94, 0.99, e);
        pose.torsoLean = lerp(0.03, -0.06, e);
        const liftY = lerp(0, 0.46, e);
        pose.umbrellaGrip = { x: 0.36, y: CLOSED_UMBRELLA_H * 0.86 + liftY };
        pose.frontHand = { ...pose.umbrellaGrip };
        pose.umbrellaShaftRot = lerp(0, -0.05, e);
        pose.hatExtraY = 0.04 * e;
      } else if (prog < 0.66) {
        // Authoritative downward stomp planting silver ferrule dead-on y = 0 at exact 0.50s!
        const t = smoothstep((prog - 0.38) / 0.28);
        pose.hipY = lerp(0.99, 0.87, t);
        pose.torsoLean = lerp(-0.06, 0.14, t);
        const tipLift = lerp(0.46, 0.0, t);
        pose.umbrellaGrip = { x: 0.39, y: CLOSED_UMBRELLA_H * 0.86 + tipLift };
        pose.frontHand = { ...pose.umbrellaGrip };
        pose.umbrellaShaftRot = 0; // Strictly vertical impact on cobblestones!
        pose.scaleX = lerp(1.0, 1.045, t);
        pose.scaleY = lerp(1.0, 0.955, t);
        pose.backCoatRot = lerp(0.08, 0.32, t);
        pose.frontCoatRot = lerp(0.1, 0.38, t);
      } else {
        // Composed grounded cane-planted stance while world freezes monochrome!
        const t = smoothstep((prog - 0.66) / 0.34);
        pose.hipY = lerp(0.87, 0.94, t);
        pose.torsoLean = lerp(0.14, 0.05, t);
        pose.umbrellaGrip = { x: lerp(0.39, 0.34, t), y: CLOSED_UMBRELLA_H * 0.86 };
        pose.frontHand = { ...pose.umbrellaGrip };
        pose.umbrellaShaftRot = 0; // Tip stays flush on groundY!
        pose.scaleX = lerp(1.045, 1.0, t);
        pose.scaleY = lerp(0.955, 1.0, t);
      }
      return pose;
    }

    // =========================================================================
    // 4. NORMAL / LIGHT ATTACK 3-HIT CONTINUOUS COMBO — UMBRELLA STRICTLY CLOSED!
    // =========================================================================
    if (p.action === 'attack1') {
      // HIT 1: Forward stepping lunge + wide diagonal UPWARD sweep (closed umbrella!)
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      if (prog < 0.22) {
        // Crisp anticipation coil low-back
        const e = smoothstep(prog / 0.22);
        pose.hipX = lerp(0, -0.08, e);
        pose.hipY = lerp(0.94, 0.84, e);
        pose.torsoLean = lerp(0.03, -0.14, e);
        pose.frontFoot = { x: lerp(0.15, 0.08, e), y: 0 };
        pose.backFoot = { x: lerp(-0.14, -0.26, e), y: 0 };
        pose.frontHand = { x: lerp(0.26, -0.18, e), y: lerp(1.05, 0.88, e) };
        pose.backHand = { x: lerp(-0.15, 0.22, e), y: lerp(0.96, 1.14, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(0, 0.85, e); // Pointed down-back ready to slash up!
      } else if (prog < 0.56) {
        // Explosive forward lunge & diagonal UPWARD cleave!
        const e = smoothstep((prog - 0.22) / 0.34);
        pose.hipX = lerp(-0.08, 0.24, e);
        pose.hipY = lerp(0.84, 0.9, e);
        pose.torsoLean = lerp(-0.14, 0.26, e);
        pose.frontFoot = { x: lerp(0.08, 0.44, e), y: 0 };
        pose.backFoot = { x: lerp(-0.26, -0.34, e), y: 0 };
        pose.frontHand = { x: lerp(-0.18, 0.56, e), y: lerp(0.88, 1.56, e) };
        pose.backHand = { x: lerp(0.22, -0.34, e), y: lerp(1.14, 1.08, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        // Sweeps through horizontal (-PI/2) into high diagonal upward (-2.15 rad)!
        pose.umbrellaShaftRot = lerp(0.85, -2.18, e);
        pose.backCoatRot = lerp(0.1, 0.68, e);
        pose.frontCoatRot = lerp(0.12, 0.78, e);
        pose.scaleX = 1.0 + Math.sin(e * Math.PI) * 0.06;
        pose.scaleY = 1.0 - Math.sin(e * Math.PI) * 0.04;
      } else {
        // Follow-through & aristocratic recovery
        const e = smoothstep((prog - 0.56) / 0.44);
        pose.hipX = lerp(0.24, 0.04, e);
        pose.hipY = lerp(0.9, 0.94, e);
        pose.torsoLean = lerp(0.26, 0.06, e);
        pose.frontFoot = { x: lerp(0.44, 0.18, e), y: 0 };
        pose.backFoot = { x: lerp(-0.34, -0.16, e), y: 0 };
        pose.frontHand = { x: lerp(0.56, 0.34, e), y: lerp(1.56, 1.12, e) };
        pose.backHand = { x: lerp(-0.34, -0.18, e), y: lerp(1.08, 0.98, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(-2.18, -0.32, e);
        pose.backCoatRot = lerp(0.68, 0.14, e);
        pose.frontCoatRot = lerp(0.78, 0.18, e);
      }
      return pose;
    }

    if (p.action === 'attack2') {
      // HIT 2: Torso pivot into reverse diagonal DOWNWARD cross-sweep (closed umbrella!)
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      if (prog < 0.2) {
        // High overhead cock-back anticipation
        const e = smoothstep(prog / 0.2);
        pose.hipX = lerp(0.04, -0.04, e);
        pose.hipY = lerp(0.94, 0.96, e);
        pose.torsoLean = lerp(0.06, -0.16, e);
        pose.frontFoot = { x: 0.22, y: 0 };
        pose.backFoot = { x: -0.24, y: 0 };
        pose.frontHand = { x: lerp(0.32, -0.06, e), y: lerp(1.25, 1.72, e) };
        pose.backHand = { x: 0.24, y: 1.18 };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(-1.8, -2.65, e); // Raised high over shoulder!
      } else if (prog < 0.56) {
        // Crisp diagonal DOWNWARD cross-cleave!
        const e = smoothstep((prog - 0.2) / 0.36);
        pose.hipX = lerp(-0.04, 0.28, e);
        pose.hipY = lerp(0.96, 0.83, e);
        pose.torsoLean = lerp(-0.16, 0.34, e);
        pose.frontFoot = { x: lerp(0.22, 0.48, e), y: 0 };
        pose.backFoot = { x: lerp(-0.24, -0.36, e), y: 0 };
        pose.frontHand = { x: lerp(-0.06, 0.58, e), y: lerp(1.72, 0.88, e) };
        pose.backHand = { x: lerp(0.24, -0.38, e), y: lerp(1.18, 1.24, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(-2.65, -0.92, e); // Slashes diagonally downward-forward!
        pose.backCoatRot = lerp(0.05, 0.82, e);
        pose.frontCoatRot = lerp(0.08, 0.9, e);
        pose.scaleX = 1.0 + Math.sin(e * Math.PI) * 0.07;
        pose.scaleY = 1.0 - Math.sin(e * Math.PI) * 0.045;
      } else {
        const e = smoothstep((prog - 0.56) / 0.44);
        pose.hipX = lerp(0.28, 0.04, e);
        pose.hipY = lerp(0.83, 0.94, e);
        pose.torsoLean = lerp(0.34, 0.06, e);
        pose.frontFoot = { x: lerp(0.48, 0.18, e), y: 0 };
        pose.backFoot = { x: lerp(-0.36, -0.16, e), y: 0 };
        pose.frontHand = { x: lerp(0.58, 0.32, e), y: lerp(0.88, 1.1, e) };
        pose.backHand = { x: lerp(-0.38, -0.16, e), y: lerp(1.24, 0.98, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(-0.92, -0.22, e);
        pose.backCoatRot = lerp(0.82, 0.14, e);
        pose.frontCoatRot = lerp(0.9, 0.18, e);
      }
      return pose;
    }

    if (p.action === 'attack3') {
      // HIT 3: Full-body spinning turn unleashing wide diagonal-horizontal finisher sweep (closed umbrella!)
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      if (prog < 0.28) {
        // Dramatic centrifugal 360° body spin wind-up!
        const e = prog / 0.28;
        pose.spinScaleX = Math.cos(e * Math.PI); // Smooth 3D-like horizontal body turn!
        if (Math.abs(pose.spinScaleX) < 0.16) pose.spinScaleX = pose.spinScaleX >= 0 ? 0.16 : -0.16;
        pose.hipX = lerp(0, 0.12, e);
        pose.hipY = lerp(0.92, 0.86, e);
        pose.torsoLean = 0.2;
        pose.frontFoot = { x: 0.26, y: 0 };
        pose.backFoot = { x: -0.26, y: 0 };
        pose.frontHand = { x: 0.44, y: 1.24 };
        pose.backHand = { x: -0.32, y: 1.18 };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = -1.42;
        pose.backCoatRot = 0.92;
        pose.frontCoatRot = 1.02;
      } else if (prog < 0.62) {
        // Explosive wide horizontal-diagonal finisher cleave!
        const e = smoothstep((prog - 0.28) / 0.34);
        pose.spinScaleX = 1.0;
        pose.hipX = lerp(0.12, 0.36, e);
        pose.hipY = lerp(0.86, 0.82, e);
        pose.torsoLean = lerp(0.12, 0.36, e);
        pose.frontFoot = { x: lerp(0.26, 0.56, e), y: 0 };
        pose.backFoot = { x: lerp(-0.26, -0.42, e), y: 0 };
        pose.frontHand = { x: lerp(-0.22, 0.68, e), y: lerp(1.24, 1.32, e) };
        pose.backHand = { x: lerp(0.25, -0.44, e), y: lerp(1.16, 1.28, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(1.35, -1.62, e); // Full 170° horizontal sweep!
        pose.backCoatRot = 0.96;
        pose.frontCoatRot = 1.05;
        pose.scaleX = 1.0 + Math.sin(e * Math.PI) * 0.09;
        pose.scaleY = 1.0 - Math.sin(e * Math.PI) * 0.05;
      } else {
        const e = smoothstep((prog - 0.62) / 0.38);
        pose.hipX = lerp(0.36, 0.02, e);
        pose.hipY = lerp(0.82, 0.94, e);
        pose.torsoLean = lerp(0.36, 0.04, e);
        pose.frontFoot = { x: lerp(0.56, 0.16, e), y: 0 };
        pose.backFoot = { x: lerp(-0.42, -0.15, e), y: 0 };
        pose.frontHand = { x: lerp(0.68, 0.3, e), y: lerp(1.32, 1.08, e) };
        pose.backHand = { x: lerp(-0.44, -0.16, e), y: lerp(1.28, 0.96, e) };
        pose.umbrellaGrip = { ...pose.frontHand };
        pose.umbrellaShaftRot = lerp(-1.62, -0.12, e);
        pose.backCoatRot = lerp(0.96, 0.1, e);
        pose.frontCoatRot = lerp(1.05, 0.12, e);
      }
      return pose;
    }

    // =========================================================================
    // 5. SNAP-SHUT HEAVY FENCING THRUST (Hold RMB + LMB — CLOSED UMBRELLA!)
    // =========================================================================
    if (p.action === 'heavy_thrust') {
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      const lunge = prog < 0.22 ? smoothstep(prog / 0.22) : 1 - smoothstep((prog - 0.62) / 0.38);
      pose.hipX = 0.38 * lunge;
      pose.hipY = lerp(0.94, 0.76, lunge);
      pose.torsoLean = lerp(0.05, 0.42, lunge);
      pose.frontFoot = { x: lerp(0.18, 0.62, lunge), y: 0 };
      pose.backFoot = { x: lerp(-0.18, -0.5, lunge), y: 0 };
      pose.backBootTilt = 0.28 * lunge;
      // Classic aristocratic Olympic rapier lunge: front arm straight horizontal, back arm poised high behind!
      pose.frontHand = { x: lerp(0.28, 0.78, lunge), y: lerp(1.16, 1.24, lunge) };
      pose.backHand = { x: lerp(-0.18, -0.52, lunge), y: lerp(1.04, 1.44, lunge) };
      pose.backArmBendForward = false;
      pose.umbrellaGrip = { ...pose.frontHand };
      pose.umbrellaShaftRot = lerp(-0.85, -Math.PI * 0.5, lunge); // Horizontal silver rapier spear!
      pose.backCoatRot = lerp(0.12, 1.02, lunge);
      pose.frontCoatRot = lerp(0.14, 1.08, lunge);
      pose.scaleX = 1.0 + lunge * 0.08;
      pose.scaleY = 1.0 - lunge * 0.05;
      return pose;
    }

    // =========================================================================
    // 6. MID-AIR OPEN-UMBRELLA SLOW-FALL GLIDE (W + Hold Right Click)
    // =========================================================================
    if (p.isGliding) {
      const sway = Math.sin(p.realElapsed * 3.1) * 0.06;
      pose.hipY = 1.02;
      pose.torsoLean = sway + clamp(p.vx * dir * 0.015, -0.1, 0.14);
      // Graceful crossed/tucked gentleman legs floating underneath open canopy
      pose.frontFoot = { x: 0.16, y: 0.16 };
      pose.backFoot = { x: -0.18, y: 0.08 };
      pose.frontBootTilt = 0.28;
      pose.backBootTilt = 0.35;
      pose.backHand = { x: -0.22, y: 1.04 };
      pose.frontHand = { x: 0.24, y: 1.72 };
      pose.frontArmBendForward = true;

      pose.umbrellaMode = 'open';
      pose.umbrellaOpenT = 1.0;
      pose.umbrellaLayer = 'front';
      pose.umbrellaGrip = { ...pose.frontHand };
      pose.umbrellaShaftRot = sway * 0.85; // Canopy pointing straight UP!
      pose.backCoatRot = 0.34 + sway * 1.4;
      pose.frontCoatRot = 0.42 + sway * 1.5;
      pose.coatScaleY = 1.08;
      return pose;
    }

    // =========================================================================
    // 7. HOLD RIGHT CLICK — OPEN UMBRELLA GUARD & 360° GROUND-CLAMPED MOUSE AIM
    //    (0.22s unfurling wind-up; ZERO fake white arc!)
    // =========================================================================
    if (p.guardState !== 'closed') {
      const recoil = Math.sin(clamp(p.guardRecoil, 0, 1) * Math.PI);
      const openT = clamp(p.umbrellaOpenAmount, 0, 1);

      // Braced defensive fencing stance with rear foot planted firmly!
      pose.hipX = -0.06 - recoil * 0.12;
      pose.hipY = 0.89 - recoil * 0.05;
      pose.torsoLean = 0.1 - recoil * 0.14 + (localAim - Math.PI * 0.35) * -0.1;

      if (p.isGrounded) {
        const stride = spdRatio > 0.08 ? Math.sin(p.walkPhase * 0.9) * 0.24 * spdRatio : 0;
        pose.frontFoot = { x: 0.26 + stride, y: Math.max(0, Math.cos(p.walkPhase * 0.9) * 0.06 * spdRatio) };
        pose.backFoot = { x: -0.28 - stride, y: Math.max(0, -Math.cos(p.walkPhase * 0.9) * 0.06 * spdRatio) };
      } else {
        pose.frontFoot = { x: 0.22, y: 0.18 };
        pose.backFoot = { x: -0.22, y: 0.08 };
        pose.frontBootTilt = 0.25;
        pose.backBootTilt = 0.32;
      }

      // Compute 360° ground-clamped umbrella aim angle (localAim in [0.04, PI - 0.04]):
      // In open-umbrella coordinates: rot = 0 points straight UP (`localAim = PI/2`);
      // rot = +PI/2 points straight RIGHT/FORWARD (`localAim = 0`);
      // rot = -PI/2 points straight LEFT/BACKWARD (`localAim = PI`).
      const aimX = Math.cos(localAim);
      const aimY = Math.sin(localAim);
      const chestCenter: Vec2 = { x: pose.hipX + 0.08, y: pose.hipY + 0.44 };
      const reach = lerp(0.24, 0.36, openT) - recoil * 0.09;
      pose.frontHand = {
        x: chestCenter.x + aimX * reach,
        y: Math.max(0.55, chestCenter.y + aimY * reach),
      };
      pose.backHand = { x: pose.hipX - 0.22, y: pose.hipY + 0.1 };
      pose.umbrellaGrip = { ...pose.frontHand };

      // Smooth 0.22s canopy-unfurling animation: switches to `umbrella_open` and opens canopy ribs wide!
      if (openT < 0.2) {
        pose.umbrellaMode = 'closed';
        pose.umbrellaOpenT = 0;
        // Closed umbrella shaft points from grip along aim direction:
        // Closed umbrella draws handle at top, tip at bottom (`+Y_down`), so to point tip toward `(aimX, aimY)`
        // we rotate by `atan2(-aimX, -aimY)`!
        pose.umbrellaShaftRot = Math.atan2(-aimX, -aimY);
      } else {
        pose.umbrellaMode = openT >= 0.96 ? 'open' : 'opening';
        pose.umbrellaOpenT = clamp((openT - 0.16) / 0.84, 0.22, 1.0);
        pose.umbrellaShaftRot = Math.PI * 0.5 - localAim;
      }
      pose.umbrellaLayer = 'front';
      pose.backCoatRot = 0.14 + recoil * 0.22;
      pose.frontCoatRot = 0.18 + recoil * 0.26;
      return pose;
    }

    // =========================================================================
    // 8. JUMP ANTICIPATION / ASCENT / FALL (CLOSED UMBRELLA)
    // =========================================================================
    if (p.action === 'jump_anticipation') {
      const coil = smoothstep(prog);
      pose.hipY = lerp(0.94, 0.78, coil);
      pose.torsoLean = lerp(0.03, 0.22, coil);
      pose.frontFoot = { x: 0.2, y: 0 };
      pose.backFoot = { x: -0.2, y: 0 };
      pose.frontHand = { x: 0.24, y: 0.98 - coil * 0.1 };
      pose.backHand = { x: -0.24, y: 0.94 - coil * 0.08 };
      pose.umbrellaGrip = { ...pose.frontHand };
      pose.umbrellaShaftRot = -0.32 * coil;
      pose.scaleX = 1.0 + coil * 0.06;
      pose.scaleY = 1.0 - coil * 0.08;
      pose.hatExtraY = 0.03 * coil;
      return pose;
    }

    if (!p.isGrounded) {
      const rising = p.vy > 0;
      const vyNorm = clamp(p.vy / 11.6, -1.2, 1.0);
      pose.hipY = 1.0;
      pose.torsoLean = rising ? 0.14 : 0.04;
      pose.scaleX = 1.0 - Math.abs(vyNorm) * 0.035;
      pose.scaleY = 1.0 + Math.abs(vyNorm) * 0.045;

      // Dynamic midair leg tuck on ascent -> graceful landing reach on descent!
      pose.frontFoot = rising ? { x: 0.28, y: 0.34 } : { x: 0.2, y: 0.1 };
      pose.backFoot = rising ? { x: -0.22, y: 0.14 } : { x: -0.24, y: 0.24 };
      pose.frontBootTilt = rising ? 0.32 : 0.18;
      pose.backBootTilt = rising ? 0.42 : 0.3;

      pose.backHand = { x: -0.28, y: rising ? 1.18 : 1.32 };
      pose.frontHand = { x: 0.3, y: rising ? 1.12 : 1.18 };
      pose.umbrellaMode = 'closed';
      pose.umbrellaGrip = { ...pose.frontHand };
      pose.umbrellaShaftRot = rising ? 0.45 : 0.28; // Closed umbrella swept smoothly behind hand!

      // Coat-tails flare downward on ascent, billow dramatically upward on fall!
      pose.backCoatRot = clamp(0.18 - vyNorm * 0.46, -0.25, 0.92);
      pose.frontCoatRot = clamp(0.22 - vyNorm * 0.52, -0.22, 1.0);
      return pose;
    }

    // =========================================================================
    // 9. ARISTOCRATIC WALK CYCLE (A / D) — SMOOTH STRIDE, ZERO UMBRELLA JIGGLE!
    // =========================================================================
    if (spdRatio > 0.05) {
      const ph = p.walkPhase * 1.15;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const strideLen = 0.38 * spdRatio;
      const liftH = 0.15 * spdRatio;

      // Smooth double-frequency vertical hip glide (gentle noble poise, never bouncy!)
      const bob = Math.abs(s) * 0.038 * spdRatio;
      pose.hipY = 0.93 + bob - landCurve * 0.1;
      pose.torsoLean = 0.095 * spdRatio + landCurve * 0.08;

      // Opposite-phase fluid leg swings with natural heel-to-toe boot roll!
      const fFootX = s * strideLen;
      const fFootY = Math.max(0, c) * liftH;
      const bFootX = -s * strideLen;
      const bFootY = Math.max(0, -c) * liftH;

      pose.frontFoot = { x: fFootX, y: fFootY };
      pose.backFoot = { x: bFootX, y: bFootY };
      // Subtle toe lift on forward swing, heel push on back push-off
      pose.frontBootTilt = fFootY > 0.01 ? -0.14 * spdRatio : fFootX < -0.12 ? 0.18 * spdRatio : 0;
      pose.backBootTilt = bFootY > 0.01 ? -0.14 * spdRatio : bFootX < -0.12 ? 0.18 * spdRatio : 0;

      // Back arm counter-swings naturally opposite the back leg!
      pose.backHand = {
        x: -0.06 + s * 0.22 * spdRatio,
        y: 0.97 + Math.abs(s) * 0.03 * spdRatio,
      };

      // CRITICAL REQUIREMENT: Keep the closed umbrella COMPLETELY STEADY at his side (ZERO jiggling!)
      // Front hand & closed umbrella ride smoothly at a rock-steady aristocratic carry posture
      // completely decoupled from `walkPhase` oscillation!
      pose.frontHand = {
        x: 0.22 + 0.04 * spdRatio,
        y: 1.01,
      };
      pose.umbrellaMode = 'closed';
      pose.umbrellaLayer = 'front';
      pose.umbrellaGrip = { ...pose.frontHand };
      // Steady graceful gentleman's sword/cane carry angle tilted cleanly back/down (zero wobble!)
      pose.umbrellaShaftRot = 0.42 * spdRatio;

      // Natural trailing coat-tail sway
      pose.backCoatRot = clamp(0.18 * spdRatio - p.tailAngle * 0.42 + s * 0.05 * spdRatio, -0.35, 0.85);
      pose.frontCoatRot = clamp(0.24 * spdRatio - p.tailAngle * 0.55 - s * 0.05 * spdRatio, -0.35, 0.92);
      return pose;
    }

    return pose;
  }

  private drawPartAtPivot(
    ctx: CanvasRenderingContext2D,
    key: PartKey,
    rigX: number,
    rigY: number,
    worldW: number,
    worldH: number,
    pivotNormX: number,
    pivotNormY: number,
    rotRad: number,
    flipX = false,
    scaleX = 1,
    scaleY = 1
  ): void {
    const part = this.parts[key];
    if (!part.loaded) return;
    const cx = RIG_ORIGIN_X + rigX * RIG_PPU;
    const cy = RIG_ORIGIN_Y - rigY * RIG_PPU;
    const drawW = worldW * RIG_PPU;
    const drawH = worldH * RIG_PPU;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);
    ctx.scale((flipX ? -1 : 1) * scaleX, scaleY);
    ctx.drawImage(part.img, -pivotNormX * drawW, -pivotNormY * drawH, drawW, drawH);
    ctx.restore();
  }

  private drawLimbPair(
    ctx: CanvasRenderingContext2D,
    upperKey: PartKey,
    lowerKey: PartKey,
    sol: LimbSolution,
    root: Vec2,
    upperW: number,
    upperH: number,
    upperPivX: number,
    upperPivY: number,
    lowerW: number,
    lowerH: number,
    lowerPivX: number,
    lowerPivY: number,
    extraLowerTilt = 0,
    darkenAlpha = 0
  ): void {
    ctx.save();
    if (darkenAlpha > 0) {
      ctx.filter = `brightness(${(1 - darkenAlpha).toFixed(2)})`;
    }
    this.drawPartAtPivot(
      ctx,
      upperKey,
      root.x,
      root.y,
      upperW,
      upperH,
      upperPivX,
      upperPivY,
      sol.upperAngle
    );
    this.drawPartAtPivot(
      ctx,
      lowerKey,
      sol.mid.x,
      sol.mid.y,
      lowerW,
      lowerH,
      lowerPivX,
      lowerPivY,
      sol.lowerAngle + extraLowerTilt
    );
    ctx.restore();
  }

  private drawUmbrella(ctx: CanvasRenderingContext2D, pose: RigPose): void {
    if (pose.umbrellaMode === 'closed') {
      // Handle grip sits at `(0.48, 0.14)` of `umbrella_closed.png`, silver ferrule tip at `(0.39, 1.00)`!
      this.drawPartAtPivot(
        ctx,
        'umbrella_closed',
        pose.umbrellaGrip.x,
        pose.umbrellaGrip.y,
        CLOSED_UMBRELLA_W,
        CLOSED_UMBRELLA_H,
        0.48,
        0.14,
        pose.umbrellaShaftRot
      );
    } else {
      // `umbrella_open.png`: handle grip at `(0.46, 0.88)`, scalloped canopy hub at `(0.50, 0.35)`, spike at `(0.50, 0.00)`!
      const openScaleX = clamp(pose.umbrellaOpenT, 0.22, 1.0);
      const openScaleY = lerp(0.84, 1.0, openScaleX);
      this.drawPartAtPivot(
        ctx,
        'umbrella_open',
        pose.umbrellaGrip.x,
        pose.umbrellaGrip.y,
        OPEN_UMBRELLA_W,
        OPEN_UMBRELLA_H,
        0.46,
        0.88,
        pose.umbrellaShaftRot,
        false,
        openScaleX,
        openScaleY
      );
    }
  }

  private renderRigToBuffer(p: GlennRenderParams, pose: RigPose): void {
    const ctx = this.rigCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, RIG_BUF_W, RIG_BUF_H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    // Apply subtle whole-body squash/stretch & Hit-3 spin compression anchored strictly on groundY (RIG_ORIGIN_Y)!
    ctx.translate(RIG_ORIGIN_X, RIG_ORIGIN_Y);
    ctx.scale(pose.scaleX * pose.spinScaleX, pose.scaleY);
    ctx.translate(-RIG_ORIGIN_X, -RIG_ORIGIN_Y);

    // Derive exact torso anchor points (hip -> collar & near/far shoulders) from torsoLean
    const sinT = Math.sin(pose.torsoLean);
    const cosT = Math.cos(pose.torsoLean);
    const hip: Vec2 = { x: pose.hipX, y: pose.hipY };

    const torsoToRig = (lx: number, ly: number): Vec2 => ({
      x: hip.x + lx * cosT + ly * sinT,
      y: hip.y - lx * sinT + ly * cosT,
    });

    const backHip: Vec2 = { x: hip.x + 0.05, y: hip.y + 0.02 };
    const frontHip: Vec2 = { x: hip.x - 0.05, y: hip.y + 0.02 };

    // 3/4 facing-right torso: far/back shoulder is forward-chest (+X), near/front armhole is on left (-X)!
    const backShoulder = torsoToRig(0.11, 0.56);
    const frontShoulder = torsoToRig(-0.1, 0.55);
    const collarTop = torsoToRig(0.01, 0.72);

    // Solve 2-bone IK for both legs & both arms!
    const backLeg = solveTwoBoneIK(backHip, pose.backFoot, THIGH_LEN, SHIN_LEN, true);
    const frontLeg = solveTwoBoneIK(frontHip, pose.frontFoot, THIGH_LEN, SHIN_LEN, true);
    // Arms bend naturally backward at elbow (or forward when reaching up/pogo-gripping)
    const backArm = solveTwoBoneIK(backShoulder, pose.backHand, UPPER_ARM_LEN, FOREARM_LEN, !pose.backArmBendForward);
    const frontArm = solveTwoBoneIK(frontShoulder, pose.frontHand, UPPER_ARM_LEN, FOREARM_LEN, !pose.frontArmBendForward);

    // =========================================================================
    // DEPTH-SORTED 12-PART CUTOUT LAYER STACK (100% PNGs, ZERO CODED SHAPES!)
    // =========================================================================

    // Layer 1: S Skiff Inverted Open Umbrella beneath Glenn's boots
    if (pose.umbrellaLayer === 'skiff_under') {
      this.drawUmbrella(ctx, pose);
    }

    // Layer 2: Tattered Split Back Coat-Tail (`coat_tail_back.png`)
    this.drawPartAtPivot(
      ctx,
      'coat_tail_back',
      hip.x - 0.03,
      hip.y + 0.08,
      0.64,
      0.7,
      0.46,
      0.06,
      pose.torsoLean * 0.5 + pose.backCoatRot,
      false,
      1.0,
      pose.coatScaleY
    );

    // Layer 3: Back Arm (`arm_upper` + `arm_forearm`, subtly darkened for 2.5D depth)
    this.drawLimbPair(
      ctx,
      'arm_upper',
      'arm_forearm',
      backArm,
      backShoulder,
      0.165,
      0.44,
      0.54,
      0.1,
      0.16,
      0.47,
      0.44,
      0.09,
      0,
      0.22
    );

    // Layer 4: Back Leg (`leg_thigh` + `leg_boot`, subtly darkened for 2.5D depth)
    this.drawLimbPair(
      ctx,
      'leg_thigh',
      'leg_boot',
      backLeg,
      backHip,
      0.21,
      0.56,
      0.48,
      0.1,
      0.275,
      0.598,
      0.34,
      0.13,
      pose.backBootTilt,
      0.2
    );

    // Layer 5: Front Leg (`leg_thigh` + `leg_boot`, razor-sharp pointed dress boot flush at y = 0!)
    this.drawLimbPair(
      ctx,
      'leg_thigh',
      'leg_boot',
      frontLeg,
      frontHip,
      0.21,
      0.56,
      0.48,
      0.1,
      0.275,
      0.598,
      0.34,
      0.13,
      pose.frontBootTilt,
      0
    );

    // Layer 6: Headless High-Collared Victorian Torso & Waistcoat (`torso.png`)
    this.drawPartAtPivot(
      ctx,
      'torso',
      hip.x,
      hip.y - 0.02,
      TORSO_W,
      TORSO_H,
      0.46,
      0.94,
      pose.torsoLean
    );

    // Layer 7: Sweeping Front/Side Tapered Coat-Tail (`coat_tail_front.png`, flipped so it trails backward!)
    this.drawPartAtPivot(
      ctx,
      'coat_tail_front',
      hip.x - 0.09,
      hip.y + 0.06,
      0.4,
      0.66,
      0.14,
      0.06,
      pose.torsoLean * 0.45 + pose.frontCoatRot,
      true,
      1.0,
      pose.coatScaleY
    );

    // =========================================================================
    // Layer 8: ICONIC HEADLESS GENTLEMAN FLOATING CLUSTER (ZERO HEAD/NECK/FACE!)
    //   Empty negative space above `collarTop` holds ONLY:
    //   1) Bold curled white-silver handlebar mustache (`mustache.png`)
    //   2) Small subtle gold-rimmed translucent monocle (`monocle.png`)
    //   3) Tall glossy black silk top hat (`hat.png`)
    // =========================================================================
    const stachePos: Vec2 = {
      x: collarTop.x + 0.075 + this.stacheSpringX,
      y: collarTop.y + 0.1 + this.stacheSpringY + pose.stacheExtraY,
    };
    this.drawPartAtPivot(
      ctx,
      'mustache',
      stachePos.x,
      stachePos.y,
      0.29,
      0.096,
      0.5,
      0.5,
      pose.torsoLean * 0.45 + this.hatSpringRot * 0.35
    );

    const monoclePos: Vec2 = {
      x: collarTop.x + 0.11 + this.stacheSpringX * 1.15 + pose.monocleExtraX,
      y: collarTop.y + 0.22 + this.stacheSpringY * 1.15 + pose.monocleExtraY,
    };
    this.drawPartAtPivot(
      ctx,
      'monocle',
      monoclePos.x,
      monoclePos.y,
      0.12,
      0.168,
      0.56,
      0.34,
      pose.torsoLean * 0.35 + this.hatSpringRot * 0.4
    );

    // Subtle crisp monocle glint star ONLY when monocleFlash triggers (skill / guard active)
    if (p.monocleFlash > 0.05) {
      const mx = RIG_ORIGIN_X + monoclePos.x * RIG_PPU;
      const my = RIG_ORIGIN_Y - monoclePos.y * RIG_PPU;
      const glintR = 13 * clamp(p.monocleFlash, 0, 1);
      ctx.save();
      ctx.translate(mx, my);
      ctx.strokeStyle = `rgba(255, 240, 188, ${clamp(p.monocleFlash * 1.2, 0, 0.92)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-glintR, 0);
      ctx.lineTo(glintR, 0);
      ctx.moveTo(0, -glintR);
      ctx.lineTo(0, glintR);
      ctx.stroke();
      ctx.restore();
    }

    const hatPos: Vec2 = {
      x: collarTop.x + 0.015 + this.hatSpringX,
      y: collarTop.y + 0.46 + this.hatSpringY + pose.hatExtraY,
    };
    this.drawPartAtPivot(
      ctx,
      'hat',
      hatPos.x,
      hatPos.y,
      0.47,
      0.405,
      0.5,
      0.55,
      pose.torsoLean * 0.5 + this.hatSpringRot + pose.hatExtraRot
    );

    // Layer 9 & 10: Umbrella + Front Arm (`arm_upper` + `arm_forearm`)
    if (pose.umbrellaLayer === 'behind_front_arm') {
      this.drawUmbrella(ctx, pose);
    }

    this.drawLimbPair(
      ctx,
      'arm_upper',
      'arm_forearm',
      frontArm,
      frontShoulder,
      0.17,
      0.44,
      0.54,
      0.1,
      0.165,
      0.47,
      0.44,
      0.09,
      0,
      0
    );

    if (pose.umbrellaLayer === 'front') {
      this.drawUmbrella(ctx, pose);
    }

    ctx.restore();

    // =========================================================================
    // AMBIENT WARM AMBER RIM TINTING MASKED STRICTLY TO OPAQUE RIG PIXELS (`source-atop`)
    // =========================================================================
    const rim = p.rimLight;
    const rimI = clamp(rim.intensity, 0.14, 1.0);
    const localRimDir = rim.dirX * p.facing;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const rimGrad = ctx.createLinearGradient(
      localRimDir >= 0 ? RIG_BUF_W * 0.85 : RIG_BUF_W * 0.15,
      RIG_BUF_H * 0.16,
      localRimDir >= 0 ? RIG_BUF_W * 0.28 : RIG_BUF_W * 0.72,
      RIG_BUF_H * 0.78
    );
    const [rr, rg, rb] = rim.color;
    rimGrad.addColorStop(0, `rgba(${Math.round(rr)}, ${Math.round(rg)}, ${Math.round(rb)}, ${(0.24 * rimI).toFixed(3)})`);
    rimGrad.addColorStop(0.55, `rgba(${Math.round(rr)}, ${Math.round(rg)}, ${Math.round(rb)}, ${(0.06 * rimI).toFixed(3)})`);
    rimGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);

    // Subtle crimson hurt impact tint masked strictly to character silhouette
    if (p.action === 'hurt' && p.hurtAmount > 0.05) {
      ctx.fillStyle = `rgba(215, 48, 62, ${(p.hurtAmount * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, RIG_BUF_W, RIG_BUF_H);
    }
    ctx.restore();
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    const dt = clamp(p.realElapsed - this.lastElapsed, 0, 0.05);
    this.lastElapsed = p.realElapsed;

    // Step 60 fps spring physics for floating top hat, monocle & white handlebar mustache
    this.stepSprings(dt, p);

    // Advance afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].age += dt;
      if (this.afterimages[i].age >= this.afterimages[i].maxAge) {
        this.afterimages.splice(i, 1);
      }
    }

    // SPACE Water-Shift Dodge dissolves completely into clear pale-silver rainwater droplets!
    if (p.isDissolvedDodge) {
      this.lastShield = {
        active: false,
        centerX: p.x,
        centerY: p.y + 1.5,
        radius: 0,
        aimAngle: p.umbrellaAimAngle,
      };
      return;
    }

    const pose = this.computePose(p);

    // Export exact physical rain-deflection canopy geometry when open umbrella is raised (Guard / Glide)!
    // ZERO fake white arc drawn — raindrops naturally deflect off the real black canopy!
    if ((p.guardState !== 'closed' && p.umbrellaOpenAmount > 0.32) || p.isGliding) {
      const safeAim = p.isGliding ? Math.PI * 0.5 : clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);
      // Canopy dome center sits ~0.68m along the open umbrella's shaft from handle grip
      const shaftDirX = Math.sin(pose.umbrellaShaftRot) * p.facing;
      const shaftDirY = Math.cos(pose.umbrellaShaftRot);
      const cx = p.x + pose.umbrellaGrip.x * p.facing + shaftDirX * 0.68;
      const cy = p.y + pose.umbrellaGrip.y + shaftDirY * 0.68;
      this.lastShield = {
        active: true,
        centerX: cx,
        centerY: cy,
        radius: 0.72 * clamp(pose.umbrellaOpenT, 0.45, 1.0),
        aimAngle: safeAim,
      };
    } else {
      this.lastShield = {
        active: false,
        centerX: p.x,
        centerY: p.y + 1.5,
        radius: 0,
        aimAngle: p.umbrellaAimAngle,
      };
    }

    // Soft grounded contact shadow strictly on cobblestone plane y = groundY (ZERO white curves!)
    const [groundSx, groundSy] = toScreen(p.x, 0);
    const isSkiff = p.action === 'skiff';
    ctx.save();
    const shadowScale = clamp(1 - p.y * 0.13, 0.34, 1);
    const shadowAlpha = (p.isPhantom ? 0.2 : 0.44) * shadowScale;
    const shadowRx = (isSkiff ? 0.72 : 0.52) * ppu * shadowScale;
    const shadowRy = 0.092 * ppu * shadowScale;
    const sg = ctx.createRadialGradient(groundSx, groundSy + 3, 2, groundSx, groundSy + 3, shadowRx);
    sg.addColorStop(0, `rgba(4, 6, 12, ${shadowAlpha.toFixed(3)})`);
    sg.addColorStop(0.65, `rgba(4, 6, 12, ${(shadowAlpha * 0.45).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(4, 6, 12, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(groundSx, groundSy + 3, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!this.isReady()) return;

    // 1. Render all 12 depth-sorted transparent PNG parts into our crisp offscreen rig composite buffer
    this.renderRigToBuffer(p, pose);

    const bufScale = ppu / RIG_PPU;
    const drawW = RIG_BUF_W * bufScale;
    const drawH = RIG_BUF_H * bufScale;
    const originDrawX = RIG_ORIGIN_X * bufScale;
    const originDrawY = RIG_ORIGIN_Y * bufScale;

    // 2. Capture crisp real-cutout motion afterimages during 3-hit combo, heavy lunge & fast S glide!
    const isGhostable =
      p.action === 'attack1' ||
      p.action === 'attack2' ||
      p.action === 'attack3' ||
      p.action === 'heavy_thrust' ||
      (p.action === 'skiff' && Math.abs(p.vx) > 6.5);

    if (isGhostable && p.realElapsed - this.lastGhostTime >= 0.044) {
      this.lastGhostTime = p.realElapsed;
      const snap = document.createElement('canvas');
      snap.width = RIG_BUF_W;
      snap.height = RIG_BUF_H;
      const sCtx = snap.getContext('2d')!;
      const turnSign = p.turnBlend >= 0 ? 1 : -1;
      sCtx.translate(RIG_ORIGIN_X, 0);
      sCtx.scale(turnSign, 1);
      sCtx.translate(-RIG_ORIGIN_X, 0);
      sCtx.drawImage(this.rigCanvas, 0, 0);
      this.afterimages.push({
        canvas: snap,
        x: p.x,
        y: p.y,
        age: 0,
        maxAge: p.action === 'heavy_thrust' || p.action === 'attack3' ? 0.2 : 0.14,
      });
      if (this.afterimages.length > 4) this.afterimages.shift();
    }

    // 3. Draw fading motion afterimages cleanly behind Glenn
    for (const g of this.afterimages) {
      const fade = 1 - g.age / g.maxAge;
      const alpha = fade * fade * (p.isPhantom ? 0.14 : 0.26);
      if (alpha < 0.02) continue;
      const [gx, gy] = toScreen(g.x, g.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(g.canvas, gx - originDrawX, gy - originDrawY, drawW, drawH);
      ctx.restore();
    }

    // 4. Blit the unified Headless Gentleman cutout rig onto the main 2.5D stage!
    const [baseSx, baseSy] = toScreen(p.x, p.y);
    const turnAbs = clamp(Math.abs(p.turnBlend), 0.34, 1.0);
    const turnSign = p.turnBlend >= 0 ? 1 : -1;

    ctx.save();
    // Q Skill: Unified 50% Opacity keeping 100% original full colors (zero double-alpha limb overlaps!)
    if (p.isPhantom) {
      ctx.globalAlpha = 0.5;
    }
    ctx.translate(baseSx, baseSy);
    ctx.scale(turnSign * turnAbs, 1);
    ctx.drawImage(this.rigCanvas, -originDrawX, -originDrawY, drawW, drawH);
    ctx.restore();
  }
}
