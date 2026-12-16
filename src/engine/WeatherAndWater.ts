import { AcousticEnvironment, UmbrellaShieldGeometry, WeatherMode } from '../types/game';

interface RainStreak {
  x: number; // ABSOLUTE world X meters (independent of camera/player!)
  y: number; // ABSOLUTE world Y meters above ground (0..14)
  speed: number;
  length: number;
  layer: 'mid' | 'fg';
  alpha: number;
}

interface MapleLeafParticle {
  x: number; // ABSOLUTE world X meters (freezes accurately in world space during Time Stop!)
  y: number; // ABSOLUTE world Y meters
  fg: boolean;
  size: number;
  rot: number;
  vRot: number;
  vx: number;
  vy: number;
  phase: number;
}

interface ClearWaterDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number;
  streak: boolean;
  alpha: number;
}

interface AirCurrentTrail {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  age: number;
  maxAge: number;
  alpha: number;
}

interface WaterRipple {
  x: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  alpha: number;
}

interface SlashVFX {
  x: number;
  y: number;
  facing: 1 | -1;
  step: number;
  heavy: boolean;
  age: number;
  duration: number;
  frozenInTimeStop: boolean;
  detonating: boolean;
}

interface CaneShockwave {
  x: number;
  age: number;
  duration: number;
}

/**
 * Manages:
 * - WORLD-ANCHORED diagonal pale-silver rain streaks & maple leaves:
 *     Every raindrop stores absolute world `(x, y)` independent of cameraX or Glenn's position!
 *     During Time Stop (`E`), raindrops freeze strictly at their world coordinates in mid-air
 *     and NEVER slide or follow Glenn as he walks or dashes across the plaza!
 * - Physical canopy collision & deflection leaving a dry shelter corridor beneath Glenn's open umbrella
 * - Subtle, nearly invisible clear rainwater droplets & streaks for SPACE dodge and Q phantom
 * - Clean translucent pale-silver air-current & rain-parting slipstreams for S Skiff Dash (ZERO yellow lines!)
 * - Crisp calligraphic silver-and-mist slash arcs & delayed Time-Stop detonation echoes
 */
export class WeatherAndWaterSystem {
  private readonly rain: RainStreak[] = [];
  private readonly leaves: MapleLeafParticle[] = [];
  private readonly droplets: ClearWaterDroplet[] = [];
  private readonly airTrails: AirCurrentTrail[] = [];
  private readonly ripples: WaterRipple[] = [];
  public readonly slashes: SlashVFX[] = [];
  private readonly shockwaves: CaneShockwave[] = [];

  private weaknessRing: { x: number; y: number; progress: number } | null = null;
  private readonly rainSlantSlope = -0.23;
  private rainRippleTimer = 0;
  private initializedWorldX = false;

