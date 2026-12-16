import {
  CharacterActionState,
  UmbrellaGuardState,
  UmbrellaShieldGeometry,
} from '../types/game';

export interface GlennRenderParams {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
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
  skiffPhase: 'forward' | 'turn' | 'return' | 'none';
  walkPhase: number;
  tailAngle: number;
  monocleFlash: number;
  realElapsed: number;
}

interface JointPose {
  hipY: number;
  hipX: number;
  torsoLean: number;
  headTilt: number;
  spinScaleX: number; // horizontal 2.5D spin foreshortening for Hit 3 spinning finisher!
  frontHipA: number;
  frontKneeBend: number;
  rearHipA: number;
  rearKneeBend: number;
  offShoulderA: number;
  offElbowBend: number;
  umbShoulderA: number;
  umbElbowBend: number;
  umbrellaWorldAngle: number;
  umbrellaLiftOffset: number;
  plantTipOnGround: boolean; // idle & E stomp strictly clamp silver ferrule flush on groundY!
}

const INK = '#0a0c12';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Draws an anatomically tapered, hand-shaded limb segment (NO uniform stick lines!).
 */
function drawTaperedSegment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  fill: string | CanvasGradient,
  highlight?: string
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x0 + nx * w0, y0 + ny * w0);
  ctx.lineTo(x1 + nx * w1, y1 + ny * w1);
  ctx.lineTo(x1 - nx * w1, y1 - ny * w1);
  ctx.lineTo(x0 - nx * w0, y0 - ny * w0);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (highlight) {
    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x0 + nx * w0 * 0.6, y0 + ny * w0 * 0.6);
    ctx.lineTo(x1 + nx * w1 * 0.6, y1 + ny * w1 * 0.6);
    ctx.stroke();
  }
}

/**
 * High-Detail Hand-Shaded 2D Articulated Rig for Glenn Winston (格伦·温斯顿):
 * - Handsome, sharp-featured veteran demon hunter with neatly styled silver-grey hair
 *   at temples, sideburns & back, small subtle gold-rimmed monocle, glossy Victorian top hat,
 *   broad high-collared coat mantle, sculpted double-breasted waistcoat, crimson-lined split coattails,
 *   and anatomically tapered Victorian riding boots
 * - Idle Stance: upright cane posture with silver umbrella tip resting EXACTLY on groundY (same line as boot soles!)
 * - Walk Cycle: dignified aristocratic stride with closed umbrella held rock-steady at side (ZERO jiggling!)
 * - 3-Hit Continuous Diagonal Light Attack: Hit 1 diagonal upward lunge -> Hit 2 reverse diagonal downward cross -> Hit 3 spinning diagonal-horizontal finisher!
 * - Guard: smooth 0.22s canopy unfurl, 360° ground-clamped aim, ZERO fake white arc above umbrella!
 * - S Skill: Inverted OPEN umbrella at bottom ridden vertically in Pogo-Stick posture (弹跳杆姿态), ZERO yellow lines!
 * - Q Skill: 50% opacity (alpha: 0.5) preserving 100% original full colors!
 * - E Skill: Clear 0.50s deliberate umbrella-tip ground stomp onto groundY!
 */
export class GlennRig {
  private lastShield: UmbrellaShieldGeometry = {
    active: false,
    centerX: 0,
    centerY: 0,
    radius: 0,
    aimAngle: Math.PI * 0.5,
  };

  public getRainShield(): UmbrellaShieldGeometry {
    return this.lastShield;
  }

  private computePose(p: GlennRenderParams): JointPose {
    const dir = p.facing;
    const prog = p.actionDuration > 0 ? clamp(p.actionTimer / p.actionDuration, 0, 1) : 0;
    const spdRatio = clamp(Math.abs(p.vx) / 6.6, 0, 1);
    const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);

    // Upright aristocratic Idle Stance: closed umbrella held strictly vertically like a cane resting flush on groundY!
    const breathe = Math.sin(p.realElapsed * 1.85);
    const pose: JointPose = {
      hipY: 0.98 + breathe * 0.01,
      hipX: 0,
      torsoLean: 0.01 + breathe * 0.006,
      headTilt: -breathe * 0.008,
      spinScaleX: 1,
      frontHipA: 0.05,
      frontKneeBend: 0.04,
      rearHipA: -0.06,
      rearKneeBend: 0.04,
      offShoulderA: -0.14 - breathe * 0.012,
      offElbowBend: 0.34,
      umbShoulderA: 0.24,
      umbElbowBend: 0.14,
      umbrellaWorldAngle: Math.PI * 0.5, // strictly vertical cane!
      umbrellaLiftOffset: 0,
      plantTipOnGround: true,
    };

    if (p.action === 'skiff') {
      // S SKILL: Pogo-Stick Posture (弹跳杆姿态) riding inverted OPEN umbrella vertically!
      pose.hipY = 0.88;
      pose.torsoLean = 0.22; // sleek forward aerodynamic lean!
      pose.headTilt = -0.12;
      pose.frontHipA = 0.44;
      pose.frontKneeBend = 0.68; // knees gracefully bent riding the upright shaft!
      pose.rearHipA = 0.12;
      pose.rearKneeBend = 0.56;
      pose.offShoulderA = 0.42;
      pose.offElbowBend = 0.42;
      pose.umbShoulderA = 0.48;
      pose.umbElbowBend = 0.36;
      pose.umbrellaWorldAngle = Math.PI * 0.5;
      pose.plantTipOnGround = false;
      return pose;
    }

