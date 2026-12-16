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
  /** Smooth volumetric 3/4 pivot (-1 = full left, 0 = mid-turn chest-on 3/4, +1 = full right) */
  turnBlend: number;
  /** Rotational whip impulse during turn-around pivots */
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
  /** Vertical cloth billow (-1 = flaring down on ascent, +1 = billowing up on descent) */
  coatLift: number;
  walkPhase: number;
  tailAngle: number;
  monocleFlash: number;
  realElapsed: number;
  rimLight: RimLightInfo;
}

interface JointPose {
  hipY: number;
  hipX: number;
  torsoLean: number;
  torsoTwist: number; // subtle shoulder counter-rotation during walk/attacks
  headTilt: number;
  spinScaleX: number; // Hit 3 full-body 360° volumetric spin
  frontHipA: number;
  frontKneeBend: number;
  frontFootPitch: number; // genuine heel-to-toe boot roll!
  rearHipA: number;
  rearKneeBend: number;
  rearFootPitch: number;
  offShoulderA: number;
  offElbowBend: number;
  umbShoulderA: number;
  umbElbowBend: number;
  umbrellaWorldAngle: number;
  umbrellaLiftOffset: number;
  plantTipOnGround: boolean;
  coatSpread: number; // extra dramatic flare on attacks/hurt/jump
  hatTiltExtra: number;
}

interface AfterimageGhost {
  x: number;
  y: number;
  facing: 1 | -1;
  turnBlend: number;
  pose: JointPose;
  umbrellaOpen: number;
  isSkiff: boolean;
  skiffLean: number;
  tailAngle: number;
  coatLift: number;
  age: number;
  maxAge: number;
}

