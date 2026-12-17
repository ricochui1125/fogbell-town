import { AcousticEnvironment, UmbrellaShieldGeometry, WeatherMode } from '../types/game';
import { ArtAssetEntry, SlashVfxBank } from '../world/ArtAssets';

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

interface WaterRipple {
  x: number;
  age: number;
  maxAge: number;
  maxRadius: number;
  alpha: number;
}

interface SlashVFX {
  /** Player center X at strike spawn — sprite renders STRICTLY forward (x >= playerCenterX facing right, x <= playerCenterX facing left) */
  x: number;
  y: number;
  facing: 1 | -1;
  step: number;
  heavy: boolean;
  age: number;
  duration: number;
  frozenInTimeStop: boolean;
  detonating: boolean;
  /** Slight vertical & tilt variation so stacked Time-Stop PNG slashes read cleanly without overlapping identically */
  stackOffsetY: number;
  stackTiltRad: number;
}

interface CaneShockwave {
  x: number;
  age: number;
  duration: number;
}

/**
 * Manages:
 * - WORLD-ANCHORED diagonal pale-silver rain streaks & hand-painted maple leaves:
 *     During Time Stop (`E`), every raindrop & leaf freezes strictly at its world `(x, y)` coordinates!
 * - Physical canopy collision & deflection leaving a dry shelter corridor beneath Glenn's open umbrella
 * - Subtle, nearly invisible clear rainwater droplets & streaks for SPACE dodge and Q phantom
 * - PAINTERLY TRANSPARENT PNG SLASH VFX (`slash_up.png`, `slash_down.png`, `slash_finisher.png`, `slash_thrust.png`):
 *     * ZERO coded glowing white curved lines / vector ellipses!
 *     * STRICTLY FORWARD-ONLY: facing Right draws strictly ahead (`x >= playerCenterX`),
 *       facing Left draws strictly ahead (`x <= playerCenterX`) — zero behind-the-back wrap!
 *     * Time-Stop (`E`) Stacking: slashes performed during the 3-second freeze stay pinned in exact
 *       world space and stack visibly as painterly PNG arcs until simultaneous delayed execution!
 */
export class WeatherAndWaterSystem {
  private readonly rain: RainStreak[] = [];
  private readonly leaves: MapleLeafParticle[] = [];
  private readonly droplets: ClearWaterDroplet[] = [];
  private readonly ripples: WaterRipple[] = [];
  public readonly slashes: SlashVFX[] = [];
  private readonly shockwaves: CaneShockwave[] = [];

  private weaknessRing: { x: number; y: number; progress: number } | null = null;
  private readonly rainSlantSlope = -0.23;
  private rainRippleTimer = 0;
  private initializedWorldX = false;
  private frozenSlashCounter = 0;

