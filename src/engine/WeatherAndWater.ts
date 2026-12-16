import { AcousticEnvironment, UmbrellaShieldGeometry, WeatherMode } from '../types/game';

interface RainStreak {
  wx: number; // world X offset relative to camera window
  wy: number; // world Y meters above ground (0..13)
  speed: number;
  length: number;
  layer: 'mid' | 'fg';
  alpha: number;
}

interface MapleLeafParticle {
  sx: number; // normalized 0..1 screen X
  sy: number; // normalized 0..1 screen Y
  fg: boolean;
  size: number;
  rot: number;
  vRot: number;
  vx: number;
  vy: number;
  phase: number;
}

interface ClearWaterDroplet {
  x: number; // world meters
  y: number;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  radius: number; // px at baseline scale
  streak: boolean; // sleek mist streak for SPACE dodge cluster!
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
 * - Diagonal slanted pale-silver rain streaks with REAL physical canopy collision/deflection
 *   leaving a crystal-clear dry shelter corridor beneath Glenn's open umbrella
 * - Subtle, realistic, nearly invisible clear rainwater effects (opacity 0.15-0.35 + thin silver specular highlights)
 *   for SPACE dodge droplet cluster, Q phantom impact bursts, footsteps, skiff wake, and ground ripples
 * - Drifting midground & soft-blurred foreground crimson maple leaves
 * - Crisp Nine Sols / Silksong calligraphic silver-and-mist slash arcs & frozen Time-Stop echoes
 */
export class WeatherAndWaterSystem {
  private readonly rain: RainStreak[] = [];
  private readonly leaves: MapleLeafParticle[] = [];
  private readonly droplets: ClearWaterDroplet[] = [];
  private readonly ripples: WaterRipple[] = [];
  public readonly slashes: SlashVFX[] = [];
  private readonly shockwaves: CaneShockwave[] = [];

  // Optional Monocle Weakness Break shrinking target ring (ready for Boss encounters)
  private weaknessRing: { x: number; y: number; progress: number } | null = null;

  private readonly rainSlantSlope = -0.23; // horizontal world meters shifted per meter dropped
  private rainRippleTimer = 0;

