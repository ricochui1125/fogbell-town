import {
  DoorwayDef,
  HudSnapshot,
  KeybindAction,
  Language,
  LightingMode,
  LocationId,
  ResolutionPreset,
  SoundSettings,
  WeatherMode,
} from '../types/game';
import {
  EXTERIOR_BUILDINGS,
  EXTERIOR_LAMPS,
  EXTERIOR_TREES,
  INTERIORS,
  findNearbyDoorway,
  getAcoustic,
  getBounds,
} from '../world/WorldLayout';
import { ArtAssetEntry, ArtBank, createArtBank } from '../world/ArtAssets';
import { SettingsStore } from '../config/SettingsStore';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRig, RimLightInfo } from './GlennRig';
import { GlennController } from './GlennController';
import { GameHUD } from '../ui/HUD';

interface LightingTint {
  skyOverlay: [number, number, number, number];
  mistColor: [number, number, number];
  moonAlpha: number;
  bokehAlpha: number;
  stoneGlazeAlpha: number;
}

const TINTS: Record<LightingMode, LightingTint> = {
  overcast: {
    skyOverlay: [24, 38, 56, 0.14],
    mistColor: [110, 132, 152],
    moonAlpha: 0.48,
    bokehAlpha: 0.42,
    stoneGlazeAlpha: 0.08,
  },
  twilight: {
    skyOverlay: [34, 28, 56, 0.24],
    mistColor: [86, 84, 112],
    moonAlpha: 0.72,
    bokehAlpha: 0.56,
    stoneGlazeAlpha: 0.15,
  },
  fullmoon: {
    skyOverlay: [10, 22, 46, 0.22],
    mistColor: [74, 102, 134],
    moonAlpha: 0.96,
    bokehAlpha: 0.68,
    stoneGlazeAlpha: 0.12,
  },
};

interface UndergroundDrip {
  x: number;
  y: number;
  vy: number;
}

interface InteriorMetrics {
  drawW: number;
  drawH: number;
  worldSpan: number;
  xMin: number;
  xMax: number;
  exitDoorX: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * True 2.5D Multi-Plane Hand-Painted Engine for Fogbell Town:
 * - Restored cinematic camera zoom framing the full Sanctum Cathedral facade (amber rose window + lancets + doors + streetlamp + cobblestones)
 * - Warm amber-gold Sanctum Cathedral stained glass casting golden puddle reflections onto wet cobblestones
 * - ZERO unwanted foreground grass, ZERO floating wheels, ZERO interior invisible blockers
 * - 1:1 world-locked interior floors with exact doorNormX exit trigger & [F] prompt centered dead-on the wooden exit door
 * - World-anchored frozen rain & maple leaves during 3s grayscale E Time Stop
 * - Minimalist top-left 3-Watch HP HUD + ESC Hunter's Settings Menu using the attached crimson-and-black frame artwork
 */
export class Game25D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly worldCanvas: HTMLCanvasElement;
  private readonly worldCtx: CanvasRenderingContext2D;

  private readonly art: ArtBank;
  private readonly settingsStore: SettingsStore;
  private readonly vfx: WeatherAndWaterSystem;
  private readonly audio: AudioEngine;
  private readonly glennRig: GlennRig;
  private readonly controller: GlennController;
  private readonly hud: GameHUD;

  private W = 1280;
  private H = 720;
  private dpr = 1;
  private ppu = 50;
  private groundScreenY = 605;

  private camX = 197.5;
  private camY = 0;

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  private settingsOpen = false;

  private curMist: [number, number, number] = [110, 132, 152];
  private curSkyOverlay: [number, number, number, number] = [24, 38, 56, 0.14];
  private curMoonAlpha = 0.48;
  private curBokehAlpha = 0.42;
  private curStoneGlaze = 0.08;

  private fadeOpacity = 0;
  private transitionPhase: 'idle' | 'out' | 'in' = 'idle';
  private pendingDoorway: DoorwayDef | null = null;

  private readonly undergroundDrips: UndergroundDrip[] = [];
  private undergroundDripTimer = 1.6;
  private fogbellTimer = 14;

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

    this.art = createArtBank();
    this.settingsStore = new SettingsStore();
    this.vfx = new WeatherAndWaterSystem();
    this.audio = new AudioEngine();
    this.audio.applySoundSettings(this.settingsStore.data.sound);

    this.glennRig = new GlennRig();
    this.controller = new GlennController(this.vfx, this.audio);
    this.controller.setKeybinds(this.settingsStore.data.keybinds);

    this.hud = new GameHUD(hudContainer, {
      onToggleSettings: (forceOpen) => {
        this.toggleSettings(forceOpen);
      },
      onChangeLanguage: (lang: Language) => {
        this.settingsStore.setLanguage(lang);
      },
      onChangeSound: (partial: Partial<SoundSettings>) => {
        this.settingsStore.setSound(partial);
        this.audio.applySoundSettings(this.settingsStore.data.sound);
      },
      onChangeResolution: (res: ResolutionPreset) => {
        this.settingsStore.setResolution(res);
        this.handleResize();
      },
      onRebindKey: (action: KeybindAction, code: string) => {
        this.settingsStore.rebind(action, code);
        this.controller.setKeybinds(this.settingsStore.data.keybinds);
      },
      onRestoreDefaults: () => {
        this.settingsStore.restoreDefaults();
        this.audio.applySoundSettings(this.settingsStore.data.sound);
        this.controller.setKeybinds(this.settingsStore.data.keybinds);
        this.handleResize();
      },
      onTestSound: (kind) => {
        this.audio.unlock();
        if (kind === 'whip') this.audio.playSlash(1.04);
        else if (kind === 'splash') this.audio.playWaterShift();
        else this.audio.playTimeStopTap();
      },
      onTriggerSkill: (action) => {
        this.audio.unlock();
        if (this.settingsOpen || this.transitionPhase === 'out') return;
        this.controller.triggerSkill(action);
      },
    });