  constructor() {
    for (let i = 0; i < 360; i++) {
      const fg = i < 78;
      this.rain.push({
        x: 16 + (Math.random() - 0.5) * 44,
        y: Math.random() * 14.5,
        speed: fg ? 19 + Math.random() * 7 : 14 + Math.random() * 6,
        length: fg ? 0.85 + Math.random() * 0.5 : 0.52 + Math.random() * 0.4,
        layer: fg ? 'fg' : 'mid',
        alpha: fg ? 0.24 + Math.random() * 0.12 : 0.17 + Math.random() * 0.11,
      });
    }

    for (let i = 0; i < 52; i++) {
      const fg = i < 12;
      this.leaves.push({
        x: 16 + (Math.random() - 0.5) * 40,
        y: 0.4 + Math.random() * 12.5,
        fg,
        size: fg ? 22 + Math.random() * 12 : 12 + Math.random() * 8,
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
    this.ripples.length = 0;
    this.droplets.length = 0;
    this.slashes.length = 0;
    this.shockwaves.length = 0;
    this.frozenSlashCounter = 0;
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

  public spawnDodgeRainCluster(x: number, y: number, facing: 1 | -1): void {
    this.spawnClearDroplets(x, y + 0.85, 8, facing * 4.5, 2.2, true);
    this.spawnClearDroplets(x, y + 0.45, 5, -facing * 2.2, 1.8, false);
    this.spawnRipple(x, 0.82, 0.52, 0.26);
  }

  public spawnSweepSlash(x: number, y: number, facing: 1 | -1, step: number, heavy: boolean, frozen: boolean): void {
    let stackOffsetY = 0;
    let stackTiltRad = 0;
    if (frozen) {
      // Subtle artistic offset when stacking multiple painterly slash PNGs during Time Stop!
      const idx = this.frozenSlashCounter++;
      const cycle = (idx % 5) - 2; // -2, -1, 0, +1, +2
      stackOffsetY = cycle * 0.11;
      stackTiltRad = cycle * 0.045;
    }

    this.slashes.push({
      x,
      y: y + 1.24,
      facing,
      step,
      heavy,
      age: 0,
      duration: heavy ? 0.36 : 0.27,
      frozenInTimeStop: frozen,
      detonating: false,
      stackOffsetY,
      stackTiltRad,
    });
    // Forward-only spray droplets strictly ahead of Glenn!
    this.spawnClearDroplets(x + facing * (heavy ? 2.1 : 1.55), y + 1.2, heavy ? 14 : 8, facing * 4.4, 2.1, true);
  }

  public releaseFrozenSlashes(): number {
    let released = 0;
    this.frozenSlashCounter = 0;
    for (const s of this.slashes) {
      if (s.frozenInTimeStop) {
        s.frozenInTimeStop = false;
        s.detonating = true;
        s.age = 0;
        s.duration = 0.34;
        this.spawnClearDroplets(s.x + s.facing * 1.85, s.y + s.stackOffsetY, 14, s.facing * 2.4, 3.4, true);
        released++;
      }
    }
    return released;
  }

  public spawnCaneTapShockwave(x: number): void {
    this.shockwaves.push({ x, age: 0, duration: 1.05 });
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
        if (r.x < cameraX - halfSpan) r.x += span;
        else if (r.x > cameraX + halfSpan) r.x -= span;
      }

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

    // 3. Glenn's active droplets & painted PNG slashes live at realDt (frozen slashes stay pinned until Time Stop ends!)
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
      ctx.ellipse(sx, sy + 8, rad, rad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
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
    leafArt: ArtAssetEntry,
    fgOnly: boolean,
    toScreen: (wx: number, wy: number) => [number, number],
    W: number,
    weather: WeatherMode
  ): void {
    if (!leafArt.loaded) return;
    const density = weather === 'storm_leaves' ? 1.0 : weather === 'tempest' ? 0.72 : 0.25;
    const maxCount = Math.floor(this.leaves.length * density);
    ctx.save();
    if (fgOnly) ctx.filter = 'blur(1.8px)';
    for (let i = 0; i < maxCount; i++) {
      const l = this.leaves[i];
      if (l.fg !== fgOnly) continue;
      const [sx, sy] = toScreen(l.x, l.y);
      if (sx < -60 || sx > W + 60) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(l.rot);
      ctx.globalAlpha = fgOnly ? 0.72 : 0.8;
      const aspect = leafArt.img.naturalHeight / Math.max(1, leafArt.img.naturalWidth);
      const h = l.size * aspect;
      ctx.drawImage(leafArt.img, -l.size * 0.5, -h * 0.5, l.size, h);
      ctx.restore();
    }
    ctx.restore();
  }

  public drawCombatVFX(
    ctx: CanvasRenderingContext2D,
    slashBank: SlashVfxBank,
    toScreen: (wx: number, wy: number) => [number, number],
    ppu: number,
    realElapsed: number
  ): void {
    // 1. Subtle ground-plane ripple shockwave on E Cane-Tap impact
    for (const sw of this.shockwaves) {
      const p = sw.age / sw.duration;
      const [sx, sy] = toScreen(sw.x, 0);
      const rad = (0.5 + p * 12.0) * ppu;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.62;
      ctx.strokeStyle = '#efe0bc';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 6, rad, rad * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. HIGH-RESOLUTION PAINTERLY TRANSPARENT PNG SLASH VFX (`刀光剑影`)
    //    - ZERO coded white curved strokes/ellipses!
    //    - STRICTLY FORWARD-ONLY: starts at x = playerCenterX + facing * 0.14m and draws strictly forward (`dx >= 0`)!
    //    - Preserves full Time-Stop (`E`) world-space stacking (`叠加状态`) with crisp silver-mist PNG layering!
    for (const s of this.slashes) {
      const asset: ArtAssetEntry = s.heavy
        ? slashBank.thrust
        : s.step === 1
          ? slashBank.up
          : s.step === 2
            ? slashBank.down
            : slashBank.finisher;
      if (!asset.loaded) continue;

      const p = s.frozenInTimeStop ? 0.35 : Math.min(1, s.age / Math.max(0.01, s.duration));
      // Smooth attack pop-in + clean fade-out; frozen Time-Stop slashes stay crisp with gentle pulse!
      let alpha: number;
      let scaleX: number;
      let scaleY: number;
      if (s.frozenInTimeStop) {
        alpha = 0.84 + 0.12 * Math.sin(realElapsed * 7.5 + s.x * 2.1);
        scaleX = 1.0;
        scaleY = 1.0;
      } else if (s.detonating) {
        // Delayed Time-Stop simultaneous burst detonation!
        const flash = p < 0.25 ? 1.0 : Math.pow(1 - (p - 0.25) / 0.75, 1.5);
        alpha = Math.min(1, flash * 1.15);
        scaleX = 1.02 + p * 0.18;
        scaleY = 1.02 + p * 0.12;
      } else {
        const fadeIn = Math.min(1, p / 0.16);
        const fadeOut = p < 0.32 ? 1.0 : Math.pow(1 - (p - 0.32) / 0.68, 1.45);
        alpha = fadeIn * fadeOut * 0.96;
        scaleX = 0.84 + Math.min(1, p / 0.35) * 0.22;
        scaleY = 0.9 + Math.min(1, p / 0.35) * 0.14;
      }

      if (alpha < 0.02) continue;

      // Anchor strictly AHEAD of playerCenterX (`x + facing * 0.14`) so ZERO pixels ever render behind Glenn's back!
      const anchorWorldX = s.x + s.facing * (s.heavy ? 0.2 : 0.14);
      const anchorWorldY = s.y + s.stackOffsetY;
      const [sx, sy] = toScreen(anchorWorldX, anchorWorldY);

      const drawW = asset.worldW * ppu * scaleX;
      const drawH = asset.worldH * ppu * scaleY;

      ctx.save();
      ctx.translate(sx, sy);
      if (s.facing < 0) ctx.scale(-1, 1);
      if (s.stackTiltRad !== 0) ctx.rotate(s.stackTiltRad);

      // Subtle screen/lighter shimmer when detonating or frozen in Time Stop so stacked PNG arcs glow like cold steel!
      if (s.detonating) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalAlpha = alpha;
      // Draws from dx = 0 to +drawW -> 100% mathematically forward of Glenn's center line!
      ctx.drawImage(asset.img, 0, -drawH * 0.52, drawW, drawH);

      if (s.frozenInTimeStop) {
        // Delicate silver-edge specular layer for crisp visibility over dark or monochrome backgrounds
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.26;
        ctx.drawImage(asset.img, 0, -drawH * 0.52, drawW, drawH);
      }
      ctx.restore();
    }

    // 3. Subtle Clear Rainwater Droplets & SPACE Dodge Mist Streaks
    ctx.save();
    for (const d of this.droplets) {
      const [sx, sy] = toScreen(d.x, d.y);
      const life = 1 - d.age / d.maxAge;
      const a = d.alpha * life;
      if (a < 0.01) continue;

      if (d.streak) {
        const len = Math.max(8, Math.hypot(d.vx, d.vy) * 3.2);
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
        ctx.restore();
      } else {
        const rad = Math.max(1.0, d.radius * life);
        ctx.fillStyle = `rgba(218, 230, 242, ${a})`;
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 4. Boss Monocle Weakness Break Ring (future Boss hook)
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