const INK = '#090b11';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function rgba(rgb: [number, number, number], a: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${clamp(a, 0, 1).toFixed(3)})`;
}

/**
 * Volumetric anatomically tapered limb segment with cylindrical shading gradient,
 * inner shadow side, ink outline, and directional environmental rim light!
 */
function drawVolumetricSegment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  darkCol: string,
  midCol: string,
  litCol: string,
  rimDirX: number,
  rimStroke?: string,
  rimWidth = 1.25
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const nx = -dy / len;
  const ny = dx / len;
  // Orient cross-section gradient toward the dominant light direction!
  const litSide = nx * rimDirX >= 0 ? 1 : -1;
  const mx = (x0 + x1) * 0.5;
  const my = (y0 + y1) * 0.5;
  const hw = Math.max(w0, w1);

  const grad = ctx.createLinearGradient(
    mx - nx * litSide * hw,
    my - ny * litSide * hw,
    mx + nx * litSide * hw,
    my + ny * litSide * hw
  );
  grad.addColorStop(0, darkCol);
  grad.addColorStop(0.55, midCol);
  grad.addColorStop(1, litCol);

  ctx.beginPath();
  ctx.moveTo(x0 + nx * w0, y0 + ny * w0);
  ctx.lineTo(x1 + nx * w1, y1 + ny * w1);
  ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
  ctx.lineTo(x0 - nx * w0, y0 - ny * w0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.65;
  ctx.stroke();

  if (rimStroke) {
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = rimWidth;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * litSide * w0 * 0.78, y0 + ny * litSide * w0 * 0.78);
    ctx.lineTo(x1 + nx * litSide * w1 * 0.78, y1 + ny * litSide * w1 * 0.78);
    ctx.stroke();
  }
}

/**
 * Volumetric 2.5D Multi-Layered Character Rig for Glenn Winston (格伦·温斯顿):
 * - 12 depth-sorted painterly shaded layers (Back Coat-Tail, Back Arm, Back Leg & Boot,
 *   Torso & Waistcoat, Front Leg & Boot, Upturned Collar & Shoulder Capelet, Sculpted Head &
 *   Multi-Lock Silver Hair, Thin Gold Monocle & Chain, Tall Silk Top Hat with brim AO,
 *   Front Coat-Tail Flap, Front Arm & Glove, Black Mithril Umbrella)
 * - Dynamic environmental rim lighting reacting in real time to amber streetlamps & yellow Cathedral windows
 * - Dedicated 3/4 Turn-Around Pivot (`turnBlend`) so Glenn NEVER flips like a flat paper cutout
 * - AAA Action-Game Animation Suite: Idle breathing & monocle glint, Turn-Around pivot,
 *   Heel-to-Toe Aristocratic Stride (zero umbrella jiggle), Jump Anticipation / Ascent / Apex / Descent /
 *   Landing Cushion, 3-Hit Diagonal Combo with afterimages & hit-stop accent, Guard Open / Impact Recoil /
 *   Heavy Fencing Lunge, Hurt Stagger, Extended Controllable Pogo-Skiff Ride (`S`), and 0.50s Stomp (`E`)!
 */
export class GlennRig {
  private lastShield: UmbrellaShieldGeometry = {
    active: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
    aimAngle: Math.PI * 0.5,
  };

  private readonly ghosts: AfterimageGhost[] = [];
  private lastGhostTime = -1;
  private lastElapsed = 0;

  public getRainShield(): UmbrellaShieldGeometry {
    return this.lastShield;
  }

  private computePose(p: GlennRenderParams): JointPose {
    const dir = p.facing;
    const prog = p.actionDuration > 0 ? clamp(p.actionTimer / p.actionDuration, 0, 1) : 0;
    const spdRatio = clamp(Math.abs(p.vx) / 6.8, 0, 1);
    const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);

    // Subtle aristocratic breathing + landing cushion overlay
    const breathe = Math.sin(p.realElapsed * 1.9);
    const landDip = Math.sin(p.landingAmount * Math.PI); // smooth knee-bend absorption curve!

    const pose: JointPose = {
      hipY: 1.02 + breathe * 0.011 - landDip * 0.13,
      hipX: 0,
      torsoLean: 0.015 + breathe * 0.008 + landDip * 0.11,
      torsoTwist: 0,
      headTilt: -breathe * 0.009 - landDip * 0.05,
      spinScaleX: 1,
      frontHipA: 0.06 + landDip * 0.34,
      frontKneeBend: 0.05 + landDip * 0.52,
      frontFootPitch: 0,
      rearHipA: -0.07 - landDip * 0.24,
      rearKneeBend: 0.05 + landDip * 0.44,
      rearFootPitch: 0,
      offShoulderA: -0.14 - breathe * 0.014 - landDip * 0.18,
      offElbowBend: 0.34 + landDip * 0.15,
      umbShoulderA: 0.22,
      umbElbowBend: 0.14,
      umbrellaWorldAngle: Math.PI * 0.5,
      umbrellaLiftOffset: 0,
      plantTipOnGround: true,
      coatSpread: landDip * 0.22 + Math.abs(p.turnWhip) * 0.34,
      hatTiltExtra: 0,
    };

    // 7. HURT / STAGGER (受击硬直): Full-body backward flinch, hat tilt & dramatic coat flare!
    if (p.action === 'hurt') {
      pose.plantTipOnGround = false;
      const recoil = Math.sin(clamp(prog * 1.15, 0, 1) * Math.PI);
      const settle = clamp((prog - 0.55) / 0.45, 0, 1);
      pose.hipY = 1.02 - recoil * 0.14;
      pose.hipX = -recoil * 0.24;
      pose.torsoLean = -recoil * 0.34;
      pose.headTilt = -recoil * 0.32;
      pose.hatTiltExtra = -recoil * 0.22;
      pose.frontHipA = lerp(0.42, 0.08, settle);
      pose.frontKneeBend = lerp(0.48, 0.08, settle);
      pose.frontFootPitch = recoil * 0.2;
      pose.rearHipA = lerp(-0.46, -0.08, settle);
      pose.rearKneeBend = lerp(0.58, 0.08, settle);
      pose.offShoulderA = -0.78 * recoil;
      pose.offElbowBend = 0.22;
      pose.umbShoulderA = -0.32 * recoil;
      pose.umbElbowBend = 0.55;
      pose.umbrellaWorldAngle = Math.PI * 0.5 - dir * 0.45 * recoil;
      pose.coatSpread = 0.65 * recoil;
      return pose;
    }

    // S SKILL: Player-Controlled Extended Inverted Open-Umbrella Pogo-Skiff Ride (弹跳杆姿态)
    if (p.action === 'skiff') {
      const leanMag = clamp(p.skiffLean * dir, -0.35, 1.0);
      const hoverBob = Math.sin(p.realElapsed * 4.2) * 0.014;
      pose.hipY = 0.9 + hoverBob;
      pose.torsoLean = 0.12 + leanMag * 0.22; // dynamically leans into A/D steering direction!
      pose.headTilt = -0.06 - leanMag * 0.1;
      pose.frontHipA = 0.44 + leanMag * 0.12;
      pose.frontKneeBend = 0.68;
      pose.frontFootPitch = -0.14;
      pose.rearHipA = 0.14 + leanMag * 0.08;
      pose.rearKneeBend = 0.58;
      pose.rearFootPitch = -0.18;
      pose.offShoulderA = 0.42;
      pose.offElbowBend = 0.44;
      pose.umbShoulderA = 0.48;
      pose.umbElbowBend = 0.36;
      pose.umbrellaWorldAngle = Math.PI * 0.5;
      pose.plantTipOnGround = false;
      pose.coatSpread = 0.32 + Math.abs(p.skiffLean) * 0.4;
      return pose;
    }

    // E SKILL: Deliberate 0.50s Umbrella-Tip Ground Stomp (敲伞时停)
    if (p.action === 'timestop_cast') {
      pose.plantTipOnGround = false;
      if (prog < 0.37) {
        const t = prog / 0.37;
        const ease = 1 - Math.pow(1 - t, 2.2);
        pose.hipY = lerp(1.02, 1.05, ease);
        pose.torsoLean = lerp(0.015, -0.085, ease);
        pose.headTilt = lerp(0, -0.06, ease);
        pose.frontHipA = lerp(0.06, 0.2, ease);
        pose.frontKneeBend = lerp(0.05, 0.15, ease);
        pose.rearHipA = lerp(-0.07, -0.18, ease);
        pose.offShoulderA = lerp(-0.14, -0.56, ease);
        pose.offElbowBend = lerp(0.34, 1.04, ease);
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = lerp(0, 0.58, ease);
        pose.coatSpread = 0.15 * ease;
      } else if (prog < 0.66) {
        const t = (prog - 0.37) / 0.29;
        const slam = t * t * (3 - 2 * t);
        pose.hipY = lerp(1.05, 0.9, slam);
        pose.torsoLean = lerp(-0.085, 0.11, slam);
        pose.headTilt = lerp(-0.06, 0.08, slam);
        pose.frontHipA = lerp(0.2, 0.35, slam);
        pose.frontKneeBend = lerp(0.15, 0.38, slam);
        pose.rearHipA = lerp(-0.18, -0.26, slam);
        pose.offShoulderA = -0.56;
        pose.offElbowBend = 1.04;
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = lerp(0.58, 0, slam);
        pose.coatSpread = 0.15 + 0.38 * slam;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.9, 1.01, t);
        pose.torsoLean = lerp(0.11, 0.02, t);
        pose.headTilt = lerp(0.08, 0.01, t);
        pose.frontHipA = lerp(0.35, 0.12, t);
        pose.frontKneeBend = lerp(0.38, 0.1, t);
        pose.rearHipA = lerp(-0.26, -0.1, t);
        pose.offShoulderA = -0.5;
        pose.offElbowBend = 0.96;
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = 0;
        pose.plantTipOnGround = true;
        pose.coatSpread = lerp(0.45, 0.08, t);
      }
      return pose;
    }

    // 4a. JUMP LAUNCH ANTICIPATION (起跳前摇): Crisp weighted crouch before springing up!
    if (p.action === 'jump_anticipation') {
      const t = clamp(prog, 0, 1);
      const coil = Math.sin(t * Math.PI * 0.85);
      pose.plantTipOnGround = false;
      pose.hipY = 1.02 - coil * 0.22;
      pose.torsoLean = 0.22 * coil;
      pose.headTilt = -0.08 * coil;
      pose.frontHipA = 0.56 * coil;
      pose.frontKneeBend = 0.82 * coil;
      pose.frontFootPitch = -0.16 * coil;
      pose.rearHipA = -0.34 * coil;
      pose.rearKneeBend = 0.64 * coil;
      pose.rearFootPitch = -0.18 * coil;
      pose.offShoulderA = -0.42 * coil;
      pose.offElbowBend = 0.62;
      pose.umbShoulderA = -0.15 * coil;
      pose.umbElbowBend = 0.35;
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * 0.42 * coil;
      pose.coatSpread = 0.26 * coil;
      return pose;
    }

    // 5a. LIGHT ATTACK 1 (轻击一段): Low anticipation -> explosive stepping forward lunge diagonal UPWARD sweep!
    if (p.action === 'attack1') {
      pose.plantTipOnGround = false;
      if (prog < 0.21) {
        const t = prog / 0.21;
        pose.hipY = lerp(1.02, 0.8, t);
        pose.hipX = lerp(0, -0.16, t);
        pose.torsoLean = lerp(0.015, 0.24, t);
        pose.torsoTwist = -0.35 * t;
        pose.frontHipA = lerp(0.06, 0.56, t);
        pose.frontKneeBend = lerp(0.05, 0.72, t);
        pose.rearHipA = lerp(-0.07, -0.46, t);
        pose.rearFootPitch = -0.18 * t;
        pose.offShoulderA = lerp(-0.14, -0.82, t);
        pose.coatSpread = 0.22 * t;
        pose.umbrellaWorldAngle = dir > 0 ? lerp(1.32, 1.06, t) : lerp(Math.PI - 1.32, Math.PI - 1.06, t);
      } else if (prog < 0.66) {
        const t = (prog - 0.21) / 0.45;
        const snap = 1 - Math.pow(1 - t, 3.2);
        pose.hipY = lerp(0.8, 0.99, snap);
        pose.hipX = lerp(-0.16, 0.38, snap);
        pose.torsoLean = lerp(0.24, -0.13, snap);
        pose.torsoTwist = lerp(-0.35, 0.42, snap);
        pose.frontHipA = lerp(0.56, 0.68, snap);
        pose.frontKneeBend = lerp(0.72, 0.62, snap);
        pose.rearHipA = lerp(-0.46, -0.7, snap);
        pose.rearKneeBend = 0.08;
        pose.rearFootPitch = -0.24 * snap;
        pose.offShoulderA = lerp(-0.82, -1.2, snap);
        pose.coatSpread = lerp(0.22, 0.56, snap);
        const sweep = lerp(1.06, -0.94, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.99, 1.02, t);
        pose.hipX = lerp(0.38, 0, t);
        pose.torsoLean = lerp(-0.13, 0.015, t);
        pose.torsoTwist = lerp(0.42, 0, t);
        pose.frontHipA = lerp(0.68, 0.06, t);
        pose.frontKneeBend = lerp(0.62, 0.05, t);
        pose.rearHipA = lerp(-0.7, -0.07, t);
        pose.offShoulderA = lerp(-1.2, -0.14, t);
        pose.coatSpread = lerp(0.56, 0.08, t);
        const sweep = lerp(-0.94, 1.36, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    // 5b. LIGHT ATTACK 2 (轻击二段): Torso pivot anticipation -> reverse diagonal DOWNWARD cross-sweep!
    if (p.action === 'attack2') {
      pose.plantTipOnGround = false;
      if (prog < 0.19) {
        const t = prog / 0.19;
        pose.hipY = lerp(1.02, 0.92, t);
        pose.hipX = lerp(0, -0.12, t);
        pose.torsoLean = lerp(0.015, -0.18, t);
        pose.torsoTwist = 0.45 * t;
        pose.frontHipA = lerp(0.06, 0.36, t);
        pose.frontKneeBend = lerp(0.05, 0.44, t);
        pose.rearHipA = lerp(-0.07, -0.38, t);
        pose.offShoulderA = lerp(-0.14, 0.62, t);
        pose.coatSpread = 0.24 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -1.36 : Math.PI + 1.36;
      } else if (prog < 0.66) {
        const t = (prog - 0.19) / 0.47;
        const snap = 1 - Math.pow(1 - t, 3.2);
        pose.hipY = lerp(0.92, 0.8, snap);
        pose.hipX = lerp(-0.12, 0.36, snap);
        pose.torsoLean = lerp(-0.18, 0.3, snap);
        pose.torsoTwist = lerp(0.45, -0.44, snap);
        pose.frontHipA = lerp(0.36, 0.72, snap);
        pose.frontKneeBend = lerp(0.44, 0.8, snap);
        pose.rearHipA = lerp(-0.38, -0.66, snap);
        pose.rearKneeBend = 0.08;
        pose.rearFootPitch = -0.22 * snap;
        pose.offShoulderA = lerp(0.62, -1.14, snap);
        pose.coatSpread = lerp(0.24, 0.62, snap);
        const sweep = lerp(-1.36, 0.88, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.8, 1.02, t);
        pose.hipX = lerp(0.36, 0, t);
        pose.torsoLean = lerp(0.3, 0.015, t);
        pose.torsoTwist = lerp(-0.44, 0, t);
        pose.frontHipA = lerp(0.72, 0.06, t);
        pose.frontKneeBend = lerp(0.8, 0.05, t);
        pose.rearHipA = lerp(-0.66, -0.07, t);
        pose.offShoulderA = lerp(-1.14, -0.14, t);
        pose.coatSpread = lerp(0.62, 0.08, t);
        const sweep = lerp(0.88, 1.36, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    // 5c. LIGHT ATTACK 3 (轻击三段): Full-body 360° volumetric spinning turn + wide diagonal-horizontal finisher!
    if (p.action === 'attack3') {
      pose.plantTipOnGround = false;
      if (prog < 0.24) {
        const t = prog / 0.24;
        pose.hipY = lerp(1.02, 0.84, t);
        pose.hipX = lerp(0, -0.18, t);
        pose.torsoLean = lerp(0.015, -0.15, t);
        pose.spinScaleX = Math.cos(t * Math.PI * 0.92);
        pose.frontHipA = 0.46 * t;
        pose.frontKneeBend = 0.58 * t;
        pose.rearHipA = -0.46 * t;
        pose.offShoulderA = 0.78 * t;
        pose.coatSpread = 0.5 * t;
        const sweep = lerp(-1.4, -2.55, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else if (prog < 0.72) {
        const t = (prog - 0.24) / 0.48;
        const snap = 1 - Math.pow(1 - t, 3.1);
        pose.hipY = 0.84;
        pose.hipX = lerp(-0.18, 0.46, snap);
        pose.torsoLean = lerp(-0.15, 0.28, snap);
        pose.spinScaleX = t < 0.34 ? lerp(-0.92, 1.0, t / 0.34) : 1.0;
        pose.frontHipA = 0.76 * snap;
        pose.frontKneeBend = 0.78 * snap;
        pose.rearHipA = -0.74 * snap;
        pose.rearKneeBend = 0.06;
        pose.rearFootPitch = -0.26 * snap;
        pose.offShoulderA = -1.32 * snap;
        pose.coatSpread = 0.82 * snap;
        const sweep = lerp(-2.22, 0.14, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.72) / 0.28;
        pose.hipY = lerp(0.84, 1.02, t);
        pose.hipX = lerp(0.46, 0, t);
        pose.torsoLean = lerp(0.28, 0.015, t);
        pose.frontHipA = lerp(0.76, 0.06, t);
        pose.frontKneeBend = lerp(0.78, 0.05, t);
        pose.rearHipA = lerp(-0.74, -0.07, t);
        pose.offShoulderA = lerp(-1.32, -0.14, t);
        pose.coatSpread = lerp(0.82, 0.1, t);
        const sweep = lerp(0.14, 1.38, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    // 6b. HEAVY THRUST (收伞突刺): Snap-shut recoil -> explosive Victorian épée fencing lunge!
    if (p.action === 'heavy_thrust') {
      pose.plantTipOnGround = false;
      if (prog < 0.17) {
        const t = prog / 0.17;
        pose.hipY = lerp(1.02, 0.78, t);
        pose.hipX = -0.2 * t;
        pose.torsoLean = -0.12 * t;
        pose.frontHipA = 0.48 * t;
        pose.frontKneeBend = 0.68 * t;
        pose.rearHipA = -0.48 * t;
        pose.rearKneeBend = 0.68 * t;
        pose.offShoulderA = 0.42 * t;
        pose.coatSpread = 0.3 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -0.1 : Math.PI + 0.1;
      } else if (prog < 0.68) {
        const t = (prog - 0.17) / 0.51;
        const snap = 1 - Math.pow(1 - t, 3.6);
        pose.hipY = 0.76;
        pose.hipX = lerp(-0.2, 0.56, snap);
        pose.torsoLean = 0.26 * snap;
        pose.frontHipA = 0.86 * snap;
        pose.frontKneeBend = 0.88 * snap;
        pose.rearHipA = -0.84 * snap;
        pose.rearKneeBend = 0.05;
        pose.rearFootPitch = -0.3 * snap;
        pose.offShoulderA = -1.52 * snap;
        pose.offElbowBend = 0.06;
        pose.coatSpread = 0.74 * snap;
        pose.umbrellaWorldAngle = dir > 0 ? 0 : Math.PI;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.76, 1.02, t);
        pose.hipX = lerp(0.56, 0, t);
        pose.torsoLean = lerp(0.26, 0.015, t);
        pose.frontHipA = lerp(0.86, 0.06, t);
        pose.frontKneeBend = lerp(0.88, 0.05, t);
        pose.rearHipA = lerp(-0.84, -0.07, t);
        pose.offShoulderA = lerp(-1.52, -0.14, t);
        pose.coatSpread = lerp(0.74, 0.1, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0, 1.38, t) : lerp(Math.PI, Math.PI - 1.38, t);
      }
      return pose;
    }

    // 6a. OPEN UMBRELLA GUARD + IMPACT RECOIL (开伞防御与受击反震)
    if (p.guardState !== 'closed' || p.isGliding) {
      pose.plantTipOnGround = false;
      const localAim = dir > 0 ? safeAim : Math.PI - safeAim;
      const clampedLocal = clamp(localAim, 0.04, Math.PI - 0.04);
      const upBias = Math.sin(clampedLocal);
      const recoil = Math.sin(clamp(p.guardRecoil, 0, 1) * Math.PI);

      pose.hipY = (p.isGrounded ? 0.92 + upBias * 0.06 : 1.02) - recoil * 0.09 - landDip * 0.1;
      pose.hipX = -recoil * 0.16;
      pose.torsoLean = (0.45 - upBias) * 0.14 - recoil * 0.18;
      pose.headTilt = -(upBias - 0.45) * 0.14 - recoil * 0.1;
      pose.coatSpread = recoil * 0.42 + (p.isGliding ? 0.34 : 0);

      if (!p.isGrounded) {
        pose.frontHipA = 0.18;
        pose.frontKneeBend = 0.26;
        pose.frontFootPitch = -0.14;
        pose.rearHipA = -0.18;
        pose.rearKneeBend = 0.2;
        pose.rearFootPitch = -0.18;
      } else if (spdRatio > 0.08) {
        const s = Math.sin(p.walkPhase) * 0.34 * spdRatio;
        const c = Math.cos(p.walkPhase);
        pose.frontHipA = s + 0.14;
        pose.frontKneeBend = 0.22 + Math.max(0, c) * 0.26;
        pose.frontFootPitch = c * 0.16 * spdRatio;
        pose.rearHipA = -s - 0.14;
        pose.rearKneeBend = 0.18 + Math.max(0, -c) * 0.26;
        pose.rearFootPitch = -c * 0.16 * spdRatio;
      } else {
        pose.frontHipA = 0.38 + recoil * 0.16;
        pose.frontKneeBend = 0.42 + recoil * 0.22;
        pose.rearHipA = -0.38 - recoil * 0.18;
        pose.rearKneeBend = 0.22 + recoil * 0.18;
      }

      pose.offShoulderA = -0.44 - recoil * 0.24;
      pose.offElbowBend = 0.68;
      pose.umbrellaWorldAngle = -safeAim + dir * recoil * 0.12;
      return pose;
    }

    // 4b. JUMP ASCENT, APEX & DESCENT (起跳-滞空-下落)
    if (!p.isGrounded) {
      pose.plantTipOnGround = false;
      const ascending = p.vy > 2.2;
      const apex = Math.abs(p.vy) <= 2.2;
      pose.hipY = 1.02;
      pose.torsoLean = clamp(p.vy * 0.014, -0.12, 0.14);
      if (ascending) {
        pose.frontHipA = 0.58;
        pose.frontKneeBend = 0.82;
        pose.frontFootPitch = -0.24;
        pose.rearHipA = -0.28;
        pose.rearKneeBend = 0.44;
        pose.rearFootPitch = -0.3;
        pose.coatSpread = 0.22;
      } else if (apex) {
        pose.frontHipA = 0.38;
        pose.frontKneeBend = 0.56;
        pose.frontFootPitch = -0.12;
        pose.rearHipA = -0.2;
        pose.rearKneeBend = 0.34;
        pose.rearFootPitch = -0.16;
        pose.coatSpread = 0.34;
      } else {
        // Descending: legs reach gently toward ground anticipating landing cushion; coat billows up!
        pose.frontHipA = 0.24;
        pose.frontKneeBend = 0.34;
        pose.frontFootPitch = 0.12;
        pose.rearHipA = -0.16;
        pose.rearKneeBend = 0.24;
        pose.rearFootPitch = -0.18;
        pose.coatSpread = 0.46;
      }
      pose.offShoulderA = -0.48;
      pose.offElbowBend = 0.38;
      pose.umbShoulderA = -0.16;
      pose.umbElbowBend = 0.16;
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * 0.46;
      return pose;
    }

    // 3. ARISTOCRATIC STRIDE (行进): Heel-to-toe boot roll, hip/shoulder counter-rotation, ZERO umbrella jiggle!
    if (spdRatio > 0.05) {
      pose.plantTipOnGround = false;
      const stride = Math.sin(p.walkPhase) * 0.48 * spdRatio;
      const cosP = Math.cos(p.walkPhase);
      pose.hipY = 1.02 + Math.abs(Math.sin(p.walkPhase)) * 0.032 * spdRatio - landDip * 0.1;
      pose.torsoLean = 0.055 * spdRatio + landDip * 0.08;
      pose.torsoTwist = -Math.sin(p.walkPhase) * 0.24 * spdRatio; // graceful hip/shoulder counter-rotation!
      pose.headTilt = -0.015 * spdRatio;

      pose.frontHipA = stride;
      pose.frontKneeBend = 0.07 + Math.max(0, cosP) * 0.52 * spdRatio;
      // Genuine heel-to-toe boot roll: lift toe at heel-strike, flex ankle at toe-off!
      pose.frontFootPitch = (cosP > 0 ? cosP * 0.24 : cosP * 0.28) * spdRatio;

      pose.rearHipA = -stride;
      pose.rearKneeBend = 0.07 + Math.max(0, -cosP) * 0.52 * spdRatio;
      pose.rearFootPitch = (-cosP > 0 ? -cosP * 0.24 : -cosP * 0.28) * spdRatio;

      pose.offShoulderA = -0.14 - Math.sin(p.walkPhase) * 0.22 * spdRatio;
      pose.offElbowBend = 0.32 + Math.max(0, -Math.sin(p.walkPhase)) * 0.16 * spdRatio;

      // ROCK-STEADY closed umbrella carried calmly at side (ZERO sinusoidal jiggling!)
      pose.umbShoulderA = lerp(0.22, -0.12, spdRatio);
      pose.umbElbowBend = lerp(0.14, 0.16, spdRatio);
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * lerp(0, 0.42, spdRatio);
    }

    return pose;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    // Advance afterimage ghost fade
    const dtEst = clamp(p.realElapsed - this.lastElapsed, 0, 0.05);
    this.lastElapsed = p.realElapsed;
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].age += dtEst;
      if (this.ghosts[i].age >= this.ghosts[i].maxAge) {
        this.ghosts.splice(i, 1);
      }
    }

    // SPACE Water-Shift Dodge dissolves completely into clear rainwater droplets!
    if (p.isDissolvedDodge) {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      return;
    }

    const pose = this.computePose(p);
    const isSkiff = p.action === 'skiff';
    const isActionGhostable =
      p.action === 'attack1' ||
      p.action === 'attack2' ||
      p.action === 'attack3' ||
      p.action === 'heavy_thrust' ||
      (isSkiff && Math.abs(p.vx) > 6.0);

    // Emit crisp AAA motion afterimages (收招残影) during active strikes & swift skiff glides!
    if (isActionGhostable && p.realElapsed - this.lastGhostTime >= 0.042) {
      this.lastGhostTime = p.realElapsed;
      this.ghosts.push({
        x: p.x,
        y: p.y,
        facing: p.facing,
        turnBlend: p.turnBlend,
        pose: { ...pose },
        umbrellaOpen: p.umbrellaOpenAmount,
        isSkiff,
        skiffLean: p.skiffLean,
        tailAngle: p.tailAngle,
        coatLift: p.coatLift,
        age: 0,
        maxAge: p.action === 'heavy_thrust' || p.action === 'attack3' ? 0.22 : 0.16,
      });
      if (this.ghosts.length > 5) this.ghosts.shift();
    }

    // Draw fading translucent motion afterimages BEHIND Glenn first!
    for (const g of this.ghosts) {
      const fade = 1 - g.age / g.maxAge;
      const gAlpha = fade * fade * (p.isPhantom ? 0.14 : 0.24);
      if (gAlpha < 0.02) continue;
      this.drawRigBody(ctx, {
        ...p,
        x: g.x,
        y: g.y,
        facing: g.facing,
        turnBlend: g.turnBlend,
        umbrellaOpenAmount: g.umbrellaOpen,
        skiffLean: g.skiffLean,
        tailAngle: g.tailAngle,
        coatLift: g.coatLift,
        action: g.isSkiff ? 'skiff' : p.action,
      }, g.pose, toScreen, ppu, true, gAlpha);
    }

    // Draw main multi-layered volumetric Glenn Winston!
    this.drawRigBody(ctx, p, pose, toScreen, ppu, false, p.isPhantom ? 0.5 : 1.0);
  }

  private drawRigBody(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    pose: JointPose,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number,
    isGhost: boolean,
    masterAlpha: number
  ): void {
    // Smooth volumetric 3/4 turn blend (-1..+1): NEVER collapses into a 0px flat paper sticker!
    const s = clamp(p.turnBlend, -1, 1);
    const dir: 1 | -1 = s >= 0 ? 1 : -1;
    const faceDepth = clamp(Math.abs(s), 0.16, 1.0); // keeps face & shoulders dimensional mid-turn!
    const isSkiff = p.action === 'skiff';
    const skiffLift = isSkiff ? 0.45 : 0;

    const [baseSx, baseSy] = toScreen(p.x, p.y + skiffLift);
    const [groundSx, groundSy] = toScreen(p.x, 0);

    // Dynamic 2.5D environmental rim lighting from nearest amber streetlamp / yellow Cathedral window!
    const rim = p.rimLight;
    const rimDirX = rim.dirX;
    const rimI = clamp(rim.intensity, 0.18, 1.0);
    const rimColWarm = rgba(rim.color, 0.56 * rimI);
    const rimColSoft = rgba(rim.color, 0.34 * rimI);
    const moonRim = 'rgba(195, 214, 238, 0.30)';

    // Core joint kinematics
    const hipSx = baseSx + s * pose.hipX * ppu;
    const hipSy = baseSy - pose.hipY * ppu;
    const torsoH = 0.66 * ppu;
    const leanCanvas = s * pose.torsoLean;
    const shSx = hipSx + Math.sin(leanCanvas) * torsoH;
    const shSy = hipSy - Math.cos(leanCanvas) * torsoH;

    // Pre-calculate foot positions so grounded dual contact shadows align under EVERY boot step!
    const computeLeg = (hipAng: number, kneeBend: number, footPitch: number, depthOffset: number) => {
      const thighLen = 0.5 * ppu;
      const shinLen = 0.51 * ppu;
      const hipOriginX = hipSx + depthOffset * ppu;
      const a1 = s * hipAng;
      const kx = hipOriginX + Math.sin(a1) * thighLen;
      const ky = hipSy + Math.cos(a1) * thighLen;
      const a2 = a1 - s * kneeBend;
      const ax = kx + Math.sin(a2) * shinLen;
      const ay = Math.min(baseSy, ky + Math.cos(a2) * shinLen);
      return { hipOriginX, kx, ky, ax, ay, footPitch };
    };

    const rearLeg = computeLeg(pose.rearHipA, pose.rearKneeBend, pose.rearFootPitch, -s * 0.045);
    const frontLeg = computeLeg(pose.frontHipA, pose.frontKneeBend, pose.frontFootPitch, s * 0.045);

    // =========================================================================
    // LAYER 0: SOFT GROUNDED MULTI-CONTACT SHADOWS (y = groundY)
    // =========================================================================
    if (!isGhost) {
      ctx.save();
      const shadowScale = clamp(1 - (p.y + skiffLift) * 0.13, 0.3, 1);
      const baseAlpha = p.isPhantom ? 0.22 : 0.44 * shadowScale;
      // Soft ambient ground shadow pool
      const poolGrad = ctx.createRadialGradient(
        groundSx, groundSy + 3, 2,
        groundSx, groundSy + 3, (isSkiff ? 1.05 : 0.58) * ppu * shadowScale
      );
      poolGrad.addColorStop(0, `rgba(4, 6, 11, ${baseAlpha.toFixed(3)})`);
      poolGrad.addColorStop(0.65, `rgba(4, 6, 11, ${(baseAlpha * 0.5).toFixed(3)})`);
      poolGrad.addColorStop(1, 'rgba(4, 6, 11, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.ellipse(
        groundSx,
        groundSy + 3,
        (isSkiff ? 1.05 : 0.58) * ppu * shadowScale,
        0.11 * ppu * shadowScale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Tight individual boot contact AO ellipses when near/on groundY
      if (!isSkiff && p.y < 0.4) {
        const bootAo = (1 - p.y / 0.4) * (p.isPhantom ? 0.22 : 0.48);
        ctx.fillStyle = `rgba(3, 5, 10, ${bootAo.toFixed(3)})`;
        for (const leg of [rearLeg, frontLeg]) {
          const footLift = Math.max(0, (groundSy - leg.ay) / ppu);
          const fScale = clamp(1 - footLift * 1.4, 0.35, 1);
          ctx.beginPath();
          ctx.ellipse(leg.ax + dir * 0.05 * ppu, groundSy + 2, 0.19 * ppu * fScale, 0.042 * ppu * fScale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // Dedicated crisp ferrule contact shadow when idle/stomp umbrella rests flush on groundY!
        if (pose.plantTipOnGround) {
          const ferruleX = baseSx + s * (p.action === 'timestop_cast' ? 0.4 : 0.35) * ppu;
          ctx.beginPath();
          ctx.ellipse(ferruleX, groundSy + 2, 0.075 * ppu, 0.025 * ppu, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = masterAlpha;

    // Hit 3 full-body 360° volumetric spin foreshortening (clamped safely so never 0px!)
    const safeSpin = Math.abs(pose.spinScaleX) < 0.2 ? (pose.spinScaleX >= 0 ? 0.2 : -0.2) : pose.spinScaleX;
    if (Math.abs(pose.spinScaleX - 1) > 0.005) {
      ctx.translate(baseSx, 0);
      ctx.scale(safeSpin, 1);
      ctx.translate(-baseSx, 0);
    }

    // Hurt stagger warm-crimson impact tint overlay parameter
    const hurtTint = !isGhost && p.action === 'hurt' ? clamp(p.hurtAmount, 0, 1) : 0;

    // Volumetric cloth & palette gradients oriented to live rimLight.dirX!
    const coatGrad = ctx.createLinearGradient(
      shSx - rimDirX * 0.28 * ppu,
      shSy - 0.1 * ppu,
      shSx + rimDirX * 0.28 * ppu,
      hipSy + 0.45 * ppu
    );
    coatGrad.addColorStop(0, '#0d111a');
    coatGrad.addColorStop(0.45, '#19202e');
    coatGrad.addColorStop(0.82, '#273143');
    coatGrad.addColorStop(1, '#333e52');

    const coatBackGrad = ctx.createLinearGradient(
      hipSx - dir * 0.3 * ppu,
      hipSy,
      hipSx + dir * 0.2 * ppu,
      hipSy + 0.8 * ppu
    );
    coatBackGrad.addColorStop(0, '#0b0e15');
    coatBackGrad.addColorStop(0.6, '#131823');
    coatBackGrad.addColorStop(1, '#1d2433');

    const crimsonGrad = ctx.createLinearGradient(hipSx, hipSy, hipSx - dir * 0.5 * ppu, hipSy + 0.8 * ppu);
    crimsonGrad.addColorStop(0, '#3a0b14');
    crimsonGrad.addColorStop(0.5, '#641524');
    crimsonGrad.addColorStop(1, '#841d30');

    const goldMuted = '#d5b674';
    const silverHairHi = '#e4ebf4';
    const silverHairMid = '#a8b4c4';
    const silverHairDark = '#626d7e';
    const skinLit = '#e7cbb6';
    const skinMid = '#d3b29c';
    const skinShadow = '#a98570';

    // =========================================================================
    // S SKILL BASE: INVERTED FULLY OPEN BLACK UMBRELLA AT BOTTOM (POGO-SKIFF)
    // =========================================================================
    let pogoShaftX = baseSx + s * 0.16 * ppu;
    let pogoHandleY = shSy + 0.2 * ppu;
    if (isSkiff) {
      const canopyHubY = baseSy + 0.06 * ppu;
      const canopyR = 0.98 * ppu;
      const canopyH = 0.37 * ppu;
      const skiffTilt = clamp(p.skiffLean * 0.14, -0.15, 0.15);

      ctx.save();
      ctx.translate(pogoShaftX, canopyHubY);
      ctx.rotate(skiffTilt);

      // Rich volumetric shaded inverted open dome
      const domeGrad = ctx.createLinearGradient(-canopyR * rimDirX, -0.1 * ppu, canopyR * rimDirX, canopyH);
      domeGrad.addColorStop(0, '#0a0d14');
      domeGrad.addColorStop(0.45, '#171d29');
      domeGrad.addColorStop(0.85, '#263042');
      domeGrad.addColorStop(1, '#131822');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;

      ctx.beginPath();
      ctx.moveTo(-canopyR, -0.06 * ppu);
      ctx.quadraticCurveTo(0, canopyH * 1.4, canopyR, -0.06 * ppu);
      ctx.quadraticCurveTo(canopyR * 0.5, 0.08 * ppu, canopyR * 0.22, -0.02 * ppu);
      ctx.quadraticCurveTo(0, 0.1 * ppu, -canopyR * 0.22, -0.02 * ppu);
      ctx.quadraticCurveTo(-canopyR * 0.5, 0.08 * ppu, -canopyR, -0.06 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Interior shaded mithril spokes
      ctx.strokeStyle = 'rgba(190, 206, 228, 0.28)';
      ctx.lineWidth = 1.15;
      for (const f of [-0.66, -0.28, 0.28, 0.66]) {
        ctx.beginPath();
        ctx.moveTo(0, canopyH * 0.85);
        ctx.quadraticCurveTo(canopyR * f * 0.6, canopyH * 0.34, canopyR * f, 0);
        ctx.stroke();
      }

      // Dynamic warm amber rim light gleaming along the lit curved rim of the open canopy
      if (!isGhost) {
        ctx.strokeStyle = rimColSoft;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, canopyH * 0.68);
        ctx.quadraticCurveTo(rimDirX * canopyR * 0.55, canopyH * 0.45, rimDirX * canopyR * 0.96, -0.05 * ppu);
        ctx.stroke();

        // Subtle translucent pale-silver water-parting mist wake below canopy (ZERO yellow lines!)
        const wakeDir = Math.abs(p.vx) > 0.8 ? (p.vx >= 0 ? 1 : -1) : dir;
        ctx.strokeStyle = 'rgba(222, 236, 250, 0.34)';
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.moveTo(wakeDir * canopyR * 1.06, 0.08 * ppu);
        ctx.quadraticCurveTo(wakeDir * 0.35 * ppu, canopyH + 7, -wakeDir * canopyR * 0.98, canopyH * 0.82);
        ctx.stroke();
      }
      ctx.restore();
    }

    // =========================================================================
    // LAYER 1: BACK FLOWING COAT-TAIL & CRIMSON SILK LINING (Multi-Node Cloth)
    // =========================================================================
    const tailWave = clamp(p.tailAngle, -1.1, 0.72);
    const flutter = Math.sin(p.realElapsed * 4.1) * 0.045;
    const coatLift = clamp(p.coatLift, -0.8, 0.9); // -down on jump ascent, +up on descent!
    const dragBase =
      (isSkiff ? 0.56 + Math.abs(p.skiffLean) * 0.34 : 0.28) +
      Math.abs(tailWave) * 0.88 +
      pose.coatSpread * 0.58 +
      flutter;
    const tailDir = isSkiff && Math.abs(p.vx) > 1.2 ? (p.vx >= 0 ? -1 : 1) : -dir;
    const liftY = -coatLift * 0.38 * ppu;

    // 1a. Inner crimson silk lining layer visible beneath back coat-tail
    ctx.fillStyle = crimsonGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(hipSx + tailDir * 0.06 * ppu, hipSy - 0.02 * ppu);
    ctx.bezierCurveTo(
      hipSx + tailDir * dragBase * 0.48 * ppu, hipSy + 0.36 * ppu + liftY * 0.45,
      hipSx + tailDir * dragBase * 0.86 * ppu, hipSy + 0.66 * ppu + liftY * 0.85,
      hipSx + tailDir * dragBase * 0.98 * ppu, hipSy + 0.79 * ppu + liftY
    );
    ctx.lineTo(hipSx + tailDir * dragBase * 0.28 * ppu, hipSy + 0.74 * ppu + liftY * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 1b. Back outer dark Victorian coat-tail panel (shaded deep for depth separation)
    const backDx = tailDir * dragBase * 1.06 * ppu;
    const backLy = (0.8 - Math.abs(tailWave) * 0.14) * ppu + liftY;
    ctx.fillStyle = coatBackGrad;
    ctx.beginPath();
    ctx.moveTo(hipSx + tailDir * 0.08 * ppu, hipSy - 0.05 * ppu);
    ctx.bezierCurveTo(
      hipSx + backDx * 0.45, hipSy + backLy * 0.42,
      hipSx + backDx * 0.86, hipSy + backLy * 0.8,
      hipSx + backDx, hipSy + backLy
    );
    ctx.lineTo(hipSx + backDx * 0.42 - tailDir * 0.03 * ppu, hipSy + backLy * 0.9);
    ctx.quadraticCurveTo(hipSx + backDx * 0.16, hipSy + backLy * 0.44, hipSx - tailDir * 0.06 * ppu, hipSy + 0.05 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.85;
    ctx.stroke();

    // =========================================================================
    // LAYER 2: BACK ARM (Recessed in depth shadow; skips during S two-hand grip)
    // =========================================================================
    const backShX = shSx - s * (0.06 + pose.torsoTwist * 0.1) * ppu;
    const backShY = shSy + 0.04 * ppu;
    if (!isSkiff) {
      const upLen = 0.34 * ppu;
      const foLen = 0.32 * ppu;
      const a1 = leanCanvas + s * pose.offShoulderA;
      const ex = backShX + Math.sin(a1) * upLen;
      const ey = backShY + Math.cos(a1) * upLen;
      const a2 = a1 + s * pose.offElbowBend;
      const hx = ex + Math.sin(a2) * foLen;
      const hy = ey + Math.cos(a2) * foLen;

      drawVolumetricSegment(ctx, backShX, backShY, ex, ey, 0.068 * ppu, 0.053 * ppu, '#090c13', '#121722', '#1b2232', rimDirX);
      drawVolumetricSegment(ctx, ex, ey, hx, hy, 0.053 * ppu, 0.043 * ppu, '#090c13', '#111621', '#1a202e', rimDirX);
      // Gloved rear hand
      ctx.fillStyle = '#121620';
      ctx.beginPath();
      ctx.arc(hx, hy, 0.048 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Helper for volumetric sculpted Victorian legs & articulated heel-to-toe riding boots!
    const drawSculptedBootLeg = (leg: ReturnType<typeof computeLeg>, isRear: boolean) => {
      const darkT = isRear ? '#090c12' : '#101520';
      const midT = isRear ? '#111622' : '#1c2434';
      const litT = isRear ? '#192030' : '#2a354a';
      const legRim = !isRear && !isGhost ? rimColSoft : undefined;

      drawVolumetricSegment(ctx, leg.hipOriginX, hipSy, leg.kx, leg.ky, 0.092 * ppu, 0.068 * ppu, darkT, midT, litT, rimDirX, legRim, 1.15);
      drawVolumetricSegment(ctx, leg.kx, leg.ky, leg.ax, leg.ay - 0.04 * ppu, 0.066 * ppu, 0.048 * ppu, darkT, isRear ? '#0e121b' : '#161c28', isRear ? '#161c28' : '#232c3d', rimDirX, legRim, 1.1);

      // Articulated Victorian leather riding boot with heel-to-toe roll!
      ctx.save();
      ctx.translate(leg.ax, leg.ay);
      ctx.rotate(dir * leg.footPitch);
      const bootGrad = ctx.createLinearGradient(-dir * 0.08 * ppu, -0.15 * ppu, dir * 0.22 * ppu, 0);
      bootGrad.addColorStop(0, isRear ? '#090c12' : '#0f131c');
      bootGrad.addColorStop(0.55, isRear ? '#11151f' : '#1b2230');
      bootGrad.addColorStop(1, isRear ? '#171c28' : '#2a3447');

      ctx.fillStyle = bootGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-dir * 0.058 * ppu, -0.16 * ppu);
      ctx.lineTo(dir * 0.056 * ppu, -0.16 * ppu);
      ctx.lineTo(dir * 0.082 * ppu, -0.065 * ppu);
      ctx.quadraticCurveTo(dir * 0.225 * ppu, -0.058 * ppu, dir * 0.238 * ppu, 0);
      ctx.lineTo(dir * 0.02 * ppu, 0);
      ctx.lineTo(0, -0.015 * ppu); // subtle raised riding boot heel arch!
      ctx.lineTo(-dir * 0.075 * ppu, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glossy specular highlight on leather toe-cap & tiny antique silver buckle
      if (!isRear && !isGhost) {
        ctx.strokeStyle = rgba(rim.color, 0.28 + rimI * 0.24);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(dir * 0.07 * ppu, -0.055 * ppu);
        ctx.quadraticCurveTo(dir * 0.14 * ppu, -0.045 * ppu, dir * 0.195 * ppu, -0.02 * ppu);
        ctx.stroke();
        // Silver ankle clasp
        ctx.fillStyle = '#c8d4e4';
        ctx.fillRect(dir * 0.01 * ppu - 1.5, -0.115 * ppu, 3.2, 2.4);
      }
      ctx.restore();
    };

    // =========================================================================
    // LAYER 3: BACK SCULPTED LEG & BOOT
    // =========================================================================
    drawSculptedBootLeg(rearLeg, true);

    // =========================================================================
    // LAYER 5 (Interleaved Depth): FRONT SCULPTED LEG & BOOT
    // =========================================================================
    drawSculptedBootLeg(frontLeg, false);

    // =========================================================================
    // LAYER 4 & 6: VOLUMETRIC TORSO, WAISTCOAT, CRAVAT, LAPEL AO & SHOULDER CAPELET
    // =========================================================================
    ctx.save();
    ctx.translate(hipSx, hipSy);
    ctx.rotate(leanCanvas);

    // Volumetric torso width gently widens slightly during mid-turn (s ≈ 0) so NEVER looks paper-thin!
    const chestSpread = 1.0 + (1 - faceDepth) * 0.15;
    const chestShift = s * (0.045 + pose.torsoTwist * 0.05) * ppu;

    // 4a. Tapered Victorian coat bodice with cylindrical 3D lighting gradient
    ctx.fillStyle = coatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.95;
    ctx.beginPath();
    ctx.moveTo(-0.14 * chestSpread * ppu, 0.05 * ppu);
    ctx.lineTo(0.14 * chestSpread * ppu, 0.05 * ppu);
    ctx.lineTo(0.215 * chestSpread * ppu, -0.64 * ppu);
    ctx.lineTo(-0.215 * chestSpread * ppu, -0.64 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4b. Sculpted burgundy-charcoal double-breasted waistcoat sliding smoothly across chest during turns!
    const vestGrad = ctx.createLinearGradient(chestShift - 0.08 * ppu, -0.6 * ppu, chestShift + 0.12 * ppu, 0);
    vestGrad.addColorStop(0, '#1c1419');
    vestGrad.addColorStop(0.55, '#35252d');
    vestGrad.addColorStop(1, '#22171d');
    ctx.fillStyle = vestGrad;
    ctx.beginPath();
    ctx.moveTo(chestShift - 0.055 * ppu, -0.61 * ppu);
    ctx.lineTo(chestShift + 0.095 * ppu, -0.6 * ppu);
    ctx.lineTo(chestShift + 0.085 * ppu, -0.02 * ppu);
    ctx.lineTo(chestShift - 0.045 * ppu, -0.02 * ppu);
    ctx.closePath();
    ctx.fill();

    // Crisp ivory winged shirt collar + layered silk Victorian cravat + ruby-gold tie pin!
    ctx.fillStyle = '#efe9de';
    ctx.beginPath();
    ctx.moveTo(chestShift - 0.04 * ppu, -0.65 * ppu);
    ctx.lineTo(chestShift + 0.09 * ppu, -0.64 * ppu);
    ctx.lineTo(chestShift + 0.03 * ppu, -0.47 * ppu);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#171c28';
    ctx.beginPath();
    ctx.moveTo(chestShift - 0.01 * ppu, -0.61 * ppu);
    ctx.lineTo(chestShift + 0.068 * ppu, -0.6 * ppu);
    ctx.lineTo(chestShift + 0.05 * ppu, -0.44 * ppu);
    ctx.lineTo(chestShift + 0.005 * ppu, -0.47 * ppu);
    ctx.closePath();
    ctx.fill();

    // Ruby-gold aristocratic cravat pin & brass waistcoat buttons
    ctx.fillStyle = '#d4364a';
    ctx.beginPath();
    ctx.arc(chestShift + 0.03 * ppu, -0.54 * ppu, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = goldMuted;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.arc(chestShift + 0.03 * ppu, (-0.13 - b * 0.115) * ppu, 1.9, 0, Math.PI * 2);
      ctx.fill();
      if (!isGhost) {
        ctx.fillStyle = '#fff3d4';
        ctx.beginPath();
        ctx.arc(chestShift + 0.03 * ppu - 0.5, (-0.13 - b * 0.115) * ppu - 0.5, 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = goldMuted;
      }
    }

    // Lapel Ambient Occlusion shadow pocket beneath capelet & lapels!
    const lapelAo = ctx.createLinearGradient(0, -0.4 * ppu, 0, -0.22 * ppu);
    lapelAo.addColorStop(0, 'rgba(4, 6, 12, 0.62)');
    lapelAo.addColorStop(1, 'rgba(4, 6, 12, 0)');
    ctx.fillStyle = lapelAo;
    ctx.fillRect(-0.18 * ppu, -0.4 * ppu, 0.36 * ppu, 0.18 * ppu);

    // Sculpted coat lapel edges
    ctx.strokeStyle = 'rgba(196, 212, 234, 0.26)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(chestShift - 0.05 * ppu, -0.61 * ppu);
    ctx.lineTo(chestShift - 0.005 * ppu, -0.34 * ppu);
    ctx.lineTo(chestShift - 0.03 * ppu, -0.05 * ppu);
    ctx.stroke();

    // LAYER 6: Upturned High Gothic Collar & Double-Tier Hunter Shoulder Capelet/Mantle
    const mantleGrad = ctx.createLinearGradient(-rimDirX * 0.25 * ppu, -0.68 * ppu, rimDirX * 0.25 * ppu, -0.32 * ppu);
    mantleGrad.addColorStop(0, '#0f141e');
    mantleGrad.addColorStop(0.55, '#1d2536');
    mantleGrad.addColorStop(1, '#2d384f');
    ctx.fillStyle = mantleGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-0.26 * chestSpread * ppu, -0.63 * ppu);
    ctx.quadraticCurveTo(0, -0.71 * ppu, 0.24 * chestSpread * ppu, -0.62 * ppu);
    ctx.lineTo(0.18 * chestSpread * ppu, -0.35 * ppu);
    ctx.quadraticCurveTo(-0.02 * ppu, -0.27 * ppu, -0.3 * chestSpread * ppu, -0.36 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dynamic environmental warm amber rim light gleaming across capelet shoulder ridge!
    if (!isGhost) {
      ctx.strokeStyle = rimColWarm;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      if (rimDirX >= 0) {
        ctx.moveTo(-0.02 * ppu, -0.66 * ppu);
        ctx.quadraticCurveTo(0.14 * ppu, -0.65 * ppu, 0.23 * chestSpread * ppu, -0.61 * ppu);
        ctx.lineTo(0.18 * chestSpread * ppu, -0.37 * ppu);
      } else {
        ctx.moveTo(0.02 * ppu, -0.66 * ppu);
        ctx.quadraticCurveTo(-0.15 * ppu, -0.65 * ppu, -0.25 * chestSpread * ppu, -0.62 * ppu);
        ctx.lineTo(-0.29 * chestSpread * ppu, -0.37 * ppu);
      }
      ctx.stroke();

      // Cool overcast sky top-edge rim highlight on opposite shoulder
      ctx.strokeStyle = moonRim;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-0.22 * ppu, -0.63 * ppu);
      ctx.quadraticCurveTo(0, -0.69 * ppu, 0.2 * ppu, -0.62 * ppu);
      ctx.stroke();
    }

    // =========================================================================
    // LAYER 7, 8 & 9: SCULPTED HEAD, SILVER HAIR, SUBTLE MONOCLE & SILK TOP HAT
    // =========================================================================
    ctx.save();
    ctx.translate(0, -0.79 * ppu);
    ctx.rotate(s * pose.headTilt);

    const hairSway = Math.sin(p.realElapsed * 3.6) * 0.015 + clamp(-p.vx * 0.008, -0.06, 0.06);

    // 7a. Back flowing silver-grey hair locks behind nape (swaying subtly with wind & movement!)
    const backHairGrad = ctx.createLinearGradient(-s * 0.18 * ppu, -0.1 * ppu, -s * 0.02 * ppu, 0.15 * ppu);
    backHairGrad.addColorStop(0, silverHairDark);
    backHairGrad.addColorStop(0.7, silverHairMid);
    backHairGrad.addColorStop(1, '#4b5464');
    ctx.fillStyle = backHairGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-s * 0.05 * ppu, -0.11 * ppu);
    ctx.quadraticCurveTo(
      (-s * 0.18 + hairSway) * ppu,
      -0.01 * ppu,
      (-s * 0.165 + hairSway * 1.4) * ppu,
      0.145 * ppu
    );
    ctx.lineTo(-s * 0.045 * ppu, 0.115 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 7b. Sculpted handsome aristocratic face with true 3D cheekbone shading & turn-blend profile!
    const faceGrad = ctx.createLinearGradient(-rimDirX * 0.12 * ppu, -0.11 * ppu, rimDirX * 0.14 * ppu, 0.11 * ppu);
    faceGrad.addColorStop(0, skinShadow);
    faceGrad.addColorStop(0.5, skinMid);
    faceGrad.addColorStop(0.85, skinLit);
    faceGrad.addColorStop(1, '#f3ddcb');
    ctx.fillStyle = faceGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    const noseTip = s * (0.12 + faceDepth * 0.04) * ppu;
    ctx.moveTo(-s * 0.08 * ppu, -0.125 * ppu);
    ctx.lineTo(s * 0.105 * ppu, -0.115 * ppu);
    ctx.lineTo(s * 0.13 * ppu, -0.03 * ppu);
    ctx.lineTo(noseTip, 0.016 * ppu); // chiseled straight aristocratic nose bridge!
    ctx.lineTo(s * 0.124 * ppu, 0.034 * ppu);
    ctx.lineTo(s * 0.114 * ppu, 0.112 * ppu); // sharp sculpted chin
    ctx.quadraticCurveTo(s * 0.015 * ppu, 0.142 * ppu, -s * 0.085 * ppu, 0.085 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cast Ambient Occlusion shadow from wide silk hat brim across upper forehead & brow!
    const brimAo = ctx.createLinearGradient(0, -0.125 * ppu, 0, -0.035 * ppu);
    brimAo.addColorStop(0, 'rgba(10, 12, 22, 0.66)');
    brimAo.addColorStop(0.6, 'rgba(14, 16, 28, 0.25)');
    brimAo.addColorStop(1, 'rgba(14, 16, 28, 0)');
    ctx.fillStyle = brimAo;
    ctx.fillRect(-0.11 * ppu, -0.125 * ppu, 0.24 * ppu, 0.095 * ppu);

    // 7c. Neatly styled silver-grey hair at temples, sharp veteran sideburn & swept locks!
    const hairGrad = ctx.createLinearGradient(-s * 0.14 * ppu, -0.12 * ppu, s * 0.08 * ppu, 0.08 * ppu);
    hairGrad.addColorStop(0, silverHairDark);
    hairGrad.addColorStop(0.45, silverHairMid);
    hairGrad.addColorStop(1, silverHairHi);
    ctx.fillStyle = hairGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.13 * ppu, -0.105 * ppu);
    ctx.quadraticCurveTo(-s * 0.02 * ppu, -0.155 * ppu, s * 0.1 * ppu, -0.105 * ppu);
    ctx.lineTo(s * 0.042 * ppu, -0.042 * ppu);
    ctx.lineTo(s * 0.016 * ppu, 0.062 * ppu); // sharp aristocratic sideburn
    ctx.lineTo(-s * 0.04 * ppu, 0.022 * ppu);
    ctx.quadraticCurveTo(-s * 0.095 * ppu, 0.095 * ppu, (-s * 0.145 + hairSway) * ppu, 0.088 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver-white directional sheen strands across hair locks
    ctx.strokeStyle = silverHairHi;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-s * 0.095 * ppu, -0.062 * ppu);
    ctx.quadraticCurveTo(-s * 0.02 * ppu, -0.092 * ppu, s * 0.042 * ppu, -0.062 * ppu);
    ctx.moveTo(-s * 0.11 * ppu, 0.015 * ppu);
    ctx.lineTo(-s * 0.042 * ppu, -0.01 * ppu);
    ctx.stroke();

    // Sharp veteran gaze, sculpted brow & cheekbone contour
    const eyeX = s * 0.082 * ppu;
    const eyeY = -0.024 * ppu;
    ctx.strokeStyle = '#2f3644';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(eyeX - s * 0.028 * ppu, eyeY - 0.024 * ppu);
    ctx.lineTo(eyeX + s * 0.03 * ppu, eyeY - 0.016 * ppu);
    ctx.stroke();
    // Piercing pale-steel hunter iris
    ctx.fillStyle = '#182131';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, Math.max(1.3, 0.013 * ppu), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8dff4';
    ctx.beginPath();
    ctx.arc(eyeX + s * 0.004 * ppu, eyeY - 0.004 * ppu, Math.max(0.65, 0.005 * ppu), 0, Math.PI * 2);
    ctx.fill();

    // Sleek, trim silver aristocratic mustache
    ctx.fillStyle = silverHairHi;
    ctx.strokeStyle = 'rgba(20, 24, 34, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(s * 0.056 * ppu, 0.05 * ppu);
    ctx.quadraticCurveTo(s * 0.112 * ppu, 0.038 * ppu, s * 0.145 * ppu, 0.06 * ppu);
    ctx.quadraticCurveTo(s * 0.102 * ppu, 0.072 * ppu, s * 0.056 * ppu, 0.065 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dynamic warm amber rim highlight catching Glenn's nose bridge & jawline!
    if (!isGhost && rimDirX * dir > -0.15) {
      ctx.strokeStyle = rimColWarm;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(s * 0.125 * ppu, -0.03 * ppu);
      ctx.lineTo(noseTip, 0.016 * ppu);
      ctx.lineTo(s * 0.116 * ppu, 0.106 * ppu);
      ctx.stroke();
    }

    // LAYER 8: SMALL, SUBTLE THIN GOLD-RIMMED MONOCLE & DELICATE GOLD CHAIN
    const monR = 0.023 * ppu;
    ctx.fillStyle = 'rgba(255, 246, 214, 0.15)';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, monR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldMuted;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(213, 182, 116, 0.68)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(eyeX, eyeY + monR);
    ctx.quadraticCurveTo(eyeX + s * 0.018 * ppu, 0.105 * ppu, s * 0.024 * ppu, 0.19 * ppu);
    ctx.stroke();

    // Subtle periodic idle monocle glint + dramatic Boss Weakness Break / skill flare!
    const idleGlint = Math.max(0, Math.sin(p.realElapsed * 0.9) - 0.93) * 14.0;
    const totalGlint = Math.max(p.monocleFlash, idleGlint * 0.35);
    ctx.fillStyle = 'rgba(255, 252, 236, 0.86)';
    ctx.beginPath();
    ctx.arc(eyeX + s * monR * 0.35, eyeY - monR * 0.35, Math.max(0.9, 0.0075 * ppu), 0, Math.PI * 2);
    ctx.fill();

    if (!isGhost && totalGlint > 0.06) {
      const glintLen = totalGlint * 0.32 * ppu;
      ctx.strokeStyle = `rgba(255, 244, 198, ${Math.min(0.95, totalGlint * 1.45)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(eyeX - glintLen, eyeY);
      ctx.lineTo(eyeX + glintLen, eyeY);
      ctx.moveTo(eyeX, eyeY - glintLen);
      ctx.lineTo(eyeX, eyeY + glintLen);
      ctx.stroke();
    }

    // LAYER 9: TALL GLOSSY SILK VICTORIAN TOP HAT (Cylindrical Sheen, Ribbon, Brim Rim Light)
    ctx.save();
    ctx.translate(0, -0.1 * ppu);
    ctx.rotate(-s * 0.045 + s * pose.hatTiltExtra);

    const hatGrad = ctx.createLinearGradient(-0.16 * ppu, -0.39 * ppu, 0.17 * ppu, 0);
    hatGrad.addColorStop(0, '#090c13');
    hatGrad.addColorStop(0.28, '#19202e');
    hatGrad.addColorStop(0.46, '#364156'); // crisp cylindrical silk specular band!
    hatGrad.addColorStop(0.65, '#141925');
    hatGrad.addColorStop(1, '#080b11');
    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.85;

    // Sweeping curved aristocratic hat brim
    ctx.beginPath();
    ctx.moveTo(-0.26 * ppu, 0.008 * ppu);
    ctx.quadraticCurveTo(0, -0.05 * ppu, 0.26 * ppu, 0.008 * ppu);
    ctx.quadraticCurveTo(0, 0.036 * ppu, -0.26 * ppu, 0.008 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Concave tailored silk stove-pipe crown
    ctx.beginPath();
    ctx.moveTo(-0.132 * ppu, -0.008 * ppu);
    ctx.quadraticCurveTo(-0.12 * ppu, -0.19 * ppu, -0.158 * ppu, -0.395 * ppu);
    ctx.lineTo(0.158 * ppu, -0.395 * ppu);
    ctx.quadraticCurveTo(0.12 * ppu, -0.19 * ppu, 0.132 * ppu, -0.008 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Satin deep-crimson hatband & gleaming silver clasp
    ctx.fillStyle = '#471522';
    ctx.fillRect(-0.13 * ppu, -0.084 * ppu, 0.26 * ppu, 0.058 * ppu);
    ctx.strokeStyle = 'rgba(220, 232, 246, 0.6)';
    ctx.lineWidth = 1.15;
    ctx.strokeRect(s * 0.055 * ppu - 2.6, -0.076 * ppu, 5.2, 5.2);

    // Dynamic environmental warm amber rim light catching silk hat edge & curved brim!
    if (!isGhost) {
      ctx.strokeStyle = rimColWarm;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(rimDirX * 0.155 * ppu, -0.39 * ppu);
      ctx.quadraticCurveTo(rimDirX * 0.118 * ppu, -0.19 * ppu, rimDirX * 0.13 * ppu, -0.01 * ppu);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rimDirX * 0.04 * ppu, -0.025 * ppu);
      ctx.quadraticCurveTo(rimDirX * 0.16 * ppu, -0.015 * ppu, rimDirX * 0.255 * ppu, 0.006 * ppu);
      ctx.stroke();
    }

    ctx.restore(); // end top hat
    ctx.restore(); // end head
    ctx.restore(); // end torso

    // =========================================================================
    // LAYER 10: FRONT FLOWING COAT-TAIL FLAP (Overlaps legs for unmistakable 2.5D depth!)
    // =========================================================================
    const frontDx = tailDir * dragBase * 0.72 * ppu;
    const frontLy = (0.76 - Math.abs(tailWave) * 0.1) * ppu + liftY * 0.85;
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.moveTo(hipSx + tailDir * 0.09 * ppu, hipSy - 0.04 * ppu);
    ctx.bezierCurveTo(
      hipSx + frontDx * 0.45, hipSy + frontLy * 0.44,
      hipSx + frontDx * 0.88, hipSy + frontLy * 0.82,
      hipSx + frontDx, hipSy + frontLy
    );
    ctx.lineTo(hipSx + frontDx * 0.32 - tailDir * 0.05 * ppu, hipSy + frontLy * 0.86);
    ctx.quadraticCurveTo(hipSx + frontDx * 0.1, hipSy + frontLy * 0.38, hipSx - tailDir * 0.07 * ppu, hipSy + 0.04 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // Dynamic rim edge along front coat-tail trailing edge!
    if (!isGhost) {
      ctx.strokeStyle = rimColSoft;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(hipSx + tailDir * 0.09 * ppu, hipSy - 0.02 * ppu);
      ctx.bezierCurveTo(
        hipSx + frontDx * 0.45, hipSy + frontLy * 0.44,
        hipSx + frontDx * 0.88, hipSy + frontLy * 0.82,
        hipSx + frontDx, hipSy + frontLy
      );
      ctx.stroke();
    }

    // =========================================================================
    // LAYER 11 & 12: FRONT ARM(S) & BLACK MITHRIL UMBRELLA (OR VERTICAL POGO SHAFT)
    // =========================================================================
    const frontShX = shSx + s * (0.045 + pose.torsoTwist * 0.1) * ppu;
    const frontShY = shSy + 0.05 * ppu;

    if (isSkiff) {
      const canopyHubY = baseSy + 0.06 * ppu;
      pogoHandleY = shSy + 0.22 * ppu;
      pogoShaftX = shSx + s * 0.34 * ppu;

      // Upright mithril umbrella shaft rising from inverted open canopy up to hands
      ctx.strokeStyle = '#171d28';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(pogoShaftX, canopyHubY + 0.18 * ppu);
      ctx.lineTo(pogoShaftX, pogoHandleY);
      ctx.stroke();

      ctx.strokeStyle = rgba(rim.color, 0.36 * rimI);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(pogoShaftX + rimDirX * 1.2, canopyHubY);
      ctx.lineTo(pogoShaftX + rimDirX * 1.2, pogoHandleY + 4);
      ctx.stroke();

      // Curved mahogany J-handle + brass collar
      ctx.strokeStyle = '#331f17';
      ctx.lineWidth = 4.3;
      ctx.beginPath();
      ctx.arc(pogoShaftX - dir * 0.08 * ppu, pogoHandleY, 0.08 * ppu, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = goldMuted;
      ctx.fillRect(pogoShaftX - 3, pogoHandleY + 0.06 * ppu, 6, 5);

      // BOTH gloved hands gripping the vertical shaft & handle (Pogo-Stick Posture!)
      const hand1X = pogoShaftX;
      const hand1Y = pogoHandleY + 0.01 * ppu;
      const hand2X = pogoShaftX;
      const hand2Y = pogoHandleY + 0.15 * ppu;
      const el1X = (frontShX + hand1X) * 0.5 - dir * 0.08 * ppu;
      const el1Y = (frontShY + hand1Y) * 0.5 + 0.12 * ppu;
      const el2X = (backShX + hand2X) * 0.5 - dir * 0.14 * ppu;
      const el2Y = (backShY + hand2Y) * 0.5 + 0.15 * ppu;

      drawVolumetricSegment(ctx, backShX, backShY, el2X, el2Y, 0.068 * ppu, 0.053 * ppu, '#090c13', '#131824', '#1d2434', rimDirX);
      drawVolumetricSegment(ctx, el2X, el2Y, hand2X, hand2Y, 0.053 * ppu, 0.044 * ppu, '#090c13', '#131824', '#1d2434', rimDirX);
      drawVolumetricSegment(ctx, frontShX, frontShY, el1X, el1Y, 0.072 * ppu, 0.056 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, !isGhost ? rimColSoft : undefined);
      drawVolumetricSegment(ctx, el1X, el1Y, hand1X, hand1Y, 0.056 * ppu, 0.045 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, !isGhost ? rimColSoft : undefined);

      for (const [hx, hy] of [[hand2X, hand2Y], [hand1X, hand1Y]]) {
        ctx.fillStyle = '#141924';
        ctx.beginPath();
        ctx.arc(hx, hy, 0.055 * ppu, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      if (!isGhost) {
        this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      }
      ctx.restore();
      return;
    }

    // Standard / Combat / Guard / Idle / Stomp Arm & Umbrella
    const upLen = 0.35 * ppu;
    const foLen = 0.32 * ppu;
    let handSx: number;
    let handSy: number;
    const uAng = Number.isFinite(pose.umbrellaWorldAngle) ? pose.umbrellaWorldAngle : Math.PI * 0.5;
    const isAtk = p.action.startsWith('attack') || p.action === 'heavy_thrust';
    const bladeLen = (p.action === 'heavy_thrust' ? 0.54 : isAtk ? 0.4 : 0.17) * ppu;
    let shaftLen = 1.16 * ppu;

    const armRim = !isGhost ? rimColSoft : undefined;
    if (p.guardState !== 'closed' || p.isGliding || isAtk) {
      const recoilPull = p.guardState !== 'closed' ? Math.sin(clamp(p.guardRecoil, 0, 1) * Math.PI) * 0.14 : 0;
      const ext = (p.action === 'heavy_thrust' ? 0.64 : 0.51 - recoilPull) * ppu;
      const elbowX = frontShX + Math.cos(uAng) * ext * 0.52;
      const elbowY = frontShY + Math.sin(uAng) * ext * 0.52 + 0.05 * ppu;
      handSx = frontShX + Math.cos(uAng) * ext;
      handSy = frontShY + Math.sin(uAng) * ext;

      drawVolumetricSegment(ctx, frontShX, frontShY, elbowX, elbowY, 0.074 * ppu, 0.058 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
      drawVolumetricSegment(ctx, elbowX, elbowY, handSx, handSy, 0.058 * ppu, 0.045 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
    } else if (p.action === 'timestop_cast') {
      handSx = baseSx + s * 0.4 * ppu;
      const plantedHandY = baseSy - (shaftLen + bladeLen);
      handSy = plantedHandY - pose.umbrellaLiftOffset * ppu;
      const elX = (frontShX + handSx) * 0.5 - s * 0.08 * ppu;
      const elY = (frontShY + handSy) * 0.5 + 0.1 * ppu;

      drawVolumetricSegment(ctx, frontShX, frontShY, elX, elY, 0.074 * ppu, 0.058 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
      drawVolumetricSegment(ctx, elX, elY, handSx, handSy, 0.058 * ppu, 0.045 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
    } else if (pose.plantTipOnGround) {
      // Idle cane posture: silver ferrule rests mathematically FLUSH on exact groundY!
      handSx = baseSx + s * 0.35 * ppu;
      handSy = baseSy - (shaftLen + bladeLen);
      const elX = (frontShX + handSx) * 0.5 - s * 0.05 * ppu;
      const elY = (frontShY + handSy) * 0.5 + 0.06 * ppu;

      drawVolumetricSegment(ctx, frontShX, frontShY, elX, elY, 0.074 * ppu, 0.058 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
      drawVolumetricSegment(ctx, elX, elY, handSx, handSy, 0.058 * ppu, 0.045 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
    } else {
      const a1 = leanCanvas + s * pose.umbShoulderA;
      const ex = frontShX + Math.sin(a1) * upLen;
      const ey = frontShY + Math.cos(a1) * upLen;
      const a2 = a1 + s * pose.umbElbowBend;
      handSx = ex + Math.sin(a2) * foLen;
      handSy = ey + Math.cos(a2) * foLen;
      // Ensure walking/jumping closed umbrella tip NEVER dips below groundY!
      const projectedTipY = handSy + Math.sin(uAng) * (shaftLen + bladeLen);
      if (projectedTipY > baseSy - 3) {
        const avail = Math.max(0.55 * ppu, (baseSy - 3 - handSy) / Math.max(0.25, Math.sin(uAng)));
        shaftLen = Math.min(shaftLen, avail - bladeLen);
      }

      drawVolumetricSegment(ctx, frontShX, frontShY, ex, ey, 0.074 * ppu, 0.058 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
      drawVolumetricSegment(ctx, ex, ey, handSx, handSy, 0.058 * ppu, 0.045 * ppu, '#0e131d', '#1c2434', '#2c374c', rimDirX, armRim);
    }

    // Crisp white cuff peek & leather glove
    ctx.fillStyle = '#e7e1d5';
    ctx.beginPath();
    ctx.arc(handSx - Math.cos(uAng) * 0.032 * ppu, handSy - Math.sin(uAng) * 0.032 * ppu, 0.038 * ppu, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#141924';
    ctx.beginPath();
    ctx.arc(handSx, handSy, 0.052 * ppu, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Articulated Black Mithril Umbrella + Concealed Silver Rapier Edge
    const open = clamp(p.umbrellaOpenAmount, 0, 1);

    ctx.save();
    ctx.translate(handSx, handSy);
    ctx.rotate(uAng);

    // Carved mahogany crook handle + gleaming gold collar
    ctx.strokeStyle = '#331f17';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-0.075 * ppu, 0.045 * ppu, 0.062 * ppu, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = goldMuted;
    ctx.fillRect(0.035 * ppu, -3.1, 5.2, 6.2);

    // Dark mithril shaft with subtle metallic specular ridge
    ctx.strokeStyle = '#171d28';
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shaftLen, 0);
    ctx.stroke();

    // Gleaming specular silver ferrule / concealed rapier point!
    const tipGrad = ctx.createLinearGradient(shaftLen, -3.5, shaftLen + bladeLen, 3.5);
    tipGrad.addColorStop(0, '#c8d6e6');
    tipGrad.addColorStop(0.5, '#f6fbff');
    tipGrad.addColorStop(1, '#98a8bc');
    ctx.fillStyle = tipGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(shaftLen, -3.2);
    ctx.lineTo(shaftLen + bladeLen, 0);
    ctx.lineTo(shaftLen, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Smoothly Unfurling 8-Rib Black Gothic Mithril Canopy (ZERO fake white arc above umbrella!)
    const canopyR = (0.08 + open * 0.85) * ppu;
    const canopyDepth = (0.69 - open * 0.33) * ppu;
    const tipX = shaftLen;
    const rimX = shaftLen - canopyDepth;

    const cGrad = ctx.createLinearGradient(tipX, -canopyR, rimX, canopyR);
    cGrad.addColorStop(0, '#2a3345');
    cGrad.addColorStop(0.45, '#151b27');
    cGrad.addColorStop(1, '#090c14');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.05;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
    ctx.quadraticCurveTo(rimX + canopyDepth * 0.22, -canopyR * 0.48, rimX + canopyDepth * 0.08, -canopyR * 0.24);
    ctx.quadraticCurveTo(rimX + canopyDepth * 0.24, 0, rimX + canopyDepth * 0.08, canopyR * 0.24);
    ctx.quadraticCurveTo(rimX + canopyDepth * 0.22, canopyR * 0.48, rimX, canopyR);
    ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, canopyR * 0.92, tipX, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (open > 0.15) {
      ctx.strokeStyle = 'rgba(186, 166, 132, 0.36)';
      ctx.lineWidth = 1.15;
      for (const f of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(tipX - canopyDepth * 0.35, canopyR * f * 0.72, rimX + canopyDepth * 0.08, canopyR * f);
        ctx.stroke();
      }
      // Subtle dynamic environmental rim sheen ON the black canopy rim (NOT a floating arc!)
      if (!isGhost) {
        ctx.strokeStyle = rimColSoft;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
        ctx.stroke();
      }
    }

    ctx.restore(); // end umbrella

    // Subtle hurt stagger flash pulse around torso when damaged
    if (hurtTint > 0.08) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const hg = ctx.createRadialGradient(shSx, shSy + 0.2 * ppu, 2, shSx, shSy + 0.2 * ppu, 0.75 * ppu);
      hg.addColorStop(0, `rgba(220, 62, 78, ${(hurtTint * 0.42).toFixed(3)})`);
      hg.addColorStop(1, 'rgba(220, 62, 78, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(shSx, shSy + 0.2 * ppu, 0.75 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Export physical canopy collision shield for natural raindrop deflection
    if (!isGhost) {
      if (open > 0.55) {
        const canopyOffsetM = 0.9;
        const handWorldX = p.x + (handSx - baseSx) / ppu;
        const handWorldY = p.y + (baseSy - handSy) / ppu;
        const cx = handWorldX + Math.cos(uAng) * canopyOffsetM;
        const cy = handWorldY - Math.sin(uAng) * canopyOffsetM;
        this.lastShield = {
          active: Number.isFinite(cx) && Number.isFinite(cy),
          centerX: cx,
          centerY: Math.max(0.4, cy),
          radius: 0.94 * open,
          aimAngle: p.umbrellaAimAngle,
        };
      } else {
        this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      }
    }

    ctx.restore();
  }
}