  constructor() {
    for (let i = 0; i < 360; i++) {
      const fg = i < 78;
      this.rain.push({
        x: 191 + (Math.random() - 0.5) * 44,
        y: Math.random() * 14.5,
        speed: fg ? 19 + Math.random() * 7 : 14 + Math.random() * 6,
        length: fg ? 0.85 + Math.random() * 0.5 : 0.52 + Math.random() * 0.4,
        layer: fg ? 'fg' : 'mid',
        alpha: fg ? 0.24 + Math.random() * 0.12 : 0.17 + Math.random() * 0.11,
      });
    }

    for (let i = 0; i < 56; i++) {
      const fg = i < 14;
      this.leaves.push({
        x: 191 + (Math.random() - 0.5) * 40,
        y: 0.4 + Math.random() * 12.5,
        fg,
        size: fg ? 22 + Math.random() * 14 : 11 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 2.8,
        vx: -1.1 - Math.random() * 1.1,
        vy: -0.9 - Math.random() * 1.0,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public recenterWorldWeather(cameraX: number): void {
    this.initializedWorldX = true;
    for (const r of this.rain) {
      r.x = cameraX + (Math.random() - 0.5) * 44;
      r.y = Math.random() * 14.5;
    }
    for (const l of this.leaves) {
      l.x = cameraX + (Math.random() - 0.5) * 40;
      l.y = 0.5 + Math.random() * 12.5;
    }
  }

  public spawnRipple(x: number, maxRadius = 0.68, maxAge = 0.62, alpha = 0.28): void {
    if (!Number.isFinite(x)) return;
    if (this.ripples.length > 56) this.ripples.shift();
    this.ripples.push({ x, age: 0, maxAge, maxRadius, alpha });
  }

  public spawnClearDroplets(
    x: number,
    y: number,
    count: number,
    biasVx = 0,
    spread = 2.6,
    asMistStreak = false
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    for (let i = 0; i < count; i++) {
      if (this.droplets.length > 260) this.droplets.shift();
      this.droplets.push({
        x: x + (Math.random() - 0.5) * 0.45,
        y: Math.max(0.03, y + (Math.random() - 0.5) * 0.45),
        vx: biasVx + (Math.random() - 0.5) * spread * 1.9,
        vy: (asMistStreak ? 0.35 : 1.0) + Math.random() * spread * 1.15,
        age: 0,
        maxAge: (asMistStreak ? 0.22 : 0.32) + Math.random() * 0.26,
        radius: asMistStreak ? 1.8 + Math.random() * 2.2 : 1.4 + Math.random() * 2.0,
        streak: asMistStreak,
        alpha: 0.16 + Math.random() * 0.19,
      });
    }
  }

  /**
   * Subtle, clean translucent pale-silver air-current & rain-parting slipstream for S Skiff Dash (NO yellow lines!).
   */
  public spawnSkiffAirCurrent(x: number, y: number, travelDir: 1 | -1): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    for (let i = 0; i < 2; i++) {
      if (this.airTrails.length > 80) this.airTrails.shift();
      this.airTrails.push({
        x: x - travelDir * (0.2 + Math.random() * 0.45),
        y: Math.max(0.14, y + 0.18 + Math.random() * 0.85),
        vx: -travelDir * (3.2 + Math.random() * 2.6),
        vy: (Math.random() - 0.35) * 0.65,
        len: 0.85 + Math.random() * 0.95,
        age: 0,
        maxAge: 0.28 + Math.random() * 0.16,
        alpha: 0.16 + Math.random() * 0.14,
      });
    }
    this.spawnClearDroplets(x - travelDir * 0.35, y + 0.16, 2, -travelDir * 2.4, 1.3, false);
  }

  public spawnDodgeRainCluster(x: number, y: number, facing: 1 | -1): void {
    this.spawnClearDroplets(x, y + 0.85, 8, facing * 4.5, 2.2, true);
    this.spawnClearDroplets(x, y + 0.45, 5, -facing * 2.2, 1.8, false);
    this.spawnRipple(x, 0.82, 0.52, 0.26);
  }

  public spawnSweepSlash(x: number, y: number, facing: 1 | -1, step: number, heavy: boolean, frozen: boolean): void {
    this.slashes.push({
      x,
      y: y + 1.18,
      facing,
      step,
      heavy,
      age: 0,
      duration: heavy ? 0.4 : 0.3,
      frozenInTimeStop: frozen,
      detonating: false,
    });
    this.spawnClearDroplets(x + facing * (heavy ? 1.8 : 1.25), y + 1.18, heavy ? 16 : 9, facing * 4.2, 2.4, true);
  }

  public releaseFrozenSlashes(): number {
    let released = 0;
    for (const s of this.slashes) {
      if (s.frozenInTimeStop) {
        s.frozenInTimeStop = false;
        s.detonating = true;
        s.age = 0;
        s.duration = 0.36;
        this.spawnClearDroplets(s.x + s.facing * 1.4, s.y, 16, 0, 3.8, true);
        released++;
      }
    }
    return released;
  }

  public spawnCaneTapShockwave(x: number): void {
    this.shockwaves.push({ x, age: 0, duration: 1.1 });
    this.spawnRipple(x, 2.6, 0.95, 0.36);
    this.spawnClearDroplets(x, 0.12, 16, 0, 3.2, false);
  }

  public triggerWeaknessBreakRing(x: number, y: number): void {
    this.weaknessRing = { x, y, progress: 0 };
  }

  public update(
    realDt: number,
    worldDt: number,
    worldElapsed: number,
    cameraX: number,
    acoustic: AcousticEnvironment,
    weather: WeatherMode,
    shield: UmbrellaShieldGeometry
  ): void {
    if (!this.initializedWorldX) {
      this.recenterWorldWeather(cameraX);
    }

    const safeShieldActive =
      shield.active &&
      Number.isFinite(shield.centerX) &&
      Number.isFinite(shield.centerY) &&
      Number.isFinite(shield.radius) &&
      shield.radius > 0.1;

    // 1. WORLD-ANCHORED RAIN & MAPLE LEAVES: ONLY advance/wrap when worldDt > 0!
    // When Time Stop (`E`) freezes worldDt === 0, EVERY single raindrop & leaf stays pinned at its exact world (x, y)!
    if (acoustic === 'outdoor' && worldDt > 0) {
      const span = 44;
      const halfSpan = span * 0.5;
      for (const r of this.rain) {
        const prevY = r.y;
        r.x += this.rainSlantSlope * r.speed * worldDt;
        r.y -= r.speed * worldDt;

        if (safeShieldActive && r.layer === 'mid') {
          const dyBelow = shield.centerY - r.y;
          if (dyBelow >= -0.35) {
            const xAtCanopy = r.x - dyBelow * this.rainSlantSlope;
            const dx = xAtCanopy - shield.centerX;
            if (Math.abs(dx) <= shield.radius) {
              const norm = Math.min(1, Math.abs(dx) / shield.radius);
              const domeY = shield.centerY - 0.12 + Math.sqrt(Math.max(0, 1 - norm * norm)) * 0.34;
              if (prevY >= domeY - 0.18 && r.y <= domeY + 0.24) {
                const side = dx >= 0 ? 1 : -1;
                if (Math.random() < 0.45) {
                  this.spawnClearDroplets(r.x, domeY + 0.05, 1, side * (1.2 + Math.random() * 1.6), 0.9, false);
                }
                r.y = 12.6 + Math.random() * 2.2;
                r.x = cameraX + (Math.random() - 0.5) * span;
                continue;
              }
            }
          }
        }

        if (r.y < 0) {
          r.y = 12.6 + Math.random() * 2.4;
          r.x = cameraX + (Math.random() - 0.5) * span;
        }
        // Keep active falling rain populated around moving camera (NEVER runs while frozen!)
        if (r.x < cameraX - halfSpan) r.x += span;
        else if (r.x > cameraX + halfSpan) r.x -= span;
      }

      // World-space crimson maple leaves (freeze in exact mid-air during Time Stop!)
      const leafSpan = 40;
      const leafHalf = leafSpan * 0.5;
      for (const l of this.leaves) {
        l.x += (l.vx + Math.sin(worldElapsed * 1.5 + l.phase) * 0.45) * worldDt;
        l.y += (l.vy + Math.cos(worldElapsed * 2.1 + l.phase) * 0.25) * worldDt;
        l.rot += l.vRot * worldDt;
        if (l.y < -0.5) {
          l.y = 11.8 + Math.random() * 2.5;
          l.x = cameraX + (Math.random() - 0.5) * leafSpan;
        }
        if (l.x < cameraX - leafHalf) l.x += leafSpan;
        else if (l.x > cameraX + leafHalf) l.x -= leafSpan;
      }

      // Ambient raindrop puddle ripples (never inside dry umbrella shelter!)
      this.rainRippleTimer -= worldDt;
      const interval = weather === 'tempest' ? 0.055 : weather === 'storm_leaves' ? 0.08 : 0.15;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = interval;
        const rx = cameraX + (Math.random() - 0.5) * 22;
        let underDryShelter = false;
        if (safeShieldActive) {
          const shelterCenterAtGround = shield.centerX + shield.centerY * this.rainSlantSlope;
          underDryShelter = Math.abs(rx - shelterCenterAtGround) <= shield.radius * 1.05;
        }
        if (!underDryShelter) {
          this.spawnRipple(rx, 0.32 + Math.random() * 0.34, 0.52, 0.24);
        }
      }
    }

    // 2. Ripples freeze in Time Stop
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += worldDt;
      if (this.ripples[i].age >= this.ripples[i].maxAge) this.ripples.splice(i, 1);
    }

    // 3. Glenn's active droplets, air-current trails & slashes live at realDt
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const p = this.droplets[i];
      p.age += realDt;
      if (p.age >= p.maxAge) {
        this.droplets.splice(i, 1);
        continue;
      }
      p.vy -= (p.streak ? 4.5 : 13.0) * realDt;
      p.x += p.vx * realDt;
      p.y = Math.max(0.02, p.y + p.vy * realDt);
    }

    for (let i = this.airTrails.length - 1; i >= 0; i--) {
      const a = this.airTrails[i];
      a.age += realDt;
      if (a.age >= a.maxAge) {
        this.airTrails.splice(i, 1);
        continue;
      }
      a.x += a.vx * realDt;
      a.y += a.vy * realDt;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      if (s.frozenInTimeStop) continue;
      s.age += realDt;
      if (s.age >= s.duration) this.slashes.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].age += realDt;
      if (this.shockwaves[i].age >= this.shockwaves[i].duration) this.shockwaves.splice(i, 1);
    }