    if (p.action === 'timestop_cast') {
      // E SKILL: Deliberate, clearly readable 0.50s lift-and-stomp onto exact groundY!
      // 0.00 -> 0.37 (0.00s..0.28s): Noble high lift anticipation
      // 0.37 -> 0.66 (0.28s..0.50s): Authoritative crisp downward vertical plant onto cobblestones!
      // 0.66 -> 1.00 (0.50s..0.76s): Firm grounded hold as monochrome wave sweeps outward
      pose.plantTipOnGround = false;
      if (prog < 0.37) {
        const t = prog / 0.37;
        const ease = 1 - Math.pow(1 - t, 2.2);
        pose.hipY = lerp(0.98, 1.01, ease);
        pose.torsoLean = lerp(0.01, -0.08, ease);
        pose.headTilt = lerp(0, -0.05, ease);
        pose.frontHipA = lerp(0.05, 0.18, ease);
        pose.frontKneeBend = lerp(0.04, 0.14, ease);
        pose.rearHipA = lerp(-0.06, -0.16, ease);
        pose.offShoulderA = lerp(-0.14, -0.5, ease);
        pose.offElbowBend = lerp(0.34, 1.0, ease);
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = lerp(0, 0.56, ease);
      } else if (prog < 0.66) {
        const t = (prog - 0.37) / 0.29;
        const slam = t * t * (3 - 2 * t);
        pose.hipY = lerp(1.01, 0.89, slam);
        pose.torsoLean = lerp(-0.08, 0.09, slam);
        pose.headTilt = lerp(-0.05, 0.07, slam);
        pose.frontHipA = lerp(0.18, 0.32, slam);
        pose.frontKneeBend = lerp(0.14, 0.34, slam);
        pose.rearHipA = lerp(-0.16, -0.24, slam);
        pose.offShoulderA = -0.5;
        pose.offElbowBend = 1.0;
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = lerp(0.56, 0, slam);
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.89, 0.97, t);
        pose.torsoLean = lerp(0.09, 0.02, t);
        pose.headTilt = lerp(0.07, 0.01, t);
        pose.frontHipA = lerp(0.32, 0.12, t);
        pose.frontKneeBend = lerp(0.34, 0.1, t);
        pose.rearHipA = lerp(-0.24, -0.1, t);
        pose.offShoulderA = -0.48;
        pose.offElbowBend = 0.96;
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = 0;
        pose.plantTipOnGround = true;
      }
      return pose;
    }

    if (p.action === 'attack1') {
      // LIGHT ATTACK 1 (轻击一段): Deep stepping lunge + wide DIAGONAL UPWARD sweep (low-back -> high-front)!
      pose.plantTipOnGround = false;
      if (prog < 0.2) {
        const t = prog / 0.2;
        pose.hipY = lerp(0.98, 0.78, t);
        pose.hipX = lerp(0, -0.14, t);
        pose.torsoLean = lerp(0.01, 0.2, t);
        pose.frontHipA = lerp(0.05, 0.52, t);
        pose.frontKneeBend = lerp(0.04, 0.68, t);
        pose.rearHipA = lerp(-0.06, -0.44, t);
        pose.offShoulderA = lerp(-0.14, -0.78, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(1.3, 1.05, t) : lerp(Math.PI - 1.3, Math.PI - 1.05, t);
      } else if (prog < 0.68) {
        const t = (prog - 0.2) / 0.48;
        const snap = 1 - Math.pow(1 - t, 3);
        pose.hipY = lerp(0.78, 0.96, snap);
        pose.hipX = lerp(-0.14, 0.36, snap);
        pose.torsoLean = lerp(0.2, -0.12, snap);
        pose.frontHipA = lerp(0.52, 0.66, snap);
        pose.frontKneeBend = lerp(0.68, 0.62, snap);
        pose.rearHipA = lerp(-0.44, -0.68, snap);
        pose.rearKneeBend = 0.08;
        pose.offShoulderA = lerp(-0.78, -1.15, snap);
        // Sweeps dramatically diagonally UPWARD (+1.05 rad low -> -0.92 rad high-forward!)
        const sweep = lerp(1.05, -0.92, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.96, 0.98, t);
        pose.hipX = lerp(0.36, 0, t);
        pose.torsoLean = lerp(-0.12, 0.01, t);
        pose.frontHipA = lerp(0.66, 0.05, t);
        pose.frontKneeBend = lerp(0.62, 0.04, t);
        pose.rearHipA = lerp(-0.68, -0.06, t);
        pose.offShoulderA = lerp(-1.15, -0.14, t);
        const sweep = lerp(-0.92, 1.35, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    if (p.action === 'attack2') {
      // LIGHT ATTACK 2 (轻击二段): Torso pivot into REVERSE DIAGONAL DOWNWARD cross-sweep (high-front -> low-down)!
      pose.plantTipOnGround = false;
      if (prog < 0.18) {
        const t = prog / 0.18;
        pose.hipY = lerp(0.98, 0.9, t);
        pose.hipX = lerp(0, -0.1, t);
        pose.torsoLean = lerp(0.01, -0.16, t);
        pose.frontHipA = lerp(0.05, 0.34, t);
        pose.frontKneeBend = lerp(0.04, 0.42, t);
        pose.rearHipA = lerp(-0.06, -0.36, t);
        pose.offShoulderA = lerp(-0.14, 0.56, t);
        pose.umbrellaWorldAngle = dir > 0 ? -1.35 : Math.PI + 1.35;
      } else if (prog < 0.68) {
        const t = (prog - 0.18) / 0.5;
        const snap = 1 - Math.pow(1 - t, 3.1);
        pose.hipY = lerp(0.9, 0.78, snap);
        pose.hipX = lerp(-0.1, 0.34, snap);
        pose.torsoLean = lerp(-0.16, 0.28, snap);
        pose.frontHipA = lerp(0.34, 0.7, snap);
        pose.frontKneeBend = lerp(0.42, 0.78, snap);
        pose.rearHipA = lerp(-0.36, -0.62, snap);
        pose.rearKneeBend = 0.08;
        pose.offShoulderA = lerp(0.56, -1.08, snap);
        // Sweeps sharply diagonally DOWNWARD (-1.35 rad high -> +0.86 rad low-forward!)
        const sweep = lerp(-1.35, 0.86, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.78, 0.98, t);
        pose.hipX = lerp(0.34, 0, t);
        pose.torsoLean = lerp(0.28, 0.01, t);
        pose.frontHipA = lerp(0.7, 0.05, t);
        pose.frontKneeBend = lerp(0.78, 0.04, t);
        pose.rearHipA = lerp(-0.62, -0.06, t);
        pose.offShoulderA = lerp(-1.08, -0.14, t);
        const sweep = lerp(0.86, 1.35, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    if (p.action === 'attack3') {
      // LIGHT ATTACK 3 (轻击三段): Full-body SPINNING TURN unleashing a wide DIAGONAL-HORIZONTAL finisher sweep!
      pose.plantTipOnGround = false;
      if (prog < 0.24) {
        // Coil & begin 360° pivot spin
        const t = prog / 0.24;
        pose.hipY = lerp(0.98, 0.82, t);
        pose.hipX = lerp(0, -0.16, t);
        pose.torsoLean = lerp(0.01, -0.14, t);
        pose.spinScaleX = Math.cos(t * Math.PI * 0.92);
        pose.frontHipA = 0.44 * t;
        pose.frontKneeBend = 0.56 * t;
        pose.rearHipA = -0.44 * t;
        pose.offShoulderA = 0.72 * t;
        const sweep = lerp(-1.4, -2.5, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else if (prog < 0.72) {
        // Full centrifugal spin release into wide diagonal-horizontal cleave!
        const t = (prog - 0.24) / 0.48;
        const snap = 1 - Math.pow(1 - t, 3.0);
        pose.hipY = 0.82;
        pose.hipX = lerp(-0.16, 0.44, snap);
        pose.torsoLean = lerp(-0.14, 0.26, snap);
        // Completes visual turn back to forward-facing profile cleanly
        pose.spinScaleX = t < 0.35 ? lerp(-0.92, 1.0, t / 0.35) : 1.0;
        pose.frontHipA = 0.74 * snap;
        pose.frontKneeBend = 0.76 * snap;
        pose.rearHipA = -0.72 * snap;
        pose.rearKneeBend = 0.06;
        pose.offShoulderA = -1.3 * snap;
        const sweep = lerp(-2.2, 0.14, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.72) / 0.28;
        pose.hipY = lerp(0.82, 0.98, t);
        pose.hipX = lerp(0.44, 0, t);
        pose.torsoLean = lerp(0.26, 0.01, t);
        pose.frontHipA = lerp(0.74, 0.05, t);
        pose.frontKneeBend = lerp(0.76, 0.04, t);
        pose.rearHipA = lerp(-0.72, -0.06, t);
        pose.offShoulderA = lerp(-1.3, -0.14, t);
        const sweep = lerp(0.14, 1.38, t);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      }
      return pose;
    }

    if (p.action === 'heavy_thrust') {
      // Snap-Shut Heavy Victorian Épée Fencing Lunge!
      pose.plantTipOnGround = false;
      if (prog < 0.16) {
        const t = prog / 0.16;
        pose.hipY = lerp(0.98, 0.76, t);
        pose.hipX = -0.18 * t;
        pose.torsoLean = -0.1 * t;
        pose.frontHipA = 0.46 * t;
        pose.frontKneeBend = 0.66 * t;
        pose.rearHipA = -0.46 * t;
        pose.rearKneeBend = 0.66 * t;
        pose.offShoulderA = 0.4 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -0.1 : Math.PI + 0.1;
      } else if (prog < 0.68) {
        const t = (prog - 0.16) / 0.52;
        const snap = 1 - Math.pow(1 - t, 3.5);
        pose.hipY = 0.74;
        pose.hipX = lerp(-0.18, 0.54, snap);
        pose.torsoLean = 0.24 * snap;
        pose.frontHipA = 0.84 * snap;
        pose.frontKneeBend = 0.86 * snap;
        pose.rearHipA = -0.82 * snap;
        pose.rearKneeBend = 0.05;
        pose.offShoulderA = -1.48 * snap;
        pose.offElbowBend = 0.06;
        pose.umbrellaWorldAngle = dir > 0 ? 0 : Math.PI;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.74, 0.98, t);
        pose.hipX = lerp(0.54, 0, t);
        pose.torsoLean = lerp(0.24, 0.01, t);
        pose.frontHipA = lerp(0.84, 0.05, t);
        pose.frontKneeBend = lerp(0.86, 0.04, t);
        pose.rearHipA = lerp(-0.82, -0.06, t);
        pose.offShoulderA = lerp(-1.48, -0.14, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0, 1.38, t) : lerp(Math.PI, Math.PI - 1.38, t);
      }
      return pose;
    }

    if (p.guardState !== 'closed' || p.isGliding) {
      pose.plantTipOnGround = false;
      const localAim = dir > 0 ? safeAim : Math.PI - safeAim;
      const clampedLocal = clamp(localAim, 0.04, Math.PI - 0.04);
      const upBias = Math.sin(clampedLocal);

      pose.hipY = p.isGrounded ? 0.88 + upBias * 0.06 : 0.98;
      pose.torsoLean = (0.45 - upBias) * 0.14;
      pose.headTilt = -(upBias - 0.45) * 0.14;

      if (!p.isGrounded) {
        pose.frontHipA = 0.16;
        pose.frontKneeBend = 0.22;
        pose.rearHipA = -0.16;
        pose.rearKneeBend = 0.16;
      } else if (spdRatio > 0.08) {
        const s = Math.sin(p.walkPhase) * 0.34 * spdRatio;
        pose.frontHipA = s + 0.14;
        pose.frontKneeBend = 0.22 + Math.max(0, Math.cos(p.walkPhase)) * 0.24;
        pose.rearHipA = -s - 0.14;
        pose.rearKneeBend = 0.18 + Math.max(0, -Math.cos(p.walkPhase)) * 0.24;
      } else {
        pose.frontHipA = 0.36;
        pose.frontKneeBend = 0.4;
        pose.rearHipA = -0.36;
        pose.rearKneeBend = 0.2;
      }

      pose.offShoulderA = -0.42;
      pose.offElbowBend = 0.68;
      pose.umbrellaWorldAngle = -safeAim;
      return pose;
    }

    if (!p.isGrounded) {
      pose.plantTipOnGround = false;
      pose.hipY = 0.98;
      pose.torsoLean = clamp(p.vy * 0.011, -0.1, 0.12);
      pose.frontHipA = p.vy > 0 ? 0.5 : 0.22;
      pose.frontKneeBend = p.vy > 0 ? 0.72 : 0.4;
      pose.rearHipA = p.vy > 0 ? -0.24 : -0.15;
      pose.rearKneeBend = 0.28;
      pose.offShoulderA = -0.45;
      pose.offElbowBend = 0.36;
      pose.umbShoulderA = -0.16;
      pose.umbElbowBend = 0.16;
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * 0.46;
      return pose;
    }

    if (spdRatio > 0.05) {
      // Dignified, unhurried gentlemanly stride — umbrella held COMPLETELY STEADY at his side (ZERO jiggling!)
      pose.plantTipOnGround = false;
      const stride = Math.sin(p.walkPhase) * 0.46 * spdRatio;
      pose.hipY = 0.98 + Math.abs(Math.sin(p.walkPhase)) * 0.025 * spdRatio;
      pose.torsoLean = 0.045 * spdRatio;
      pose.headTilt = -0.012 * spdRatio;

      pose.frontHipA = stride;
      pose.frontKneeBend = 0.08 + Math.max(0, Math.cos(p.walkPhase)) * 0.48 * spdRatio;
      pose.rearHipA = -stride;
      pose.rearKneeBend = 0.08 + Math.max(0, -Math.cos(p.walkPhase)) * 0.48 * spdRatio;

      pose.offShoulderA = -0.14 - Math.sin(p.walkPhase) * 0.16 * spdRatio;
      pose.offElbowBend = 0.34;

      // ROCK-STEADY sword-at-side umbrella carry (zero sinusoidal oscillation!)
      pose.umbShoulderA = lerp(0.24, -0.12, spdRatio);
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
    // SPACE Water-Shift Dodge: dissolves completely into clear rainwater droplets & streaks!
    if (p.isDissolvedDodge) {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      return;
    }

    const pose = this.computePose(p);
    const dir = p.facing;
    const isSkiff = p.action === 'skiff';
    // During S Pogo-Skiff, Glenn's boots perch right atop the inverted open umbrella canopy hub!
    const skiffLift = isSkiff ? 0.44 : 0;
    const [baseSx, baseSy] = toScreen(p.x, p.y + skiffLift);
    const [groundSx, groundSy] = toScreen(p.x, 0);

    // Subtle ground contact shadow strictly anchored at groundY = 0
    ctx.save();
    const shadowScale = clamp(1 - (p.y + skiffLift) * 0.12, 0.35, 1);
    ctx.fillStyle = `rgba(5, 7, 12, ${p.isPhantom ? 0.24 : 0.48 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(groundSx, groundSy + 3, (isSkiff ? 0.85 : 0.42) * ppu * shadowScale, 0.09 * ppu * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // REQUIREMENT #4 (Q Skill): 50% Opacity preserving 100% ORIGINAL FULL COLORS!
    if (p.isPhantom) {
      ctx.globalAlpha = 0.5;
    }

    // Apply subtle horizontal spin foreshortening during Hit 3 spinning turn!
    const safeSpin = Math.abs(pose.spinScaleX) < 0.14 ? (pose.spinScaleX >= 0 ? 0.14 : -0.14) : pose.spinScaleX;
    if (Math.abs(pose.spinScaleX - 1) > 0.005) {
      ctx.translate(baseSx, 0);
      ctx.scale(safeSpin, 1);
      ctx.translate(-baseSx, 0);
    }

    // =========================================================================
    // S SKILL: INVERTED FULLY OPEN BLACK UMBRELLA AT BOTTOM (POGO-STICK SKIFF!)
    // =========================================================================
    let pogoShaftX = baseSx + dir * 0.14 * ppu;
    let pogoHandleY = baseSy - 1.18 * ppu;
    if (isSkiff) {
      const canopyHubY = baseSy + 0.06 * ppu;
      const canopyR = 0.96 * ppu;
      const canopyH = 0.36 * ppu;

      // Inverted OPEN 8-rib black Gothic umbrella canopy skimming smoothly along wet mist (ZERO yellow lines!)
      ctx.save();
      const domeGrad = ctx.createLinearGradient(pogoShaftX, canopyHubY - 0.12 * ppu, pogoShaftX, canopyHubY + canopyH);
      domeGrad.addColorStop(0, '#222a38');
      domeGrad.addColorStop(0.55, '#131822');
      domeGrad.addColorStop(1, '#090c12');
      ctx.fillStyle = domeGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;

      // Open scalloped inverted dome
      ctx.beginPath();
      ctx.moveTo(pogoShaftX - canopyR, canopyHubY - 0.06 * ppu);
      ctx.quadraticCurveTo(pogoShaftX, canopyHubY + canopyH * 1.38, pogoShaftX + canopyR, canopyHubY - 0.06 * ppu);
      ctx.quadraticCurveTo(pogoShaftX + canopyR * 0.5, canopyHubY + 0.08 * ppu, pogoShaftX + canopyR * 0.22, canopyHubY - 0.02 * ppu);
      ctx.quadraticCurveTo(pogoShaftX, canopyHubY + 0.1 * ppu, pogoShaftX - canopyR * 0.22, canopyHubY - 0.02 * ppu);
      ctx.quadraticCurveTo(pogoShaftX - canopyR * 0.5, canopyHubY + 0.08 * ppu, pogoShaftX - canopyR, canopyHubY - 0.06 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle dark-silver interior rib spokes on open inverted canopy
      ctx.strokeStyle = 'rgba(182, 198, 218, 0.26)';
      ctx.lineWidth = 1.1;
      for (const f of [-0.65, -0.28, 0.28, 0.65]) {
        ctx.beginPath();
        ctx.moveTo(pogoShaftX, canopyHubY + canopyH * 0.85);
        ctx.quadraticCurveTo(pogoShaftX + canopyR * f * 0.6, canopyHubY + canopyH * 0.35, pogoShaftX + canopyR * f, canopyHubY);
        ctx.stroke();
      }
      // Subtle translucent rain-parting mist shimmer right under inverted canopy (NO yellow!)
      const travelDir = p.skiffPhase === 'return' ? -dir : dir;
      ctx.strokeStyle = 'rgba(220, 234, 248, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pogoShaftX + travelDir * canopyR * 1.06, canopyHubY + 0.06 * ppu);
      ctx.quadraticCurveTo(pogoShaftX + travelDir * 0.35 * ppu, canopyHubY + canopyH + 6, pogoShaftX - travelDir * canopyR * 0.95, canopyHubY + canopyH * 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // Core joint positions (tall, sleek, handsome aristocratic demon-hunter proportions!)
    const hipSx = baseSx + dir * pose.hipX * ppu;
    const hipSy = baseSy - pose.hipY * ppu;
    const torsoH = 0.62 * ppu;
    const leanCanvas = dir * pose.torsoLean;
    const shSx = hipSx + Math.sin(leanCanvas) * torsoH;
    const shSy = hipSy - Math.cos(leanCanvas) * torsoH;

    // Rich hand-painted dark Victorian palette (ALWAYS 100% original colors even in Q 50% phantom!)
    const coatGrad = ctx.createLinearGradient(shSx - 0.25 * ppu, shSy, shSx + 0.25 * ppu, hipSy + 0.4 * ppu);
    coatGrad.addColorStop(0, '#2a3140');
    coatGrad.addColorStop(0.45, '#1a202c');
    coatGrad.addColorStop(1, '#10141d');
    const coatDark = '#11151f';
    const crimsonLining = '#5a1421';
    const vestCol = '#2c2228';
    const silverHairHi = '#dce3ec';
    const silverHairMid = '#a5b0be';
    const silverHairDark = '#6b7585';
    const skinLit = '#e2c5af';
    const skinShadow = '#be9b84';
    const goldMuted = '#cfb070';

    const drawSculptedLeg = (hipAng: number, kneeBend: number, isRear: boolean) => {
      const thighLen = 0.48 * ppu;
      const shinLen = 0.49 * ppu;
      const a1 = dir * hipAng;
      const kx = hipSx + Math.sin(a1) * thighLen;
      const ky = hipSy + Math.cos(a1) * thighLen;
      const a2 = a1 - dir * kneeBend;
      const ax = kx + Math.sin(a2) * shinLen;
      const ay = Math.min(baseSy, ky + Math.cos(a2) * shinLen);

      const legFill = isRear ? '#11151e' : '#1b2230';
      const rim = isRear ? undefined : 'rgba(190, 206, 226, 0.2)';
      // Tapered thigh & calf (zero boxy stick strokes!)
      drawTaperedSegment(ctx, hipSx, hipSy, kx, ky, 0.088 * ppu, 0.066 * ppu, legFill, rim);
      drawTaperedSegment(ctx, kx, ky, ax, ay - 0.04 * ppu, 0.064 * ppu, 0.048 * ppu, isRear ? '#0d1018' : '#151a24', rim);

      // Sleek sculpted Victorian leather riding boot strictly resting with sole flush on baseSy!
      const bootY = ay;
      ctx.fillStyle = isRear ? '#0c0f15' : '#131720';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(ax - dir * 0.055 * ppu, bootY - 0.14 * ppu);
      ctx.lineTo(ax + dir * 0.055 * ppu, bootY - 0.14 * ppu);
      ctx.lineTo(ax + dir * 0.08 * ppu, bootY - 0.06 * ppu);
      ctx.quadraticCurveTo(ax + dir * 0.22 * ppu, bootY - 0.055 * ppu, ax + dir * 0.23 * ppu, bootY);
      ctx.lineTo(ax - dir * 0.075 * ppu, bootY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle leather toe highlight & antique silver boot buckle
      if (!isRear) {
        ctx.strokeStyle = 'rgba(205, 220, 238, 0.28)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(ax + dir * 0.06 * ppu, bootY - 0.05 * ppu);
        ctx.lineTo(ax + dir * 0.18 * ppu, bootY - 0.025 * ppu);
        ctx.stroke();
      }
    };

    // 1. Rear Sculpted Leg
    drawSculptedLeg(pose.rearHipA, pose.rearKneeBend, true);

    // 2. Dramatic Multi-Layer Split Flowing Coat-Tails (with Crimson Inner Silk Lining!)
    const tailWave = clamp(p.tailAngle, -1.0, 0.65);
    const flutter = Math.sin(p.realElapsed * 3.9) * 0.045;
    const isSpinBurst = p.action === 'attack3' && p.actionTimer > p.actionDuration * 0.2;
    const dragBase = (isSkiff ? 0.56 : isSpinBurst ? 0.68 : 0.28) + Math.abs(tailWave) * 0.88 + flutter;

    // Inner crimson silk coat lining layer peeking behind dark coattails
    ctx.fillStyle = crimsonLining;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hipSx - dir * 0.08 * ppu, hipSy - 0.02 * ppu);
    ctx.bezierCurveTo(
      hipSx - dir * dragBase * 0.45 * ppu, hipSy + 0.36 * ppu,
      hipSx - dir * dragBase * 0.8 * ppu, hipSy + 0.66 * ppu,
      hipSx - dir * dragBase * 0.92 * ppu, hipSy + 0.78 * ppu
    );
    ctx.lineTo(hipSx - dir * dragBase * 0.24 * ppu, hipSy + 0.72 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Two tapered dark Victorian split coattail ribbons
    for (let layer = 0; layer < 2; layer++) {
      const lag = layer === 0 ? 1.05 : 0.74;
      const dX = -dir * dragBase * lag * ppu;
      const lY = (0.78 - Math.abs(tailWave) * 0.14 * lag) * ppu;
      ctx.fillStyle = layer === 0 ? coatDark : coatGrad;
      ctx.beginPath();
      ctx.moveTo(hipSx - dir * 0.1 * ppu, hipSy - 0.05 * ppu);
      ctx.bezierCurveTo(
        hipSx + dX * 0.45, hipSy + lY * 0.44,
        hipSx + dX * 0.88, hipSy + lY * 0.82,
        hipSx + dX, hipSy + lY
      );
      ctx.lineTo(hipSx + dX * 0.38 + dir * 0.02 * ppu, hipSy + lY * 0.88);
      ctx.quadraticCurveTo(hipSx + dX * 0.15, hipSy + lY * 0.42, hipSx + dir * 0.07 * ppu, hipSy + 0.05 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.stroke();
    }

    // 3. Rear / Off-Hand Arm (During S Pogo-Skiff, BOTH hands grip the vertical umbrella shaft/handle!)
    if (!isSkiff) {
      const upLen = 0.33 * ppu;
      const foLen = 0.31 * ppu;
      const a1 = leanCanvas + dir * pose.offShoulderA;
      const ex = shSx + Math.sin(a1) * upLen;
      const ey = shSy + Math.cos(a1) * upLen;
      const a2 = a1 + dir * pose.offElbowBend;
      const hx = ex + Math.sin(a2) * foLen;
      const hy = ey + Math.cos(a2) * foLen;

      drawTaperedSegment(ctx, shSx - dir * 0.03 * ppu, shSy + 0.04 * ppu, ex, ey, 0.068 * ppu, 0.052 * ppu, coatDark);
      drawTaperedSegment(ctx, ex, ey, hx, hy, 0.052 * ppu, 0.042 * ppu, coatDark);
      ctx.fillStyle = '#141720';
      ctx.beginPath();
      ctx.arc(hx, hy, 0.048 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 4. Front Sculpted Leg
    drawSculptedLeg(pose.frontHipA, pose.frontKneeBend, false);

    // 5. Tailored Victorian Demon-Hunter Torso, Sculpted Lapels, White Winged Collar, Cravat & Capelet
    ctx.save();
    ctx.translate(hipSx, hipSy);
    ctx.rotate(leanCanvas);

    // Tapered V-shaped tailored dark Victorian coat bodice
    ctx.fillStyle = coatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-0.135 * ppu, 0.05 * ppu);
    ctx.lineTo(0.135 * ppu, 0.05 * ppu);
    ctx.lineTo(0.205 * ppu, -0.6 * ppu);
    ctx.lineTo(-0.205 * ppu, -0.6 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner tailored waistcoat + crisp white shirt V & dark silk Victorian cravat with silver-crimson pin!
    ctx.fillStyle = vestCol;
    ctx.beginPath();
    ctx.moveTo(dir * 0.01 * ppu, -0.58 * ppu);
    ctx.lineTo(dir * 0.14 * ppu, -0.56 * ppu);
    ctx.lineTo(dir * 0.12 * ppu, -0.02 * ppu);
    ctx.lineTo(dir * 0.01 * ppu, -0.02 * ppu);
    ctx.closePath();
    ctx.fill();

    // Crisp white winged shirt collar & sculpted silk cravat
    ctx.fillStyle = '#ece7dc';
    ctx.beginPath();
    ctx.moveTo(dir * 0.01 * ppu, -0.62 * ppu);
    ctx.lineTo(dir * 0.13 * ppu, -0.61 * ppu);
    ctx.lineTo(dir * 0.08 * ppu, -0.45 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#181c26';
    ctx.beginPath();
    ctx.moveTo(dir * 0.04 * ppu, -0.58 * ppu);
    ctx.lineTo(dir * 0.11 * ppu, -0.57 * ppu);
    ctx.lineTo(dir * 0.095 * ppu, -0.43 * ppu);
    ctx.lineTo(dir * 0.055 * ppu, -0.46 * ppu);
    ctx.closePath();
    ctx.fill();
    // Tiny antique ruby-and-silver cravat pin
    ctx.fillStyle = '#c83446';
    ctx.beginPath();
    ctx.arc(dir * 0.075 * ppu, -0.52 * ppu, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted coat lapels & antique brass buttons
    ctx.strokeStyle = 'rgba(186, 202, 224, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dir * 0.01 * ppu, -0.58 * ppu);
    ctx.lineTo(dir * 0.06 * ppu, -0.34 * ppu);
    ctx.lineTo(dir * 0.02 * ppu, -0.05 * ppu);
    ctx.stroke();

    ctx.fillStyle = goldMuted;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.arc(dir * 0.075 * ppu, (-0.14 - b * 0.11) * ppu, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // High upturned Gothic collar & flowing double-tier hunter shoulder mantle/capelet!
    ctx.fillStyle = '#181f2c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-0.24 * ppu, -0.61 * ppu);
    ctx.quadraticCurveTo(0, -0.66 * ppu, 0.22 * ppu, -0.6 * ppu);
    ctx.lineTo(0.16 * ppu, -0.35 * ppu);
    ctx.quadraticCurveTo(-0.04 * ppu, -0.28 * ppu, -0.28 * ppu, -0.35 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cool moonlight rim-light along mantle shoulder ridge
    ctx.strokeStyle = 'rgba(205, 220, 240, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.22 * ppu, -0.6 * ppu);
    ctx.quadraticCurveTo(0, -0.64 * ppu, 0.19 * ppu, -0.59 * ppu);
    ctx.stroke();

    // 6. HANDSOME SHARP-FEATURED HEAD, LAYERED SILVER-GREY HAIR, SUBTLE MONOCLE & SILK TOP HAT!
    ctx.save();
    ctx.translate(0, -0.75 * ppu);
    ctx.rotate(dir * pose.headTilt);

    // Back silver-grey hair layers flowing neatly past nape of neck
    ctx.fillStyle = silverHairDark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-dir * 0.05 * ppu, -0.11 * ppu);
    ctx.quadraticCurveTo(-dir * 0.16 * ppu, -0.02 * ppu, -dir * 0.14 * ppu, 0.13 * ppu);
    ctx.lineTo(-dir * 0.04 * ppu, 0.11 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted chiseled aristocratic face profile (sharp jawline & nose bridge!)
    const faceGrad = ctx.createLinearGradient(-dir * 0.1 * ppu, -0.12 * ppu, dir * 0.14 * ppu, 0.12 * ppu);
    faceGrad.addColorStop(0, skinShadow);
    faceGrad.addColorStop(0.55, skinLit);
    faceGrad.addColorStop(1, '#ecd2be');
    ctx.fillStyle = faceGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-dir * 0.07 * ppu, -0.12 * ppu);
    ctx.lineTo(dir * 0.1 * ppu, -0.11 * ppu);
    ctx.lineTo(dir * 0.125 * ppu, -0.03 * ppu);
    ctx.lineTo(dir * 0.148 * ppu, 0.015 * ppu); // crisp straight aristocratic nose bridge!
    ctx.lineTo(dir * 0.118 * ppu, 0.032 * ppu);
    ctx.lineTo(dir * 0.11 * ppu, 0.105 * ppu); // defined chin
    ctx.quadraticCurveTo(dir * 0.02 * ppu, 0.135 * ppu, -dir * 0.075 * ppu, 0.08 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Neatly styled silver-grey hair at temples, sharp aristocratic sideburn & crown swept back!
    ctx.fillStyle = silverHairMid;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-dir * 0.12 * ppu, -0.1 * ppu);
    ctx.quadraticCurveTo(-dir * 0.02 * ppu, -0.15 * ppu, dir * 0.095 * ppu, -0.1 * ppu);
    ctx.lineTo(dir * 0.04 * ppu, -0.04 * ppu); // temple wave
    ctx.lineTo(dir * 0.015 * ppu, 0.055 * ppu); // sharp handsome sideburn!
    ctx.lineTo(-dir * 0.035 * ppu, 0.02 * ppu);
    ctx.quadraticCurveTo(-dir * 0.09 * ppu, 0.09 * ppu, -dir * 0.135 * ppu, 0.08 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fine silver hair sheen highlights
    ctx.strokeStyle = silverHairHi;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-dir * 0.09 * ppu, -0.06 * ppu);
    ctx.quadraticCurveTo(-dir * 0.02 * ppu, -0.09 * ppu, dir * 0.04 * ppu, -0.06 * ppu);
    ctx.moveTo(-dir * 0.1 * ppu, 0.01 * ppu);
    ctx.lineTo(-dir * 0.04 * ppu, -0.01 * ppu);
    ctx.stroke();

    // Sharp piercing eye & composed aristocratic brow
    const eyeX = dir * 0.08 * ppu;
    const eyeY = -0.024 * ppu;
    ctx.strokeStyle = '#3b4250';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(eyeX - dir * 0.026 * ppu, eyeY - 0.022 * ppu);
    ctx.lineTo(eyeX + dir * 0.028 * ppu, eyeY - 0.016 * ppu);
    ctx.stroke();
    ctx.fillStyle = '#1b2434';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, Math.max(1.2, 0.012 * ppu), 0, Math.PI * 2);
    ctx.fill();

    // Sleek, trim silver aristocratic mustache
    ctx.fillStyle = silverHairHi;
    ctx.strokeStyle = 'rgba(20, 24, 34, 0.55)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(dir * 0.055 * ppu, 0.048 * ppu);
    ctx.quadraticCurveTo(dir * 0.11 * ppu, 0.036 * ppu, dir * 0.14 * ppu, 0.058 * ppu);
    ctx.quadraticCurveTo(dir * 0.1 * ppu, 0.068 * ppu, dir * 0.055 * ppu, 0.062 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // SMALL, SUBTLE THIN GOLD-RIMMED MONOCLE over eye + delicate gold chain!
    const monR = 0.022 * ppu;
    ctx.fillStyle = 'rgba(255, 246, 214, 0.14)';
    ctx.beginPath();
    ctx.arc(eyeX, eyeY, monR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldMuted;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(207, 176, 112, 0.65)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(eyeX, eyeY + monR);
    ctx.quadraticCurveTo(eyeX + dir * 0.018 * ppu, 0.1 * ppu, dir * 0.025 * ppu, 0.18 * ppu);
    ctx.stroke();

    // Tiny subtle specular lens corner glint (flares dramatically only on Boss Weakness Break / skill flash!)
    ctx.fillStyle = 'rgba(255, 250, 232, 0.8)';
    ctx.beginPath();
    ctx.arc(eyeX + dir * monR * 0.34, eyeY - monR * 0.34, Math.max(0.9, 0.007 * ppu), 0, Math.PI * 2);
    ctx.fill();

    if (p.monocleFlash > 0.06) {
      const glintLen = p.monocleFlash * 0.3 * ppu;
      ctx.strokeStyle = `rgba(255, 242, 196, ${Math.min(0.92, p.monocleFlash * 1.4)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(eyeX - glintLen, eyeY);
      ctx.lineTo(eyeX + glintLen, eyeY);
      ctx.moveTo(eyeX, eyeY - glintLen);
      ctx.lineTo(eyeX, eyeY + glintLen);
      ctx.stroke();
    }

    // Glossy Tall Black Victorian Silk Top Hat (sleek slightly concave silhouette!)
    ctx.save();
    ctx.translate(0, -0.095 * ppu);
    ctx.rotate(-dir * 0.045);
    const hatGrad = ctx.createLinearGradient(-0.15 * ppu, -0.38 * ppu, 0.16 * ppu, 0);
    hatGrad.addColorStop(0, '#0c0f16');
    hatGrad.addColorStop(0.38, '#283040');
    hatGrad.addColorStop(0.68, '#111620');
    hatGrad.addColorStop(1, '#090c12');
    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;

    // Sweeping curved aristocratic hat brim
    ctx.beginPath();
    ctx.moveTo(-0.245 * ppu, 0.006 * ppu);
    ctx.quadraticCurveTo(0, -0.046 * ppu, 0.245 * ppu, 0.006 * ppu);
    ctx.quadraticCurveTo(0, 0.032 * ppu, -0.245 * ppu, 0.006 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Concave stove-pipe silk crown
    ctx.beginPath();
    ctx.moveTo(-0.128 * ppu, -0.008 * ppu);
    ctx.quadraticCurveTo(-0.118 * ppu, -0.18 * ppu, -0.152 * ppu, -0.37 * ppu);
    ctx.lineTo(0.152 * ppu, -0.37 * ppu);
    ctx.quadraticCurveTo(0.118 * ppu, -0.18 * ppu, 0.128 * ppu, -0.008 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Satin crimson-charcoal hatband & antique silver buckle
    ctx.fillStyle = '#36131c';
    ctx.fillRect(-0.126 * ppu, -0.078 * ppu, 0.252 * ppu, 0.056 * ppu);
    ctx.strokeStyle = 'rgba(210, 220, 234, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(dir * 0.055 * ppu - 2.5, -0.072 * ppu, 5, 5);
    ctx.restore();

    ctx.restore(); // end head
    ctx.restore(); // end torso

    // =========================================================================
    // 7. RIGHT ARM & BLACK MITHRIL UMBRELLA (OR VERTICAL POGO-STICK SHAFT IN `S`!)
    // =========================================================================
    if (isSkiff) {
      // Draw vertical upright mithril umbrella shaft rising from inverted open canopy up to chest height!
      const canopyHubY = baseSy + 0.06 * ppu;
      pogoHandleY = shSy + 0.22 * ppu;
      pogoShaftX = shSx + dir * 0.34 * ppu;

      ctx.strokeStyle = '#191f2a';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(pogoShaftX, canopyHubY + 0.18 * ppu);
      ctx.lineTo(pogoShaftX, pogoHandleY);
      ctx.stroke();

      // Subtle glossy shaft highlight
      ctx.strokeStyle = 'rgba(205, 220, 238, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(pogoShaftX - 1, canopyHubY);
      ctx.lineTo(pogoShaftX - 1, pogoHandleY + 4);
      ctx.stroke();

      // Curved mahogany J-handle gripped at the top of the upright pogo-stick shaft!
      ctx.strokeStyle = '#2d1c16';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(pogoShaftX - dir * 0.08 * ppu, pogoHandleY, 0.08 * ppu, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = goldMuted;
      ctx.fillRect(pogoShaftX - 3, pogoHandleY + 0.06 * ppu, 6, 5);

      // BOTH gloved hands gripping the vertical shaft & handle (Pogo-Stick Posture from image_4.png!)
      const hand1X = pogoShaftX;
      const hand1Y = pogoHandleY + 0.01 * ppu;
      const hand2X = pogoShaftX;
      const hand2Y = pogoHandleY + 0.14 * ppu;
      const el1X = (shSx + hand1X) * 0.5 - dir * 0.08 * ppu;
      const el1Y = (shSy + hand1Y) * 0.5 + 0.12 * ppu;
      const el2X = (shSx + hand2X) * 0.5 - dir * 0.14 * ppu;
      const el2Y = (shSy + hand2Y) * 0.5 + 0.15 * ppu;

      // Off-hand (left arm) gripping lower on upright shaft
      drawTaperedSegment(ctx, shSx - dir * 0.04 * ppu, shSy + 0.06 * ppu, el2X, el2Y, 0.066 * ppu, 0.052 * ppu, coatDark);
      drawTaperedSegment(ctx, el2X, el2Y, hand2X, hand2Y, 0.052 * ppu, 0.044 * ppu, coatDark);
      // Main hand (right arm) gripping top handle
      drawTaperedSegment(ctx, shSx + dir * 0.04 * ppu, shSy + 0.05 * ppu, el1X, el1Y, 0.07 * ppu, 0.054 * ppu, coatGrad);
      drawTaperedSegment(ctx, el1X, el1Y, hand1X, hand1Y, 0.054 * ppu, 0.045 * ppu, coatGrad);

      for (const [hx, hy] of [[hand2X, hand2Y], [hand1X, hand1Y]]) {
        ctx.fillStyle = '#151922';
        ctx.beginPath();
        ctx.arc(hx, hy, 0.054 * ppu, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      ctx.restore();
      return;
    }

    // Standard / Combat / Guard / Idle / Stomp Arm + Umbrella Rendering
    const upLen = 0.34 * ppu;
    const foLen = 0.31 * ppu;
    let handSx: number;
    let handSy: number;
    const uAng = Number.isFinite(pose.umbrellaWorldAngle) ? pose.umbrellaWorldAngle : Math.PI * 0.5;
    const isAtk = p.action.startsWith('attack') || p.action === 'heavy_thrust';
    const bladeLen = (p.action === 'heavy_thrust' ? 0.52 : isAtk ? 0.38 : 0.17) * ppu;
    let shaftLen = 1.14 * ppu;

    if (p.guardState !== 'closed' || p.isGliding || isAtk) {
      const ext = p.action === 'heavy_thrust' ? 0.62 * ppu : 0.5 * ppu;
      const elbowX = shSx + Math.cos(uAng) * ext * 0.52;
      const elbowY = shSy + Math.sin(uAng) * ext * 0.52 + 0.05 * ppu;
      handSx = shSx + Math.cos(uAng) * ext;
      handSy = shSy + Math.sin(uAng) * ext;

      drawTaperedSegment(ctx, shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu, elbowX, elbowY, 0.072 * ppu, 0.056 * ppu, coatGrad);
      drawTaperedSegment(ctx, elbowX, elbowY, handSx, handSy, 0.056 * ppu, 0.044 * ppu, coatGrad);
    } else if (p.action === 'timestop_cast') {
      // Deliberate E Stomp: vertical shaft poised right in front of Glenn; tip touches exact groundY at impact!
      handSx = baseSx + dir * 0.4 * ppu;
      const plantedHandY = baseSy - (shaftLen + bladeLen);
      handSy = plantedHandY - pose.umbrellaLiftOffset * ppu;
      const elX = (shSx + handSx) * 0.5 - dir * 0.08 * ppu;
      const elY = (shSy + handSy) * 0.5 + 0.1 * ppu;

      drawTaperedSegment(ctx, shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu, elX, elY, 0.072 * ppu, 0.056 * ppu, coatGrad);
      drawTaperedSegment(ctx, elX, elY, handSx, handSy, 0.056 * ppu, 0.044 * ppu, coatGrad);
    } else if (pose.plantTipOnGround) {
      // REQUIREMENT #3 (IDLE STANCE): Upright cane pose — silver tip rests on EXACT groundY (same line as boot soles!)
      handSx = baseSx + dir * 0.34 * ppu;
      handSy = baseSy - (shaftLen + bladeLen);
      const elX = (shSx + handSx) * 0.5 - dir * 0.05 * ppu;
      const elY = (shSy + handSy) * 0.5 + 0.06 * ppu;

      drawTaperedSegment(ctx, shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu, elX, elY, 0.072 * ppu, 0.056 * ppu, coatGrad);
      drawTaperedSegment(ctx, elX, elY, handSx, handSy, 0.056 * ppu, 0.044 * ppu, coatGrad);
    } else {
      // Walk / Jump steady sword-at-side carry
      const a1 = leanCanvas + dir * pose.umbShoulderA;
      const ex = shSx + Math.sin(a1) * upLen;
      const ey = shSy + Math.cos(a1) * upLen;
      const a2 = a1 + dir * pose.umbElbowBend;
      handSx = ex + Math.sin(a2) * foLen;
      handSy = ey + Math.cos(a2) * foLen;
      // Ensure walking umbrella tip NEVER dips below groundY!
      const projectedTipY = handSy + Math.sin(uAng) * (shaftLen + bladeLen);
      if (projectedTipY > baseSy - 3) {
        const avail = Math.max(0.55 * ppu, (baseSy - 3 - handSy) / Math.max(0.25, Math.sin(uAng)));
        shaftLen = Math.min(shaftLen, avail - bladeLen);
      }

      drawTaperedSegment(ctx, shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu, ex, ey, 0.072 * ppu, 0.056 * ppu, coatGrad);
      drawTaperedSegment(ctx, ex, ey, handSx, handSy, 0.056 * ppu, 0.044 * ppu, coatGrad);
    }

    // Crisp white cuff peeking out & fitted dark leather glove
    ctx.fillStyle = '#141822';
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

    // Curved mahogany crook handle & muted gold collar
    ctx.strokeStyle = '#2a1a14';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(-0.075 * ppu, 0.045 * ppu, 0.062 * ppu, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = goldMuted;
    ctx.fillRect(0.035 * ppu, -3, 5, 6);

    // Sleek dark mithril shaft
    ctx.strokeStyle = '#171c26';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shaftLen, 0);
    ctx.stroke();

    // Gleaming silver ferrule / concealed rapier tip (strictly flush to groundY when idle/stomp!)
    ctx.fillStyle = '#e8f0f8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(shaftLen, -3.1);
    ctx.lineTo(shaftLen + bladeLen, 0);
    ctx.lineTo(shaftLen, 3.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Smoothly Unfurling 8-Rib Black Gothic Mithril Canopy (ZERO fake white arc above it!)
    const canopyR = (0.078 + open * 0.84) * ppu;
    const canopyDepth = (0.68 - open * 0.33) * ppu;
    const tipX = shaftLen;
    const rimX = shaftLen - canopyDepth;

    const cGrad = ctx.createLinearGradient(tipX, -canopyR, rimX, canopyR);
    cGrad.addColorStop(0, '#232a38');
    cGrad.addColorStop(0.5, '#131823');
    cGrad.addColorStop(1, '#0b0e16');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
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
      ctx.strokeStyle = 'rgba(182, 162, 128, 0.36)';
      ctx.lineWidth = 1.15;
      for (const f of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(tipX - canopyDepth * 0.35, canopyR * f * 0.72, rimX + canopyDepth * 0.08, canopyR * f);
        ctx.stroke();
      }
      // Subtle wet rain sheen directly on the black canopy rim (NOT a floating arc!)
      ctx.strokeStyle = 'rgba(220, 232, 246, 0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tipX, 0);
      ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
      ctx.stroke();
    }

    ctx.restore();

    // Export physical canopy collision shield for natural raindrop deflection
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
        radius: 0.92 * open,
        aimAngle: p.umbrellaAimAngle,
      };
    } else {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
    }

    ctx.restore();
  }
}
