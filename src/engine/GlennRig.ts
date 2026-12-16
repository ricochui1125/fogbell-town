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
  frontHipA: number;
  frontKneeBend: number;
  rearHipA: number;
  rearKneeBend: number;
  offShoulderA: number;
  offElbowBend: number;
  umbShoulderA: number;
  umbElbowBend: number;
  umbrellaWorldAngle: number;
  umbrellaLiftOffset: number; // vertical hand lift for deliberate E stomp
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
 * Refined High-DPI Articulated 2D Rig for Glenn Winston matching the attached reference art:
 * - Tall, slender aristocratic Victorian proportions & flowing split frock coattails
 * - Small, realistic thin gold-rimmed monocle with subtle pinpoint glint (NO oversized white disc!)
 * - Dignified gentlemanly walk cycle: closed umbrella held rock-steady & poised at his side (ZERO jiggling!)
 * - Clean obsidian-black inverted umbrella skiff with translucent rain-parting air slipstream (ZERO yellow lines!)
 * - Deliberate, readable ~0.48s umbrella lift & cobblestone ground-stomp animation for `E` Time Stop!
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
    const spdRatio = clamp(Math.abs(p.vx) / 7.2, 0, 1);
    const safeAim = clamp(p.umbrellaAimAngle, 0.04, Math.PI - 0.04);

    // Upright, poised aristocratic idle stance (matching reference silhouette!)
    const breathe = Math.sin(p.realElapsed * 1.9);
    const pose: JointPose = {
      hipY: 0.94 + breathe * 0.012,
      hipX: 0,
      torsoLean: 0.015 + breathe * 0.008,
      headTilt: -breathe * 0.01,
      frontHipA: 0.06,
      frontKneeBend: 0.05,
      rearHipA: -0.07,
      rearKneeBend: 0.04,
      offShoulderA: -0.18 - breathe * 0.015,
      offElbowBend: 0.38,
      umbShoulderA: 0.22,
      umbElbowBend: 0.14,
      umbrellaWorldAngle: Math.PI * 0.5 - dir * 0.16,
      umbrellaLiftOffset: 0,
    };

    if (p.action === 'skiff') {
      // Poised standing stance gliding atop the inverted black mithril umbrella skiff
      pose.hipY = 0.94 + Math.sin(p.realElapsed * 8.5) * 0.022;
      pose.torsoLean = p.skiffPhase === 'return' ? -0.1 : 0.12;
      pose.frontHipA = 0.26;
      pose.frontKneeBend = 0.22;
      pose.rearHipA = -0.28;
      pose.rearKneeBend = 0.16;
      pose.offShoulderA = -0.58;
      pose.offElbowBend = 0.34;
      pose.umbShoulderA = 0.36;
      pose.umbElbowBend = 0.3;
      pose.umbrellaWorldAngle = Math.PI * 0.5;
      return pose;
    }

    if (p.action === 'timestop_cast') {
      // REQUIREMENT #4: Deliberate, clearly readable umbrella lift & cobblestone ground-stomp!
      // 0.00 -> 0.38 (0..0.27s): Dignified high lift anticipation
      // 0.38 -> 0.67 (0.27..0.48s): Authoritative vertical downward plant / stomp onto cobblestones!
      // 0.67 -> 1.00 (0.48..0.72s): Firm grounded hold while monochrome shockwave expands
      if (prog < 0.38) {
        const t = prog / 0.38;
        const ease = 1 - Math.pow(1 - t, 2.2);
        pose.hipY = lerp(0.94, 0.97, ease);
        pose.torsoLean = lerp(0.015, -0.08, ease);
        pose.headTilt = lerp(0, -0.06, ease);
        pose.frontHipA = lerp(0.06, 0.2, ease);
        pose.frontKneeBend = lerp(0.05, 0.16, ease);
        pose.rearHipA = lerp(-0.07, -0.18, ease);
        pose.offShoulderA = lerp(-0.18, -0.52, ease);
        pose.offElbowBend = lerp(0.38, 1.05, ease); // left hand tucked aristocratically behind back
        pose.umbShoulderA = lerp(0.22, 1.05, ease);
        pose.umbElbowBend = lerp(0.14, 0.42, ease);
        pose.umbrellaWorldAngle = Math.PI * 0.5; // strictly vertical shaft!
        pose.umbrellaLiftOffset = lerp(0, 0.58, ease);
      } else if (prog < 0.67) {
        const t = (prog - 0.38) / 0.29;
        const slam = t * t * (3 - 2 * t);
        pose.hipY = lerp(0.97, 0.85, slam);
        pose.torsoLean = lerp(-0.08, 0.1, slam);
        pose.headTilt = lerp(-0.06, 0.08, slam);
        pose.frontHipA = lerp(0.2, 0.34, slam);
        pose.frontKneeBend = lerp(0.16, 0.38, slam);
        pose.rearHipA = lerp(-0.18, -0.26, slam);
        pose.offShoulderA = -0.52;
        pose.offElbowBend = 1.05;
        pose.umbShoulderA = lerp(1.05, 0.54, slam);
        pose.umbElbowBend = lerp(0.42, 0.08, slam);
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = lerp(0.58, -0.04, slam);
      } else {
        const t = (prog - 0.67) / 0.33;
        pose.hipY = lerp(0.85, 0.93, t);
        pose.torsoLean = lerp(0.1, 0.03, t);
        pose.headTilt = lerp(0.08, 0.02, t);
        pose.frontHipA = lerp(0.34, 0.14, t);
        pose.frontKneeBend = lerp(0.38, 0.12, t);
        pose.rearHipA = lerp(-0.26, -0.12, t);
        pose.offShoulderA = -0.52;
        pose.offElbowBend = 1.02;
        pose.umbShoulderA = 0.54;
        pose.umbElbowBend = 0.1;
        pose.umbrellaWorldAngle = Math.PI * 0.5;
        pose.umbrellaLiftOffset = -0.02;
      }
      return pose;
    }

    if (p.action === 'attack1') {
      if (prog < 0.22) {
        const t = prog / 0.22;
        pose.hipY = lerp(0.94, 0.82, t);
        pose.hipX = lerp(0, -0.14, t);
        pose.torsoLean = lerp(0.015, -0.16, t);
        pose.frontHipA = lerp(0.06, 0.42, t);
        pose.frontKneeBend = lerp(0.05, 0.58, t);
        pose.rearHipA = lerp(-0.07, -0.34, t);
        pose.offShoulderA = lerp(-0.18, 0.58, t);
        pose.umbShoulderA = lerp(0.22, -1.15, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.5, -1.9, t) : lerp(Math.PI - 0.5, Math.PI + 1.9, t);
      } else if (prog < 0.66) {
        const t = (prog - 0.22) / 0.44;
        const snap = 1 - Math.pow(1 - t, 3);
        pose.hipY = 0.84;
        pose.hipX = lerp(-0.14, 0.32, snap);
        pose.torsoLean = lerp(-0.16, 0.24, snap);
        pose.frontHipA = lerp(0.42, 0.66, snap);
        pose.frontKneeBend = lerp(0.58, 0.7, snap);
        pose.rearHipA = lerp(-0.34, -0.6, snap);
        pose.rearKneeBend = 0.1;
        pose.offShoulderA = lerp(0.58, -1.02, snap);
        pose.offElbowBend = 0.22;
        pose.umbShoulderA = lerp(-1.15, 1.55, snap);
        pose.umbElbowBend = 0.05;
        const sweep = lerp(-1.55, 0.38, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.84, 0.94, t);
        pose.hipX = lerp(0.32, 0, t);
        pose.torsoLean = lerp(0.24, 0.015, t);
        pose.frontHipA = lerp(0.66, 0.06, t);
        pose.frontKneeBend = lerp(0.7, 0.05, t);
        pose.rearHipA = lerp(-0.6, -0.07, t);
        pose.offShoulderA = lerp(-1.02, -0.18, t);
        pose.umbShoulderA = lerp(1.55, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.38, 1.38, t) : lerp(Math.PI - 0.38, Math.PI - 1.38, t);
      }
      return pose;
    }

    if (p.action === 'attack2') {
      if (prog < 0.2) {
        const t = prog / 0.2;
        pose.hipY = lerp(0.94, 0.76, t);
        pose.torsoLean = lerp(0.015, 0.2, t);
        pose.frontHipA = lerp(0.06, 0.52, t);
        pose.frontKneeBend = lerp(0.05, 0.7, t);
        pose.rearHipA = lerp(-0.07, -0.44, t);
        pose.offShoulderA = -0.72 * t;
        pose.umbShoulderA = 0.85 * t;
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.5, 0.95, t) : lerp(Math.PI - 0.5, Math.PI - 0.95, t);
      } else if (prog < 0.66) {
        const t = (prog - 0.2) / 0.46;
        const snap = 1 - Math.pow(1 - t, 3);
        pose.hipY = lerp(0.76, 0.99, snap);
        pose.hipX = 0.24 * snap;
        pose.torsoLean = lerp(0.2, -0.12, snap);
        pose.frontHipA = lerp(0.52, 0.26, snap);
        pose.frontKneeBend = lerp(0.7, 0.2, snap);
        pose.rearHipA = -0.36;
        pose.offShoulderA = -0.9;
        pose.umbShoulderA = lerp(0.85, 2.2, snap);
        pose.umbElbowBend = 0.06;
        const sweep = lerp(0.92, -1.16, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.66) / 0.34;
        pose.hipY = lerp(0.99, 0.94, t);
        pose.torsoLean = lerp(-0.12, 0.015, t);
        pose.umbShoulderA = lerp(2.2, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(-1.16, 1.38, t) : lerp(Math.PI + 1.16, Math.PI - 1.38, t);
      }
      return pose;
    }

    if (p.action === 'attack3') {
      if (prog < 0.22) {
        const t = prog / 0.22;
        pose.hipY = lerp(0.94, 0.76, t);
        pose.hipX = -0.18 * t;
        pose.torsoLean = -0.16 * t;
        pose.frontHipA = 0.5 * t;
        pose.frontKneeBend = 0.68 * t;
        pose.rearHipA = -0.46 * t;
        pose.offShoulderA = 0.68 * t;
        pose.umbShoulderA = -1.25 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -2.15 : Math.PI + 2.15;
      } else if (prog < 0.68) {
        const t = (prog - 0.22) / 0.46;
        const snap = 1 - Math.pow(1 - t, 3.2);
        pose.hipY = 0.8;
        pose.hipX = lerp(-0.18, 0.38, snap);
        pose.torsoLean = lerp(-0.16, 0.28, snap);
        pose.frontHipA = 0.72 * snap;
        pose.frontKneeBend = 0.76 * snap;
        pose.rearHipA = -0.7 * snap;
        pose.rearKneeBend = 0.06;
        pose.offShoulderA = -1.2 * snap;
        pose.offElbowBend = 0.14;
        pose.umbShoulderA = lerp(-1.25, 1.65, snap);
        pose.umbElbowBend = 0.04;
        const sweep = lerp(-1.85, 0.18, snap);
        pose.umbrellaWorldAngle = dir > 0 ? sweep : Math.PI - sweep;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.8, 0.94, t);
        pose.hipX = lerp(0.38, 0, t);
        pose.torsoLean = lerp(0.28, 0.015, t);
        pose.frontHipA = lerp(0.72, 0.06, t);
        pose.frontKneeBend = lerp(0.76, 0.05, t);
        pose.rearHipA = lerp(-0.7, -0.07, t);
        pose.offShoulderA = lerp(-1.2, -0.18, t);
        pose.umbShoulderA = lerp(1.65, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0.18, 1.38, t) : lerp(Math.PI - 0.18, Math.PI - 1.38, t);
      }
      return pose;
    }

    if (p.action === 'heavy_thrust') {
      if (prog < 0.16) {
        const t = prog / 0.16;
        pose.hipY = lerp(0.94, 0.74, t);
        pose.hipX = -0.16 * t;
        pose.torsoLean = -0.1 * t;
        pose.frontHipA = 0.45 * t;
        pose.frontKneeBend = 0.65 * t;
        pose.rearHipA = -0.45 * t;
        pose.rearKneeBend = 0.66 * t;
        pose.offShoulderA = 0.38 * t;
        pose.umbShoulderA = 0.6 * t;
        pose.umbElbowBend = 1.2 * t;
        pose.umbrellaWorldAngle = dir > 0 ? -0.12 : Math.PI + 0.12;
      } else if (prog < 0.68) {
        const t = (prog - 0.16) / 0.52;
        const snap = 1 - Math.pow(1 - t, 3.5);
        pose.hipY = 0.72;
        pose.hipX = lerp(-0.16, 0.52, snap);
        pose.torsoLean = 0.25 * snap;
        pose.frontHipA = 0.82 * snap;
        pose.frontKneeBend = 0.86 * snap;
        pose.rearHipA = -0.8 * snap;
        pose.rearKneeBend = 0.05;
        pose.offShoulderA = -1.45 * snap;
        pose.offElbowBend = 0.08;
        pose.umbShoulderA = 1.57 * snap;
        pose.umbElbowBend = 0.02;
        pose.umbrellaWorldAngle = dir > 0 ? 0 : Math.PI;
      } else {
        const t = (prog - 0.68) / 0.32;
        pose.hipY = lerp(0.72, 0.94, t);
        pose.hipX = lerp(0.52, 0, t);
        pose.torsoLean = lerp(0.25, 0.015, t);
        pose.frontHipA = lerp(0.82, 0.06, t);
        pose.frontKneeBend = lerp(0.86, 0.05, t);
        pose.rearHipA = lerp(-0.8, -0.07, t);
        pose.offShoulderA = lerp(-1.45, -0.18, t);
        pose.umbShoulderA = lerp(1.57, 0.22, t);
        pose.umbrellaWorldAngle = dir > 0 ? lerp(0, 1.38, t) : lerp(Math.PI, Math.PI - 1.38, t);
      }
      return pose;
    }

    if (p.guardState !== 'closed' || p.isGliding) {
      const localAim = dir > 0 ? safeAim : Math.PI - safeAim;
      const clampedLocal = clamp(localAim, 0.04, Math.PI - 0.04);
      const upBias = Math.sin(clampedLocal);

      pose.hipY = p.isGrounded ? 0.86 + upBias * 0.06 : 0.94;
      pose.torsoLean = (0.45 - upBias) * 0.14;
      pose.headTilt = -(upBias - 0.45) * 0.15;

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
        pose.frontHipA = 0.34;
        pose.frontKneeBend = 0.38;
        pose.rearHipA = -0.34;
        pose.rearKneeBend = 0.22;
      }

      pose.offShoulderA = -0.42;
      pose.offElbowBend = 0.7;
      pose.umbShoulderA = clampedLocal + Math.PI * 0.5;
      pose.umbElbowBend = 0.05;
      pose.umbrellaWorldAngle = -safeAim;
      return pose;
    }

    if (!p.isGrounded) {
      pose.hipY = 0.94;
      pose.torsoLean = clamp(p.vy * 0.012, -0.1, 0.12);
      pose.frontHipA = p.vy > 0 ? 0.5 : 0.22;
      pose.frontKneeBend = p.vy > 0 ? 0.72 : 0.42;
      pose.rearHipA = p.vy > 0 ? -0.24 : -0.15;
      pose.rearKneeBend = 0.28;
      pose.offShoulderA = -0.45;
      pose.offElbowBend = 0.38;
      // Steady sword-carry poise even mid-jump!
      pose.umbShoulderA = -0.18;
      pose.umbElbowBend = 0.18;
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * 0.48;
      return pose;
    }

    if (spdRatio > 0.05) {
      // REQUIREMENT #3: Dignified, unhurried aristocratic gentleman's stride!
      // Fluid knee bend & upright posture, and umbrella held ROCK-STEADY at his side like a sheathed sword (ZERO jiggling!)
      const stride = Math.sin(p.walkPhase) * 0.48 * spdRatio;
      pose.hipY = 0.94 + Math.abs(Math.sin(p.walkPhase)) * 0.028 * spdRatio;
      pose.torsoLean = 0.048 * spdRatio;
      pose.headTilt = -0.015 * spdRatio;

      pose.frontHipA = stride;
      pose.frontKneeBend = 0.08 + Math.max(0, Math.cos(p.walkPhase)) * 0.5 * spdRatio;
      pose.rearHipA = -stride;
      pose.rearKneeBend = 0.08 + Math.max(0, -Math.cos(p.walkPhase)) * 0.5 * spdRatio;

      // Subtle gentlemanly off-arm balance
      pose.offShoulderA = -0.16 - Math.sin(p.walkPhase) * 0.16 * spdRatio;
      pose.offElbowBend = 0.36;

      // ZERO umbrella jiggling: held steadily poised at his side angled smoothly backward like a Victorian swordsman!
      pose.umbShoulderA = lerp(0.22, -0.14, spdRatio);
      pose.umbElbowBend = lerp(0.14, 0.18, spdRatio);
      pose.umbrellaWorldAngle = Math.PI * 0.5 + dir * lerp(-0.16, 0.44, spdRatio);
    }

    return pose;
  }

  public draw(
    ctx: CanvasRenderingContext2D,
    p: GlennRenderParams,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    // SPACE Water-Shift Dodge: Glenn dissolves completely into clear rainwater droplets & streaks!
    if (p.isDissolvedDodge) {
      this.lastShield = { active: false, centerX: p.x, centerY: p.y + 1.5, radius: 0, aimAngle: p.umbrellaAimAngle };
      return;
    }

    const pose = this.computePose(p);
    const dir = p.facing;
    const skiffLift = p.action === 'skiff' ? 0.38 : 0;
    const [baseSx, baseSy] = toScreen(p.x, p.y + skiffLift);
    const [groundSx, groundSy] = toScreen(p.x, 0);

    // Subtle ground contact shadow strictly anchored at groundY = 0
    ctx.save();
    const shadowScale = clamp(1 - (p.y + skiffLift) * 0.12, 0.35, 1);
    ctx.fillStyle = `rgba(5, 8, 14, ${p.isPhantom ? 0.12 : 0.48 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(groundSx, groundSy + 4, 0.38 * ppu * shadowScale, 0.09 * ppu * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Q Aqueous Phantom Form: ghostly translucent silhouette
    if (p.isPhantom) {
      ctx.globalAlpha = 0.28 + 0.06 * Math.sin(p.realElapsed * 7);
    }

    // S Umbrella Skiff: sleek obsidian black inverted umbrella with clean pale-silver air-parting edge (ZERO yellow lines!)
    if (p.action === 'skiff') {
      ctx.save();
      ctx.translate(baseSx, baseSy + 0.22 * ppu);
      ctx.fillStyle = p.isPhantom ? 'rgba(205,220,234,0.4)' : '#10151f';
      ctx.strokeStyle = p.isPhantom ? 'rgba(240,248,255,0.75)' : INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-0.92 * ppu, -0.14 * ppu);
      ctx.quadraticCurveTo(0, 0.36 * ppu, 0.92 * ppu, -0.14 * ppu);
      ctx.quadraticCurveTo(0, 0.04 * ppu, -0.92 * ppu, -0.14 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle wet rain-silver rim & dark gunmetal prow shaft (NO yellow lines!)
      ctx.strokeStyle = 'rgba(218, 232, 246, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-0.84 * ppu, -0.1 * ppu);
      ctx.quadraticCurveTo(0, 0.26 * ppu, 0.84 * ppu, -0.1 * ppu);
      ctx.stroke();

      ctx.strokeStyle = '#252c38';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0.14 * ppu);
      ctx.lineTo(dir * 0.96 * ppu, -0.2 * ppu);
      ctx.stroke();

      // Clean translucent air-current bow wave parting around the skiff prow
      const travelDir = p.skiffPhase === 'return' ? -dir : dir;
      ctx.strokeStyle = 'rgba(226, 238, 250, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(travelDir * 1.12 * ppu, -0.05 * ppu);
      ctx.quadraticCurveTo(travelDir * 0.45 * ppu, 0.34 * ppu, -travelDir * 0.85 * ppu, 0.18 * ppu);
      ctx.stroke();
      ctx.restore();
    }

    // Core joint positions (slender refined Victorian gentleman proportions matching reference!)
    const hipSx = baseSx + dir * pose.hipX * ppu;
    const hipSy = baseSy - pose.hipY * ppu;
    const torsoH = 0.6 * ppu;
    const leanCanvas = dir * pose.torsoLean;
    const shSx = hipSx + Math.sin(leanCanvas) * torsoH;
    const shSy = hipSy - Math.cos(leanCanvas) * torsoH;

    const coatFill = p.isPhantom ? 'rgba(210, 224, 238, 0.55)' : '#171c26';
    const coatDark = p.isPhantom ? 'rgba(182, 200, 218, 0.45)' : '#0f131b';
    const rimStroke = p.isPhantom ? 'rgba(248, 252, 255, 0.88)' : 'rgba(210, 222, 238, 0.28)';
    const inkCol = p.isPhantom ? 'rgba(232, 242, 252, 0.72)' : INK;
    const vestFill = p.isPhantom ? 'rgba(218, 230, 242, 0.5)' : '#441620';
    const skinFill = p.isPhantom ? 'rgba(225, 235, 245, 0.55)' : '#d9c0ac';
    const hairFill = p.isPhantom ? 'rgba(240, 246, 252, 0.68)' : '#cfd6e0';
    const goldCol = p.isPhantom ? 'rgba(242, 246, 252, 0.8)' : '#c9aa6c';

    const drawLeg = (hipAng: number, kneeBend: number, isRear: boolean) => {
      const thighLen = 0.47 * ppu;
      const shinLen = 0.47 * ppu;
      const a1 = dir * hipAng;
      const kx = hipSx + Math.sin(a1) * thighLen;
      const ky = hipSy + Math.cos(a1) * thighLen;
      const a2 = a1 - dir * kneeBend;
      const ax = kx + Math.sin(a2) * shinLen;
      const ay = Math.min(baseSy, ky + Math.cos(a2) * shinLen);

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 0.155 * ppu + 3.0;
      ctx.beginPath();
      ctx.moveTo(hipSx, hipSy);
      ctx.lineTo(kx, ky);
      ctx.lineTo(ax, ay);
      ctx.stroke();

      ctx.strokeStyle = isRear ? coatDark : coatFill;
      ctx.lineWidth = 0.14 * ppu;
      ctx.stroke();

      // Polished slender Victorian leather boot
      ctx.fillStyle = isRear ? '#0d1016' : '#141820';
      if (p.isPhantom) ctx.fillStyle = 'rgba(205,222,236,0.5)';
      ctx.beginPath();
      ctx.moveTo(ax - dir * 0.06 * ppu, ay - 0.08 * ppu);
      ctx.lineTo(ax + dir * 0.21 * ppu, ay - 0.03 * ppu);
      ctx.lineTo(ax + dir * 0.19 * ppu, ay + 0.02 * ppu);
      ctx.lineTo(ax - dir * 0.08 * ppu, ay + 0.02 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    };

    // 1. Rear Leg & Off-Hand
    drawLeg(pose.rearHipA, pose.rearKneeBend, true);
    {
      const upLen = 0.33 * ppu;
      const foLen = 0.31 * ppu;
      const a1 = leanCanvas + dir * pose.offShoulderA;
      const ex = shSx + Math.sin(a1) * upLen;
      const ey = shSy + Math.cos(a1) * upLen;
      const a2 = a1 + dir * pose.offElbowBend;
      const hx = ex + Math.sin(a2) * foLen;
      const hy = ey + Math.cos(a2) * foLen;

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 0.12 * ppu + 2.8;
      ctx.beginPath();
      ctx.moveTo(shSx - dir * 0.03 * ppu, shSy + 0.05 * ppu);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = coatDark;
      ctx.lineWidth = 0.105 * ppu;
      ctx.stroke();
      ctx.fillStyle = p.isPhantom ? 'rgba(225,238,248,0.65)' : '#12151d';
      ctx.beginPath();
      ctx.arc(hx, hy, 0.052 * ppu, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Flowing Tapered Split Victorian Coat-Tails (matching reference silhouette!)
    const tailWave = clamp(p.tailAngle, -1.0, 0.65);
    const flutter = Math.sin(p.realElapsed * 4.2) * 0.045;
    for (let layer = 0; layer < 2; layer++) {
      const lag = layer === 0 ? 1.0 : 0.72;
      const dragX = -dir * (0.28 + Math.abs(tailWave) * 0.85 * lag + flutter) * ppu;
      const liftY = (0.72 - Math.abs(tailWave) * 0.14 * lag) * ppu;

      ctx.fillStyle = layer === 0 ? coatDark : coatFill;
      ctx.beginPath();
      ctx.moveTo(hipSx - dir * 0.1 * ppu, hipSy - 0.04 * ppu);
      ctx.bezierCurveTo(
        hipSx + dragX * 0.45, hipSy + liftY * 0.45,
        hipSx + dragX * 0.85, hipSy + liftY * 0.8,
        hipSx + dragX, hipSy + liftY
      );
      ctx.lineTo(hipSx + dragX * 0.34 + dir * 0.03 * ppu, hipSy + liftY * 0.86);
      ctx.quadraticCurveTo(hipSx + dragX * 0.14, hipSy + liftY * 0.4, hipSx + dir * 0.06 * ppu, hipSy + 0.04 * ppu);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }

    // 3. Front Leg
    drawLeg(pose.frontHipA, pose.frontKneeBend, false);

    // 4. Slender Tailored Victorian Torso, Waistcoat & Crisp White Cravat
    ctx.save();
    ctx.translate(hipSx, hipSy);
    ctx.rotate(leanCanvas);

    ctx.fillStyle = coatFill;
    ctx.beginPath();
    ctx.moveTo(-0.145 * ppu, 0.04 * ppu);
    ctx.lineTo(0.145 * ppu, 0.04 * ppu);
    ctx.lineTo(0.185 * ppu, -0.6 * ppu);
    ctx.lineTo(-0.185 * ppu, -0.6 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Subtle burgundy waistcoat & crisp white gentleman's cravat
    ctx.fillStyle = vestFill;
    ctx.fillRect(dir > 0 ? 0.02 * ppu : -0.14 * ppu, -0.49 * ppu, 0.12 * ppu, 0.44 * ppu);
    ctx.fillStyle = p.isPhantom ? 'rgba(242,248,255,0.6)' : '#ece6d8';
    ctx.beginPath();
    ctx.moveTo(dir * 0.02 * ppu, -0.6 * ppu);
    ctx.lineTo(dir * 0.12 * ppu, -0.6 * ppu);
    ctx.lineTo(dir * 0.07 * ppu, -0.45 * ppu);
    ctx.closePath();
    ctx.fill();

    // Fine shoulder capelet catching rim light
    ctx.fillStyle = coatFill;
    ctx.beginPath();
    ctx.moveTo(-0.22 * ppu, -0.6 * ppu);
    ctx.lineTo(0.2 * ppu, -0.6 * ppu);
    ctx.lineTo(0.14 * ppu, -0.37 * ppu);
    ctx.quadraticCurveTo(0, -0.32 * ppu, -0.25 * ppu, -0.36 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.2 * ppu, -0.59 * ppu);
    ctx.lineTo(0.18 * ppu, -0.59 * ppu);
    ctx.stroke();

    // 5. Refined Head, Swept Silver Hair, Trim Beard/Mustache, SMALL SUBTLE MONOCLE & Tall Black Top Hat
    ctx.save();
    ctx.translate(0, -0.73 * ppu);
    ctx.rotate(dir * pose.headTilt);

    // Sculpted aristocratic head profile
    ctx.fillStyle = skinFill;
    ctx.beginPath();
    ctx.ellipse(dir * 0.02 * ppu, 0, 0.12 * ppu, 0.138 * ppu, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Swept distinguished silver hair, sideburn & neat mustache
    ctx.fillStyle = hairFill;
    ctx.beginPath();
    ctx.arc(-dir * 0.045 * ppu, -0.02 * ppu, 0.105 * ppu, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Neat silver mustache & chin trim
    ctx.beginPath();
    ctx.moveTo(dir * 0.04 * ppu, 0.045 * ppu);
    ctx.quadraticCurveTo(dir * 0.115 * ppu, 0.032 * ppu, dir * 0.148 * ppu, 0.062 * ppu);
    ctx.lineTo(dir * 0.05 * ppu, 0.072 * ppu);
    ctx.closePath();
    ctx.fill();

    // REQUIREMENT #2: SMALL, SUBTLE, REALISTIC THIN GOLD-RIMMED MONOCLE (NOT a giant white circle!)
    const mox = dir * 0.076 * ppu;
    const moy = -0.016 * ppu;
    const monR = 0.024 * ppu;
    ctx.fillStyle = 'rgba(255, 246, 214, 0.14)';
    ctx.beginPath();
    ctx.arc(mox, moy, monR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = goldCol;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Fine delicate gold monocle chain draping neatly to lapel
    ctx.strokeStyle = 'rgba(201, 170, 108, 0.62)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(mox, moy + monR);
    ctx.quadraticCurveTo(mox + dir * 0.02 * ppu, 0.1 * ppu, dir * 0.025 * ppu, 0.18 * ppu);
    ctx.stroke();

    // Tiny tasteful specular glint on lens corner (only flares brightly on monocleFlash!)
    if (!p.isPhantom) {
      ctx.fillStyle = 'rgba(255, 250, 230, 0.78)';
      ctx.beginPath();
      ctx.arc(mox + dir * monR * 0.35, moy - monR * 0.35, Math.max(1.0, 0.008 * ppu), 0, Math.PI * 2);
      ctx.fill();

      if (p.monocleFlash > 0.05) {
        const glintLen = p.monocleFlash * 0.34 * ppu;
        ctx.strokeStyle = `rgba(255, 244, 200, ${Math.min(0.95, p.monocleFlash * 1.4)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(mox - glintLen, moy);
        ctx.lineTo(mox + glintLen, moy);
        ctx.moveTo(mox, moy - glintLen);
        ctx.lineTo(mox, moy + glintLen);
        ctx.stroke();
      }
    }

    // Tall Classic Black Victorian Silk Top Hat (slender refined crown!)
    ctx.save();
    ctx.translate(0, -0.095 * ppu);
    ctx.rotate(-dir * 0.04);
    ctx.fillStyle = p.isPhantom ? 'rgba(195,212,228,0.5)' : '#10141e';
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-0.23 * ppu, 0);
    ctx.quadraticCurveTo(0, -0.042 * ppu, 0.23 * ppu, 0);
    ctx.quadraticCurveTo(0, 0.028 * ppu, -0.23 * ppu, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.125 * ppu, -0.01 * ppu);
    ctx.lineTo(-0.15 * ppu, -0.36 * ppu);
    ctx.lineTo(0.15 * ppu, -0.36 * ppu);
    ctx.lineTo(0.125 * ppu, -0.01 * ppu);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle dark satin band
    ctx.fillStyle = p.isPhantom ? 'rgba(218,230,242,0.5)' : '#252a36';
    ctx.fillRect(-0.13 * ppu, -0.08 * ppu, 0.26 * ppu, 0.055 * ppu);
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-0.14 * ppu, -0.35 * ppu);
    ctx.lineTo(0.14 * ppu, -0.35 * ppu);
    ctx.stroke();
    ctx.restore();
    ctx.restore(); // end head
    ctx.restore(); // end torso

    // 6. Right Fencing Arm + Steady Black Mithril Umbrella
    if (p.action !== 'skiff') {
      const upLen = 0.33 * ppu;
      const foLen = 0.31 * ppu;
      let handSx: number;
      let handSy: number;
      const uAng = Number.isFinite(pose.umbrellaWorldAngle) ? pose.umbrellaWorldAngle : -Math.PI * 0.5;

      if (p.guardState !== 'closed' || p.isGliding || p.action === 'heavy_thrust' || p.action.startsWith('attack')) {
        const ext = p.action === 'heavy_thrust' ? 0.62 * ppu : 0.5 * ppu;
        const elbowX = shSx + Math.cos(uAng) * ext * 0.52;
        const elbowY = shSy + Math.sin(uAng) * ext * 0.52 + 0.05 * ppu;
        handSx = shSx + Math.cos(uAng) * ext;
        handSy = shSy + Math.sin(uAng) * ext;

        ctx.strokeStyle = inkCol;
        ctx.lineWidth = 0.125 * ppu + 2.8;
        ctx.beginPath();
        ctx.moveTo(shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(handSx, handSy);
        ctx.stroke();
        ctx.strokeStyle = coatFill;
        ctx.lineWidth = 0.11 * ppu;
        ctx.stroke();
      } else {
        const a1 = leanCanvas + dir * pose.umbShoulderA;
        const ex = shSx + Math.sin(a1) * upLen;
        const ey = shSy + Math.cos(a1) * upLen - pose.umbrellaLiftOffset * 0.45 * ppu;
        const a2 = a1 + dir * pose.umbElbowBend;
        handSx = ex + Math.sin(a2) * foLen;
        handSy = ey + Math.cos(a2) * foLen - pose.umbrellaLiftOffset * 0.55 * ppu;

        // During deliberate E stomp impact hold, align hand so tip plants cleanly on groundY!
        if (p.action === 'timestop_cast') {
          handSx = baseSx + dir * 0.42 * ppu;
          handSy = baseSy - (1.28 + pose.umbrellaLiftOffset) * ppu;
          const elX = (shSx + handSx) * 0.5 - dir * 0.08 * ppu;
          const elY = (shSy + handSy) * 0.5 + 0.1 * ppu;
          ctx.strokeStyle = inkCol;
          ctx.lineWidth = 0.125 * ppu + 2.8;
          ctx.beginPath();
          ctx.moveTo(shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu);
          ctx.lineTo(elX, elY);
          ctx.lineTo(handSx, handSy);
          ctx.stroke();
          ctx.strokeStyle = coatFill;
          ctx.lineWidth = 0.11 * ppu;
          ctx.stroke();
        } else {
          ctx.strokeStyle = inkCol;
          ctx.lineWidth = 0.125 * ppu + 2.8;
          ctx.beginPath();
          ctx.moveTo(shSx + dir * 0.03 * ppu, shSy + 0.05 * ppu);
          ctx.lineTo(ex, ey);
          ctx.lineTo(handSx, handSy);
          ctx.stroke();
          ctx.strokeStyle = coatFill;
          ctx.lineWidth = 0.11 * ppu;
          ctx.stroke();
        }
      }

      // Gloved hand
      ctx.fillStyle = p.isPhantom ? 'rgba(225,238,248,0.65)' : '#12151d';
      ctx.beginPath();
      ctx.arc(handSx, handSy, 0.054 * ppu, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Articulated Black Mithril Umbrella + Concealed Silver Rapier Edge
      const open = clamp(p.umbrellaOpenAmount, 0, 1);
      const shaftLen = 1.18 * ppu;

      ctx.save();
      ctx.translate(handSx, handSy);
      ctx.rotate(uAng);

      // Curved mahogany crook handle & muted bronze collar
      ctx.strokeStyle = '#1c1515';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(-0.075 * ppu, 0.04 * ppu, 0.06 * ppu, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = goldCol;
      ctx.fillRect(0.04 * ppu, -3, 5, 6);

      // Mithril shaft
      ctx.strokeStyle = p.isPhantom ? 'rgba(228,238,248,0.75)' : '#171c26';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(shaftLen, 0);
      ctx.stroke();

      // Concealed gleaming silver rapier spearhead tip
      const isAtk = p.action.startsWith('attack') || p.action === 'heavy_thrust';
      const bladeLen = (p.action === 'heavy_thrust' ? 0.54 : isAtk ? 0.4 : 0.18) * ppu;
      ctx.fillStyle = '#e8f0f8';
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(shaftLen, -3.2);
      ctx.lineTo(shaftLen + bladeLen, 0);
      ctx.lineTo(shaftLen, 3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Smoothly Unfurling 8-Rib Gothic Mithril Canopy
      const canopyR = (0.08 + open * 0.82) * ppu;
      const canopyDepth = (0.7 - open * 0.35) * ppu;
      const tipX = shaftLen;
      const rimX = shaftLen - canopyDepth;

      ctx.fillStyle = p.isPhantom ? 'rgba(205, 222, 236, 0.45)' : '#121722';
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.2;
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
        ctx.strokeStyle = 'rgba(182, 162, 128, 0.44)';
        ctx.lineWidth = 1.2;
        for (const f of [-0.55, 0, 0.55]) {
          ctx.beginPath();
          ctx.moveTo(tipX, 0);
          ctx.quadraticCurveTo(tipX - canopyDepth * 0.35, canopyR * f * 0.72, rimX + canopyDepth * 0.08, canopyR * f);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(235, 244, 252, 0.42)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(tipX, 0);
        ctx.quadraticCurveTo(tipX - canopyDepth * 0.12, -canopyR * 0.92, rimX, -canopyR);
        ctx.stroke();
      }

      if (p.guardState === 'active') {
        ctx.strokeStyle = 'rgba(232, 242, 252, 0.55)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(rimX + canopyDepth * 0.15, 0, canopyR * 1.05, -0.92, 0.92);
        ctx.stroke();
      }

      ctx.restore();

      if (open > 0.55) {
        const canopyOffsetM = 0.92;
        const handWorldX = p.x + (handSx - baseSx) / ppu;
        const handWorldY = p.y + (baseSy - handSy) / ppu;
        const cx = handWorldX + Math.cos(uAng) * canopyOffsetM;
        const cy = handWorldY - Math.sin(uAng) * canopyOffsetM;
        this.lastShield = {
          active: Number.isFinite(cx) && Number.isFinite(cy),
          centerX: cx,
          centerY: Math.max(0.4, cy),
          radius: 0.9 * open,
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
