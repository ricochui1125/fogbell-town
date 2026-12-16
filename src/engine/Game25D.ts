import {
  DoorwayDef,
  HudSnapshot,
  LightingMode,
  LocationId,
  WeatherMode,
} from '../types/game';
import {
  EXTERIOR_BUILDINGS,
  EXTERIOR_LAMPS,
  EXTERIOR_TREES,
  FOREGROUND_BENCHES,
  FOREGROUND_LILIES,
  INTERIORS,
  STREET_BENCHES,
  findNearbyDoorway,
  getAcoustic,
  getBounds,
} from '../world/WorldLayout';
import { PaintedAtlas, PaintedSprite, createPaintedAtlas } from '../world/PaintedAtlas';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRig } from './GlennRig';
import { GlennController } from './GlennController';
import { GameHUD } from '../ui/HUD';

interface SkyPalette {
  top: [number, number, number];
  mid: [number, number, number];
  horizon: [number, number, number];
  mist: [number, number, number];
  skylineTint: [number, number, number];
  moonAlpha: number;
  ambientDarkness: number;
  bokehAlpha: number;
}

const PALETTES: Record<LightingMode, SkyPalette> = {
  overcast: {
    top: [34, 48, 66],
    mid: [62, 82, 102],
    horizon: [108, 128, 146],
    mist: [126, 146, 162],
    skylineTint: [34, 46, 62],
    moonAlpha: 0.42,
    ambientDarkness: 0.14,
    bokehAlpha: 0.38,
  },
  twilight: {
    top: [22, 28, 48],
    mid: [48, 54, 82],
    horizon: [96, 80, 98],
    mist: [94, 90, 114],
    skylineTint: [26, 30, 48],
    moonAlpha: 0.68,
    ambientDarkness: 0.24,
    bokehAlpha: 0.56,
  },
  fullmoon: {
    top: [12, 20, 38],
    mid: [24, 40, 68],
    horizon: [52, 76, 106],
    mist: [68, 94, 124],
    skylineTint: [16, 26, 44],
    moonAlpha: 0.96,
    ambientDarkness: 0.28,
    bokehAlpha: 0.72,
  },
};

interface UndergroundDrip {
  x: number;
  y: number;
  vy: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function rgbStr(c: [number, number, number], a = 1): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Fogbell Town — 2x Retina Hand-Painted 2.5D Engine
 * Inspired by Hollow Knight: Silksong & Nine Sols (九日):
 * - 6 distinct parallax depth layers with shallow DOF bokeh & volumetric ground mist
 * - Strict mathematical ground anchoring (y = groundY = 0 everywhere, ZERO floating props or mid-air platforms)
 * - 4 enterable high-detail painted 2D interiors (`F` key with smooth fade-to-black)
 * - Windowed rain occlusion (rain visibly streaking outside glass, muffled BiquadFilterNode audio)
 *   & windowless subterranean vault (0% rain visuals, 0% rain audio, echoing ceiling drips)
 * - Expanding circular grayscale Time Stop compositor keeping Glenn & his slashes in vivid full color
 * - 100% NaN-safe 2D rendering pipeline (eliminating the Right-Click umbrella crash completely!)
 */
export class Game25D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly worldCanvas: HTMLCanvasElement;
  private readonly worldCtx: CanvasRenderingContext2D;

  private readonly atlas: PaintedAtlas;
  private readonly skylineTile: HTMLCanvasElement;
  private readonly vfx: WeatherAndWaterSystem;
  private readonly audio: AudioEngine;
  private readonly glennRig: GlennRig;
  private readonly controller: GlennController;
  private readonly hud: GameHUD;

  private W = 1280;
  private H = 720;
  private dpr = 1;
  private ppu = 56;
  private groundScreenY = 580;

  private camX = 191;
  private camY = 0;

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  // Smooth sky lighting interpolation across exterior zones
  private curPalette: SkyPalette = {
    top: [...PALETTES.overcast.top],
    mid: [...PALETTES.overcast.mid],
    horizon: [...PALETTES.overcast.horizon],
    mist: [...PALETTES.overcast.mist],
    skylineTint: [...PALETTES.overcast.skylineTint],
    moonAlpha: PALETTES.overcast.moonAlpha,
    ambientDarkness: PALETTES.overcast.ambientDarkness,
    bokehAlpha: PALETTES.overcast.bokehAlpha,
  };

  // Smooth fade-to-black interior doorway transition
  private fadeOpacity = 0;
  private transitionPhase: 'idle' | 'out' | 'in' = 'idle';
  private pendingDoorway: DoorwayDef | null = null;

  // Underground water drip VFX & ambient fogbell timer
  private readonly undergroundDrips: UndergroundDrip[] = [];
  private undergroundDripTimer = 1.6;
  private fogbellTimer = 14;

  // Deterministic distant bokeh lantern seeds
  private readonly distantBokeh: { x: number; yNorm: number; r: number; warm: boolean; phase: number }[] = [];

  constructor(canvas: HTMLCanvasElement, hudContainer: HTMLElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to initialize 2D Canvas context.');
    this.ctx = ctx;

    this.worldCanvas = document.createElement('canvas');
    const wCtx = this.worldCanvas.getContext('2d', { alpha: false });
    if (!wCtx) throw new Error('Failed to initialize offscreen world canvas.');
    this.worldCtx = wCtx;

    this.atlas = createPaintedAtlas();
    this.skylineTile = this.buildDistantSkylineTile();
    this.vfx = new WeatherAndWaterSystem();
    this.audio = new AudioEngine();
    this.glennRig = new GlennRig();
    this.controller = new GlennController(this.vfx, this.audio);
    this.hud = new GameHUD(hudContainer);

    for (let i = 0; i < 38; i++) {
      const s = Math.sin(i * 91.7) * 0.5 + 0.5;
      const s2 = Math.cos(i * 47.3) * 0.5 + 0.5;
      this.distantBokeh.push({
        x: i * 54 + s * 32,
        yNorm: 0.44 + s2 * 0.25,
        r: 9 + (i % 5) * 4.5,
        warm: i % 4 !== 0,
        phase: i * 1.1,
      });
    }

    this.handleResize();
    this.bindEvents();
  }

