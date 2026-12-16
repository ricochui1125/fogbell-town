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
  umbrellaAimAngle: number; // math radians [0.04 .. PI - 0.04]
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
  hipY: number; // meters above feet
  hipX: number; // local forward offset
  torsoLean: number; // radians (+ leans forward in facing dir)
  headTilt: number;
  frontHipA: number; // radians from straight down (+ forward)
  frontKneeBend: number; // radians (+ bends backward)
  rearHipA: number;
  rearKneeBend: number;
  offShoulderA: number; // radians from straight down (+ forward, - back)
  offElbowBend: number;
  umbShoulderA: number;
  umbElbowBend: number;
  umbrellaWorldAngle: number; // canvas angle (0 = +X, -PI/2 = up, PI = -X)
}

const INK = '#0a0d14';

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * High-DPI 2D Articulated Skeletal/Keyframe Character Rig for Glenn Winston.
 * Inspired by Hollow Knight: Silksong & Nine Sols (九日) crisp ink linework,
 * expressive multi-segment cloth-physics Victorian coat-tails, Street Fighter full-body
 * combat choreography, and 100% NaN-safe 360° ground-clamped umbrella articulation.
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
    const spdRatio = clamp(Math.abs(p.vx) / 7.4, 0, 1);
    const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);

    // Base upright aristocratic idle pose
    const breathe = Math.sin(p.realElapsed * 2.1);
    const pose: JointPose = {
      hipY: 0.92 + breathe * 0.015,
      hipX: 0,
      torsoLean: 0.02 + breathe * 0.012,
      headTilt: -breathe * 0.015,
      frontHipA: 0.08,
      frontKneeBend: 0.06,
      rearHipA: -0.1,
      rearKneeBend: 0.05,
      offShoulderA: -0.22 - breathe * 0.02,
      offElbowBend: 0.45,
      umbShoulderA: 0.22,
      umbElbowBend: 0.18,
      umbrellaWorldAngle: Math.PI * 0.5 - dir * 0.24,
    };

    if (p.action === 'skiff') {
      // Poised standing stance riding atop the inverted black umbrella skiff!
      pose.hipY = 0.92 + Math.sin(p.realElapsed * 12) * 0.03;
      pose.torsoLean = p.skiffPhase === 'return' ? -0.12 : 0.14;
      pose.frontHipA = 0.3;
      pose.frontKneeBend = 0.26;
      pose.rearHipA = -0.32;
      pose.rearKneeBend = 0.2;
      pose.offShoulderA = -0.68;
      pose.offElbowBend = 0.32;
      pose.umbShoulderA = 0.42;
      pose.umbElbowBend = 0.35;
      pose.umbrellaWorldAngle = Math.PI * 0.5;
      return pose;
    }

    if (p.action === 'timestop_cast') {
      // Regal cane-tap flourish: brief lift anticipation -> sharp vertical tap onto wet cobblestones!
      const lift = prog < 0.3 ? prog / 0.3 : 1 - (prog - 0.3) / 0.7;
      pose.hipY = 0.94 - (prog > 0.3 ? 0.04 * (1 - prog) : 0);
      pose.torsoLean = prog > 0.3 ? 0.06 : -0.03;
      pose.headTilt = prog > 0.3 ? 0.08 : -0.02;
      pose.frontHipA = 0.14;
      pose.rearHipA = -0.16;
      pose.offShoulderA = -0.45;
      pose.offElbowBend = 0.95; // gentlemanly left hand tucked behind back!
      pose.umbShoulderA = 0.52 + lift * 0.18;
      pose.umbElbowBend = 0.12;
      pose.umbrellaWorldAngle = Math.PI * 0.5; // vertical downward cane tap
      return pose;
    }

    if (p.action === 'attack1') {
      // STREET FIGHTER HIT 1: Anticipation wind-up -> explosive lunge cleave -> recovery!
      if (prog < 0.22) {
        const t = prog / 0.22;
        pose.hipY = lerp(0.92, 0.8, t);
        pose.hipX = lerp(0, -0.14, t);
        pose.torsoLean = lerp(0.02, -0.16, t);
        pose.frontHipA = lerp(0.08, 0.42, t);
        pose.frontKneeBend = lerp(0.06, 0.58, t);
        pose.rearHipA = lerp(-0.1, -0.34, t);
        pose.offShoulderA = lerp(-0.22, 0.58, t);
        pose.umbShoulderA = lerp(0.22, -1.15, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.5, -1.9, t) : lerp(Math.PI - 0.5, Math.PI + 1.9, t);
      } else if (prog < 0.66) {
        const t = (prog - 0.22) / 0.44;
        const snap = 1 - Math.pow(1 - t, 3);
        pose.hipY = 0.82;
        pose.hipX = lerp(-0.14, 0.32, snap);
        pose.torsoLean = lerp(-0.16, 0.26, snap);
        pose.frontHipA = lerp(0.42, 0.66, snap);
        pose.frontKneeBend = lerp(0.58, 0.72, snap);
        pose.rearHipA = lerp(-0.34, -0.62, snap);
        pose.rearKneeBend = 0.1;
        pose.offShoulderA = lerp(0.58, -1.05, snap);
        pose.offElbowBend = 0.22;
        pose.umbShoulderA = lerp(-1.15, 1.55, snap);
        pose.umbElbowBend = 0.05;
        const sweep = lerp(-1.55, 0.38, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.82, 0.92, t);
        pose.hipX = lerp(0.32, 0, t);
        pose.torsoLean = lerp(0.26, 0.02, t);
        pose.frontHipA = lerp(0.66, 0.08, t);
        pose.frontKneeBend = lerp(0.72, 0.06, t);
        pose.rearHipA = lerp(-0.62, -0.1, t);
        pose.offShoulderA = lerp(-1.05, -0.22, t);
        pose.umbShoulderA = lerp(1.55, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.38, 1.3, t) : lerp(Math.PI - 0.38, Math.PI - 1.3, t);
      }
      return pose;
    }

    if (p.action === 'attack2') {
      // STREET FIGHTER HIT 2: Deep coil drop -> surging rising diagonal cleave!
      if (prog < 0.2) {
        const t = prog / 0.2;
        pose.hipY = lerp(0.92, 0.74, t);
        pose.torsoLean = lerp(0.02, 0.22, t);
        pose.frontHipA = lerp(0.08, 0.55, t);
        pose.frontKneeBend = lerp(0.06, 0.74, t);
        pose.rearHipA = lerp(-0.1, -0.45, t);
        pose.offShoulderA = -0.75 * t;
        pose.umbShoulderA = 0.85 * t;
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.5, 0.95, t) : lerp(Math.PI - 0.5, Math.PI - 0.95, t);
      } else if (prog < 0.66) {
        const t = (prog - 0.2) / 0.46;
        const snap = 1 - Math.pow(1 - t, 3);
        pose.hipY = lerp(0.74, 0.98, snap); // rising upward drive!
        pose.hipX = 0.24 * snap;
        pose.torsoLean = lerp(0.22, -0.14, snap);
        pose.frontHipA = lerp(0.55, 0.28, snap);
        pose.frontKneeBend = lerp(0.74, 0.2, snap);
        pose.rearHipA = -0.38;
        pose.offShoulderA = -0.92;
        pose.umbShoulderA = lerp(0.85, 2.25, snap);
        pose.umbElbowBend = 0.06;
        const sweep = lerp(0.92, -1.18, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.98, 0.92, t);
        pose.torsoLean = lerp(-0.14, 0.02, t);
        pose.umbShoulderA = lerp(2.25, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(-1.18, 1.3, t) : lerp(Math.PI + 1.18, Math.PI - 1.3, t);
      }
      return pose;
    }

    if (p.action === 'attack3') {
      // STREET FIGHTER HIT 3: Deep stepping full-body flourish cleave finisher!
      if (prog < 0.22) {
        const t = prog / 0.22;
        pose.hipY = lerp(0.92, 0.74, t);
        pose.hipX = -0.2 * t;
        pose.torsoLean = -0.18 * t;
        pose.frontHipA = 0.52 * t;
        pose.frontKneeBend = 0.72 * t;
        pose.rearHipA = -0.48 * t;
        pose.offShoulderA = 0.7 * t;
        pose.umbShoulderA = -1.3 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -2.2 : Math.PI + 2.2;
      } else if (prog < 0.68) {
        const t = (prog - 0.22) / 0.46;
        const snap = 1 - Math.pow(1 - t, 3.2);
        pose.hipY = 0.78;
        pose.hipX = lerp(-0.2, 0.4, snap);
        pose.torsoLean = lerp(-0.18, 0.3, snap);
        pose.frontHipA = 0.74 * snap;
        pose.frontKneeBend = 0.78 * snap;
        pose.rearHipA = -0.72 * snap;
        pose.rearKneeBend = 0.06;
        pose.offShoulderA = -1.25 * snap;
        pose.offElbowBend = 0.14;
        pose.umbShoulderA = lerp(-1.3, 1.68, snap);
        pose.umbElbowBend = 0.04;
        const sweep = lerp(-1.9, 0.18, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.78, 0.92, t);
        pose.hipX = lerp(0.4, 0, t);
        pose.torsoLean = lerp(0.3, 0.02, t);
        pose.frontHipA = lerp(0.74, 0.08, t);
        pose.frontKneeBend = lerp(0.78, 0.06, t);
        pose.rearHipA = lerp(-0.72, -0.1, t);
        pose.offShoulderA = lerp(-1.25, -0.22, t);
        pose.umbShoulderA = lerp(1.68, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.18, 1.3, t) : lerp(Math.PI - 0.18, Math.PI - 1.3, t);
      }
      return pose;
    }

    if (p.action === 'heavy_thrust') {
      // CLASSICAL VICTORIAN ÉPÉE FENCING LUNGE (Snap-Shut Heavy Thrust!)
      if (prog < 0.16) {
        const t = prog / 0.16;
        pose.hipY = lerp(0.92, 0.72, t);
        pose.hipX = -0.18 * t;
        pose.torsoLean = -0.1 * t;
        pose.frontHipA = 0.45 * t;
        pose.frontKneeBend = 0.65 * t;
        pose.rearHipA = -0.45 * t;
        pose.rearKneeBend = 0.68 * t;
        pose.offShoulderA = 0.4 * t;
        pose.umbShoulderA = 0.6 * t;
        pose.umbElbowBend = 1.2 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -0.12 : Math.PI + 0.12;
      } else if (prog < 0.68) {
        const t = (prog - 0.16) / 0.52;
        const snap = 1 - Math.pow(1 - t, 3.5);
        pose.hipY = 0.7;
        pose.hipX = lerp(-0.18, 0.54, snap);
        pose.torsoLean = 0.26 * snap;
        pose.frontHipA = 0.84 * snap;
        pose.frontKneeBend = 0.88 * snap; // deep master fencing front knee!
        pose.rearHipA = -0.82 * snap;
        pose.rearKneeBend = 0.05; // locked straight rear fencing leg!
        pose.offShoulderA = -1.48 * snap; // aristocratic balance arm straight back!
        pose.offElbowBend = 0.08;
        pose.umbShoulderA = 1.57 * snap;
        pose.umbElbowBend = 0.02;
        pose.umbrellaWorldAngle = dir > 0 ? 0 : Math.PI;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.7, 0.92, t);
        pose.hipX = lerp(0.54, 0, t);
        pose.torsoLean = lerp(0.26, 0.02, t);
        pose.frontHipA = lerp(0.84, 0.08, t);
        pose.frontKneeBend = lerp(0.88, 0.06, t);
        pose.rearHipA = lerp(-0.82, -0.1, t);
        pose.offShoulderA = lerp(-1.48, -0.22, t);
        pose.umbShoulderA = lerp(1.57, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0, 1.3, t) : lerp(Math.PI, Math.PI - 1.3, t);
      }
      return pose;
    }

    if (p.guardState !== 'closed' || p.isGliding) {
      // Braced rear-foot defensive guard / graceful umbrella glide tracking 360° ground-clamped mouse aim!
      const localAim = dir > 0 ? safeAim : Math.PI - safeAim;
      const clampedLocal = clamp(localAim, 0.04, Math.PI - 0.04);
      const upBias = Math.sin(clampedLocal);

      pose.hipY = p.isGrounded ? 0.84 + upBias * 0.06 : 0.92;
      pose.torsoLean = (0.45 - upBias) * 0.16;
      pose.headTilt = -(upBias - 0.45) * 0.18;

      if (!p.isGrounded) {
        pose.frontHipA = 0.18;
        pose.frontKneeBend = 0.22;
        pose.rearHipA = -0.16;
        pose.rearKneeBend = 0.16;
      } else if (spdRatio > 0.08) {
        const s = Math.sin(p.walkPhase) * 0.38 * spdRatio;
        pose.frontHipA = s + 0.16;
        pose.frontKneeBend = 0.26 + Math.max(0, Math.cos(p.walkPhase)) * 0.28;
        pose.rearHipA = -s - 0.18;
        pose.rearKneeBend = 0.22 + Math.max(0, -Math.cos(p.walkPhase)) * 0.28;
      } else {
        // Braced defensive rear foot & bent front knee
        pose.frontHipA = 0.38;
        pose.frontKneeBend = 0.42;
        pose.rearHipA = -0.38;
        pose.rearKneeBend = 0.24;
      }

      pose.offShoulderA = -0.45;
      pose.offElbowBend = 0.72;
      pose.umbShoulderA = clampedLocal + Math.PI * 0.5;
      pose.umbElbowBend = 0.05;
      pose.umbrellaWorldAngle = -safeAim; // canvas radians (0 = +X, -PI/2 = up, -PI = -X)
      return pose;
    }

    if (!p.isGrounded) {
      // Athletic jump / fall stance
      pose.hipY = 0.92;
      pose.torsoLean = clamp(p.vy * 0.014, -0.12, 0.14);
      pose.frontHipA = p.vy > 0 ? 0.54 : 0.24;
      pose.frontKneeBend = p.vy > 0 ? 0.76 : 0.44;
      pose.rearHipA = p.vy > 0 ? -0.26 : -0.16;
      pose.rearKneeBend = 0.3;
      pose.offShoulderA = -0.5;
      pose.offElbowBend = 0.4;
      pose.umbShoulderA = 0.34;
      pose.umbrellaWorldAngle = Math.PI * 0.5 - dir * 0.45;
      return pose;
    }

    if (spdRatio > 0.05) {
      // Upright, measured aristocratic gentleman's stride with natural arm counter-swing!
      const s = Math.sin(p.walkPhase) * 0.56 * spdRatio;
      pose.hipY = 0.92 + Math.abs(Math.sin(p.walkPhase)) * 0.048 * spdRatio;
      pose.torsoLean = 0.065 * spdRatio;
      pose.frontHipA = s;
      pose.frontKneeBend = 0.1 + Math.max(0, Math.cos(p.walkPhase)) * 0.58 * spdRatio;
      pose.rearHipA = -s;
      pose.rearKneeBend = 0.1 + Math.max(0, -Math.cos(p.walkPhase)) * 0.58 * spdRatio;
      pose.offShoulderA = -0.16 - Math.sin(p.walkPhase) * 0.36 * spdRatio;
      pose.offElbowBend = 0.3 + Math.max(0, Math.sin(p.walkPhase)) * 0.24 * spdRatio;
      pose.umbShoulderA = 0.2 + Math.sin(p.walkPhase + Math.PI) * 0.24 * spdRatio;
      pose.umbrellaWorldAngle = Math.PI * 0.5 - dir * (0.24 + Math.sin(p.walkPhase) * 0.16 * spdRatio);
    }

    return pose;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    // SPACE Liquid-Water Dodge: Glenn completely dissolves into clear rainwater droplets/streaks!
    if (p.isDissolvedDodge) {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      return;
    }

    const pose = this.computePose(p);
    const dir = p.facing;
    const skiffLift = p.action === 'skiff' ? 0.4 : 0;
    const [baseSx, baseSy] = toScreen(p.x, p.y + skiffLift);
    const [groundSx, groundSy] = toScreen(p.x, 0);

    // Subtle ground contact shadow strictly anchored at groundY = 0!
    ctx.save();
    const shadowScale = clamp(1 - (p.y + skiffLift) * 0.12, 0.35, 1);
    ctx.fillStyle = `rgba(6, 10, 16, ${p.isPhantom ? 0.12 : 0.42 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(groundSx, groundSy + 3, 0.42 * ppu * shadowScale, 0.095 * ppu * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Q Aqueous Phantom Form: faint, ghostly translucent clear-water silhouette (NOT opaque blue!)
    if (p.isPhantom) {
      ctx.globalAlpha = 0.28 + 0.06 * Math.sin(p.realElapsed * 7);
    }

    // Inverted Black Mithril Umbrella Skiff right beneath Glenn's boots during `S`!
    if (p.action === 'skiff') {
      ctx.save();
      ctx.translate(baseSx, baseSy + 0.24 * ppu);
      ctx.fillStyle = p.isPhantom ? 'rgba(205,220,234,0.4)' : '#121722';
      ctx.strokeStyle = p.isPhantom ? 'rgba(240,248,255,0.75)' : INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-0.88 * ppu, -0.14 * ppu);
      ctx.quadraticCurveTo(0, 0.38 * ppu, 0.88 * ppu, -0.14 * ppu);
      ctx.quadraticCurveTo(0, 0.04 * ppu, -0.88 * ppu, -0.14 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate silver-bronze scalloped rim & curved prow handle
      ctx.strokeStyle = '#c8aa70';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-0.82 * ppu, -0.11 * ppu);
      ctx.quadraticCurveTo(0, 0.28 * ppu, 0.82 * ppu, -0.11 * ppu);
      ctx.moveTo(0, 0.14 * ppu);
      ctx.lineTo(dir * 1.0 * ppu, -0.22 * ppu);
      ctx.stroke();
      ctx.restore();
    }

    // Core joint positions in screen space (strictly rooted at baseSy!)
    const hipSx = baseSx + dir * pose.hipX * ppu;
    const hipSy = baseSy - pose.hipY * ppu;
    const torsoH = 0.62 * ppu;
    const leanCanvas = dir * pose.torsoLean;
    const shSx = hipSx + Math.sin(leanCanvas) * torsoH;
    const shSy = hipSy - Math.cos(leanCanvas) * torsoH;

    // Color palette (silksong/nine-sols crisp dark Victorian palette vs ghostly clear phantom)
    const coatFill = p.isPhantom ? 'rgba(210, 224, 238, 0.55)' : '#19202e';
    const coatDark = p.isPhantom ? 'rgba(182, 200, 218, 0.45)' : '#111622';
    const rimStroke = p.isPhantom ? 'rgba(248, 252, 255, 0.88)' : 'rgba(195, 212, 230, 0.35)';
    const inkCol = p.isPhantom ? 'rgba(232, 242, 252, 0.72)' : INK;
    const vestFill = p.isPhantom ? 'rgba(218, 230, 242, 0.5)' : '#5a1927';
    const skinFill = p.isPhantom ? 'rgba(225, 235, 245, 0.55)' : '#dcc2ae';
    const hairFill = p.isPhantom ? 'rgba(240, 246, 252, 0.68)' : '#d4dae4';
    const goldCol = p.isPhantom ? 'rgba(242, 246, 252, 0.8)' : '#e2be76';

    const drawLeg = (hipAng: number, kneeBend: number, isRear: boolean) => {
      const thighLen = 0.46 * ppu;
      const shinLen = 0.46 * ppu;
      const a1 = dir * hipAng;
      const kx = hipSx + Math.sin(a1) * thighLen;
      const ky = hipSy + Math.cos(a1) * thighLen;
      const a2 = a1 - dir * kneeBend;
      const ax = kx + Math.sin(a2) * shinLen;
      const ay = Math.min(baseSy, ky + Math.cos(a2) * shinLen);

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 0.19 * ppu + 3.5;
      ctx.beginPath();
      ctx.moveTo(hipSx, hipSy);
      ctx.lineTo(kx, ky);
      ctx.lineTo(ax, ay);
      ctx.stroke();

      ctx.strokeStyle = isRear ? coatDark : coatFill;
      ctx.lineWidth = 0.17 * ppu;
      ctx.stroke();

      // Polished Victorian Leather Boot + Brass Buckle
      ctx.fillStyle = isRear ? '#0e1118' : '#151922';
      if (p.isPhantom) ctx.fillStyle = 'rgba(205,222,236,0.5)';
      ctx.beginPath();
      ctx.moveTo(ax - dir * 0.08 * ppu, ay - 0.1 * ppu);
      ctx.lineTo(ax + dir * 0.24 * ppu, ay - 0.04 * ppu);
      ctx.lineTo(ax + dir * 0.22 * ppu, ay + 0.02 * ppu);
      ctx.lineTo(ax - dir * 0.1 * ppu, ay + 0.02 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = goldCol;
      ctx.fillRect(ax + dir * 0.03 * ppu - 2, ay - 0.075 * ppu, 4, 4);
    };

    // 1. Rear Leg & Off-Hand (Left Arm Counterbalance)
    drawLeg(pose.rearHipA, pose.rearKneeBend, true);
    {
      const upLen = 0.34 * ppu;
      const foLen = 0.32 * ppu;
      const a1 = leanCanvas + dir * pose.offShoulderA;
      const ex = shSx + Math.sin(a1) * upLen;
      const ey = shSy + Math.cos(a1) * upLen;
      const a2 = a1 + dir * pose.offElbowBend;
      const hx = ex + Math.sin(a2) * foLen;
      const hy = ey + Math.cos(a2) * foLen;

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 0.14 * ppu + 3.2;
      ctx.beginPath();
      ctx.moveTo(shSx - dir * 0.04 * ppu, shSy + 0.06 * ppu);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = coatDark;
      ctx.lineWidth = 0.125 * ppu;
      ctx.stroke();
      ctx.fillStyle = p.isPhantom ? 'rgba(225,238,248,0.65)' : '#12151d';
      ctx.beginPath();
      ctx.arc(hx, hy, 0.06 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // 2. Multi-Segment Flowing Bezier Cloth-Physics Victorian Coat-Tails (Silksong cloak elegance!)
    const tailWave = clamp(p.tailAngle, -1.0, 0.7);
    const flutter = Math.sin(p.realElapsed * 5.2) * 0.07;
    for (let layer = 0; layer < 2; layer++) {
      const lag = layer === 0 ? 1.0 : 0.72;
      const dragX = -dir * (0.34 + Math.abs(tailWave) * 0.92 * lag + flutter) * ppu;
      const liftY = (0.78 - Math.abs(tailWave) * 0.16 * lag) * ppu;

      ctx.fillStyle = layer === 0 ? coatDark : coatFill;
      ctx.beginPath();
      ctx.moveTo(hipSx - dir * 0.12 * ppu, hipSy - 0.05 * ppu);
      ctx.bezierCurveTo(
        hipSx + dragX * 0.45, hipSy + liftY * 0.45,
        hipSx + dragX * 0.85, hipSy + liftY * 0.82,
        hipSx + dragX, hipSy + liftY
      );
      ctx.lineTo(hipSx + dragX * 0.32 + dir * 0.04 * ppu, hipSy + liftY * 0.92);
      ctx.quadraticCurveTo(hipSx + dragX * 0.15, hipSy + liftY * 0.42, hipSx + dir * 0.08 * ppu, hipSy + 0.04 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 3. Front Leg
    drawLeg(pose.frontHipA, pose.frontKneeBend, false);

    // 4. Tailored Victorian Torso, Crimson Waistcoat, Crisp White Cravat & Shoulder Capelet
    ctx.save();
    ctx.translate(hipSx, hipSy);
    ctx.rotate(leanCanvas);

    // Structured Victorian coat bodice
    ctx.fillStyle = coatFill;
    ctx.beginPath();
    ctx.moveTo(-0.18 * ppu, 0.05 * ppu);
    ctx.lineTo(0.18 * ppu, 0.05 * ppu);
    ctx.lineTo(0.22 * ppu, -0.62 * ppu);
    ctx.lineTo(-0.22 * ppu, -0.62 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Burgundy double-breasted waistcoat & gold brass buttons
    ctx.fillStyle = vestFill;
    ctx.fillRect(dir > 0 ? 0.02 * ppu : -0.17 * ppu, -0.52 * ppu, 0.15 * ppu, 0.48 * ppu);
    ctx.fillStyle = p.isPhantom ? 'rgba(242,248,255,0.6)' : '#ece6d8';
    ctx.fillRect(dir > 0 ? 0.04 * ppu : -0.15 * ppu, -0.62 * ppu, 0.11 * ppu, 0.14 * ppu);
    ctx.fillStyle = goldCol;
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      ctx.arc(dir * 0.1 * ppu, (-0.12 - b * 0.11) * ppu, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shoulder mantle / Victorian capelet catching rim light
    ctx.fillStyle = coatFill;
    ctx.beginPath();
    ctx.moveTo(-0.27 * ppu, -0.62 * ppu);
    ctx.lineTo(0.24 * ppu, -0.62 * ppu);
    ctx.lineTo(0.18 * ppu, -0.35 * ppu);
    ctx.quadraticCurveTo(0, -0.28 * ppu, -0.32 * ppu, -0.34 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Rim highlight on shoulder
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-0.25 * ppu, -0.61 * ppu);
    ctx.lineTo(0.22 * ppu, -0.61 * ppu);
    ctx.stroke();

    // 5. Head, Silver Gentleman Hair, Mustache, Glinting Gold Monocle + Chain & Tall Black Top Hat!
    ctx.save();
    ctx.translate(0, -0.76 * ppu);
    ctx.rotate(dir * pose.headTilt);

    // Sculpted profile head
    ctx.fillStyle = skinFill;
    ctx.beginPath();
    ctx.ellipse(dir * 0.02 * ppu, 0, 0.14 * ppu, 0.155 * ppu, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Swept distinguished silver hair & neat mustache/goatee
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(-dir * 0.055 * ppu, -0.02 * ppu, 0.125 * ppu, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dir * 0.04 * ppu, 0.045 * ppu);
    ctx.quadraticCurveTo(dir * 0.14 * ppu, 0.03 * ppu, dir * 0.18 * ppu, 0.07 * ppu);
    ctx.lineTo(dir * 0.06 * ppu, 0.08 * ppu);
    ctx.closePath();
    ctx.fill();

    // Glinting Gold-Rimmed Monocle + Fine Gold Chain!
    const mox = dir * 0.095 * ppu;
    const moy = -0.015 * ppu;
    ctx.strokeStyle = goldCol;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(mox, moy, 0.044 * ppu, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 246, 210, 0.34)';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mox, moy + 0.044 * ppu);
    ctx.quadraticCurveTo(mox + dir * 0.04 * ppu, 0.14 * ppu, dir * 0.03 * ppu, 0.22 * ppu);
    ctx.stroke();

    // Animated monocle star-lens gleam!
    if (!p.isPhantom) {
      const glintLen = (0.1 + 0.04 * Math.sin(p.realElapsed * 3.2) + p.monocleFlash * 0.45) * ppu;
      ctx.strokeStyle = 'rgba(255, 246, 206, 0.92)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mox - glintLen, moy);
      ctx.lineTo(mox + glintLen, moy);
      ctx.moveTo(mox, moy - glintLen);
      ctx.lineTo(mox, moy + glintLen);
      ctx.stroke();
    }

    // Iconic Tall Black Victorian Top Hat with Crimson Silk Band & Bronze Clasp!
    ctx.save();
    ctx.translate(0, -0.11 * ppu);
    ctx.rotate(-dir * 0.055);
    ctx.fillStyle = p.isPhantom ? 'rgba(195,212,228,0.5)' : '#10141e';
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.2;
    // Curved brim
    ctx.beginPath();
    ctx.moveTo(-0.26 * ppu, 0);
    ctx.quadraticCurveTo(0, -0.05 * ppu, 0.26 * ppu, 0);
    ctx.quadraticCurveTo(0, 0.03 * ppu, -0.26 * ppu, 0);
    ctx.fill();
    ctx.stroke();
    // Gently flared stove-pipe crown
    ctx.beginPath();
    ctx.moveTo(-0.145 * ppu, -0.01 * ppu);
    ctx.lineTo(-0.172 * ppu, -0.39 * ppu);
    ctx.lineTo(0.172 * ppu, -0.39 * ppu);
    ctx.lineTo(0.145 * ppu, -0.01 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crimson ribbon band & brass clasp
    ctx.fillStyle = vestFill;
    ctx.fillRect(-0.152 * ppu, -0.095 * ppu, 0.304 * ppu, 0.068 * ppu);
    ctx.fillStyle = goldCol;
    ctx.fillRect(dir * 0.08 * ppu - 3, -0.088 * ppu, 6, 6);
    // Subtle top rim-light on crown edge
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-0.16 * ppu, -0.38 * ppu);
    ctx.lineTo(0.16 * ppu, -0.38 * ppu);
    ctx.stroke();
    ctx.restore();
    ctx.restore(); // end head

    ctx.restore(); // end torso

    // 6. Right Fencing Arm + Articulated Black Mithril Umbrella + Concealed Silver Rapier!
    if (p.action !== 'skiff') {
      const upLen = 0.34 * ppu;
      const foLen = 0.32 * ppu;
      let handSx: number;
      let handSy: number;
      const uAng = Number.isFinite(pose.umbrellaWorldAngle) ? pose.umbrellaWorldAngle : -Math.PI * 0.5;

      if (p.guardState !== 'closed' || p.isGliding || p.action === 'heavy_thrust' || p.action.startsWith('attack')) {
        // Point arm naturally toward aimed/attacking umbrella axis (prevents awkward elbow twisting!)
        const ext = p.action === 'heavy_thrust' ? 0.64 * ppu : 0.52 * ppu;
        const elbowX = shSx + Math.cos(uAng) * ext * 0.52;
        const elbowY = shSy + Math.sin(uAng) * ext * 0.52 + 0.05 * ppu;
        handSx = shSx + Math.cos(uAng) * ext;
        handSy = shSy + Math.sin(uAng) * ext;

        ctx.strokeStyle = inkCol;
        ctx.lineWidth = 0.145 * ppu + 3.2;
        ctx.beginPath();
        ctx.moveTo(shSx + dir * 0.04 * ppu, shSy + 0.06 * ppu);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(handSx, handSy);
        ctx.stroke();
        ctx.strokeStyle = coatFill;
        ctx.lineWidth = 0.13 * ppu;
        ctx.stroke();
      } else {
        const a1 = leanCanvas + dir * pose.umbShoulderA;
        const ex = shSx + Math.sin(a1) * upLen;
        const ey = shSy + Math.cos(a1) * upLen;
        const a2 = a1 + dir * pose.umbElbowBend;
        handSx = ex + Math.sin(a2) * foLen;
        handSy = ey + Math.cos(a2) * foLen;

        ctx.strokeStyle = inkCol;
        ctx.lineWidth = 0.145 * ppu + 3.2;
        ctx.beginPath();
        ctx.moveTo(shSx + dir * 0.04 * ppu, shSy + 0.06 * ppu);
        ctx.lineTo(ex, ey);
        ctx.lineTo(handSx, handSy);
        ctx.stroke();
        ctx.strokeStyle = coatFill;
        ctx.lineWidth = 0.13 * ppu;
        ctx.stroke();
      }

      // Gloved right hand
      ctx.fillStyle = p.isPhantom ? 'rgba(225,238,248,0.65)' : '#12151d';
      ctx.beginPath();
      ctx.arc(handSx, handSy, 0.062 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Articulated Black Mithril Umbrella + Concealed Silver Rapier Edge
      const open = clamp(p.umbrellaOpenAmount, 0, 1);
      const shaftLen = 1.24 * ppu;

      ctx.save();
      ctx.translate(handSx, handSy);
      ctx.rotate(uAng);

      // Curved mahogany crook handle & brass collar
      ctx.strokeStyle = '#1d1616';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(-0.08 * ppu, 0.045 * ppu, 0.065 * ppu, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = goldCol;
      ctx.fillRect(0.04 * ppu, -3.5, 6, 7);

      // Mithril shaft
      ctx.strokeStyle = p.isPhantom ? 'rgba(228,238,248,0.75)' : '#171c26';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shaftLen, 0);
      ctx.stroke();

      // Concealed gleaming silver rapier spearhead tip!
      const isAtk = p.action.startsWith('attack') || p.action === 'heavy_thrust';
      const bladeLen = (p.action === 'heavy_thrust' ? 0.56 : isAtk ? 0.42 : 0.22) * ppu;
      ctx.fillStyle = '#f2f7fc';
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(shaftLen, -3.6);
      ctx.lineTo(shaftLen + bladeLen, 0);
      ctx.lineTo(shaftLen, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Smoothly Unfurling 8-Rib Gothic Mithril Canopy (0.22s windup -> full dome!)
      const canopyR = (0.085 + open * 0.82) * ppu;
      const canopyDepth = (0.72 - open * 0.36) * ppu;
      const tipX = shaftLen;
      const rimX = shaftLen - canopyDepth;

      ctx.fillStyle = p.isPhantom ? 'rgba(205, 222, 236, 0.45)' : '#121824';
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tipX, 0);
      ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
      // Scalloped Victorian Gothic umbrella canopy trailing edge!
      ctx.quadraticCurveTo(rimX + canopyDepth * 0.22, -canopyR * 0.48, rimX + canopyDepth * 0.08, -canopyR * 0.24);
      ctx.quadraticCurveTo(rimX + canopyDepth * 0.24, 0, rimX + canopyDepth * 0.08, canopyR * 0.24);
      ctx.quadraticCurveTo(rimX + canopyDepth * 0.22, canopyR * 0.48, rimX, canopyR);
      ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, canopyR * 0.92, tipX, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate internal bronze/silver canopy ribs & upper rain-wet specular highlight!
      if (open > 0.15) {
        ctx.strokeStyle = 'rgba(202, 174, 122, 0.55)';
        ctx.lineWidth = 1.3;
        for (const f of [-0.55, 0, 0.55]) {
          ctx.beginPath();
          ctx.moveTo(tipX, 0);
          ctx.quadraticCurveTo(tipX - canopyDepth * 0.35, canopyR * f * 0.72, rimX + canopyDepth * 0.08, canopyR * f);
          ctx.stroke();
        }
        // Subtle wet silver highlight along outer top curve (catches rain!)
        ctx.strokeStyle = 'rgba(235, 244, 252, 0.42)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
        ctx.stroke();
      }

      // Subtle silver guard-ready shimmer arc ONLY when fully locked in Active Guard (>= 0.22s)
      if (p.guardState === 'active') {
        ctx.strokeStyle = 'rgba(232, 242, 252, 0.55)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(rimX + canopyDepth * 0.15, 0, canopyR * 1.05, -0.92, 0.92);
        ctx.stroke();
      }

      ctx.restore();

      // Export exact safe world-space umbrella canopy dome coordinates for physical rain deflection!
      if (open > 0.55) {
        const canopyOffsetM = 0.96;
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
    } else {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
    }

    ctx.restore();
  }
}