    for (let i = 0; i < 30; i++) {
      const s = Math.sin(i * 91.7) * 0.5 + 0.5;
      const s2 = Math.cos(i * 47.3) * 0.5 + 0.5;
      this.distantBokeh.push({
        x: i * 66 + s * 34,
        yNorm: 0.44 + s2 * 0.24,
        r: 9 + (i % 4) * 4.5,
        warm: true,
        phase: i * 1.1,
      });
    }

    this.handleResize();
    this.vfx.recenterWorldWeather(this.camX);
    this.bindEvents();
  }

  public start(): void {
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  private toggleSettings(forceOpen?: boolean): void {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !this.settingsOpen;
    this.settingsOpen = next;
    if (next) {
      this.controller.clearInputs();
    }
  }

  /**
   * Computes exact 1:1 world-aligned interior dimensions so Glenn walks freely edge-to-edge
   * across the entire wooden/stone floor (ZERO invisible blockers!) and the exit trigger + [F] prompt
   * land dead-center on the painted exit door!
   */
  private getInteriorMetrics(loc: Exclude<LocationId, 'exterior'>): InteriorMetrics {
    const bgEntry = this.getInteriorBg(loc);
    const aspect = bgEntry.loaded
      ? bgEntry.img.naturalHeight / Math.max(1, bgEntry.img.naturalWidth)
      : 9 / 16;
    const drawH = Math.max(this.H + 8, this.groundScreenY / 0.855);
    const drawW = Math.max(this.W + 24, drawH / Math.max(0.2, aspect));
    const worldSpan = drawW / Math.max(10, this.ppu);
    const half = worldSpan * 0.5;
    const exitDoorX = (INTERIORS[loc].doorNormX - 0.5) * worldSpan;
    return {
      drawW,
      drawH,
      worldSpan,
      xMin: -half + 0.85,
      xMax: half - 0.85,
      exitDoorX,
    };
  }

  private getInteriorBg(loc: Exclude<LocationId, 'exterior'>): ArtAssetEntry {
    if (loc === 'cathedral_nave') return this.art.cathedralNaveBg;
    if (loc === 'tenement_interior') return this.art.tenementInteriorBg;
    if (loc === 'alchemical_lab') return this.art.alchemicalLabBg;
    return this.art.bellTowerInteriorBg;
  }

  private handleResize = (): void => {
    this.W = Math.max(320, window.innerWidth);
    this.H = Math.max(240, window.innerHeight);

    const resPreset = this.settingsStore.data.resolution;
    if (resPreset === 'auto') {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    } else {
      const targetW = resPreset === '1920x1080' ? 1920 : resPreset === '1600x900' ? 1600 : 1280;
      this.dpr = clamp(targetW / this.W, 0.75, 2.25);
    }

    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.worldCanvas.width = this.canvas.width;
    this.worldCanvas.height = this.canvas.height;

    this.ppu = clamp(this.H / 14.4, 42, 86);
    this.groundScreenY = Math.round(this.H * 0.84);
    this.controller.setViewWidthMeters(this.W / this.ppu);

    if (this.controller.location !== 'exterior') {
      const m = this.getInteriorMetrics(this.controller.location);
      this.controller.setActiveBounds({ xMin: m.xMin, xMax: m.xMax });
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();

      if (this.settingsOpen && this.hud.handleKeybindCapture(e.code)) {
        e.preventDefault();
        return;
      }

      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.toggleSettings();
        return;
      }

      // Settings bottom-bar shortcuts matching the attached Hunter's Settings frame (`R` Restore, `F` Apply/Close)
      if (this.settingsOpen && !e.repeat) {
        if (e.code === 'KeyR') {
          e.preventDefault();
          this.settingsStore.restoreDefaults();
          this.audio.applySoundSettings(this.settingsStore.data.sound);
          this.controller.setKeybinds(this.settingsStore.data.keybinds);
          this.hud.refreshSettingsPane();
        } else if (e.code === 'KeyF') {
          e.preventDefault();
          this.toggleSettings(false);
        }
        return;
      }

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === this.settingsStore.data.keybinds.interact && !e.repeat) {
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
      if (this.settingsOpen || this.transitionPhase === 'out') return;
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
    const loc = this.controller.location;
    const doorOverride = loc !== 'exterior' ? this.getInteriorMetrics(loc).exitDoorX : undefined;
    const nearby = findNearbyDoorway(loc, this.controller.x, doorOverride);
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
    const simDt = this.settingsOpen ? 0 : realDt;
    this.realElapsed += simDt;

    if (simDt > 0) {
      // 1. Fade-to-black doorway transitions (spawning directly in front of the exact interior exit door!)
      if (this.transitionPhase === 'out') {
        this.fadeOpacity = Math.min(1, this.fadeOpacity + simDt * 2.9);
        if (this.fadeOpacity >= 1 && this.pendingDoorway) {
          const dest = this.pendingDoorway;
          this.pendingDoorway = null;
          if (dest.toLocation !== 'exterior') {
            const m = this.getInteriorMetrics(dest.toLocation);
            // Spawn right inside the wooden exit door with full edge-to-edge walkable floor!
            this.controller.moveToLocation(dest.toLocation, m.exitDoorX + 0.6, { xMin: m.xMin, xMax: m.xMax });
          } else {
            this.controller.moveToLocation('exterior', dest.targetX, null);
          }
          this.snapCameraImmediate();
          this.vfx.recenterWorldWeather(this.camX);
          this.undergroundDrips.length = 0;
          this.transitionPhase = 'in';
        }
      } else if (this.transitionPhase === 'in') {
        this.fadeOpacity = Math.max(0, this.fadeOpacity - simDt * 2.5);
        if (this.fadeOpacity <= 0) {
          this.transitionPhase = 'idle';
        }
      }

      // Keep active interior bounds synced smoothly once image finishes loading
      if (this.controller.location !== 'exterior') {
        const m = this.getInteriorMetrics(this.controller.location);
        this.controller.setActiveBounds({ xMin: m.xMin, xMax: m.xMax });
      }

      // 2. Player physics & combat
      if (this.transitionPhase !== 'out') {
        this.controller.update(simDt, this.realElapsed, this.screenToWorld);
      }

      const loc = this.controller.location;
      const acoustic = getAcoustic(loc);
      const zone = this.controller.currentZone;
      const weather: WeatherMode = loc === 'exterior' ? zone.weather : 'storm_leaves';
      const worldDt = this.controller.timeStop.active ? 0 : simDt;
      this.worldElapsed += worldDt;

      // 3. Smooth camera tracking (strict 1:1 interior clamping with ZERO parallax drift!)
      const halfViewM = (this.W * 0.5) / this.ppu;
      let targetCamX: number;
      if (loc === 'exterior') {
        const bounds = getBounds('exterior');
        const leadX = clamp(this.controller.vx * 0.14, -1.2, 1.2);
        targetCamX = clamp(this.controller.x + leadX, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
      } else {
        const m = this.getInteriorMetrics(loc);
        const maxCam = Math.max(0, m.worldSpan * 0.5 - halfViewM);
        targetCamX = clamp(this.controller.x, -maxCam, maxCam);
      }

      let targetCamY = Math.max(0, (this.controller.y - 1.4) * 0.3);
      if (loc === 'exterior' && this.controller.x > 296 && this.controller.x < 330) {
        targetCamY = Math.max(targetCamY, 1.4);
      }
      this.camX = lerp(this.camX, targetCamX, Math.min(1, simDt * 6.0));
      this.camY = lerp(this.camY, targetCamY, Math.min(1, simDt * 4.5));

      // 4. Smooth zone lighting
      const tgt = TINTS[loc === 'exterior' ? zone.lighting : 'overcast'];
      const pr = Math.min(1, simDt * 1.5);
      for (let i = 0; i < 3; i++) this.curMist[i] = lerp(this.curMist[i], tgt.mistColor[i], pr);
      for (let i = 0; i < 4; i++) this.curSkyOverlay[i] = lerp(this.curSkyOverlay[i], tgt.skyOverlay[i], pr);
      this.curMoonAlpha = lerp(this.curMoonAlpha, tgt.moonAlpha, pr);
      this.curBokehAlpha = lerp(this.curBokehAlpha, tgt.bokehAlpha, pr);
      this.curStoneGlaze = lerp(this.curStoneGlaze, tgt.stoneGlazeAlpha, pr);

      // 5. World-anchored rain, canopy deflection & combat VFX
      this.vfx.update(
        simDt,
        worldDt,
        this.worldElapsed,
        this.camX,
        acoustic,
        weather,
        this.glennRig.getRainShield()
      );

      // 6. Underground Lab echoing ceiling water drips (0% rain!)
      if (acoustic === 'underground' && worldDt > 0) {
        const m = this.getInteriorMetrics('alchemical_lab');
        this.undergroundDripTimer -= worldDt;
        if (this.undergroundDripTimer <= 0) {
          this.undergroundDripTimer = 2.0 + Math.random() * 2.6;
          const dripX = clamp(this.controller.x + (Math.random() - 0.5) * 14, m.xMin + 1.5, m.xMax - 1.5);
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

      // 7. Ambient distant fogbell outdoors
      if (loc === 'exterior' && worldDt > 0) {
        this.fogbellTimer -= worldDt;
        if (this.fogbellTimer <= 0) {
          this.fogbellTimer = 24 + Math.random() * 14;
          if (this.controller.x > 165) this.audio.playDistantFogbell();
        }
      }

      // 8. Dynamic 3-Tier Web Audio acoustics
      this.audio.updateAmbience(weather, acoustic, this.controller.timeStop.active);
    }

    // 9. Update Minimalist Top-Left HUD, Exact-Door Floating [F] Prompt & Hunter's Settings Overlay
    const loc = this.controller.location;
    const doorOverride = loc !== 'exterior' ? this.getInteriorMetrics(loc).exitDoorX : undefined;
    const nearbyDoorway =
      this.transitionPhase === 'idle' ? findNearbyDoorway(loc, this.controller.x, doorOverride) : null;
    let doorwayScreenPos: { x: number; y: number } | null = null;
    if (nearbyDoorway) {
      const [dx, dy] = this.toScreen(nearbyDoorway.x, nearbyDoorway.isHatch ? 1.8 : 3.7);
      doorwayScreenPos = {
        x: clamp(dx, 100, this.W - 100),
        y: clamp(dy, 84, this.H - 60),
      };
    }

    const snap: HudSnapshot = {
      hpSeals: this.controller.hpSeals,
      maxHpSeals: this.controller.maxHpSeals,
      zoneId: this.controller.currentZone.id,
      locationId: loc,
      nearbyDoorway,
      doorwayScreenPos,
      fadeOpacity: this.fadeOpacity,
      skills: this.controller.getSkillCooldowns(),
      settings: this.settingsStore.data,
      settingsOpen: this.settingsOpen,
    };
    this.hud.update(snap);
  }

  private snapCameraImmediate(): void {
    const loc = this.controller.location;
    const halfViewM = (this.W * 0.5) / this.ppu;
    if (loc === 'exterior') {
      const bounds = getBounds('exterior');
      this.camX = clamp(this.controller.x, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
    } else {
      const m = this.getInteriorMetrics(loc);
      const maxCam = Math.max(0, m.worldSpan * 0.5 - halfViewM);
      this.camX = clamp(this.controller.x, -maxCam, maxCam);
    }
    this.camY = 0;
  }

  private render(): void {
    const ts = this.controller.timeStop;
    const useTimeStopComposite = ts.strength > 0.01;
    const targetCtx = useTimeStopComposite ? this.worldCtx : this.ctx;

    const shake = this.settingsOpen ? 0 : this.controller.cameraShake;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;

    targetCtx.save();
    targetCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.translate(shakeX, shakeY);

    if (this.controller.location === 'exterior') {
      this.renderExteriorMultiPlane(targetCtx, !useTimeStopComposite);
    } else {
      this.renderInteriorScene(targetCtx, this.controller.location, !useTimeStopComposite);
    }
    targetCtx.restore();

    if (useTimeStopComposite) {
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.drawImage(this.worldCanvas, 0, 0);

      const [ox, oy] = this.toScreen(ts.originWorldX, ts.originWorldY);
      const maxDiag = Math.hypot(this.W, this.H) * 1.15;
      const waveR = Math.max(12, ts.rippleRadius * maxDiag * 0.55);

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(ox * this.dpr, oy * this.dpr, waveR * this.dpr, 0, Math.PI * 2);
      this.ctx.clip();
      this.ctx.filter = `grayscale(${Math.round(ts.strength * 100)}%) contrast(${(1 + ts.strength * 0.16).toFixed(2)}) brightness(${(1 - ts.strength * 0.05).toFixed(2)})`;
      this.ctx.drawImage(this.worldCanvas, 0, 0);
      this.ctx.restore();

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

      // Draw Glenn Winston & active combat slashes in VIVID FULL COLOR above the frozen grayscale world!
      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.translate(shakeX, shakeY);
      this.glennRig.draw(
        this.ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        this.ppu
      );
      this.vfx.drawCombatVFX(this.ctx, this.toScreen, this.ppu, this.realElapsed);
      this.ctx.restore();

      this.ctx.restore();
    }

    // Subtle Gothic vignette
    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vig = this.ctx.createRadialGradient(
      this.W * 0.5,
      this.H * 0.48,
      this.H * 0.38,
      this.W * 0.5,
      this.H * 0.5,
      Math.max(this.W, this.H) * 0.76
    );
    vig.addColorStop(0, 'rgba(6, 9, 16, 0)');
    vig.addColorStop(1, 'rgba(5, 8, 14, 0.42)');
    this.ctx.fillStyle = vig;
    this.ctx.fillRect(0, 0, this.W, this.H);
    this.ctx.restore();
  }

  // ============================================================================
  // TRUE 2.5D MULTI-PLANE EXTERIOR SCENE (NO UNWANTED GRASS, NO FLOATING WHEELS!)
  // ============================================================================
  private renderExteriorMultiPlane(ctx: CanvasRenderingContext2D, drawGlennInline: boolean): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];
    const weather = this.controller.currentZone.weather;

    // 1. FAR BACKGROUND (z = -20): Moonlit Overcast Sky & Soft-Blurred Gothic Spires
    ctx.fillStyle = '#151f2e';
    ctx.fillRect(0, 0, W, H);

    if (this.art.farSkylineBg.loaded) {
      const bg = this.art.farSkylineBg.img;
      const drawH = Math.max(gY + 26, H * 0.9);
      const drawW = drawH * (bg.naturalWidth / Math.max(1, bg.naturalHeight));
      const pOff = -(((this.camX * ppu * 0.2) % drawW) + drawW) % drawW;
      ctx.save();
      ctx.filter = 'blur(1.4px)';
      for (let tx = pOff - drawW; tx < W + drawW; tx += drawW) {
        ctx.drawImage(bg, tx, gY - drawH + 18, drawW + 1, drawH);
      }
      ctx.restore();
    }

    ctx.fillStyle = `rgba(${Math.round(this.curSkyOverlay[0])},${Math.round(this.curSkyOverlay[1])},${Math.round(this.curSkyOverlay[2])},${this.curSkyOverlay[3].toFixed(3)})`;
    ctx.fillRect(0, 0, W, gY);

    const moonX = W * 0.8 - (this.camX - 196) * 1.4;
    const moonY = H * 0.24;
    const moonR = Math.min(W, H) * 0.052;
    if (this.curMoonAlpha > 0.05) {
      const corona = ctx.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 5.2);
      corona.addColorStop(0, `rgba(232, 242, 255, ${this.curMoonAlpha * 0.34})`);
      corona.addColorStop(0.45, `rgba(164, 194, 228, ${this.curMoonAlpha * 0.14})`);
      corona.addColorStop(1, 'rgba(120, 150, 190, 0)');
      ctx.fillStyle = corona;
      ctx.fillRect(moonX - moonR * 5.5, moonY - moonR * 5.5, moonR * 11, moonR * 11);

      ctx.save();
      ctx.globalAlpha = this.curMoonAlpha * 0.85;
      ctx.fillStyle = '#e8f0fa';
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Soft distant warm bokeh lantern orbs
    ctx.save();
    for (const b of this.distantBokeh) {
      const span = 2100;
      const bx = (((b.x - this.camX * ppu * 0.26) % span) + span) % span - 60;
      if (bx < -40 || bx > W + 40) continue;
      const by = gY - H * (0.78 - b.yNorm) * 0.56;
      const pulse = 0.86 + 0.14 * Math.sin(this.worldElapsed * 2.1 + b.phase);
      const rad = b.r * pulse;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      g.addColorStop(0, `rgba(255, 224, 152, ${this.curBokehAlpha * 0.42})`);
      g.addColorStop(1, 'rgba(238, 178, 92, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. MID-BACKGROUND (z = -8): Foggy Stone Railings & Vintage Streetlamps
    this.renderMidBackgroundPlane(ctx, gY);

    // 3. MAIN ARCHITECTURE PLANE (z = 0): Hand-Painted Buildings & Warm Amber Cathedral
    this.renderMainArchitecturePlane(ctx, gY);

    // 4. PLAYABLE STREET PLANE (z = +0.5): Wet Reflective Cobblestones, World-Frozen Rain & Glenn
    this.renderPlayableStreetPlane(ctx, gY);
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    this.vfx.drawRainLayer(ctx, 'mid', this.toScreen, W, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.art.mapleLeaf, false, this.toScreen, W, weather);

    if (drawGlennInline) {
      this.glennRig.draw(
        ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        ppu
      );
      this.vfx.drawCombatVFX(ctx, this.toScreen, ppu, this.realElapsed);
    }

    // 5. FOREGROUND ATMOSPHERE (NO unwanted grass patch — clean mist, FG rain & drifting crimson leaves!)
    this.renderForegroundAtmosphere(ctx, gY, weather);
  }

  private renderMidBackgroundPlane(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    const mistGrad = ctx.createLinearGradient(0, gY - ppu * 4.2, 0, gY);
    mistGrad.addColorStop(0, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0)`);
    mistGrad.addColorStop(0.55, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.24)`);
    mistGrad.addColorStop(1, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.44)`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, gY - ppu * 4.2, W, ppu * 4.2);

    // Gothic Arched Stone Waterfront Balustrade strictly anchored at gY
    const archStep = ppu * 0.72;
    const railOff = -(((this.camX * ppu * 0.68) % archStep) + archStep) % archStep;
    const railH = ppu * 1.15;
    ctx.save();
    ctx.strokeStyle = 'rgba(26, 35, 48, 0.84)';
    ctx.fillStyle = 'rgba(20, 28, 40, 0.76)';
    ctx.fillRect(0, gY - railH, W, 6);
    ctx.fillRect(0, gY - 8, W, 8);
    ctx.lineWidth = 2.2;
    for (let rx = railOff - archStep; rx < W + archStep; rx += archStep) {
      ctx.beginPath();
      ctx.moveTo(rx, gY);
      ctx.lineTo(rx, gY - railH + 4);
      ctx.quadraticCurveTo(rx + archStep * 0.5, gY - railH - 4, rx + archStep, gY - railH + 4);
      ctx.stroke();
    }
    ctx.restore();

    for (const t of EXTERIOR_TREES) {
      if (t.layer !== 'mid') continue;
      const sx = W * 0.5 + (t.x - this.camX) * ppu * 0.72;
      this.drawPaintedGroundSprite(ctx, this.art.crimsonMaple, sx, gY, t.scale * 0.84, Boolean(t.flipX), 0.62, 0.9);
    }

    for (const l of EXTERIOR_LAMPS) {
      if (l.layer !== 'mid') continue;
      const sx = W * 0.5 + (l.x - this.camX) * ppu * 0.78;
      if (sx < -120 || sx > W + 120) continue;
      this.drawPaintedGroundSprite(ctx, this.art.ironStreetlamp, sx, gY, 0.9, false, 0.92, 0.5);
      this.drawLanternHalo(ctx, sx, gY - 4.45 * ppu, ppu * 3.0, l.kind, l.x);
    }
  }

  private renderMainArchitecturePlane(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    for (const b of EXTERIOR_BUILDINGS) {
      const entry = this.getArtForBuilding(b.kind);
      const scale = b.scale ?? 1.0;
      const [sx] = this.toScreen(b.x, 0);
      const drawW = entry.worldW * scale * ppu;
      if (sx + drawW * 0.65 < -80 || sx - drawW * 0.65 > W + 80) continue;

      this.drawPaintedGroundSprite(ctx, entry, sx, gY, scale, Boolean(b.flipX), 1.0, 0);

      if (b.kind === 'cathedral') {
        // WARM GLOWING AMBER-GOLD Cathedral Sconces, Lancet Windows & Rose Window (NO blue glow!)
        for (const side of [-1, 1]) {
          this.drawLanternHalo(ctx, sx + side * 3.88 * ppu, gY - 4.82 * ppu, ppu * 3.1, 'amber', b.x + side);
          const gx = sx + side * 7.05 * ppu;
          const gy = gY - 4.25 * ppu;
          this.drawLanternHalo(ctx, gx, gy, ppu * 4.1, 'amber', b.x + side * 7);
        }
        // Top warm golden amber rose window glow
        this.drawLanternHalo(ctx, sx, gY - 10.5 * ppu, ppu * 3.4, 'amber', 99);
      } else if (b.kind === 'gazebo') {
        this.drawLanternHalo(ctx, sx, gY - 4.4 * ppu, ppu * 3.0, 'amber', b.x);
      } else if (b.kind === 'aqueduct_bay') {
        // Upward-flowing reverse-gravity rainwater streams rising inside the dark wet cistern alcove
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx - 2.3 * ppu, gY - 6.8 * ppu, 4.6 * ppu, 6.8 * ppu);
        ctx.clip();
        const colGrad = ctx.createLinearGradient(sx, gY, sx, gY - 6.8 * ppu);
        colGrad.addColorStop(0, 'rgba(130, 198, 214, 0.24)');
        colGrad.addColorStop(1, 'rgba(130, 198, 214, 0.02)');
        ctx.fillStyle = colGrad;
        ctx.fillRect(sx - 1.3 * ppu, gY - 6.8 * ppu, 2.6 * ppu, 6.8 * ppu);
        ctx.strokeStyle = 'rgba(220, 245, 252, 0.44)';
        ctx.lineCap = 'round';
        for (let s = 0; s < 12; s++) {
          const lane = ((s * 0.43) % 2.2) - 1.1;
          const speed = 2.6 + (s % 4) * 0.65;
          const riseY = (this.worldElapsed * speed + s * 1.1) % 6.6;
          const len = (0.5 + (s % 3) * 0.22) * ppu;
          const rx = sx + lane * ppu + Math.sin(this.worldElapsed * 2.5 + s) * 2.5;
          const ry = gY - riseY * ppu;
          ctx.lineWidth = 1.25 + (s % 2) * 0.65;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry - len);
          ctx.stroke();
        }
        ctx.restore();
      } else if (b.kind === 'bell_tower') {
        // Clean Rusted Bell Tower warm lantern glow (deleted leftover overlapping wooden wheel!)
        this.drawLanternHalo(ctx, sx, gY - 4.2 * ppu, ppu * 2.3, 'amber', b.x);
      }
    }

    // Ground-anchored riveted iron Alchemical Lab Hatch at x = 262
    const [hx] = this.toScreen(262, 0);
    if (hx > -100 && hx < W + 100) {
      ctx.save();
      const hw = 2.4 * ppu;
      const hh = 0.24 * ppu;
      const eg = ctx.createRadialGradient(hx, gY - 2, 4, hx, gY - 2, ppu * 2.0);
      eg.addColorStop(0, 'rgba(95, 240, 198, 0.36)');
      eg.addColorStop(1, 'rgba(50, 200, 160, 0)');
      ctx.fillStyle = eg;
      ctx.fillRect(hx - ppu * 2, gY - ppu * 2, ppu * 4, ppu * 2.2);

      ctx.fillStyle = '#202834';
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2.4;
      ctx.fillRect(hx - hw * 0.5, gY - hh, hw, hh);
      ctx.strokeRect(hx - hw * 0.5, gY - hh, hw, hh);
      ctx.strokeStyle = '#c8aa70';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hx, gY - hh - 4, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Street-level crimson autumn maple trees anchored flush at gY
    for (const t of EXTERIOR_TREES) {
      if (t.layer !== 'street') continue;
      const [sx] = this.toScreen(t.x, 0);
      const drawW = this.art.crimsonMaple.worldW * t.scale * ppu;
      if (sx + drawW * 0.6 < -60 || sx - drawW * 0.6 > W + 60) continue;

      const sway = Math.sin(this.worldElapsed * 1.45 + t.x * 0.3) * 0.014;
      ctx.save();
      ctx.translate(sx, gY);
      ctx.rotate(sway);
      this.drawPaintedGroundSprite(ctx, this.art.crimsonMaple, 0, 0, t.scale, Boolean(t.flipX), 1.0, 0);
      ctx.restore();
    }

    if (this.curStoneGlaze > 0.01) {
      ctx.fillStyle = `rgba(12, 20, 34, ${this.curStoneGlaze.toFixed(3)})`;
      ctx.fillRect(0, 0, W, gY);
    }

    // Street-edge vintage wrought-iron lamps + warm amber halos
    for (const l of EXTERIOR_LAMPS) {
      if (l.layer !== 'street') continue;
      const [sx] = this.toScreen(l.x, 0);
      if (sx < -120 || sx > W + 120) continue;
      this.drawPaintedGroundSprite(ctx, this.art.ironStreetlamp, sx, gY, 1.0, false, 1.0, 0);
      this.drawLanternHalo(ctx, sx, gY - 4.95 * ppu, ppu * 3.1, l.kind, l.x);
    }
  }

  private renderPlayableStreetPlane(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const roadH = Math.max(88, H - gY + 34);
    const pierSplitX = this.toScreen(16, 0)[0];

    if (pierSplitX < W) {
      const startDrawX = Math.max(0, pierSplitX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(startDrawX, gY - 2, W - startDrawX, roadH + 2);
      ctx.clip();

      if (this.art.cobblestoneRoad.loaded) {
        const img = this.art.cobblestoneRoad.img;
        const tileW = 14.5 * ppu;
        const off = -(((this.camX * ppu) % tileW) + tileW) % tileW;
        for (let tx = off - tileW; tx < W + tileW; tx += tileW) {
          ctx.drawImage(img, 0, img.naturalHeight * 0.04, img.naturalWidth, img.naturalHeight * 0.96, tx, gY - 2, tileW + 1, roadH + 4);
        }
      } else {
        ctx.fillStyle = '#1b222e';
        ctx.fillRect(startDrawX, gY, W - startDrawX, roadH);
      }
      ctx.restore();
    }

    if (pierSplitX > 0) {
      const endDrawX = Math.min(W, pierSplitX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, gY, endDrawX, roadH);
      ctx.clip();
      const tileW = 6.2 * ppu;
      const off = -(((this.camX * ppu) % tileW) + tileW) % tileW;
      for (let tx = off - tileW; tx < endDrawX + tileW; tx += tileW) {
        ctx.drawImage(this.art.woodPierTile, tx, gY, tileW, roadH);
      }
      ctx.restore();
    }

    const curbAO = ctx.createLinearGradient(0, gY - 10, 0, gY + 12);
    curbAO.addColorStop(0, 'rgba(6, 10, 16, 0)');
    curbAO.addColorStop(0.5, 'rgba(6, 10, 16, 0.42)');
    curbAO.addColorStop(1, 'rgba(6, 10, 16, 0)');
    ctx.fillStyle = curbAO;
    ctx.fillRect(0, gY - 10, W, 22);

    // Warm Golden-Amber Wet Cobblestone Puddle Reflections (Streetlamps + Warm Amber Cathedral Stained Glass!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gY + 2, W, roadH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    for (const l of EXTERIOR_LAMPS) {
      if (l.x < 16) continue;
      const sx = l.layer === 'street' ? this.toScreen(l.x, 0)[0] : W * 0.5 + (l.x - this.camX) * ppu * 0.78;
      if (sx < -200 || sx > W + 200) continue;
      const shim = 0.88 + 0.12 * Math.sin(this.worldElapsed * 4.0 + l.x);
      const rg = ctx.createRadialGradient(sx, gY + roadH * 0.34, 4, sx, gY + roadH * 0.42, ppu * 2.3);
      if (l.kind === 'emerald') {
        rg.addColorStop(0, `rgba(96, 236, 196, ${0.22 * shim})`);
        rg.addColorStop(1, 'rgba(60, 200, 165, 0)');
      } else {
        rg.addColorStop(0, `rgba(255, 192, 92, ${0.28 * shim})`);
        rg.addColorStop(0.55, `rgba(235, 146, 48, ${0.12 * shim})`);
        rg.addColorStop(1, 'rgba(210, 118, 36, 0)');
      }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(sx, gY + roadH * 0.38, ppu * 1.7, roadH * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm Amber-Gold Reflections from Sanctum Cathedral Stained Glass & Sconces onto Wet Puddles!
    const [cathSx] = this.toScreen(196, 0);
    if (cathSx > -ppu * 16 && cathSx < W + ppu * 16) {
      for (const side of [-1, 1]) {
        const gx = cathSx + side * 7.05 * ppu;
        const sg = ctx.createRadialGradient(gx, gY + roadH * 0.36, 8, gx, gY + roadH * 0.44, ppu * 3.8);
        sg.addColorStop(0, 'rgba(255, 204, 102, 0.36)');
        sg.addColorStop(0.5, 'rgba(238, 152, 48, 0.18)');
        sg.addColorStop(1, 'rgba(200, 110, 30, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(gx, gY + roadH * 0.44, ppu * 3.1, roadH * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();

        const lx = cathSx + side * 3.88 * ppu;
        const ag = ctx.createRadialGradient(lx, gY + roadH * 0.32, 4, lx, gY + roadH * 0.38, ppu * 2.2);
        ag.addColorStop(0, 'rgba(255, 196, 98, 0.3)');
        ag.addColorStop(1, 'rgba(220, 132, 46, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.ellipse(lx, gY + roadH * 0.36, ppu * 1.7, roadH * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderForegroundAtmosphere(ctx: CanvasRenderingContext2D, gY: number, weather: WeatherMode): void {
    const W = this.W;
    const ppu = this.ppu;

    // Subtle ankle-level coastal mist (ZERO unwanted foreground grass patches!)
    ctx.save();
    const mistAlpha = weather === 'heavy_fog' ? 0.26 : 0.12;
    for (let i = 0; i < 6; i++) {
      const span = W + 520;
      const mx = (((i * 310 - this.camX * ppu * 1.08 - this.worldElapsed * (18 + i * 4)) % span) + span) % span - 260;
      const my = gY + 5 - (i % 3) * 14;
      const mw = 280 + (i % 3) * 90;
      const mh = 40 + (i % 2) * 16;
      const mg = ctx.createRadialGradient(mx, my, 8, mx, my, mw * 0.58);
      mg.addColorStop(0, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, ${mistAlpha})`);
      mg.addColorStop(1, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0)`);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    this.vfx.drawRainLayer(ctx, 'fg', this.toScreen, W, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.art.mapleLeaf, true, this.toScreen, W, weather);
  }

  // ============================================================================
  // 4 HIGH-RESOLUTION 1:1 WORLD-LOCKED PAINTED INTERIORS (ZERO FLOATING WHEELS!)
  // ============================================================================
  private renderInteriorScene(
    ctx: CanvasRenderingContext2D,
    loc: Exclude<LocationId, 'exterior'>,
    drawGlennInline: boolean
  ): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];

    ctx.fillStyle = '#080b12';
    ctx.fillRect(0, 0, W, H);

    const bgEntry = this.getInteriorBg(loc);
    const m = this.getInteriorMetrics(loc);
    // Strict 1:1 world-anchored placement: Glenn's boots match the painted wooden floor 100% with ZERO drift or invisible blockers!
    const leftX = this.toScreen(-m.worldSpan * 0.5, 0)[0];
    const topY = gY - m.drawH * 0.855;

    if (bgEntry.loaded) {
      ctx.drawImage(bgEntry.img, leftX, topY, m.drawW, m.drawH);
    }

    if (loc === 'cathedral_nave') {
      // Live diagonal rain clipped STRICTLY inside the warm amber-gold Gothic lancet panes!
      for (const nx of [0.498, 0.752]) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + m.drawW * nx,
          topY + m.drawH * 0.662,
          m.drawW * 0.106,
          m.drawH * 0.415,
          true
        );
      }
      for (const nx of [0.205, 0.5, 0.79]) {
        this.drawLanternHalo(ctx, leftX + m.drawW * nx, topY + m.drawH * 0.275, ppu * 2.3, 'amber', nx * 100);
      }
    } else if (loc === 'tenement_interior') {
      for (const nx of [0.29, 0.395, 0.5]) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + m.drawW * nx,
          topY + m.drawH * 0.612,
          m.drawW * 0.072,
          m.drawH * 0.355,
          true
        );
      }
      this.drawLanternHalo(ctx, leftX + m.drawW * 0.652, topY + m.drawH * 0.71, ppu * 2.5, 'amber', 65);
    } else if (loc === 'alchemical_lab') {
      // WINDOWLESS UNDERGROUND LAB: 0% rain visuals, 0% rain audio, echoing ceiling water drips!
      this.drawLanternHalo(ctx, leftX + m.drawW * 0.21, topY + m.drawH * 0.61, ppu * 2.4, 'emerald', 21);
      this.drawLanternHalo(ctx, leftX + m.drawW * 0.605, topY + m.drawH * 0.67, ppu * 2.4, 'emerald', 60);
      this.drawLanternHalo(ctx, leftX + m.drawW * 0.7, topY + m.drawH * 0.66, ppu * 2.1, 'crimson', 70);

      ctx.save();
      ctx.strokeStyle = 'rgba(210, 232, 245, 0.58)';
      ctx.lineWidth = 1.6;
      for (const d of this.undergroundDrips) {
        const [dx, dy] = this.toScreen(d.x, d.y);
        ctx.beginPath();
        ctx.moveTo(dx, dy - 10);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }
      ctx.restore();
    } else if (loc === 'bell_tower_interior') {
      // Clean Belfry Interior: rain strictly outside warm lancets, subtle candlelight — ZERO floating wireframe wheels!
      for (const nx of [0.498, 0.752]) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + m.drawW * nx,
          topY + m.drawH * 0.662,
          m.drawW * 0.106,
          m.drawH * 0.415,
          true
        );
      }
      for (const nx of [0.205, 0.5, 0.79]) {
        this.drawLanternHalo(ctx, leftX + m.drawW * nx, topY + m.drawH * 0.275, ppu * 2.0, 'amber', nx * 80);
      }
    }

    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    if (drawGlennInline) {
      this.glennRig.draw(
        ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        ppu
      );
      this.vfx.drawCombatVFX(ctx, this.toScreen, ppu, this.realElapsed);
    }
  }

  /**
   * Real-time 2.5D environmental rim lighting for Glenn Winston:
   * Computes signed light direction, intensity & RGB tint from the nearest warm amber streetlamps,
   * glowing yellow Cathedral stained-glass windows/sconces, or interior chandeliers & flasks.
   */
  private computeGlennRimLight(): RimLightInfo {
    const gx = this.controller.x;
    const loc = this.controller.location;

    let bestWeight = 0.24;
    let accumDir = 0;
    let accumW = 0;
    let r = 180;
    let g = 204;
    let b = 236;

    const addLight = (lx: number, radius: number, strength: number, col: [number, number, number]) => {
      const dx = lx - gx;
      const dist = Math.abs(dx);
      if (dist > radius) return;
      const falloff = Math.pow(1 - dist / radius, 1.5) * strength;
      if (falloff <= 0.01) return;
      const signed = clamp(dx / Math.max(1.2, radius * 0.35), -1, 1);
      accumDir += signed * falloff;
      accumW += falloff;
      if (falloff > bestWeight) {
        bestWeight = falloff;
        r = col[0];
        g = col[1];
        b = col[2];
      }
    };

    const amber: [number, number, number] = [255, 202, 112];
    const goldGlass: [number, number, number] = [255, 214, 126];
    const emerald: [number, number, number] = [108, 244, 204];

    if (loc === 'exterior') {
      // Streetlamps
      for (const l of EXTERIOR_LAMPS) {
        if (l.layer !== 'street') continue;
        addLight(l.x, 9.5, 0.92, l.kind === 'emerald' ? emerald : amber);
      }
      // Warm amber-gold Sanctum Cathedral sconces & lancet stained-glass windows!
      addLight(196 - 3.88, 9.0, 0.95, amber);
      addLight(196 + 3.88, 9.0, 0.95, amber);
      addLight(196 - 7.05, 11.5, 1.0, goldGlass);
      addLight(196 + 7.05, 11.5, 1.0, goldGlass);
      // Gazebo & Bell Tower warm glow
      addLight(136, 9.5, 0.85, amber);
      addLight(314, 9.5, 0.85, amber);
    } else {
      const m = this.getInteriorMetrics(loc);
      const normToWorld = (nx: number) => (nx - 0.5) * m.worldSpan;
      if (loc === 'cathedral_nave' || loc === 'bell_tower_interior') {
        addLight(normToWorld(0.498), 11.0, 1.0, goldGlass);
        addLight(normToWorld(0.752), 11.0, 1.0, goldGlass);
        addLight(normToWorld(0.205), 8.5, 0.78, amber);
      } else if (loc === 'tenement_interior') {
        addLight(normToWorld(0.652), 10.5, 1.0, [255, 178, 92]);
      } else {
        addLight(normToWorld(0.21), 9.0, 0.9, emerald);
        addLight(normToWorld(0.605), 9.0, 0.92, emerald);
        addLight(normToWorld(0.7), 8.0, 0.8, [255, 130, 140]);
      }
    }

    const dirX = accumW > 0.04 ? clamp(accumDir / accumW, -1, 1) : -this.controller.facing * 0.65;
    const intensity = clamp(0.26 + Math.min(0.74, accumW * 0.58), 0.26, 1.0);
    return {
      dirX: Math.abs(dirX) < 0.18 ? (dirX >= 0 ? 0.25 : -0.25) : dirX,
      intensity,
      color: [r, g, b],
    };
  }

  private drawClippedOutsideWindowRain(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    w: number,
    h: number,
    pointedArch: boolean
  ): void {
    ctx.save();
    const hw = w * 0.5;
    if (pointedArch) {
      const springY = baseY - h * 0.64;
      ctx.beginPath();
      ctx.moveTo(cx - hw, baseY);
      ctx.lineTo(cx - hw, springY);
      ctx.quadraticCurveTo(cx - hw * 0.84, baseY - h * 0.9, cx, baseY - h);
      ctx.quadraticCurveTo(cx + hw * 0.84, baseY - h * 0.9, cx + hw, springY);
      ctx.lineTo(cx + hw, baseY);
      ctx.closePath();
    } else {
      ctx.beginPath();
      ctx.rect(cx - hw, baseY - h, w, h);
    }
    ctx.clip();

    ctx.strokeStyle = 'rgba(255, 244, 212, 0.46)';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    const xSpan = w + 48;
    const ySpan = h + 44;
    for (let i = 0; i < 32; i++) {
      const seedX = ((i * 73.13 + cx * 0.17) % xSpan + xSpan) % xSpan;
      const seedY = ((i * 139.7 + cx * 0.31) % ySpan + ySpan) % ySpan;
      const spd = 310 + (i % 5) * 48;
      const rx = cx - hw - 16 + (((seedX - this.worldElapsed * spd * 0.24) % xSpan) + xSpan) % xSpan;
      const ry = baseY - h - 16 + ((seedY + this.worldElapsed * spd) % ySpan);
      ctx.beginPath();
      ctx.moveTo(rx, ry - 26);
      ctx.lineTo(rx - 6.5, ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  private getArtForBuilding(kind: string): ArtAssetEntry {
    switch (kind) {
      case 'cathedral': return this.art.cathedral;
      case 'gazebo': return this.art.gazebo;
      case 'bell_tower': return this.art.bellTower;
      case 'aqueduct_bay': return this.art.aqueductBay;
      default: return this.art.townhouse;
    }
  }

  private drawPaintedGroundSprite(
    ctx: CanvasRenderingContext2D,
    entry: ArtAssetEntry,
    cx: number,
    groundY: number,
    scale: number,
    flipX: boolean,
    alpha: number,
    blurPx: number
  ): void {
    if (!entry.loaded) return;
    const drawW = entry.worldW * scale * this.ppu;
    const drawH = entry.worldH * scale * this.ppu;
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
    ctx.translate(cx, groundY);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(entry.img, -drawW * 0.5, -drawH + 1, drawW, drawH);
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
    const flick = 0.92 + 0.08 * Math.sin(this.worldElapsed * 4.8 + seed * 1.9);
    const r = radius * flick;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (tone === 'emerald') {
      g.addColorStop(0, `rgba(170, 255, 232, ${0.42 * flick})`);
      g.addColorStop(0.45, `rgba(64, 212, 174, ${0.16 * flick})`);
      g.addColorStop(1, 'rgba(35, 175, 140, 0)');
    } else if (tone === 'crimson') {
      g.addColorStop(0, `rgba(255, 150, 150, ${0.36 * flick})`);
      g.addColorStop(0.45, `rgba(215, 48, 66, ${0.14 * flick})`);
      g.addColorStop(1, 'rgba(160, 28, 42, 0)');
    } else {
      g.addColorStop(0, `rgba(255, 230, 162, ${0.44 * flick})`);
      g.addColorStop(0.42, `rgba(242, 168, 72, ${0.2 * flick})`);
      g.addColorStop(1, 'rgba(218, 120, 34, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