    if (this.weaknessRing) {
      this.weaknessRing.progress += realDt * 0.85;
      if (this.weaknessRing.progress >= 1) this.weaknessRing = null;
    }
  }

  public drawRipples(
    ctx: CanvasRenderingContext2D,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number
  ): void {
    ctx.save();
    for (const r of this.ripples) {
      const p = r.age / r.maxAge;
      const [sx, sy] = toScreen(r.x, 0);
      const rad = Math.max(2, p * r.maxRadius * ppu);
      const a = (1 - p) * (1 - p) * r.alpha;
      ctx.strokeStyle = `rgba(224, 236, 248, ${a})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 8, rad, rad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (p > 0.18) {
        ctx.strokeStyle = `rgba(244, 249, 255, ${a * 0.55})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 8, rad * 0.65, rad * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  public drawRainLayer(
    ctx: CanvasRenderingContext2D,
    layer: 'mid' | 'fg',
    toScreen: (wx: number, wy: number) => [number, number],
    W: number,
    weather: WeatherMode,
    shield: UmbrellaShieldGeometry
  ): void {
    const density =
      weather === 'tempest' ? 1.0 : weather === 'storm_leaves' ? 0.86 : weather === 'drizzle' ? 0.5 : 0.34;
    const maxCount = Math.floor(this.rain.length * density);
    const safeShield =
      layer === 'mid' &&
      shield.active &&
      Number.isFinite(shield.centerX) &&
      Number.isFinite(shield.centerY) &&
      Number.isFinite(shield.radius) &&
      shield.radius > 0.1;

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < maxCount; i++) {
      const r = this.rain[i];
      if (r.layer !== layer) continue;

      const wx = r.x;
      const wy = r.y;

      if (safeShield) {
        const dyBelow = shield.centerY - wy;
        if (dyBelow >= -0.25) {
          const xAtCanopy = wx - dyBelow * this.rainSlantSlope;
          const dx = xAtCanopy - shield.centerX;
          if (Math.abs(dx) <= shield.radius) {
            const norm = Math.min(1, Math.abs(dx) / shield.radius);
            const domeY = shield.centerY - 0.12 + Math.sqrt(Math.max(0, 1 - norm * norm)) * 0.34;
            if (wy < domeY + 0.15) continue;
          }
        }
      }

      const [sx0, sy0] = toScreen(wx, wy + r.length);
      if (sx0 < -40 || sx0 > W + 40) continue;
      const [sx1, sy1] = toScreen(wx + r.length * this.rainSlantSlope, wy);
      ctx.strokeStyle = `rgba(222, 234, 248, ${r.alpha})`;
      ctx.lineWidth = layer === 'fg' ? 1.45 : 1.0;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx1, sy1);
      ctx.stroke();
    }
    ctx.restore();
  }

  public drawMapleLeaves(
    ctx: CanvasRenderingContext2D,
    leafImg: HTMLCanvasElement,
    fgOnly: boolean,
    toScreen: (wx: number, wy: number) => [number, number],
    W: number,
    weather: WeatherMode
  ): void {
    const density = weather === 'storm_leaves' ? 1.0 : weather === 'tempest' ? 0.85 : 0.3;
    const maxCount = Math.floor(this.leaves.length * density);
    ctx.save();
    if (fgOnly) ctx.filter = 'blur(2px)';
    for (let i = 0; i < maxCount; i++) {
      const l = this.leaves[i];
      if (l.fg !== fgOnly) continue;
      const [sx, sy] = toScreen(l.x, l.y);
      if (sx < -60 || sx > W + 60) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(l.rot);
      ctx.globalAlpha = fgOnly ? 0.68 : 0.74;
      ctx.drawImage(leafImg, -l.size * 0.5, -l.size * 0.5, l.size, l.size);
      ctx.restore();
    }
    ctx.restore();
  }

  public drawCombatVFX(
    ctx: CanvasRenderingContext2D,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number,
    realElapsed: number
  ): void {
    // 1. Cane-Tap Ground Shockwaves
    for (const sw of this.shockwaves) {
      const p = sw.age / sw.duration;
      const [sx, sy] = toScreen(sw.x, 0);
      const rad = (0.5 + p * 12.5) * ppu;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.78;
      ctx.strokeStyle = '#efe0bc';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 6, rad, rad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(225, 238, 250, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 6, rad * 0.72, rad * 0.17, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Clean Translucent Pale-Silver Air-Current & Rain-Parting Trails for S Skiff Dash (NO yellow!)
    ctx.save();
    ctx.lineCap = 'round';
    for (const a of this.airTrails) {
      const life = 1 - a.age / a.maxAge;
      const [sx, sy] = toScreen(a.x, a.y);
      const lenPx = a.len * ppu * (0.65 + life * 0.35);
      const dir = a.vx >= 0 ? 1 : -1;
      const grad = ctx.createLinearGradient(sx, sy, sx + dir * lenPx, sy);
      grad.addColorStop(0, `rgba(232, 242, 252, ${a.alpha * life})`);
      grad.addColorStop(1, 'rgba(220, 234, 248, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5 + life * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + dir * lenPx * 0.5, sy - 4 * life, sx + dir * lenPx, sy + 2);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Calligraphic Silver-Steel & Clear-Rainwater Slash Arcs
    for (const s of this.slashes) {
      const [sx, sy] = toScreen(s.x + s.facing * 0.4, s.y);
      const p = s.frozenInTimeStop ? 0.42 : s.age / s.duration;
      const fade = s.frozenInTimeStop ? 0.75 + 0.2 * Math.sin(realElapsed * 9) : 1 - p;

      ctx.save();
      ctx.translate(sx, sy);
      if (s.facing < 0) ctx.scale(-1, 1);

      if (s.heavy) {
        const len = (2.8 + p * 1.1) * ppu;
        const gr = ctx.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, `rgba(218, 232, 246, ${0.08 * fade})`);
        gr.addColorStop(0.58, `rgba(232, 242, 252, ${0.34 * fade})`);
        gr.addColorStop(1, `rgba(255, 255, 255, ${0.88 * fade})`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(0, -0.34 * ppu * fade);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, 0.34 * ppu * fade);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * fade})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len * 1.08, 0);
        ctx.stroke();
      }

      // Expressive 3-hit diagonal combo translucent pale-silver slash arcs matching Character Prototype Sheet!
      if (s.step === 1 && !s.heavy) {
        // Hit 1: Wide diagonal UPWARD sweep (斜着向上横扫)
        ctx.rotate(-0.46);
        const rx = 2.05 * ppu;
        const ry = rx * 0.44;
        ctx.strokeStyle = `rgba(214, 228, 242, ${0.34 * fade})`;
        ctx.lineWidth = 14 * (0.45 + fade * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0.35 * ppu, 0.1 * ppu, rx, ry, 0, -0.75, 1.42);
        ctx.stroke();
        ctx.strokeStyle = `rgba(248, 252, 255, ${0.95 * fade})`;
        ctx.lineWidth = 3.6 * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.ellipse(0.42 * ppu, 0.08 * ppu, rx * 1.02, ry * 1.02, 0, -0.68, 1.32);
        ctx.stroke();
      } else if (s.step === 2 && !s.heavy) {
        // Hit 2: Reverse diagonal DOWNWARD cross-sweep (反身斜向下横斩)
        ctx.rotate(0.52);
        const rx = 2.1 * ppu;
        const ry = rx * 0.42;
        ctx.strokeStyle = `rgba(214, 228, 242, ${0.34 * fade})`;
        ctx.lineWidth = 14 * (0.45 + fade * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0.32 * ppu, -0.05 * ppu, rx, ry, 0, -1.35, 0.85);
        ctx.stroke();
        ctx.strokeStyle = `rgba(248, 252, 255, ${0.95 * fade})`;
        ctx.lineWidth = 3.6 * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.ellipse(0.38 * ppu, -0.04 * ppu, rx * 1.02, ry * 1.02, 0, -1.25, 0.78);
        ctx.stroke();
      } else {
        // Hit 3 (Spinning diagonal-horizontal finisher) & Heavy Thrust: Dual swirling wide crescent arcs!
        ctx.rotate(-0.14);
        const rx = 2.5 * ppu;
        const ry = rx * 0.34;
        ctx.strokeStyle = `rgba(214, 228, 242, ${0.36 * fade})`;
        ctx.lineWidth = (s.heavy ? 18 : 16) * (0.45 + fade * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0.15 * ppu, 0, rx, ry, 0, -1.5, 1.55);
        ctx.stroke();

        // Secondary trailing centrifugal swirl ribbon
        ctx.strokeStyle = `rgba(230, 242, 252, ${0.28 * fade})`;
        ctx.lineWidth = 8 * fade;
        ctx.beginPath();
        ctx.ellipse(-0.1 * ppu, 0.14 * ppu, rx * 0.86, ry * 0.82, 0.16, 0.3, Math.PI * 1.45);
        ctx.stroke();

        ctx.strokeStyle = `rgba(248, 252, 255, ${0.96 * fade})`;
        ctx.lineWidth = (s.heavy ? 4.8 : 3.8) * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.ellipse(0.22 * ppu, 0, rx * 1.03, ry * 1.03, 0, -1.35, 1.42);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 4. Subtle Clear Rainwater Droplets & SPACE Dodge Mist Streaks
    ctx.save();
    for (const d of this.droplets) {
      const [sx, sy] = toScreen(d.x, d.y);
      const life = 1 - d.age / d.maxAge;
      const a = d.alpha * life;
      if (a < 0.01) continue;

      if (d.streak) {
        const len = Math.max(8, Math.hypot(d.vx, d.vy) * 3.4);
        const ang = Math.atan2(-d.vy, d.vx);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.strokeStyle = `rgba(226, 236, 246, ${a * 1.1})`;
        ctx.lineWidth = d.radius * 0.85 * life;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.5, 0);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 255, 255, ${a * 1.35})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-len * 0.2, -0.8);
        ctx.lineTo(len * 0.35, -0.8);
        ctx.stroke();
        ctx.restore();
      } else {
        const rad = Math.max(1.0, d.radius * life);
        ctx.fillStyle = `rgba(218, 230, 242, ${a})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(250, 253, 255, ${a * 1.3})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    ctx.restore();

    // 5. Boss Monocle Weakness Break Ring
    if (this.weaknessRing) {
      const [rx, ry] = toScreen(this.weaknessRing.x, this.weaknessRing.y);
      const rad = (2.2 - this.weaknessRing.progress * 1.75) * ppu;
      ctx.save();
      ctx.strokeStyle = 'rgba(240, 208, 134, 0.92)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(8, rad), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