  public start(): void {
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  private handleResize = (): void => {
    this.W = Math.max(320, window.innerWidth);
    this.H = Math.max(240, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.worldCanvas.width = this.canvas.width;
    this.worldCanvas.height = this.canvas.height;

    this.ppu = clamp(this.H / 12.6, 46, 92);
    this.groundScreenY = Math.round(this.H * 0.81);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyF' && !e.repeat) {
        this.tryEnterNearbyDoorway();
        return;
      }
      if (this.transitionPhase === 'out') return;
      this.controller.onKeyDown(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.controller.onKeyUp(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.controller.onMouseMove(e.clientX - rect.left, e.clientY - rect.top);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (e.button === 2) e.preventDefault();
      if (this.transitionPhase === 'out') return;
      const rect = this.canvas.getBoundingClientRect();
      this.controller.onMouseMove(e.clientX - rect.left, e.clientY - rect.top);
      this.controller.onMouseDown(e.button);
    });

    window.addEventListener('mouseup', (e) => {
      this.controller.onMouseUp(e.button);
    });

    window.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    window.addEventListener('blur', () => {
      this.controller.clearInputs();
    });
  }

  private tryEnterNearbyDoorway(): void {
    if (this.transitionPhase !== 'idle') return;
    const nearby = findNearbyDoorway(this.controller.location, this.controller.x);
    if (!nearby) return;

    this.pendingDoorway = nearby;
    this.transitionPhase = 'out';
    this.controller.clearInputs();
    this.audio.playDoorTransition(Boolean(nearby.isHatch));
  }

  private toScreen = (wx: number, wy: number): [number, number] => {
    const sx = this.W * 0.5 + (wx - this.camX) * this.ppu;
    const sy = this.groundScreenY - (wy - this.camY) * this.ppu;
    return [sx, sy];
  };

  private screenToWorld = (sx: number, sy: number): [number, number] => {
    const safePpu = Math.max(10, this.ppu);
    const wx = this.camX + (sx - this.W * 0.5) / safePpu;
    const wy = this.camY + (this.groundScreenY - sy) / safePpu;
    return [wx, wy];
  };

  private loop = (nowMs: number): void => {
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const realDt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.001, 0.05);

    this.update(realDt);
    this.render();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(realDt: number): void {
    this.realElapsed += realDt;

    // 1. Handle smooth fade-to-black doorway transitions
    if (this.transitionPhase === 'out') {
      this.fadeOpacity = Math.min(1, this.fadeOpacity + realDt * 2.9);
      if (this.fadeOpacity >= 1 && this.pendingDoorway) {
        const dest = this.pendingDoorway;
        this.pendingDoorway = null;
        this.controller.moveToLocation(dest.toLocation, dest.targetX);
        this.snapCameraImmediate();
        this.undergroundDrips.length = 0;
        this.transitionPhase = 'in';
      }
    } else if (this.transitionPhase === 'in') {
      this.fadeOpacity = Math.max(0, this.fadeOpacity - realDt * 2.5);
      if (this.fadeOpacity <= 0) {
        this.transitionPhase = 'idle';
      }
    }

    // 2. Step player controller (freezes briefly during fade-out)
    if (this.transitionPhase !== 'out') {
      this.controller.update(realDt, this.realElapsed, this.screenToWorld);
    }

    const loc = this.controller.location;
    const acoustic = getAcoustic(loc);
    const zone = this.controller.currentZone;
    const weather: WeatherMode = loc === 'exterior' ? zone.weather : 'storm_leaves';
    const worldDt = this.controller.timeStop.active ? 0 : realDt;
    this.worldElapsed += worldDt;

    // 3. Smooth camera tracking with subtle velocity lead & room clamping
    const bounds = getBounds(loc);
    const halfViewM = (this.W * 0.5) / this.ppu;
    const leadX =
      loc === 'exterior'
        ? this.controller.facing * 1.1 + clamp(this.controller.vx * 0.14, -1.2, 1.2)
        : clamp(this.controller.vx * 0.08, -0.7, 0.7);
    let targetCamX = this.controller.x + leadX;
    if (bounds.xMax - bounds.xMin > halfViewM * 2) {
      targetCamX = clamp(targetCamX, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
    } else {
      targetCamX = (bounds.xMin + bounds.xMax) * 0.5;
    }

    // Subtle lift near Bell Tower or while high jumping
    let targetCamY = Math.max(0, (this.controller.y - 1.2) * 0.35);
    if (loc === 'exterior' && this.controller.x > 296 && this.controller.x < 330) {
      targetCamY = Math.max(targetCamY, 1.45);
    }
    this.camX = lerp(this.camX, targetCamX, Math.min(1, realDt * 5.8));
    this.camY = lerp(this.camY, targetCamY, Math.min(1, realDt * 4.5));

    // 4. Smoothly interpolate zone-locked sky palette (zero manual weather switches!)
    const targetPal = PALETTES[loc === 'exterior' ? zone.lighting : 'overcast'];
    const pRate = Math.min(1, realDt * 1.5);
    this.curPalette.top = lerpRgb(this.curPalette.top, targetPal.top, pRate);
    this.curPalette.mid = lerpRgb(this.curPalette.mid, targetPal.mid, pRate);
    this.curPalette.horizon = lerpRgb(this.curPalette.horizon, targetPal.horizon, pRate);
    this.curPalette.mist = lerpRgb(this.curPalette.mist, targetPal.mist, pRate);
    this.curPalette.skylineTint = lerpRgb(this.curPalette.skylineTint, targetPal.skylineTint, pRate);
    this.curPalette.moonAlpha = lerp(this.curPalette.moonAlpha, targetPal.moonAlpha, pRate);
    this.curPalette.ambientDarkness = lerp(this.curPalette.ambientDarkness, targetPal.ambientDarkness, pRate);
    this.curPalette.bokehAlpha = lerp(this.curPalette.bokehAlpha, targetPal.bokehAlpha, pRate);

    // 5. Weather, rain deflection off Glenn's open umbrella, & combat VFX
    this.vfx.update(
      realDt,
      worldDt,
      this.worldElapsed,
      this.camX,
      acoustic,
      weather,
      this.glennRig.getRainShield()
    );

    // 6. Underground Lab echoing ceiling water drips (0% rain!)
    if (acoustic === 'underground' && worldDt > 0) {
      this.undergroundDripTimer -= worldDt;
      if (this.undergroundDripTimer <= 0) {
        this.undergroundDripTimer = 2.1 + Math.random() * 2.8;
        const dripX = clamp(this.controller.x + (Math.random() - 0.5) * 16, bounds.xMin + 2, bounds.xMax - 2);
        this.undergroundDrips.push({ x: dripX, y: 7.4, vy: 0 });
      }
      for (let i = this.undergroundDrips.length - 1; i >= 0; i--) {
        const d = this.undergroundDrips[i];
        d.vy -= 17 * worldDt;
        d.y += d.vy * worldDt;
        if (d.y <= 0.02) {
          this.undergroundDrips.splice(i, 1);
          this.vfx.spawnRipple(d.x, 0.55, 0.65, 0.34);
          this.vfx.spawnClearDroplets(d.x, 0.06, 4, 0, 1.3, false);
          this.audio.playUndergroundDrip();
        }
      }
    }

    // 7. Distant melancholic fogbell toll outdoors near bell tower / cathedral
    if (loc === 'exterior' && worldDt > 0) {
      this.fogbellTimer -= worldDt;
      if (this.fogbellTimer <= 0) {
        this.fogbellTimer = 22 + Math.random() * 14;
        if (this.controller.x > 165) {
          this.audio.playDistantFogbell();
        }
      }
    }

    // 8. Dynamic 3-Tier Web Audio acoustics
    this.audio.updateAmbience(weather, acoustic, this.controller.timeStop.active);

    // 9. Update Minimalist Top-Left HUD & Floating `[F]` Doorway Prompt
    const nearbyDoorway = this.transitionPhase === 'idle' ? findNearbyDoorway(loc, this.controller.x) : null;
    let doorwayScreenPos: { x: number; y: number } | null = null;
    if (nearbyDoorway) {
      const [dx, dy] = this.toScreen(nearbyDoorway.x, nearbyDoorway.isHatch ? 1.75 : 3.25);
      doorwayScreenPos = {
        x: clamp(dx, 110, this.W - 110),
        y: clamp(dy, 90, this.H - 60),
      };
    }

    const titleMeta =
      loc === 'exterior'
        ? { zh: zone.nameZh, en: zone.nameEn, subZh: zone.subtitleZh }
        : {
            zh: INTERIORS[loc].nameZh,
            en: INTERIORS[loc].nameEn,
            subZh: INTERIORS[loc].subtitleZh,
          };

    const snap: HudSnapshot = {
      hpSeals: this.controller.hpSeals,
      maxHpSeals: this.controller.maxHpSeals,
      zoneTitleZh: titleMeta.zh,
      zoneTitleEn: titleMeta.en,
      zoneSubtitleZh: titleMeta.subZh,
      locationId: loc,
      nearbyDoorway,
      doorwayScreenPos,
      fadeOpacity: this.fadeOpacity,
    };
    this.hud.update(snap);
  }

  private snapCameraImmediate(): void {
    const loc = this.controller.location;
    const bounds = getBounds(loc);
    const halfViewM = (this.W * 0.5) / this.ppu;
    if (bounds.xMax - bounds.xMin > halfViewM * 2) {
      this.camX = clamp(this.controller.x, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
    } else {
      this.camX = (bounds.xMin + bounds.xMax) * 0.5;
    }
    this.camY = 0;
  }

  private render(): void {
    const ts = this.controller.timeStop;
    const useTimeStopComposite = ts.strength > 0.01;
    const targetCtx = useTimeStopComposite ? this.worldCtx : this.ctx;

    const shake = this.controller.cameraShake;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;

    // 1. Render entire atmospheric world (Layers 0..5)
    targetCtx.save();
    targetCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    targetCtx.translate(shakeX, shakeY);

    if (this.controller.location === 'exterior') {
      this.renderExteriorWorld(targetCtx, !useTimeStopComposite);
    } else {
      this.renderInteriorWorld(targetCtx, this.controller.location, !useTimeStopComposite);
    }
    targetCtx.restore();

    // 2. If Time Stop (`E`) is active/fading, apply expanding monochrome wave & draw Glenn ON TOP in FULL COLOR!
    if (useTimeStopComposite) {
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Base color world outside the expanding wave
      this.ctx.drawImage(this.worldCanvas, 0, 0);

      // Inside expanding circular shockwave: crisp monochrome grayscale world!
      const [ox, oy] = this.toScreen(ts.originWorldX, ts.originWorldY);
      const maxDiag = Math.hypot(this.W, this.H) * 1.15;
      const waveR = Math.max(12, ts.rippleRadius * maxDiag * 0.55);

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(ox * this.dpr, oy * this.dpr, waveR * this.dpr, 0, Math.PI * 2);
      this.ctx.clip();
      this.ctx.filter = `grayscale(${Math.round(ts.strength * 100)}%) contrast(${(1 + ts.strength * 0.16).toFixed(2)}) brightness(${(1 - ts.strength * 0.06).toFixed(2)})`;
      this.ctx.drawImage(this.worldCanvas, 0, 0);
      this.ctx.restore();

      // Luminous gilded expansion frontier ring
      if (ts.rippleRadius < 2.1) {
        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.ctx.strokeStyle = `rgba(236, 212, 152, ${Math.max(0, 0.72 * (1 - ts.rippleRadius / 2.1))})`;
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.arc(ox, oy, waveR, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.restore();
      }

      // Draw Glenn Winston & his active full-color slashes/droplets crisp ON TOP of the grayscale world!
      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.translate(shakeX, shakeY);
      this.glennRig.draw(this.ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, this.ppu);
      this.vfx.drawCombatVFX(this.ctx, this.toScreen, this.ppu, this.realElapsed);
      this.ctx.restore();

      this.ctx.restore();
    }

    // 3. Subtle atmospheric Gothic vignette framing screen corners
    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vig = this.ctx.createRadialGradient(
      this.W * 0.5,
      this.H * 0.48,
      this.H * 0.34,
      this.W * 0.5,
      this.H * 0.5,
      Math.max(this.W, this.H) * 0.74
    );
    vig.addColorStop(0, 'rgba(6, 10, 18, 0)');
    vig.addColorStop(1, 'rgba(6, 9, 16, 0.46)');
    this.ctx.fillStyle = vig;
    this.ctx.fillRect(0, 0, this.W, this.H);
    this.ctx.restore();
  }

  // ============================================================================
  // EXTERIOR 6-LAYER 2.5D PARALLAX WORLD (STRICTLY GROUND-ANCHORED AT y = 0!)
  // ============================================================================
  private renderExteriorWorld(ctx: CanvasRenderingContext2D, drawGlennInline: boolean): void {
    const W = this.W;
    const H = this.H;
    const gY = this.toScreen(this.camX, 0)[1];
    const zone = this.controller.currentZone;
    const weather = zone.weather;

    // --------------------------------------------------------------------------
    // LAYER 0 (0.06x parallax): Painterly Atmospheric Sky, Full Moon & Clouds
    // --------------------------------------------------------------------------
    const skyGrad = ctx.createLinearGradient(0, 0, 0, gY);
    skyGrad.addColorStop(0, rgbStr(this.curPalette.top));
    skyGrad.addColorStop(0.55, rgbStr(this.curPalette.mid));
    skyGrad.addColorStop(1, rgbStr(this.curPalette.horizon));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Moon & luminous atmospheric corona
    const moonX = W * 0.74 - this.camX * 0.38;
    const moonY = H * 0.2;
    const moonR = Math.min(W, H) * 0.068;
    const moonA = this.curPalette.moonAlpha;
    if (moonA > 0.05) {
      const corona = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 5.2);
      corona.addColorStop(0, `rgba(235, 244, 255, ${moonA * 0.42})`);
      corona.addColorStop(0.38, `rgba(170, 200, 232, ${moonA * 0.16})`);
      corona.addColorStop(1, 'rgba(130, 162, 200, 0)');
      ctx.fillStyle = corona;
      ctx.fillRect(moonX - moonR * 5.5, moonY - moonR * 5.5, moonR * 11, moonR * 11);

      ctx.save();
      ctx.globalAlpha = moonA;
      ctx.fillStyle = '#eef4fc';
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();
      // Subtle painted moon craters
      ctx.fillStyle = 'rgba(154, 174, 198, 0.32)';
      ctx.beginPath();
      ctx.arc(moonX - moonR * 0.28, moonY - moonR * 0.15, moonR * 0.24, 0, Math.PI * 2);
      ctx.arc(moonX + moonR * 0.22, moonY + moonR * 0.18, moonR * 0.3, 0, Math.PI * 2);
      ctx.arc(moonX + moonR * 0.1, moonY - moonR * 0.36, moonR * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Soft layered painterly cloud banks
    ctx.save();
    for (let i = 0; i < 9; i++) {
      const span = W + 460;
      const cx = (((i * 235 - this.camX * 2.6 - this.worldElapsed * (4 + (i % 3) * 2)) % span) + span) % span - 230;
      const cy = H * (0.12 + (i % 4) * 0.11);
      const cw = 210 + (i % 3) * 95;
      const ch = 44 + (i % 2) * 24;
      const cg = ctx.createRadialGradient(cx, cy, ch * 0.2, cx, cy, cw * 0.6);
      cg.addColorStop(0, rgbStr(this.curPalette.mist, 0.2));
      cg.addColorStop(1, rgbStr(this.curPalette.mist, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // --------------------------------------------------------------------------
    // LAYER 1 (0.24x parallax): Distant Foggy Gothic Skyline + Soft Bokeh Orbs
    // --------------------------------------------------------------------------
    const skyTileW = this.skylineTile.width;
    const skyTileH = this.skylineTile.height;
    const skyScale = (H * 0.56) / skyTileH;
    const drawTileW = skyTileW * skyScale;
    const drawTileH = skyTileH * skyScale;
    const p1Off = -((this.camX * this.ppu * 0.22) % drawTileW);

    ctx.save();
    ctx.globalAlpha = 0.78;
    for (let tx = p1Off - drawTileW; tx < W + drawTileW; tx += drawTileW) {
      ctx.drawImage(this.skylineTile, tx, gY - drawTileH + 8, drawTileW, drawTileH);
    }
    ctx.restore();

    // Soft shallow Depth-of-Field distant golden/sapphire bokeh streetlamp halos!
    ctx.save();
    for (const b of this.distantBokeh) {
      const span = 2050;
      const bx = (((b.x - this.camX * this.ppu * 0.28) % span) + span) % span - 60;
      if (bx < -40 || bx > W + 40) continue;
      const by = gY - H * (0.78 - b.yNorm) * 0.6;
      const pulse = 0.85 + 0.15 * Math.sin(this.worldElapsed * 2.2 + b.phase);
      const rad = b.r * pulse;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      if (b.warm) {
        g.addColorStop(0, `rgba(255, 224, 152, ${this.curPalette.bokehAlpha * 0.62})`);
        g.addColorStop(0.55, `rgba(238, 178, 92, ${this.curPalette.bokehAlpha * 0.24})`);
        g.addColorStop(1, 'rgba(238, 178, 92, 0)');
      } else {
        g.addColorStop(0, `rgba(148, 186, 255, ${this.curPalette.bokehAlpha * 0.45})`);
        g.addColorStop(1, 'rgba(110, 148, 255, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Atmospheric depth fog veil separating distant skyline from midground
    const midMist = ctx.createLinearGradient(0, gY - H * 0.46, 0, gY);
    midMist.addColorStop(0, rgbStr(this.curPalette.mist, 0));
    midMist.addColorStop(0.62, rgbStr(this.curPalette.mist, 0.3));
    midMist.addColorStop(1, rgbStr(this.curPalette.mist, 0.56));
    ctx.fillStyle = midMist;
    ctx.fillRect(0, gY - H * 0.46, W, H * 0.46);

    // --------------------------------------------------------------------------
    // LAYER 2 (0.64x parallax): Coastal Harbor/Canal Horizon, Iron Railings & Mid Trees
    // --------------------------------------------------------------------------
    this.renderMidBackgroundLayer(ctx, gY);

    // --------------------------------------------------------------------------
    // LAYER 3 (1.0x parallax, STRICTLY ANCHORED AT y = 0): Street Buildings, Trees & Lamps
    // --------------------------------------------------------------------------
    this.renderStreetArchitecture(ctx, gY);

    // --------------------------------------------------------------------------
    // LAYER 4 (1.0x parallax, y = 0): Straight Flat Street, Wet Reflections, Mid Rain & Glenn
    // --------------------------------------------------------------------------
    this.renderFlatStreetAndReflections(ctx, gY);
    this.vfx.drawRipples(ctx, this.toScreen, this.ppu);
    this.vfx.drawRainLayer(ctx, 'mid', this.camX, this.toScreen, this.ppu, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.atlas.mapleLeaf, false, W, H, weather);

    if (drawGlennInline) {
      this.glennRig.draw(ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, this.ppu);
      this.vfx.drawCombatVFX(ctx, this.toScreen, this.ppu, this.realElapsed);
    }

    // --------------------------------------------------------------------------
    // LAYER 5 (1.22x parallax): Volumetric Ground Mist, Soft-Blurred FG Props & FG Rain
    // --------------------------------------------------------------------------
    this.renderForegroundLayer(ctx, gY, weather);
  }

  private renderMidBackgroundLayer(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    // Distant dark moonlit sea/canal strip anchored right behind the street curb (never floating!)
    const waterH = Math.max(24, ppu * 1.15);
    const seaGrad = ctx.createLinearGradient(0, gY - waterH, 0, gY);
    seaGrad.addColorStop(0, 'rgba(18, 28, 44, 0.72)');
    seaGrad.addColorStop(1, 'rgba(12, 18, 30, 0.92)');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, gY - waterH, W, waterH);

    // Subtle moonlit horizontal wave glints along coastal canal
    ctx.save();
    ctx.strokeStyle = `rgba(185, 210, 236, ${0.14 + this.curPalette.moonAlpha * 0.14})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 18; i++) {
      const span = W + 240;
      const wx = (((i * 118 - this.camX * ppu * 0.56 + Math.sin(this.worldElapsed + i) * 14) % span) + span) % span - 120;
      const wy = gY - 8 - (i % 5) * (waterH * 0.18);
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 24 + (i % 3) * 18, wy);
      ctx.stroke();
    }
    ctx.restore();

    // Distant silhouetted Victorian stone parapet & wrought-iron coastal railings flush to gY
    const railStep = ppu * 0.55;
    const railOff = -((this.camX * ppu * 0.68) % railStep);
    const railH = ppu * 1.18;
    ctx.save();
    ctx.strokeStyle = 'rgba(14, 18, 28, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gY - railH);
    ctx.lineTo(W, gY - railH);
    ctx.moveTo(0, gY - railH * 0.35);
    ctx.lineTo(W, gY - railH * 0.35);
    for (let rx = railOff; rx < W + railStep; rx += railStep) {
      ctx.moveTo(rx, gY);
      ctx.lineTo(rx, gY - railH);
    }
    ctx.stroke();
    ctx.restore();

    // Mid-background atmospheric maple trees (anchored flush to gY!)
    for (const t of EXTERIOR_TREES) {
      if (t.layer !== 'mid') continue;
      const sp = t.crimson ? this.atlas.mapleCrimson : this.atlas.mapleDark;
      const drawW = sp.worldW * t.scale * 0.86 * ppu;
      const drawH = sp.worldH * t.scale * 0.86 * ppu;
      const [sx] = this.toScreen(t.x, 0);
      if (sx + drawW < -60 || sx - drawW > W + 60) continue;
      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.drawImage(sp.canvas, sx - drawW * 0.5, gY - drawH, drawW, drawH);
      ctx.restore();
    }

    // Soft coastal mist hugging the back edge of the street
    const lowFog = ctx.createLinearGradient(0, gY - ppu * 2.2, 0, gY);
    lowFog.addColorStop(0, rgbStr(this.curPalette.mist, 0));
    lowFog.addColorStop(1, rgbStr(this.curPalette.mist, 0.28));
    ctx.fillStyle = lowFog;
    ctx.fillRect(0, gY - ppu * 2.2, W, ppu * 2.2);
  }

  private getBuildingSprite(kind: string, variant = 0): PaintedSprite {
    switch (kind) {
      case 'cathedral': return this.atlas.cathedral;
      case 'gazebo': return this.atlas.gazebo;
      case 'tenement_enterable': return this.atlas.tenementEnterable;
      case 'townhouse_tall': return variant % 2 === 0 ? this.atlas.townhouseTall0 : this.atlas.townhouseTall1;
      case 'townhouse_wide': return variant % 2 === 0 ? this.atlas.townhouseWide0 : this.atlas.townhouseWide1;
      case 'warehouse': return variant % 2 === 0 ? this.atlas.warehouse0 : this.atlas.warehouse1;
      case 'aqueduct_bay': return variant % 2 === 0 ? this.atlas.aqueductBay0 : this.atlas.aqueductBay1;
      case 'bell_tower': return this.atlas.bellTower;
      default: return this.atlas.cliffArch;
    }
  }

  private renderStreetArchitecture(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    // 1. All Major Buildings & Landmarks — MATHEMATICALLY ANCHORED AT sy = gY (0px float!)
    for (const b of EXTERIOR_BUILDINGS) {
      const sp = this.getBuildingSprite(b.kind, b.variant);
      const drawW = sp.worldW * ppu;
      const drawH = sp.worldH * ppu;
      const [sx] = this.toScreen(b.x, 0);
      if (sx + drawW * 0.6 < -80 || sx - drawW * 0.6 > W + 80) continue;

      ctx.drawImage(sp.canvas, sx - drawW * 0.5, gY - drawH, drawW, drawH);

      // Live Animated Architectural Storytelling Accents!
      if (b.kind === 'cathedral') {
        // Radiant sapphire-and-violet stained glass bloom halos & twin flickering amber portal lamps
        const pulse = 0.92 + 0.08 * Math.sin(this.worldElapsed * 3.8);
        for (const side of [-1, 1]) {
          // Stained-glass soft glow aura
          const gx = sx + side * 6.8 * ppu;
          const gy = gY - 4.0 * ppu;
          const sg = ctx.createRadialGradient(gx, gy, ppu * 0.3, gx, gy, ppu * 3.6);
          sg.addColorStop(0, `rgba(104, 146, 255, ${0.26 * pulse})`);
          sg.addColorStop(0.5, `rgba(126, 90, 245, ${0.12 * pulse})`);
          sg.addColorStop(1, 'rgba(80, 100, 255, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(gx, gy, ppu * 3.6, 0, Math.PI * 2);
          ctx.fill();

          // Portal wrought-iron warm amber lantern halo
          this.drawLanternHalo(ctx, sx + side * 3.75 * ppu, gY - 4.45 * ppu, ppu * 2.6, 'amber', b.x + side);
        }
      } else if (b.kind === 'gazebo') {
        // Warm golden halo inside verdigris copper dome + shimmering fountain jets!
        this.drawLanternHalo(ctx, sx, gY - 4.2 * ppu, ppu * 3.1, 'amber', b.x);
        ctx.save();
        ctx.strokeStyle = 'rgba(218, 236, 250, 0.42)';
        ctx.lineWidth = 1.6;
        for (let f = -1; f <= 1; f += 2) {
          const arcX = sx + f * 0.55 * ppu;
          const shim = Math.sin(this.worldElapsed * 7 + f) * 4;
          ctx.beginPath();
          ctx.moveTo(sx, gY - 3.6 * ppu);
          ctx.quadraticCurveTo(arcX, gY - 3.9 * ppu + shim, sx + f * 0.95 * ppu, gY - 1.6 * ppu);
          ctx.stroke();
        }
        ctx.restore();
      } else if (b.kind === 'aqueduct_bay') {
        // Reverse-Gravity Upward-Flowing Rainwater Streams rising through the stone cistern arch!
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx - 2.3 * ppu, gY - 8.6 * ppu, 4.6 * ppu, 8.6 * ppu);
        ctx.clip();

        const colGrad = ctx.createLinearGradient(sx, gY, sx, gY - 8.6 * ppu);
        colGrad.addColorStop(0, 'rgba(130, 196, 212, 0.28)');
        colGrad.addColorStop(0.6, 'rgba(165, 224, 236, 0.22)');
        colGrad.addColorStop(1, 'rgba(130, 196, 212, 0.04)');
        ctx.fillStyle = colGrad;
        ctx.fillRect(sx - 1.4 * ppu, gY - 8.6 * ppu, 2.8 * ppu, 8.6 * ppu);

        ctx.strokeStyle = 'rgba(220, 245, 252, 0.44)';
        ctx.lineCap = 'round';
        for (let s = 0; s < 14; s++) {
          const lane = ((s * 0.41) % 2.4) - 1.2;
          const speed = 2.6 + (s % 4) * 0.7;
          const riseY = ((this.worldElapsed * speed + s * 1.13) % 8.4);
          const len = (0.55 + (s % 3) * 0.25) * ppu;
          const rx = sx + lane * ppu + Math.sin(this.worldElapsed * 2.5 + s) * 3;
          const ry = gY - riseY * ppu;
          ctx.lineWidth = 1.3 + (s % 2) * 0.7;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry - len);
          ctx.stroke();
        }
        ctx.restore();
      } else if (b.kind === 'bell_tower') {
        // Slowly turning Rain-Driven Wooden Waterwheel anchored on the tower flank!
        const wx = sx + 4.45 * ppu;
        const wy = gY - 3.3 * ppu;
        const wr = 2.45 * ppu;
        const rot = this.worldElapsed * 0.55;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(rot);
        ctx.strokeStyle = '#0c1018';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, 0, wr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#5b4331';
        ctx.lineWidth = 5;
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.strokeStyle = '#0c1018';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * wr, Math.sin(a) * wr);
          ctx.stroke();
          ctx.strokeStyle = '#6b4f3a';
          ctx.lineWidth = 3;
          ctx.stroke();
          // Paddle bucket
          ctx.save();
          ctx.translate(Math.cos(a) * wr, Math.sin(a) * wr);
          ctx.rotate(a);
          ctx.fillStyle = '#4c3728';
          ctx.fillRect(-5, -10, 12, 20);
          ctx.strokeStyle = '#0c1018';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(-5, -10, 12, 20);
          ctx.restore();
        }
        ctx.fillStyle = '#242934';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0c1018';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        // Swaying Oxidized Bronze Fogbell suspended inside the dark belfry chamber!
        const bellX = sx;
        const bellTopY = gY - 14.8 * ppu;
        const sway = Math.sin(this.worldElapsed * 0.9) * 0.12;
        ctx.save();
        ctx.translate(bellX, bellTopY);
        ctx.rotate(sway);
        ctx.fillStyle = '#4c665b';
        ctx.strokeStyle = '#0c1018';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-0.55 * ppu, 0.35 * ppu);
        ctx.quadraticCurveTo(-0.7 * ppu, 1.4 * ppu, -1.18 * ppu, 2.1 * ppu);
        ctx.lineTo(1.18 * ppu, 2.1 * ppu);
        ctx.quadraticCurveTo(0.7 * ppu, 1.4 * ppu, 0.55 * ppu, 0.35 * ppu);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Bell clapper
        ctx.fillStyle = '#b99b66';
        ctx.beginPath();
        ctx.arc(0, 2.25 * ppu, 0.22 * ppu, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        this.drawLanternHalo(ctx, sx, gY - 3.6 * ppu, ppu * 2.4, 'amber', b.x);
      } else if (b.kind === 'tenement_enterable') {
        this.drawLanternHalo(ctx, sx, gY - 2.9 * ppu, ppu * 2.3, 'amber', b.x);
      }
    }

    // Ground-anchored Riveted Iron Alchemical Lab Hatch at x = 262!
    const [hx] = this.toScreen(262, 0);
    if (hx > -100 && hx < W + 100) {
      ctx.save();
      const hw = 2.4 * ppu;
      const hh = 0.24 * ppu;
      // Faint emerald cellar light peeking from the hatch seam
      const eg = ctx.createRadialGradient(hx, gY - 2, 4, hx, gY - 2, ppu * 1.9);
      eg.addColorStop(0, 'rgba(105, 240, 200, 0.36)');
      eg.addColorStop(1, 'rgba(60, 200, 160, 0)');
      ctx.fillStyle = eg;
      ctx.fillRect(hx - ppu * 2, gY - ppu * 2, ppu * 4, ppu * 2.4);

      ctx.fillStyle = '#242c38';
      ctx.strokeStyle = '#0c1018';
      ctx.lineWidth = 2.6;
      ctx.fillRect(hx - hw * 0.5, gY - hh, hw, hh);
      ctx.strokeRect(hx - hw * 0.5, gY - hh, hw, hh);
      // Brass pull ring
      ctx.strokeStyle = '#c8aa70';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(hx, gY - hh - 4, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Street-Level Ground-Anchored Crimson & Dark Maple Trees (pivoted at base gY for gentle storm sway!)
    for (const t of EXTERIOR_TREES) {
      if (t.layer !== 'street') continue;
      const sp = t.crimson ? this.atlas.mapleCrimson : this.atlas.mapleDark;
      const drawW = sp.worldW * t.scale * ppu;
      const drawH = sp.worldH * t.scale * ppu;
      const [sx] = this.toScreen(t.x, 0);
      if (sx + drawW * 0.6 < -60 || sx - drawW * 0.6 > W + 60) continue;

      const sway = Math.sin(this.worldElapsed * 1.55 + t.x * 0.3) * 0.016;
      ctx.save();
      ctx.translate(sx, gY);
      ctx.rotate(sway);
      ctx.drawImage(sp.canvas, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    }

    // 3. Street-Level Ground-Anchored Victorian Benches
    for (const bx of STREET_BENCHES) {
      const sp = this.atlas.benchStreet;
      const drawW = sp.worldW * ppu;
      const drawH = sp.worldH * ppu;
      const [sx] = this.toScreen(bx, 0);
      if (sx + drawW < -40 || sx - drawW > W + 40) continue;
      ctx.drawImage(sp.canvas, sx - drawW * 0.5, gY - drawH, drawW, drawH);
    }

    // 4. Atmospheric Storm Lighting Glaze over Exterior Architecture (unifies stone into moody coastal night so lanterns, stained glass & Glenn pop!)
    const stormGlaze = ctx.createLinearGradient(0, gY - ppu * 13, 0, gY);
    stormGlaze.addColorStop(0, `rgba(14, 22, 38, ${0.34 + this.curPalette.ambientDarkness * 0.45})`);
    stormGlaze.addColorStop(0.65, `rgba(18, 28, 46, ${0.22 + this.curPalette.ambientDarkness * 0.3})`);
    stormGlaze.addColorStop(1, `rgba(10, 16, 28, ${0.36 + this.curPalette.ambientDarkness * 0.25})`);
    ctx.fillStyle = stormGlaze;
    ctx.fillRect(0, 0, W, gY);

    // 5. Ground-Anchored Wrought-Iron Streetlamps + Warm Amber / Emerald Bloom Halos (lit ABOVE the storm glaze!)
    for (const l of EXTERIOR_LAMPS) {
      const sp =
        l.kind === 'double'
          ? this.atlas.lampDouble
          : l.kind === 'emerald'
            ? this.atlas.lampEmerald
            : this.atlas.lampSingle;
      const drawW = sp.worldW * ppu;
      const drawH = sp.worldH * ppu;
      const [sx] = this.toScreen(l.x, 0);
      if (sx + drawW * 2 < -80 || sx - drawW * 2 > W + 80) continue;

      ctx.drawImage(sp.canvas, sx - drawW * 0.5, gY - drawH, drawW, drawH);

      if (l.kind === 'double') {
        this.drawLanternHalo(ctx, sx - 0.72 * ppu, gY - 4.55 * ppu, ppu * 2.8, 'amber', l.x);
        this.drawLanternHalo(ctx, sx + 0.72 * ppu, gY - 4.55 * ppu, ppu * 2.8, 'amber', l.x + 1);
      } else {
        this.drawLanternHalo(
          ctx,
          sx,
          gY - 4.85 * ppu,
          ppu * 3.1,
          l.kind === 'emerald' ? 'emerald' : 'amber',
          l.x
        );
      }
    }

    // Re-layer warm Cathedral portal lantern & sapphire stained-glass bloom crisp above the atmospheric storm wash!
    const [cathSx] = this.toScreen(196, 0);
    if (cathSx > -ppu * 15 && cathSx < W + ppu * 15) {
      for (const side of [-1, 1]) {
        this.drawLanternHalo(ctx, cathSx + side * 3.75 * ppu, gY - 4.45 * ppu, ppu * 3.0, 'amber', 196 + side);
        const gx = cathSx + side * 6.8 * ppu;
        const gy = gY - 4.0 * ppu;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const sg = ctx.createRadialGradient(gx, gy, ppu * 0.25, gx, gy, ppu * 3.8);
        sg.addColorStop(0, 'rgba(104, 152, 255, 0.24)');
        sg.addColorStop(0.5, 'rgba(130, 86, 250, 0.12)');
        sg.addColorStop(1, 'rgba(80, 100, 255, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(gx, gy, ppu * 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private renderFlatStreetAndReflections(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const roadH = Math.max(80, H - gY + 32);

    // 1. Straight Continuous Flat Road Surface (Timber Pier for x < 16, Wet European Cobblestones for x >= 16)
    const pierSplitX = this.toScreen(16, 0)[0];

    // Wet Cobblestone Avenue (x >= 16)
    if (pierSplitX < W) {
      const startDrawX = Math.max(0, pierSplitX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(startDrawX, gY, W - startDrawX, roadH);
      ctx.clip();

      const tileWorldW = 11.5;
      const tileDrawW = tileWorldW * ppu;
      const off = -((this.camX * ppu) % tileDrawW);
      for (let tx = off - tileDrawW; tx < W + tileDrawW; tx += tileDrawW) {
        ctx.drawImage(this.atlas.cobbleTile, tx, gY, tileDrawW, roadH);
      }
      ctx.restore();
    }

    // Timber Harbor Pier (x < 16)
    if (pierSplitX > 0) {
      const endDrawX = Math.min(W, pierSplitX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, gY, endDrawX, roadH);
      ctx.clip();
      const tileDrawW = 6.2 * ppu;
      const off = -((this.camX * ppu) % tileDrawW);
      for (let tx = off - tileDrawW; tx < endDrawX + tileDrawW; tx += tileDrawW) {
        ctx.drawImage(this.atlas.woodPierTile, tx, gY, tileDrawW, roadH);
      }
      // Wooden harbor support pilings below deck
      ctx.fillStyle = '#18120e';
      const pileStep = 3.2 * ppu;
      const pileOff = -((this.camX * ppu) % pileStep);
      for (let px = pileOff; px < endDrawX + pileStep; px += pileStep) {
        ctx.fillRect(px - 10, gY + 34, 20, roadH);
      }
      ctx.restore();
    }

    // 2. Real-Time Wet Rainwater Reflections on Cobblestones (Warm Streetlamps + Blue-Violet Stained Glass!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gY + 4, W, roadH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    for (const l of EXTERIOR_LAMPS) {
      if (l.x < 16) continue;
      const [sx] = this.toScreen(l.x, 0);
      if (sx < -180 || sx > W + 180) continue;
      const shimmer = 0.85 + 0.15 * Math.sin(this.worldElapsed * 4.2 + l.x);
      const rg = ctx.createRadialGradient(sx, gY + roadH * 0.28, 4, sx, gY + roadH * 0.36, ppu * 2.1);
      if (l.kind === 'emerald') {
        rg.addColorStop(0, `rgba(110, 240, 210, ${0.2 * shimmer})`);
        rg.addColorStop(1, 'rgba(80, 210, 180, 0)');
      } else {
        rg.addColorStop(0, `rgba(255, 198, 108, ${0.22 * shimmer})`);
        rg.addColorStop(1, 'rgba(240, 155, 62, 0)');
      }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(sx, gY + roadH * 0.34, ppu * 1.45, roadH * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sapphire & Amethyst Stained Glass Reflections in Sanctum Cathedral Plaza (x = 196 ± 6.8)
    for (const side of [-1, 1]) {
      const [sx] = this.toScreen(196 + side * 6.8, 0);
      if (sx < -240 || sx > W + 240) continue;
      const sg = ctx.createRadialGradient(sx, gY + roadH * 0.32, 6, sx, gY + roadH * 0.4, ppu * 2.8);
      sg.addColorStop(0, 'rgba(96, 138, 255, 0.24)');
      sg.addColorStop(0.55, 'rgba(130, 82, 240, 0.12)');
      sg.addColorStop(1, 'rgba(80, 96, 240, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(sx, gY + roadH * 0.4, ppu * 2.4, roadH * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderForegroundLayer(ctx: CanvasRenderingContext2D, gY: number, weather: WeatherMode): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;

    // 1. Drifting Volumetric Ankle-Level Ground Mist Ribbons
    ctx.save();
    const mistAlpha = weather === 'heavy_fog' ? 0.32 : 0.17;
    for (let i = 0; i < 6; i++) {
      const span = W + 520;
      const mx = (((i * 310 - this.camX * ppu * 1.08 - this.worldElapsed * (18 + i * 4)) % span) + span) % span - 260;
      const my = gY + 6 - (i % 3) * 14;
      const mw = 280 + (i % 3) * 90;
      const mh = 42 + (i % 2) * 18;
      const mg = ctx.createRadialGradient(mx, my, 8, mx, my, mw * 0.58);
      mg.addColorStop(0, rgbStr(this.curPalette.mist, mistAlpha));
      mg.addColorStop(1, rgbStr(this.curPalette.mist, 0));
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Soft-Blurred Foreground Framing Benches & Calla Lilies (STRICTLY anchored flush to bottom edge H+4!)
    ctx.save();
    ctx.filter = 'blur(1.8px)';
    for (const bx of FOREGROUND_BENCHES) {
      const sx = W * 0.5 + (bx - this.camX) * ppu * 1.24;
      const sp = this.atlas.benchFg;
      const drawW = sp.worldW * ppu * 1.12;
      const drawH = sp.worldH * ppu * 1.12;
      if (sx + drawW < -80 || sx - drawW > W + 80) continue;
      ctx.drawImage(sp.canvas, sx - drawW * 0.5, H + 4 - drawH, drawW, drawH);
    }
    for (const lx of FOREGROUND_LILIES) {
      const sx = W * 0.5 + (lx - this.camX) * ppu * 1.26;
      const sp = this.atlas.liliesFg;
      const drawW = sp.worldW * ppu * 0.96;
      const drawH = sp.worldH * ppu * 0.96;
      if (sx + drawW < -80 || sx - drawW > W + 80) continue;
      ctx.drawImage(sp.canvas, sx - drawW * 0.5, H + 6 - drawH, drawW, drawH);
    }
    ctx.restore();

    // 3. Fast Foreground Diagonal Rain Streaks & Soft-Blurred Crimson Maple Leaves
    this.vfx.drawRainLayer(ctx, 'fg', this.camX, this.toScreen, ppu, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.atlas.mapleLeaf, true, W, H, weather);
  }

  // ============================================================================
  // 4 HIGH-DETAIL HAND-PAINTED 2D INTERIORS (ZERO INDOOR RAIN, WINDOW RAIN & DRIPS)
  // ============================================================================
  private renderInteriorWorld(
    ctx: CanvasRenderingContext2D,
    loc: Exclude<LocationId, 'exterior'>,
    drawGlennInline: boolean
  ): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];
    const meta = INTERIORS[loc];
    const [leftWallX] = this.toScreen(meta.xMin - 2.2, 0);
    const [rightWallX] = this.toScreen(meta.xMax + 2.2, 0);

    // Deep dark enclosing stonework outside room bounds
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, W, H);

    // 1. Interior Back Wall & Architecture
    const wallTop = gY - 10.6 * ppu;
    const wallH = 10.6 * ppu;
    const roomW = rightWallX - leftWallX;

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftWallX, wallTop, roomW, wallH);
    ctx.clip();

    if (loc === 'cathedral_nave') {
      const bg = ctx.createLinearGradient(0, wallTop, 0, gY);
      bg.addColorStop(0, '#121824');
      bg.addColorStop(0.55, '#1e2738');
      bg.addColorStop(1, '#151c29');
      ctx.fillStyle = bg;
      ctx.fillRect(leftWallX, wallTop, roomW, wallH);
      this.drawInteriorAshlarCourses(ctx, leftWallX, wallTop, roomW, wallH, 'rgba(10,14,22,0.45)', 30);

      // 5 Colossal Gothic Stained-Glass Lancet Windows with LIVE RAIN VISIBLY STREAKING OUTSIDE!
      for (const wx of [-16, -8, 0, 8, 16]) {
        const [sx] = this.toScreen(wx, 0);
        if (sx < -240 || sx > W + 240) continue;
        this.drawWindowWithOutsideRain(ctx, sx, gY - 1.4 * ppu, 2.9 * ppu, 6.8 * ppu, 'stained_glass');

        // Soft sapphire-violet volumetric moonlight beam slanting diagonally across the cathedral nave!
        ctx.save();
        const beamGrad = ctx.createLinearGradient(sx, gY - 6.8 * ppu, sx - 2.4 * ppu, gY);
        beamGrad.addColorStop(0, 'rgba(102, 140, 255, 0.16)');
        beamGrad.addColorStop(1, 'rgba(102, 140, 255, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(sx - 1.2 * ppu, gY - 6.8 * ppu);
        ctx.lineTo(sx + 1.2 * ppu, gY - 6.8 * ppu);
        ctx.lineTo(sx - 1.1 * ppu, gY);
        ctx.lineTo(sx - 4.0 * ppu, gY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Towering Fluted Cathedral Columns & Ribbed Gothic Ceiling Vault Arches!
      for (let cx = -20; cx <= 20; cx += 8) {
        const [sx] = this.toScreen(cx, 0);
        this.drawInteriorColumn(ctx, sx, gY, 0.9 * ppu, 10.6 * ppu, '#2a3242');
      }
      ctx.save();
      ctx.strokeStyle = '#3c465a';
      ctx.lineWidth = 7;
      for (let cx = -20; cx < 20; cx += 8) {
        const [x0] = this.toScreen(cx, 0);
        const [x1] = this.toScreen(cx + 8, 0);
        const xm = (x0 + x1) * 0.5;
        ctx.beginPath();
        ctx.moveTo(x0, gY - 7.4 * ppu);
        ctx.quadraticCurveTo(x0 + (xm - x0) * 0.35, gY - 9.8 * ppu, xm, gY - 10.45 * ppu);
        ctx.quadraticCurveTo(x1 - (x1 - xm) * 0.35, gY - 9.8 * ppu, x1, gY - 7.4 * ppu);
        ctx.stroke();
        ctx.strokeStyle = '#0a0d14';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = '#3c465a';
        ctx.lineWidth = 7;
      }
      // Hanging Wrought-Iron Gothic Chandeliers suspended from vaulted arches!
      for (const chX of [-12, -4, 4, 12]) {
        const [sx] = this.toScreen(chX, 0);
        const topY = gY - 10.4 * ppu;
        const ringY = gY - 6.7 * ppu;
        ctx.strokeStyle = '#151a24';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(sx, topY);
        ctx.lineTo(sx, ringY);
        ctx.moveTo(sx - 1.05 * ppu, ringY);
        ctx.lineTo(sx + 1.05 * ppu, ringY);
        ctx.stroke();
        for (const co of [-0.95, -0.45, 0, 0.45, 0.95]) {
          ctx.fillStyle = '#f2e8cf';
          ctx.fillRect(sx + co * ppu - 2.2, ringY - 13, 4.4, 13);
        }
        this.drawLanternHalo(ctx, sx, ringY - 14, ppu * 2.4, 'amber', chX * 3);
      }
      ctx.restore();

      // Carved Gothic Oak Pews with recessed pointed-arch relief anchored strictly flush to gY
      for (const px of [-13, -5, 3, 11]) {
        const [sx] = this.toScreen(px, 0);
        ctx.fillStyle = '#2d201a';
        ctx.strokeStyle = '#0a0d14';
        ctx.lineWidth = 2.2;
        ctx.fillRect(sx - 1.8 * ppu, gY - 1.15 * ppu, 3.6 * ppu, 1.15 * ppu);
        ctx.strokeRect(sx - 1.8 * ppu, gY - 1.15 * ppu, 3.6 * ppu, 1.15 * ppu);
        // Carved Gothic relief arches along pew back
        ctx.strokeStyle = 'rgba(184, 155, 106, 0.25)';
        ctx.lineWidth = 1.4;
        for (let k = -1.2; k <= 1.21; k += 0.8) {
          ctx.beginPath();
          ctx.moveTo(sx + (k - 0.28) * ppu, gY - 0.14 * ppu);
          ctx.lineTo(sx + (k - 0.28) * ppu, gY - 0.72 * ppu);
          ctx.quadraticCurveTo(sx + k * ppu, gY - 0.96 * ppu, sx + (k + 0.28) * ppu, gY - 0.72 * ppu);
          ctx.lineTo(sx + (k + 0.28) * ppu, gY - 0.14 * ppu);
          ctx.stroke();
        }
        ctx.fillStyle = '#423026';
        ctx.strokeStyle = '#0a0d14';
        ctx.lineWidth = 2.2;
        ctx.fillRect(sx - 1.9 * ppu, gY - 1.22 * ppu, 3.8 * ppu, 0.16 * ppu);
        ctx.strokeRect(sx - 1.9 * ppu, gY - 1.22 * ppu, 3.8 * ppu, 0.16 * ppu);
      }

      // Grand Stone High Altar at East End (x = +19) with Tall Flickering Wax Candles!
      const [ax] = this.toScreen(19.5, 0);
      ctx.fillStyle = '#626878';
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.6;
      ctx.fillRect(ax - 2.6 * ppu, gY - 1.45 * ppu, 5.2 * ppu, 1.45 * ppu);
      ctx.strokeRect(ax - 2.6 * ppu, gY - 1.45 * ppu, 5.2 * ppu, 1.45 * ppu);
      // Crimson gilded altar cloth
      ctx.fillStyle = '#6c1826';
      ctx.fillRect(ax - 2.1 * ppu, gY - 1.45 * ppu, 4.2 * ppu, 0.95 * ppu);
      ctx.strokeStyle = '#d4b26e';
      ctx.lineWidth = 2;
      ctx.strokeRect(ax - 2.1 * ppu, gY - 1.45 * ppu, 4.2 * ppu, 0.95 * ppu);
      for (const co of [-1.7, -1.2, 1.2, 1.7]) {
        const cx = ax + co * ppu;
        const ch = (0.45 + (Math.abs(co) > 1.4 ? 0.18 : 0)) * ppu;
        ctx.fillStyle = '#efe6d0';
        ctx.fillRect(cx - 4, gY - 1.45 * ppu - ch, 8, ch);
        this.drawLanternHalo(ctx, cx, gY - 1.45 * ppu - ch - 4, ppu * 1.4, 'amber', cx);
      }

      // Tall Wrought-Iron Candelabra & Warm Halos along Nave
      for (const lx of [-18, -10, -2, 6, 14]) {
        const [sx] = this.toScreen(lx, 0);
        this.drawInteriorCandelabra(ctx, sx, gY, ppu, lx);
      }

      // Arched Oak Exit Double Door at x = -22.2
      const [ex] = this.toScreen(-22.2, 0);
      this.drawInteriorExitDoor(ctx, ex, gY, 2.7 * ppu, 4.1 * ppu, false);
    } else if (loc === 'tenement_interior') {
      // Cozy decayed Victorian parlor with wainscoting, warm hearth & 3 rain-lashed tall windows!
      const bg = ctx.createLinearGradient(0, wallTop, 0, gY);
      bg.addColorStop(0, '#1c181a');
      bg.addColorStop(0.65, '#2b2422');
      bg.addColorStop(1, '#1d1715');
      ctx.fillStyle = bg;
      ctx.fillRect(leftWallX, wallTop, roomW, wallH);

      // Vertical sepia Victorian wallpaper stripes & dark wooden wainscoting flush to gY
      ctx.fillStyle = 'rgba(255, 226, 180, 0.03)';
      for (let x = leftWallX; x < rightWallX; x += 26) {
        ctx.fillRect(x, wallTop, 10, wallH);
      }
      ctx.fillStyle = '#241a16';
      ctx.fillRect(leftWallX, gY - 1.8 * ppu, roomW, 1.8 * ppu);
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(leftWallX, gY - 1.8 * ppu, roomW, 1.8 * ppu);

      // 3 Tall Victorian Mullioned Windows showing LIVE DIAGONAL STORM RAIN OUTSIDE!
      for (const wx of [-4.5, 2.5, 9.2]) {
        const [sx] = this.toScreen(wx, 0);
        this.drawWindowWithOutsideRain(ctx, sx, gY - 2.1 * ppu, 2.1 * ppu, 3.8 * ppu, 'mullioned');
      }

      // Stone Hearth Fireplace with Glowing Dying Embers (x = 6.2)
      const [fx] = this.toScreen(6.2, 0);
      ctx.fillStyle = '#474345';
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.6;
      ctx.fillRect(fx - 1.6 * ppu, gY - 2.6 * ppu, 3.2 * ppu, 2.6 * ppu);
      ctx.strokeRect(fx - 1.6 * ppu, gY - 2.6 * ppu, 3.2 * ppu, 2.6 * ppu);
      ctx.fillStyle = '#120d0c';
      ctx.fillRect(fx - 0.9 * ppu, gY - 1.4 * ppu, 1.8 * ppu, 1.4 * ppu);
      this.drawLanternHalo(ctx, fx, gY - 0.65 * ppu, ppu * 2.5, 'amber', 62);

      // Vintage Desk & Bookshelf flush to gY
      const [dx] = this.toScreen(-1.0, 0);
      ctx.fillStyle = '#36261d';
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.2;
      ctx.fillRect(dx - 1.4 * ppu, gY - 1.15 * ppu, 2.8 * ppu, 0.2 * ppu);
      ctx.strokeRect(dx - 1.4 * ppu, gY - 1.15 * ppu, 2.8 * ppu, 0.2 * ppu);
      ctx.fillRect(dx - 1.2 * ppu, gY - 0.95 * ppu, 0.2 * ppu, 0.95 * ppu);
      ctx.fillRect(dx + 1.0 * ppu, gY - 0.95 * ppu, 0.2 * ppu, 0.95 * ppu);
      this.drawLanternHalo(ctx, dx + 0.5 * ppu, gY - 1.55 * ppu, ppu * 1.9, 'amber', 10);

      // Exit Oak Door at x = -11.5
      const [ex] = this.toScreen(-11.5, 0);
      this.drawInteriorExitDoor(ctx, ex, gY, 2.1 * ppu, 3.3 * ppu, false);
    } else if (loc === 'alchemical_lab') {
      // WINDOWLESS SUBTERRANEAN ALCHEMICAL LAB: ZERO RAIN VISUALS, ZERO RAIN AUDIO!
      const bg = ctx.createLinearGradient(0, wallTop, 0, gY);
      bg.addColorStop(0, '#0a1016');
      bg.addColorStop(0.55, '#131d26');
      bg.addColorStop(1, '#0d141c');
      ctx.fillStyle = bg;
      ctx.fillRect(leftWallX, wallTop, roomW, wallH);
      this.drawInteriorAshlarCourses(ctx, leftWallX, wallTop, roomW, wallH, 'rgba(6,10,16,0.58)', 28);

      // Heavy Subterranean Stone Vault Piers anchored flush to gY
      for (let cx = -16; cx <= 16; cx += 8) {
        const [sx] = this.toScreen(cx, 0);
        this.drawInteriorColumn(ctx, sx, gY, 1.1 * ppu, 10.6 * ppu, '#26303d');
      }

      // Glowing Alchemical Ten-Month God-Blood Elixir Glass Vats & Brass Conduits!
      const vats: [number, 'emerald' | 'crimson'][] = [
        [-11, 'emerald'],
        [-3, 'crimson'],
        [5, 'emerald'],
        [13, 'crimson'],
      ];
      for (const [vx, col] of vats) {
        const [sx] = this.toScreen(vx, 0);
        // Stone plinth strictly at gY
        ctx.fillStyle = '#333b48';
        ctx.strokeStyle = '#0a0d14';
        ctx.lineWidth = 2.4;
        ctx.fillRect(sx - 1.15 * ppu, gY - 0.9 * ppu, 2.3 * ppu, 0.9 * ppu);
        ctx.strokeRect(sx - 1.15 * ppu, gY - 0.9 * ppu, 2.3 * ppu, 0.9 * ppu);

        // Tall luminescent glass cylinder vat
        const isEm = col === 'emerald';
        const vg = ctx.createLinearGradient(sx - 0.8 * ppu, gY - 4.4 * ppu, sx + 0.8 * ppu, gY - 0.9 * ppu);
        vg.addColorStop(0, isEm ? 'rgba(72, 232, 186, 0.58)' : 'rgba(220, 58, 76, 0.6)');
        vg.addColorStop(1, isEm ? 'rgba(22, 110, 92, 0.82)' : 'rgba(98, 16, 28, 0.85)');
        ctx.fillStyle = vg;
        ctx.fillRect(sx - 0.82 * ppu, gY - 4.4 * ppu, 1.64 * ppu, 3.5 * ppu);
        ctx.strokeRect(sx - 0.82 * ppu, gY - 4.4 * ppu, 1.64 * ppu, 3.5 * ppu);

        // Rising tiny alchemy bubbles inside vat
        ctx.fillStyle = 'rgba(240, 255, 250, 0.55)';
        for (let b = 0; b < 5; b++) {
          const by = gY - 1.1 * ppu - (((this.worldElapsed * 0.85 + b * 0.72 + vx) % 3.1) * ppu);
          const bx = sx + Math.sin(this.worldElapsed * 2.2 + b * 2) * 0.45 * ppu;
          ctx.beginPath();
          ctx.arc(bx, by, 2.5 + (b % 2), 0, Math.PI * 2);
          ctx.fill();
        }

        // Brass lid & glow halo
        ctx.fillStyle = '#8a7248';
        ctx.fillRect(sx - 0.98 * ppu, gY - 4.65 * ppu, 1.96 * ppu, 0.28 * ppu);
        ctx.strokeRect(sx - 0.98 * ppu, gY - 4.65 * ppu, 1.96 * ppu, 0.28 * ppu);
        this.drawLanternHalo(ctx, sx, gY - 2.6 * ppu, ppu * 2.8, isEm ? 'emerald' : 'crimson', vx);
      }

      // Iron Exit Ladder ascending straight up to overhead lab hatch at x = -18.8!
      const [ex] = this.toScreen(-18.8, 0);
      this.drawInteriorExitDoor(ctx, ex, gY, 1.6 * ppu, 7.6 * ppu, true);
    } else if (loc === 'bell_tower_interior') {
      // Rusted Bell Tower Interior: stone & heavy timber framing, huge turning gears & rain outside tall arches!
      const bg = ctx.createLinearGradient(0, wallTop, 0, gY);
      bg.addColorStop(0, '#141822');
      bg.addColorStop(0.6, '#242934');
      bg.addColorStop(1, '#181c26');
      ctx.fillStyle = bg;
      ctx.fillRect(leftWallX, wallTop, roomW, wallH);
      this.drawInteriorAshlarCourses(ctx, leftWallX, wallTop, roomW, wallH, 'rgba(10,14,22,0.5)', 28);

      // Tall Arched Belfry Louver Windows with LIVE DIAGONAL STORM RAIN OUTSIDE!
      for (const wx of [-4, 4]) {
        const [sx] = this.toScreen(wx, 0);
        this.drawWindowWithOutsideRain(ctx, sx, gY - 2.0 * ppu, 2.2 * ppu, 5.4 * ppu, 'stained_glass');
      }

      // Giant Slowly Turning Iron Waterwheel Clockwork Gears!
      for (const [gx, gy, gr, spd] of [[0, 4.6, 2.1, 0.45], [3.1, 3.1, 1.25, -0.76]]) {
        const [sx, sy] = this.toScreen(gx, gy);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(this.worldElapsed * spd);
        ctx.strokeStyle = '#0c1018';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(0, 0, gr * ppu, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#5e564d';
        ctx.lineWidth = 5;
        ctx.stroke();
        for (let t = 0; t < 12; t++) {
          const a = (t / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * gr * ppu, Math.sin(a) * gr * ppu);
          ctx.stroke();
          ctx.fillStyle = '#4c453e';
          ctx.save();
          ctx.translate(Math.cos(a) * (gr * ppu + 5), Math.sin(a) * (gr * ppu + 5));
          ctx.rotate(a);
          ctx.fillRect(-5, -6, 10, 12);
          ctx.restore();
        }
        ctx.restore();
      }

      // Hanging Hemp Bell Rope & Sister Serena's Lectern (environmental storytelling only!)
      const [rx] = this.toScreen(0, 0);
      ctx.strokeStyle = '#8b775a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rx, wallTop);
      ctx.quadraticCurveTo(rx + Math.sin(this.worldElapsed * 1.1) * 10, gY - 3 * ppu, rx, gY - 0.6 * ppu);
      ctx.stroke();

      for (const lx of [-7, 7]) {
        const [sx] = this.toScreen(lx, 0);
        this.drawInteriorCandelabra(ctx, sx, gY, ppu, lx);
      }

      // Exit Oak Door at x = -9.5
      const [ex] = this.toScreen(-9.5, 0);
      this.drawInteriorExitDoor(ctx, ex, gY, 2.2 * ppu, 3.5 * ppu, false);
    }

    ctx.restore();

    // 2. Flat Interior Floor Strip flush at gY (ZERO platforms!)
    const floorH = Math.max(80, H - gY + 32);
    const tile =
      meta.floorMaterial === 'marble'
        ? this.atlas.marbleTile
        : meta.floorMaterial === 'wood'
          ? this.atlas.woodPierTile
          : this.atlas.cobbleTile;
    const tileW = 7.4 * ppu;
    const off = -((this.camX * ppu) % tileW);
    for (let tx = off - tileW; tx < W + tileW; tx += tileW) {
      ctx.drawImage(tile, tx, gY, tileW, floorH);
    }
    // Soft marble specular reflections inside Sanctum Cathedral Nave!
    if (loc === 'cathedral_nave') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const wx of [-16, -8, 0, 8, 16]) {
        const [sx] = this.toScreen(wx, 0);
        if (sx < -220 || sx > W + 220) continue;
        const rg = ctx.createRadialGradient(sx - ppu * 1.4, gY + floorH * 0.36, 4, sx - ppu * 1.4, gY + floorH * 0.42, ppu * 2.5);
        rg.addColorStop(0, 'rgba(98, 134, 255, 0.16)');
        rg.addColorStop(1, 'rgba(98, 134, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(sx - ppu * 1.4, gY + floorH * 0.38, ppu * 2.2, floorH * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Crimson gilded nave carpet runner
      ctx.fillStyle = 'rgba(116, 22, 36, 0.78)';
      ctx.fillRect(leftWallX, gY + 6, roomW, 18);
      ctx.fillStyle = 'rgba(218, 182, 110, 0.7)';
      ctx.fillRect(leftWallX, gY + 6, roomW, 2);
      ctx.fillRect(leftWallX, gY + 22, roomW, 2);
    }

    // 3. Visible Falling Ceiling Water Drips in Underground Lab ONLY (0% rain!)
    if (loc === 'alchemical_lab') {
      ctx.save();
      ctx.strokeStyle = 'rgba(210, 232, 245, 0.55)';
      ctx.lineWidth = 1.6;
      for (const d of this.undergroundDrips) {
        const [dx, dy] = this.toScreen(d.x, d.y);
        ctx.beginPath();
        ctx.moveTo(dx, dy - 9);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Floor ripples + Glenn Winston + Combat VFX! (ZERO indoor rain!)
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    if (drawGlennInline) {
      this.glennRig.draw(ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, ppu);
      this.vfx.drawCombatVFX(ctx, this.toScreen, ppu, this.realElapsed);
    }
  }

  /**
   * Renders an interior Gothic or mullioned window with LIVE DIAGONAL RAIN STREAKING OUTSIDE
   * cleanly clipped behind the glass while zero rain ever enters the interior room!
   */
  private drawWindowWithOutsideRain(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    w: number,
    h: number,
    style: 'stained_glass' | 'mullioned'
  ): void {
    ctx.save();
    const hw = w * 0.5;
    if (style === 'stained_glass') {
      const springY = baseY - h * 0.62;
      ctx.beginPath();
      ctx.moveTo(cx - hw, baseY);
      ctx.lineTo(cx - hw, springY);
      ctx.quadraticCurveTo(cx - hw * 0.85, baseY - h * 0.9, cx, baseY - h);
      ctx.quadraticCurveTo(cx + hw * 0.85, baseY - h * 0.9, cx + hw, springY);
      ctx.lineTo(cx + hw, baseY);
      ctx.closePath();
    } else {
      ctx.beginPath();
      ctx.rect(cx - hw, baseY - h, w, h);
    }
    ctx.save();
    ctx.clip();

    // 1. Stormy dark coastal sky visible outside the window
    const outSky = ctx.createLinearGradient(cx, baseY - h, cx, baseY);
    outSky.addColorStop(0, '#182438');
    outSky.addColorStop(1, '#31445d');
    ctx.fillStyle = outSky;
    ctx.fillRect(cx - hw, baseY - h, w, h);

    // 2. LIVE ANIMATED DIAGONAL RAIN STREAKS SPREAD ACROSS FULL WINDOW HEIGHT!
    ctx.strokeStyle = 'rgba(228, 240, 255, 0.58)';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    const xSpan = w + 54;
    const ySpan = h + 46;
    for (let i = 0; i < 34; i++) {
      const seedX = ((i * 73.13 + cx * 0.17) % xSpan + xSpan) % xSpan;
      const seedY = ((i * 139.7 + cx * 0.31) % ySpan + ySpan) % ySpan;
      const spd = 310 + (i % 5) * 48;
      const rx = cx - hw - 18 + (((seedX - this.worldElapsed * spd * 0.24) % xSpan) + xSpan) % xSpan;
      const ry = baseY - h - 18 + ((seedY + this.worldElapsed * spd) % ySpan);
      ctx.beginPath();
      ctx.moveTo(rx, ry - 26);
      ctx.lineTo(rx - 6.5, ry);
      ctx.stroke();
    }

    // 3. Translucent Stained-Glass Tint or Clear Rainy Pane Sheen + Lead Mullions
    if (style === 'stained_glass') {
      const glass = ctx.createLinearGradient(cx, baseY - h, cx, baseY);
      glass.addColorStop(0, 'rgba(116, 72, 245, 0.52)');
      glass.addColorStop(0.5, 'rgba(66, 128, 255, 0.44)');
      glass.addColorStop(1, 'rgba(42, 82, 210, 0.54)');
      ctx.fillStyle = glass;
      ctx.fillRect(cx - hw, baseY - h, w, h);

      // Lead diamond tracery
      ctx.strokeStyle = 'rgba(12, 16, 26, 0.72)';
      ctx.lineWidth = 1.6;
      const step = Math.max(18, w / 5);
      for (let y = baseY - h; y < baseY + w; y += step) {
        ctx.beginPath();
        ctx.moveTo(cx - hw, y);
        ctx.lineTo(cx + hw, y - w);
        ctx.moveTo(cx - hw, y - w);
        ctx.lineTo(cx + hw, y);
        ctx.stroke();
      }
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, baseY - h);
      ctx.lineTo(cx, baseY);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(180, 205, 232, 0.1)';
      ctx.fillRect(cx - hw, baseY - h, w, h);
      ctx.strokeStyle = '#1d1614';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, baseY - h);
      ctx.lineTo(cx, baseY);
      ctx.moveTo(cx - hw, baseY - h * 0.5);
      ctx.lineTo(cx + hw, baseY - h * 0.5);
      ctx.stroke();
    }

    ctx.restore(); // end clip

    // Stone/timber window frame outline
    ctx.strokeStyle = '#0a0d14';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawInteriorAshlarCourses(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    stroke: string,
    courseH: number
  ): void {
    ctx.save();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.4;
    const rows = Math.ceil(h / courseH);
    for (let r = 0; r < rows; r++) {
      const ry = y + r * courseH;
      ctx.beginPath();
      ctx.moveTo(x, ry);
      ctx.lineTo(x + w, ry);
      ctx.stroke();
      const off = (r % 2) * 32;
      for (let bx = x + off; bx < x + w; bx += 64) {
        ctx.beginPath();
        ctx.moveTo(bx, ry);
        ctx.lineTo(bx, ry + courseH);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawInteriorColumn(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    w: number,
    h: number,
    color: string
  ): void {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0a0d14';
    ctx.lineWidth = 2.6;
    ctx.fillRect(cx - w * 0.5, baseY - h, w, h);
    ctx.strokeRect(cx - w * 0.5, baseY - h, w, h);
    ctx.fillStyle = 'rgba(200, 218, 240, 0.08)';
    ctx.fillRect(cx - w * 0.35, baseY - h, w * 0.18, h);
    // Stone plinth strictly at baseY
    ctx.fillStyle = '#464f60';
    ctx.fillRect(cx - w * 0.68, baseY - 0.55 * this.ppu, w * 1.36, 0.55 * this.ppu);
    ctx.strokeRect(cx - w * 0.68, baseY - 0.55 * this.ppu, w * 1.36, 0.55 * this.ppu);
    ctx.restore();
  }

  private drawInteriorCandelabra(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    ppu: number,
    seed: number
  ): void {
    ctx.save();
    ctx.strokeStyle = '#141922';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 12, baseY);
    ctx.lineTo(cx + 12, baseY);
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx, baseY - 2.3 * ppu);
    ctx.moveTo(cx - 18, baseY - 2.15 * ppu);
    ctx.quadraticCurveTo(cx, baseY - 1.95 * ppu, cx + 18, baseY - 2.15 * ppu);
    ctx.stroke();
    for (const dx of [-18, 0, 18]) {
      ctx.fillStyle = '#efe5cf';
      ctx.fillRect(cx + dx - 2.5, baseY - 2.38 * ppu, 5, 14);
    }
    this.drawLanternHalo(ctx, cx, baseY - 2.45 * ppu, ppu * 2.1, 'amber', seed);
    ctx.restore();
  }

  private drawInteriorExitDoor(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    w: number,
    h: number,
    isLadder: boolean
  ): void {
    ctx.save();
    if (isLadder) {
      // Heavy riveted iron ladder climbing up to surface hatch
      ctx.strokeStyle = '#485466';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.3, baseY);
      ctx.lineTo(cx - w * 0.3, baseY - h);
      ctx.moveTo(cx + w * 0.3, baseY);
      ctx.lineTo(cx + w * 0.3, baseY - h);
      for (let ry = baseY - 22; ry > baseY - h; ry -= 26) {
        ctx.moveTo(cx - w * 0.3, ry);
        ctx.lineTo(cx + w * 0.3, ry);
      }
      ctx.stroke();
      ctx.fillStyle = '#252e3a';
      ctx.fillRect(cx - w * 0.65, baseY - h - 12, w * 1.3, 14);
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(cx - w * 0.65, baseY - h - 12, w * 1.3, 14);
    } else {
      // Carved recessed Gothic oak exit door strictly flush to baseY
      ctx.fillStyle = '#32241c';
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.5, baseY);
      ctx.lineTo(cx - w * 0.5, baseY - h * 0.68);
      ctx.quadraticCurveTo(cx - w * 0.45, baseY - h * 0.94, cx, baseY - h);
      ctx.quadraticCurveTo(cx + w * 0.45, baseY - h * 0.94, cx + w * 0.5, baseY - h * 0.68);
      ctx.lineTo(cx + w * 0.5, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Center seam, carved Gothic oak arch reliefs & brass rings
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.lineTo(cx, baseY - h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(12, 16, 22, 0.55)';
      ctx.lineWidth = 1.8;
      for (const side of [-1, 1]) {
        const px = cx + side * w * 0.25;
        const pw = w * 0.34;
        ctx.strokeRect(px - pw * 0.5, baseY - h * 0.62, pw, h * 0.52);
      }
      ctx.strokeStyle = '#d4b26e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx - 10, baseY - h * 0.36, 5, 0, Math.PI * 2);
      ctx.arc(cx + 10, baseY - h * 0.36, 5, 0, Math.PI * 2);
      ctx.stroke();
      this.drawLanternHalo(ctx, cx, baseY - h * 0.78, this.ppu * 1.7, 'amber', cx);
    }
    ctx.restore();
  }

  private drawLanternHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    tone: 'amber' | 'emerald' | 'crimson',
    seed: number
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 1) return;
    const flick = 0.92 + 0.08 * Math.sin(this.worldElapsed * 5.2 + seed * 1.9);
    const r = radius * flick;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (tone === 'emerald') {
      g.addColorStop(0, `rgba(180, 255, 236, ${0.42 * flick})`);
      g.addColorStop(0.45, `rgba(74, 215, 178, ${0.16 * flick})`);
      g.addColorStop(1, 'rgba(40, 180, 145, 0)');
    } else if (tone === 'crimson') {
      g.addColorStop(0, `rgba(255, 165, 165, ${0.34 * flick})`);
      g.addColorStop(0.45, `rgba(210, 52, 70, ${0.14 * flick})`);
      g.addColorStop(1, 'rgba(160, 30, 45, 0)');
    } else {
      g.addColorStop(0, `rgba(255, 236, 182, ${0.44 * flick})`);
      g.addColorStop(0.42, `rgba(242, 176, 86, ${0.18 * flick})`);
      g.addColorStop(1, 'rgba(220, 130, 42, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Pre-renders a crisp 2x Retina seamless distant Gothic cathedral/castle skyline panorama
   * (Silksong / Nine Sols atmospheric silhouette layering).
   */
  private buildDistantSkylineTile(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 420;
    const ctx = c.getContext('2d')!;
    const baseY = c.height;

    // Distant hazy coastal ridge
    ctx.fillStyle = 'rgba(26, 37, 52, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= 1600; x += 80) {
      const y = baseY - 120 - Math.sin(x * 0.008) * 38 - Math.cos(x * 0.021) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(1600, baseY);
    ctx.closePath();
    ctx.fill();

    // Distant Gothic abbey spires, steep gables, flying buttresses & arched viaducts
    ctx.fillStyle = 'rgba(19, 28, 42, 0.86)';
    const blocks: [number, number, number, 'spire' | 'gable' | 'dome' | 'tower'][] = [
      [40, 120, 180, 'gable'],
      [150, 90, 260, 'spire'],
      [240, 150, 165, 'gable'],
      [400, 110, 320, 'spire'],
      [495, 160, 210, 'tower'],
      [660, 130, 175, 'dome'],
      [810, 100, 290, 'spire'],
      [905, 150, 185, 'gable'],
      [1080, 120, 345, 'spire'],
      [1200, 170, 200, 'tower'],
      [1390, 140, 175, 'gable'],
      [1510, 90, 230, 'spire'],
    ];
    for (const [bx, bw, bh, kind] of blocks) {
      ctx.fillRect(bx, baseY - bh * 0.68, bw, bh * 0.68);
      if (kind === 'spire') {
        ctx.beginPath();
        ctx.moveTo(bx - 6, baseY - bh * 0.68);
        ctx.lineTo(bx + bw * 0.5, baseY - bh);
        ctx.lineTo(bx + bw + 6, baseY - bh * 0.68);
        ctx.closePath();
        ctx.fill();
        // Cross finial
        ctx.fillRect(bx + bw * 0.5 - 1.5, baseY - bh - 16, 3, 18);
        ctx.fillRect(bx + bw * 0.5 - 6, baseY - bh - 11, 12, 2.5);
      } else if (kind === 'gable') {
        ctx.beginPath();
        ctx.moveTo(bx - 4, baseY - bh * 0.68);
        ctx.lineTo(bx + bw * 0.5, baseY - bh * 0.92);
        ctx.lineTo(bx + bw + 4, baseY - bh * 0.68);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'dome') {
        ctx.beginPath();
        ctx.arc(bx + bw * 0.5, baseY - bh * 0.68, bw * 0.46, Math.PI, 0);
        ctx.fill();
      } else {
        // Battlement crenellations
        for (let cx = bx; cx < bx + bw; cx += 22) {
          ctx.fillRect(cx, baseY - bh * 0.74, 12, 16);
        }
      }

      // Faint tiny distant amber lit windows on silhouettes
      ctx.fillStyle = 'rgba(248, 204, 126, 0.35)';
      for (let wy = baseY - bh * 0.56; wy < baseY - 40; wy += 32) {
        for (let wx = bx + 18; wx < bx + bw - 18; wx += 24) {
          if (((wx + wy) | 0) % 3 === 0) {
            ctx.fillRect(wx, wy, 5, 9);
          }
        }
      }
      ctx.fillStyle = 'rgba(19, 28, 42, 0.86)';
    }

    // Distant arched viaduct spanning left-to-right near the base
    ctx.fillStyle = 'rgba(14, 21, 33, 0.9)';
    ctx.fillRect(0, baseY - 76, 1600, 14);
    for (let ax = 0; ax < 1600; ax += 80) {
      ctx.fillRect(ax, baseY - 64, 18, 64);
    }

    return c;
  }
}