  constructor() {
    for (let i = 0; i < 310; i++) {
      const fg = i < 72;
      this.rain.push({
        wx: (Math.random() - 0.5) * 34,
        wy: Math.random() * 13.5,
        speed: fg ? 19 + Math.random() * 7 : 14 + Math.random() * 6,
        length: fg ? 0.85 + Math.random() * 0.55 : 0.55 + Math.random() * 0.42,
        layer: fg ? 'fg' : 'mid',
        alpha: fg ? 0.24 + Math.random() * 0.12 : 0.16 + Math.random() * 0.11,
      });
    }

    for (let i = 0; i < 62; i++) {
      const fg = i < 16;
      this.leaves.push({
        sx: Math.random(),
        sy: Math.random(),
        fg,
        size: fg ? 24 + Math.random() * 18 : 11 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 3.0,
        vx: -0.055 - Math.random() * 0.05,
        vy: 0.055 + Math.random() * 0.075,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawnRipple(x: number, maxRadius = 0.68, maxAge = 0.62, alpha = 0.28): void {
    if (!Number.isFinite(x)) return;
    if (this.ripples.length > 56) this.ripples.shift();
    this.ripples.push({ x, age: 0, maxAge, maxRadius, alpha });
  }

  /**
   * Subtle clear rainwater droplet burst (opacity 0.15-0.35 + crisp pale-silver specular highlight).
   */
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
   * SPACE Liquid-Water Dodge dispersion: sleek horizontal cluster of clear rainwater droplets & fine silver mist streaks!
   */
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
    this.spawnClearDroplets(x + facing * (heavy ? 1.8 : 1.25), y + 1.18, heavy ? 18 : 10, facing * 4.2, 2.6, true);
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
    this.shockwaves.push({ x, age: 0, duration: 1.05 });
    this.spawnRipple(x, 2.4, 0.95, 0.34);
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
    const safeShieldActive =
      shield.active &&
      Number.isFinite(shield.centerX) &&
      Number.isFinite(shield.centerY) &&
      Number.isFinite(shield.radius) &&
      shield.radius > 0.1;

    // 1. Update Outdoor Diagonal Rain & Physical Canopy Deflection (frozen cleanly when worldDt === 0!)
    if (acoustic === 'outdoor' && worldDt > 0) {
      const span = 34;
      const halfSpan = span * 0.5;
      for (const r of this.rain) {
        const prevY = r.wy;
        r.wx += this.rainSlantSlope * r.speed * worldDt;
        r.wy -= r.speed * worldDt;

        // Wrap neatly around camera window
        const worldDropX = cameraX + r.wx;
        if (safeShieldActive && r.layer === 'mid') {
          const dyBelow = shield.centerY - r.wy;
          if (dyBelow >= -0.35) {
            const xAtCanopy = worldDropX - dyBelow * this.rainSlantSlope;
            const dx = xAtCanopy - shield.centerX;
            if (Math.abs(dx) <= shield.radius) {
              const norm = Math.min(1, Math.abs(dx) / shield.radius);
              const domeY = shield.centerY - 0.12 + Math.sqrt(Math.max(0, 1 - norm * norm)) * 0.34;
              // Deflect right off the curved top surface of Glenn's open umbrella!
              if (prevY >= domeY - 0.18 && r.wy <= domeY + 0.24) {
                const side = dx >= 0 ? 1 : -1;
                if (Math.random() < 0.45) {
                  this.spawnClearDroplets(worldDropX, domeY + 0.05, 1, side * (1.2 + Math.random() * 1.6), 0.9, false);
                }
                r.wy = 12.2 + Math.random() * 2.2;
                r.wx = (Math.random() - 0.5) * span;
                continue;
              }
            }
          }
        }

        if (r.wy < 0) {
          r.wy = 12.2 + Math.random() * 2.4;
          r.wx = (Math.random() - 0.5) * span;
        }
        if (r.wx < -halfSpan) r.wx += span;
        if (r.wx > halfSpan) r.wx -= span;
      }

      // Drifting crimson maple leaves
      for (const l of this.leaves) {
        l.sx += (l.vx + Math.sin(worldElapsed * 1.4 + l.phase) * 0.022) * worldDt;
        l.sy += (l.vy + Math.cos(worldElapsed * 2.0 + l.phase) * 0.014) * worldDt;
        l.rot += l.vRot * worldDt;
        if (l.sy > 1.08) { l.sy = -0.08; l.sx = Math.random() * 1.2; }
        if (l.sx < -0.1) l.sx += 1.2;
      }

      // Ambient raindrop puddles ripples (never spawning inside the dry shelter beneath Glenn's umbrella!)
      this.rainRippleTimer -= worldDt;
      const interval = weather === 'tempest' ? 0.055 : weather === 'storm_leaves' ? 0.08 : 0.15;
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = interval;
        const rx = cameraX + (Math.random() - 0.5) * 20;
        let underDryShelter = false;
        if (safeShieldActive) {
          const shelterCenterAtGround = shield.centerX + shield.centerY * this.rainSlantSlope;
          underDryShelter = Math.abs(rx - shelterCenterAtGround) <= shield.radius * 1.05;
        }
        if (!underDryShelter) {
          this.spawnRipple(rx, 0.3 + Math.random() * 0.34, 0.52, 0.22);
        }
      }
    }

    // 2. Update Ripples (frozen in Time Stop)
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].age += worldDt;
      if (this.ripples[i].age >= this.ripples[i].maxAge) this.ripples.splice(i, 1);
    }

    // 3. Update Clear Water Droplets & Slashes (live at realDt for Glenn!)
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
      ctx.ellipse(sx, sy + 6, rad, rad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (p > 0.18) {
        ctx.strokeStyle = `rgba(244, 249, 255, ${a * 0.55})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 6, rad * 0.65, rad * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  public drawRainLayer(
    ctx: CanvasRenderingContext2D,
    layer: 'mid' | 'fg',
    cameraX: number,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number,
    weather: WeatherMode,
    shield: UmbrellaShieldGeometry
  ): void {
    const density =
      weather === 'tempest' ? 1.0 : weather === 'storm_leaves' ? 0.86 : weather === 'drizzle' ? 0.5 : 0.3;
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

      const wx = cameraX + r.wx;
      const wy = r.wy;

      // Clip any rain streak entering the dry shelter corridor beneath the open umbrella!
      if (safeShield) {
        const dyBelow = shield.centerY - wy;
        if (dyBelow >= -0.25) {
          const xAtCanopy = wx - dyBelow * this.rainSlantSlope;
          const dx = xAtCanopy - shield.centerX;
          if (Math.abs(dx) <= shield.radius) {
            const norm = Math.min(1, Math.abs(dx) / shield.radius);
            const domeY = shield.centerY - 0.12 + Math.sqrt(Math.max(0, 1 - norm * norm)) * 0.34;
            if (wy < domeY + 0.15) continue; // DRY SHELTER ZONE!
          }
        }
      }

      const [sx0, sy0] = toScreen(wx, wy + r.length);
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
    W: number,
    H: number,
    weather: WeatherMode
  ): void {
    const density = weather === 'storm_leaves' ? 1.0 : weather === 'tempest' ? 0.85 : 0.25;
    const maxCount = Math.floor(this.leaves.length * density);
    ctx.save();
    if (fgOnly) ctx.filter = 'blur(2px)';
    for (let i = 0; i < maxCount; i++) {
      const l = this.leaves[i];
      if (l.fg !== fgOnly) continue;
      ctx.save();
      ctx.translate(l.sx * W, l.sy * H);
      ctx.rotate(l.rot);
      ctx.globalAlpha = fgOnly ? 0.68 : 0.74;
      ctx.drawImage(leafImg, -l.size * 0.5, -l.size * 0.5, l.size, l.size);
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draws Glenn's subtle clear rainwater droplets, calligraphic silver-and-mist slash arcs,
   * cane-tap shockwave rings, and Boss Monocle Weakness Break ring (ALL rendered in full color even during Time Stop!).
   */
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
      const rad = (0.5 + p * 12.0) * ppu;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.78;
      ctx.strokeStyle = '#efe0bc';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 5, rad, rad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(225, 238, 250, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 5, rad * 0.72, rad * 0.17, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Calligraphic Nine Sols / Silksong Silver-Steel & Clear-Rainwater Slash Arcs!
    for (const s of this.slashes) {
      const [sx, sy] = toScreen(s.x + s.facing * 0.4, s.y);
      const p = s.frozenInTimeStop ? 0.42 : s.age / s.duration;
      const fade = s.frozenInTimeStop ? 0.75 + 0.2 * Math.sin(realElapsed * 9) : 1 - p;

      ctx.save();
      ctx.translate(sx, sy);
      if (s.facing < 0) ctx.scale(-1, 1);

      if (s.heavy) {
        // Piercing silver rapier lance + faint clear rainwater slipstream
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

      // Expressive angled 2.5D sweeping horizontal crescent cleave!
      const tilt = s.step === 1 ? -0.14 : s.step === 2 ? 0.24 : 0.04;
      ctx.rotate(tilt);
      const rx = (s.heavy || s.step === 3 ? 2.3 : 1.9) * ppu;
      const ry = rx * 0.38;

      // Subtle translucent pale-silver rainwater spray outer ribbon (NOT opaque cyan!)
      ctx.strokeStyle = `rgba(214, 228, 242, ${0.32 * fade})`;
      ctx.lineWidth = (s.heavy ? 18 : 13) * (0.45 + fade * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0.32 * ppu, 0, rx, ry, 0, -1.12, 1.12);
      ctx.stroke();

      // Razor-crisp gleaming white-silver blade edge (Nine Sols calligraphic flash!)
      ctx.strokeStyle = `rgba(248, 252, 255, ${0.95 * fade})`;
      ctx.lineWidth = (s.heavy ? 4.8 : 3.4) * (0.5 + fade * 0.5);
      ctx.beginPath();
      ctx.ellipse(0.4 * ppu, 0, rx * 1.02, ry * 1.02, 0, -1.04, 1.04);
      ctx.stroke();

      ctx.restore();
    }

    // 3. Subtle Clear Rainwater Droplets & Sleek Dodge Mist Streaks (opacity 0.15-0.35 + crisp silver rim!)
    ctx.save();
    for (const d of this.droplets) {
      const [sx, sy] = toScreen(d.x, d.y);
      const life = 1 - d.age / d.maxAge;
      const a = d.alpha * life;
      if (a < 0.01) continue;

      if (d.streak) {
        // Sleek horizontal clear rainwater dispersion streak for SPACE dodge!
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
        // Delicate white-silver specular glint along top of water streak
        ctx.strokeStyle = `rgba(255, 255, 255, ${a * 1.35})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-len * 0.2, -0.8);
        ctx.lineTo(len * 0.35, -0.8);
        ctx.stroke();
        ctx.restore();
      } else {
        // Tiny realistic colourless rainwater bead with delicate specular highlight!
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

    // 4. Boss Monocle Weakness Break Target Ring (ready for Step 2 Bosses!)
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
