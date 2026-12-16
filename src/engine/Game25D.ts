import {
  DoorwayDef,
  HudSnapshot,
  KeybindAction,
  Language,
  LightingMode,
  LocationId,
  SoundSettings,
  WeatherMode,
} from '../types/game';
import {
  EXTERIOR_BUILDINGS,
  EXTERIOR_LAMPS,
  EXTERIOR_TREES,
  FOREGROUND_FOLIAGE_XS,
  INTERIORS,
  findNearbyDoorway,
  getAcoustic,
  getBounds,
} from '../world/WorldLayout';
import { ArtAssetEntry, ArtBank, createArtBank } from '../world/ArtAssets';
import { SettingsStore } from '../config/SettingsStore';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRig } from './GlennRig';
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
    skyOverlay: [26, 40, 58, 0.14],
    mistColor: [110, 132, 152],
    moonAlpha: 0.48,
    bokehAlpha: 0.42,
    stoneGlazeAlpha: 0.1,
  },
  twilight: {
    skyOverlay: [34, 28, 56, 0.24],
    mistColor: [86, 84, 112],
    moonAlpha: 0.72,
    bokehAlpha: 0.56,
    stoneGlazeAlpha: 0.16,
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

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * True 2.5D Multi-Plane Hand-Painted Engine for Fogbell Town:
 * - Z = -20 (Far Background, 0.24x parallax, shallow DOF): Stormy moonlit sky, drifting mist, soft-blurred Gothic spires
 * - Z = -8  (Mid-Background, 0.68x parallax, subtle DOF): Vintage wrought-iron streetlamps with warm amber halos & foggy stone railings
 * - Z =  0  (Main Architecture Plane, 1.0x sharp, flush to groundY): Hand-painted Gothic Cathedral, Townhouses, Copper Gazebo, Aqueduct, Bell Tower & Crimson Maples
 * - Z = +0.5 (Playable Street Plane, 1.0x sharp, groundY = 0): Hand-painted wet uneven cobblestones with puddles, real-time lantern & stained-glass reflections, ripples, world-frozen rain & Glenn Winston
 * - Z = +4  (Foreground Parallax, 1.28x faster, shallow DOF blur): Out-of-focus dark wet coastal foliage & ivory calla lilies along the bottom edge
 * - High-resolution hand-painted interiors (`F` key + fade-to-black) with window-clipped outside rain & subterranean drips
 * - Integrated single-language Settings Modal (Simplified Chinese / Traditional Chinese / English, Sound channels, Keybinds)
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
  private ppu = 58;
  private groundScreenY = 582;

  private camX = 197.5;
  private camY = 0;

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  private settingsOpen = false;

  // Smooth lighting tint across zones
  private curMist: [number, number, number] = [110, 132, 152];
  private curSkyOverlay: [number, number, number, number] = [26, 40, 58, 0.14];
  private curMoonAlpha = 0.48;
  private curBokehAlpha = 0.42;
  private curStoneGlaze = 0.1;

  // Smooth fade-to-black doorway transitions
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
      onActivateSkill: (action) => {
        if (this.settingsOpen || this.transitionPhase === 'out') return;
        this.audio.unlock();
        this.controller.triggerSkill(action);
      },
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
      onRebindKey: (action: KeybindAction, code: string) => {
        this.settingsStore.rebind(action, code);
        this.controller.setKeybinds(this.settingsStore.data.keybinds);
      },
      onRestoreDefaults: () => {
        this.settingsStore.restoreDefaults();
        this.audio.applySoundSettings(this.settingsStore.data.sound);
        this.controller.setKeybinds(this.settingsStore.data.keybinds);
      },
      onTestSound: (kind) => {
        this.audio.unlock();
        if (kind === 'whip') this.audio.playSlash(1.04);
        else this.audio.playTimeStopTap();
      },
    });

    for (let i = 0; i < 32; i++) {
      const s = Math.sin(i * 91.7) * 0.5 + 0.5;
      const s2 = Math.cos(i * 47.3) * 0.5 + 0.5;
      this.distantBokeh.push({
        x: i * 64 + s * 36,
        yNorm: 0.44 + s2 * 0.24,
        r: 9 + (i % 4) * 4.5,
        warm: i % 4 !== 0,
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

  private handleResize = (): void => {
    this.W = Math.max(320, window.innerWidth);
    this.H = Math.max(240, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.worldCanvas.width = this.canvas.width;
    this.worldCanvas.height = this.canvas.height;

    // Cinematic proportions matching attached reference image (Cathedral facade & tall refined Glenn!)
    this.ppu = clamp(this.H / 12.2, 48, 94);
    this.groundScreenY = Math.round(this.H * 0.82);
    this.controller.setViewWidthMeters(this.W / this.ppu);
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();

      // Priority 1: Rebind key capture inside Settings -> Keybinds
      if (this.settingsOpen && this.hud.handleKeybindCapture(e.code)) {
        e.preventDefault();
        return;
      }

      // Priority 2: ESC toggles Settings modal cleanly
      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.toggleSettings();
        return;
      }

      if (this.settingsOpen) return;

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
    // Pause simulation cleanly while Settings modal is open, still updating HUD live!
    const simDt = this.settingsOpen ? 0 : realDt;
    this.realElapsed += simDt;

    if (simDt > 0) {
      // 1. Fade-to-black interior doorway transitions
      if (this.transitionPhase === 'out') {
        this.fadeOpacity = Math.min(1, this.fadeOpacity + simDt * 2.9);
        if (this.fadeOpacity >= 1 && this.pendingDoorway) {
          const dest = this.pendingDoorway;
          this.pendingDoorway = null;
          this.controller.moveToLocation(dest.toLocation, dest.targetX);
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

      // 3. Smooth camera tracking
      const bounds = getBounds(loc);
      const halfViewM = (this.W * 0.5) / this.ppu;
      const leadX =
        loc === 'exterior'
          ? clamp(this.controller.vx * 0.14, -1.2, 1.2)
          : clamp(this.controller.vx * 0.06, -0.6, 0.6);
      let targetCamX = this.controller.x + leadX;
      if (loc === 'exterior') {
        targetCamX = clamp(targetCamX, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
      } else {
        // Keep interior painting cleanly framed without showing empty walls
        const maxOffset = Math.max(0, (bounds.xMax - bounds.xMin) * 0.5 - halfViewM + 2.5);
        targetCamX = clamp(targetCamX, -maxOffset, maxOffset);
      }

      let targetCamY = Math.max(0, (this.controller.y - 1.4) * 0.32);
      if (loc === 'exterior' && this.controller.x > 296 && this.controller.x < 330) {
        targetCamY = Math.max(targetCamY, 1.6);
      }
      this.camX = lerp(this.camX, targetCamX, Math.min(1, simDt * 5.6));
      this.camY = lerp(this.camY, targetCamY, Math.min(1, simDt * 4.5));

      // 4. Smooth environment-locked lighting interpolation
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
        this.undergroundDripTimer -= worldDt;
        if (this.undergroundDripTimer <= 0) {
          this.undergroundDripTimer = 2.0 + Math.random() * 2.6;
          const dripX = clamp(this.controller.x + (Math.random() - 0.5) * 14, bounds.xMin + 2, bounds.xMax - 2);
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

      // 7. Distant fogbell ambience outdoors
      if (loc === 'exterior' && worldDt > 0) {
        this.fogbellTimer -= worldDt;
        if (this.fogbellTimer <= 0) {
          this.fogbellTimer = 24 + Math.random() * 14;
          if (this.controller.x > 165) this.audio.playDistantFogbell();
        }
      }

      // 8. 3-Tier dynamic Web Audio acoustics
      this.audio.updateAmbience(weather, acoustic, this.controller.timeStop.active);
    }

    // 9. Update Single-Language HUD, Skill Cooldown Bar & Settings Modal
    const loc = this.controller.location;
    const nearbyDoorway = this.transitionPhase === 'idle' ? findNearbyDoorway(loc, this.controller.x) : null;
    let doorwayScreenPos: { x: number; y: number } | null = null;
    if (nearbyDoorway) {
      const [dx, dy] = this.toScreen(nearbyDoorway.x, nearbyDoorway.isHatch ? 1.8 : 3.4);
      doorwayScreenPos = {
        x: clamp(dx, 120, this.W - 120),
        y: clamp(dy, 90, this.H - 110),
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
    const bounds = getBounds(loc);
    const halfViewM = (this.W * 0.5) / this.ppu;
    if (loc === 'exterior') {
      this.camX = clamp(this.controller.x, bounds.xMin + halfViewM - 1.5, bounds.xMax - halfViewM + 1.5);
    } else {
      const maxOffset = Math.max(0, (bounds.xMax - bounds.xMin) * 0.5 - halfViewM + 2.5);
      this.camX = clamp(this.controller.x, -maxOffset, maxOffset);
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

    // Expanding circular monochrome wave during E Time Stop while keeping Glenn & slashes in vivid full color!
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

      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.translate(shakeX, shakeY);
      this.glennRig.draw(this.ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, this.ppu);
      this.vfx.drawCombatVFX(this.ctx, this.toScreen, this.ppu, this.realElapsed);
      this.ctx.restore();

      this.ctx.restore();
    }

    // Subtle Gothic cinematic corner vignette
    this.ctx.save();
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vig = this.ctx.createRadialGradient(
      this.W * 0.5,
      this.H * 0.48,
      this.H * 0.36,
      this.W * 0.5,
      this.H * 0.5,
      Math.max(this.W, this.H) * 0.75
    );
    vig.addColorStop(0, 'rgba(6, 9, 16, 0)');
    vig.addColorStop(1, 'rgba(5, 8, 14, 0.44)');
    this.ctx.fillStyle = vig;
    this.ctx.fillRect(0, 0, this.W, this.H);
    this.ctx.restore();
  }

  // ============================================================================
  // TRUE 2.5D MULTI-PLANE EXTERIOR SCENE (Z = -20, -8, 0, +0.5, +4)
  // ============================================================================
  private renderExteriorMultiPlane(ctx: CanvasRenderingContext2D, drawGlennInline: boolean): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];
    const weather = this.controller.currentZone.weather;

    // --------------------------------------------------------------------------
    // PLANE Z = -20 (0.22x parallax, shallow DOF blur): Hand-Painted Moonlit Sky & Soft-Blurred Gothic Spires
    // --------------------------------------------------------------------------
    ctx.fillStyle = '#151f2e';
    ctx.fillRect(0, 0, W, H);

    if (this.art.farSkylineBg.loaded) {
      const bg = this.art.farSkylineBg.img;
      const drawH = Math.max(gY + 26, H * 0.88);
      const drawW = drawH * (bg.naturalWidth / Math.max(1, bg.naturalHeight));
      const pOff = -(((this.camX * ppu * 0.2) % drawW) + drawW) % drawW;

      ctx.save();
      ctx.filter = 'blur(1.4px)';
      for (let tx = pOff - drawW; tx < W + drawW; tx += drawW) {
        ctx.drawImage(bg, tx, gY - drawH + 18, drawW + 1, drawH);
      }
      ctx.restore();
    }

    // Subtle zone-locked atmospheric tint overlay & veiled full moon corona
    ctx.fillStyle = `rgba(${Math.round(this.curSkyOverlay[0])},${Math.round(this.curSkyOverlay[1])},${Math.round(this.curSkyOverlay[2])},${this.curSkyOverlay[3].toFixed(3)})`;
    ctx.fillRect(0, 0, W, gY);

    const moonX = W * 0.78 - (this.camX - 196) * 1.4;
    const moonY = H * 0.24;
    const moonR = Math.min(W, H) * 0.056;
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

    // Soft distant circular bokeh lantern halos in the far skyline mist
    ctx.save();
    for (const b of this.distantBokeh) {
      const span = 2100;
      const bx = (((b.x - this.camX * ppu * 0.26) % span) + span) % span - 60;
      if (bx < -40 || bx > W + 40) continue;
      const by = gY - H * (0.78 - b.yNorm) * 0.56;
      const pulse = 0.86 + 0.14 * Math.sin(this.worldElapsed * 2.1 + b.phase);
      const rad = b.r * pulse;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      if (b.warm) {
        g.addColorStop(0, `rgba(255, 224, 152, ${this.curBokehAlpha * 0.45})`);
        g.addColorStop(1, 'rgba(238, 178, 92, 0)');
      } else {
        g.addColorStop(0, `rgba(148, 186, 255, ${this.curBokehAlpha * 0.34})`);
        g.addColorStop(1, 'rgba(110, 148, 255, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // --------------------------------------------------------------------------
    // PLANE Z = -8 (0.68x parallax, subtle DOF): Foggy Gothic Stone Railings, Mid Lamps & Misty Trees
    // --------------------------------------------------------------------------
    this.renderMidBackgroundPlane(ctx, gY);

    // --------------------------------------------------------------------------
    // PLANE Z = 0 (1.0x crisp 2x Retina, STRICTLY ANCHORED AT groundY = 0): Hand-Painted Gothic Architecture
    // --------------------------------------------------------------------------
    this.renderMainArchitecturePlane(ctx, gY);

    // --------------------------------------------------------------------------
    // PLANE Z = +0.5 (1.0x crisp, flat street groundY = 0): Hand-Painted Wet Cobblestones, Reflections, World-Frozen Rain & Glenn
    // --------------------------------------------------------------------------
    this.renderPlayableStreetPlane(ctx, gY);
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    this.vfx.drawRainLayer(ctx, 'mid', this.toScreen, W, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.art.mapleLeaf, false, this.toScreen, W, weather);

    if (drawGlennInline) {
      this.glennRig.draw(ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, ppu);
      this.vfx.drawCombatVFX(ctx, this.toScreen, ppu, this.realElapsed);
    }

    // --------------------------------------------------------------------------
    // PLANE Z = +4 (1.28x faster parallax, shallow DOF blur): Out-of-Focus Dark Coastal Foliage & FG Rain
    // --------------------------------------------------------------------------
    this.renderForegroundParallaxPlane(ctx, gY, weather);
  }

  private renderMidBackgroundPlane(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    // Drifting low coastal mist behind the stone parapet
    const mistGrad = ctx.createLinearGradient(0, gY - ppu * 4.2, 0, gY);
    mistGrad.addColorStop(0, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0)`);
    mistGrad.addColorStop(0.55, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.24)`);
    mistGrad.addColorStop(1, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.44)`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, gY - ppu * 4.2, W, ppu * 4.2);

    // Gothic Arched Stone Waterfront Balustrade / Railing strictly anchored at gY (matching reference right side!)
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

    // Mid-background foggy crimson maple trees (z = -8, anchored strictly to gY!)
    for (const t of EXTERIOR_TREES) {
      if (t.layer !== 'mid') continue;
      const sx = W * 0.5 + (t.x - this.camX) * ppu * 0.72;
      this.drawPaintedGroundSprite(ctx, this.art.crimsonMaple, sx, gY, t.scale * 0.84, Boolean(t.flipX), 0.62, 0.9);
    }

    // Mid-background vintage wrought-iron streetlamps (z = -8, emitting warm amber halos onto foggy railings!)
    for (const l of EXTERIOR_LAMPS) {
      if (l.layer !== 'mid') continue;
      const sx = W * 0.5 + (l.x - this.camX) * ppu * 0.78;
      if (sx < -120 || sx > W + 120) continue;
      this.drawPaintedGroundSprite(ctx, this.art.ironStreetlamp, sx, gY, 0.88, false, 0.9, 0.6);
      this.drawLanternHalo(ctx, sx, gY - 4.35 * ppu, ppu * 2.9, l.kind, l.x);
    }
  }

  private renderMainArchitecturePlane(ctx: CanvasRenderingContext2D, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;

    // 1. Hand-Painted Gothic Landmarks & Buildings — MATHEMATICALLY ANCHORED AT sy = gY!
    for (const b of EXTERIOR_BUILDINGS) {
      const entry = this.getArtForBuilding(b.kind);
      const scale = b.scale ?? 1.0;
      const [sx] = this.toScreen(b.x, 0);
      const drawW = entry.worldW * scale * ppu;
      if (sx + drawW * 0.65 < -80 || sx - drawW * 0.65 > W + 80) continue;

      this.drawPaintedGroundSprite(ctx, entry, sx, gY, scale, Boolean(b.flipX), 1.0, 0);

      // Subtle live animated storytelling accents seamlessly integrated onto the hand-painted sprites!
      if (b.kind === 'cathedral') {
        // Warm flickering amber wall sconces flanking the recessed Gothic portal + sapphire-violet stained glass bloom!
        for (const side of [-1, 1]) {
          this.drawLanternHalo(ctx, sx + side * 4.22 * ppu, gY - 5.25 * ppu, ppu * 3.1, 'amber', b.x + side);
          const gx = sx + side * 7.65 * ppu;
          const gy = gY - 4.6 * ppu;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const pulse = 0.92 + 0.08 * Math.sin(this.worldElapsed * 3.2 + side);
          const sg = ctx.createRadialGradient(gx, gy, ppu * 0.2, gx, gy, ppu * 3.8);
          sg.addColorStop(0, `rgba(110, 148, 255, ${0.24 * pulse})`);
          sg.addColorStop(0.5, `rgba(136, 92, 248, ${0.12 * pulse})`);
          sg.addColorStop(1, 'rgba(80, 100, 255, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(gx, gy, ppu * 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Top blue-violet rose window soft aura
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rg = ctx.createRadialGradient(sx, gY - 11.4 * ppu, ppu * 0.2, sx, gY - 11.4 * ppu, ppu * 3.1);
        rg.addColorStop(0, 'rgba(120, 145, 255, 0.22)');
        rg.addColorStop(1, 'rgba(90, 105, 255, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(sx, gY - 11.4 * ppu, ppu * 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (b.kind === 'gazebo') {
        this.drawLanternHalo(ctx, sx, gY - 4.4 * ppu, ppu * 3.0, 'amber', b.x);
      } else if (b.kind === 'aqueduct_bay') {
        // Live upward-flowing reverse-gravity rainwater streams rising inside the dark wet cistern alcove!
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
        // Slowly turning rain-driven wooden waterwheel mounted on the Bell Tower flank
        const wx = sx + 3.65 * ppu;
        const wy = gY - 3.1 * ppu;
        const wr = 2.25 * ppu;
        const rot = this.worldElapsed * 0.55;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(rot);
        ctx.strokeStyle = '#0c1018';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, wr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#533d2c';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * wr, Math.sin(a) * wr);
          ctx.stroke();
        }
        ctx.restore();
        this.drawLanternHalo(ctx, sx, gY - 4.2 * ppu, ppu * 2.2, 'amber', b.x);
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

    // 2. Street-Level Hand-Painted Crimson Autumn Maple Trees (pivoted at rooted base gY!)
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

    // Subtle zone lighting unification glaze over buildings
    if (this.curStoneGlaze > 0.01) {
      ctx.fillStyle = `rgba(12, 20, 34, ${this.curStoneGlaze.toFixed(3)})`;
      ctx.fillRect(0, 0, W, gY);
    }

    // 3. Street-Edge Hand-Painted Vintage Wrought-Iron Streetlamps + Warm Amber / Emerald Halos!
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

    // 1. Hand-Painted Wet Uneven European Cobblestones (`cobblestone_road.webp`)
    if (pierSplitX < W) {
      const startDrawX = Math.max(0, pierSplitX);
      ctx.save();
      ctx.beginPath();
      ctx.rect(startDrawX, gY - 2, W - startDrawX, roadH + 2);
      ctx.clip();

      if (this.art.cobblestoneRoad.loaded) {
        const img = this.art.cobblestoneRoad.img;
        // Crop vertical middle/top so the weathered stone curb & dark puddles align crisply along gY!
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

    // Timber Harbor Pier west of x = 16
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

    // Subtle grounded contact ambient-occlusion shadow right where architecture meets curb
    const curbAO = ctx.createLinearGradient(0, gY - 10, 0, gY + 12);
    curbAO.addColorStop(0, 'rgba(6, 10, 16, 0)');
    curbAO.addColorStop(0.5, 'rgba(6, 10, 16, 0.42)');
    curbAO.addColorStop(1, 'rgba(6, 10, 16, 0)');
    ctx.fillStyle = curbAO;
    ctx.fillRect(0, gY - 10, W, 22);

    // 2. Real-Time Shimmering Wet Puddle Reflections (Warm Lantern Amber + Blue-Violet Cathedral Stained Glass!)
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
      const rg = ctx.createRadialGradient(sx, gY + roadH * 0.34, 4, sx, gY + roadH * 0.42, ppu * 2.2);
      if (l.kind === 'emerald') {
        rg.addColorStop(0, `rgba(96, 236, 196, ${0.22 * shim})`);
        rg.addColorStop(1, 'rgba(60, 200, 165, 0)');
      } else {
        rg.addColorStop(0, `rgba(255, 190, 96, ${0.26 * shim})`);
        rg.addColorStop(0.55, `rgba(235, 146, 52, ${0.1 * shim})`);
        rg.addColorStop(1, 'rgba(210, 120, 40, 0)');
      }
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(sx, gY + roadH * 0.38, ppu * 1.6, roadH * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sanctum Cathedral Stained Glass & Sconce Reflections onto Wet Plaza Puddles (x = 196)
    const [cathSx] = this.toScreen(196, 0);
    if (cathSx > -ppu * 16 && cathSx < W + ppu * 16) {
      for (const side of [-1, 1]) {
        // Blue-violet stained-glass puddle reflection
        const gx = cathSx + side * 7.65 * ppu;
        const sg = ctx.createRadialGradient(gx, gY + roadH * 0.34, 8, gx, gY + roadH * 0.42, ppu * 3.4);
        sg.addColorStop(0, 'rgba(104, 144, 255, 0.28)');
        sg.addColorStop(0.5, 'rgba(132, 86, 245, 0.14)');
        sg.addColorStop(1, 'rgba(80, 96, 240, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(gx, gY + roadH * 0.42, ppu * 2.8, roadH * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm amber portal sconce reflection
        const lx = cathSx + side * 4.22 * ppu;
        const ag = ctx.createRadialGradient(lx, gY + roadH * 0.3, 4, lx, gY + roadH * 0.36, ppu * 2.1);
        ag.addColorStop(0, 'rgba(255, 192, 98, 0.28)');
        ag.addColorStop(1, 'rgba(220, 132, 46, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.ellipse(lx, gY + roadH * 0.34, ppu * 1.6, roadH * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderForegroundParallaxPlane(ctx: CanvasRenderingContext2D, gY: number, weather: WeatherMode): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;

    // 1. Drifting Ankle-Level Volumetric Ground Mist
    ctx.save();
    const mistAlpha = weather === 'heavy_fog' ? 0.28 : 0.14;
    for (let i = 0; i < 6; i++) {
      const span = W + 520;
      const mx = (((i * 310 - this.camX * ppu * 1.08 - this.worldElapsed * (18 + i * 4)) % span) + span) % span - 260;
      const my = gY + 5 - (i % 3) * 14;
      const mw = 280 + (i % 3) * 90;
      const mh = 42 + (i % 2) * 18;
      const mg = ctx.createRadialGradient(mx, my, 8, mx, my, mw * 0.58);
      mg.addColorStop(0, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, ${mistAlpha})`);
      mg.addColorStop(1, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0)`);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(mx, my, mw, mh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. PLANE Z = +4 (1.28x faster parallax, shallow DOF blur): Hand-Painted Out-of-Focus Dark Coastal Bushes & White Blossoms
    if (this.art.fgFoliage.loaded) {
      ctx.save();
      ctx.filter = 'blur(2.2px)';
      for (let i = 0; i < FOREGROUND_FOLIAGE_XS.length; i++) {
        const fx = FOREGROUND_FOLIAGE_XS[i];
        const sx = W * 0.5 + (fx - this.camX) * ppu * 1.28;
        const drawW = this.art.fgFoliage.worldW * ppu;
        const drawH = this.art.fgFoliage.worldH * ppu;
        if (sx + drawW * 0.6 < -80 || sx - drawW * 0.6 > W + 80) continue;
        this.drawPaintedGroundSprite(ctx, this.art.fgFoliage, sx, H + 8, 1.0, i % 2 === 1, 0.94, 0);
      }
      ctx.restore();
    }

    // 3. World-Anchored Foreground Diagonal Rain Streaks & Blurred Crimson Maple Leaves
    this.vfx.drawRainLayer(ctx, 'fg', this.toScreen, W, weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.art.mapleLeaf, true, this.toScreen, W, weather);
  }

  // ============================================================================
  // 4 HIGH-RESOLUTION HAND-PAINTED 2D INTERIORS (STRICTLY GROUND-ALIGNED, WINDOW RAIN & DRIPS)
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

    const bgEntry =
      loc === 'cathedral_nave'
        ? this.art.cathedralNaveBg
        : loc === 'tenement_interior'
          ? this.art.tenementInteriorBg
          : loc === 'alchemical_lab'
            ? this.art.alchemicalLabBg
            : this.art.bellTowerInteriorBg;

    // Fit the full hand-painted interior ceiling-to-floor cleanly inside the viewport (so soaring vaults, chandeliers & full windows show!)
    const bounds = getBounds(loc);
    const aspect = bgEntry.loaded ? bgEntry.img.naturalHeight / Math.max(1, bgEntry.img.naturalWidth) : 9 / 16;
    const drawH = Math.max(H + 12, gY / 0.855);
    const drawW = Math.max(W + 140, drawH / Math.max(0.2, aspect));
    // Gentle interior parallax pan mapped smoothly across room bounds so the painting edges never expose black bars
    const maxPanPx = Math.max(0, (drawW - W) * 0.48);
    const roomHalfSpan = Math.max(1, (bounds.xMax - bounds.xMin) * 0.5);
    const normX = clamp((this.camX - (bounds.xMin + bounds.xMax) * 0.5) / roomHalfSpan, -1, 1);
    const leftX = (W - drawW) * 0.5 - normX * maxPanPx;
    const topY = gY - drawH * 0.855;

    if (bgEntry.loaded) {
      ctx.drawImage(bgEntry.img, leftX, topY, drawW, drawH);
    }

    // Live Animated Atmospheric Overlays per Interior (Windowed Outside Rain / Subterranean Drips / Turning Gears!)
    if (loc === 'cathedral_nave') {
      // Live diagonal storm rain clipped STRICTLY inside the tall sapphire-violet stained-glass lancet panes!
      const windowNormXs = [0.498, 0.752];
      for (const nx of windowNormXs) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + drawW * nx,
          topY + drawH * 0.662,
          drawW * 0.106,
          drawH * 0.415,
          true
        );
      }
      // Subtle flickering chandelier candlelight halos
      for (const nx of [0.205, 0.5, 0.79]) {
        this.drawLanternHalo(ctx, leftX + drawW * nx, topY + drawH * 0.275, ppu * 2.1, 'amber', nx * 100);
      }
    } else if (loc === 'tenement_interior') {
      // Live diagonal storm rain clipped STRICTLY inside the 3 tall Gothic parlor windows!
      for (const nx of [0.29, 0.395, 0.50]) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + drawW * nx,
          topY + drawH * 0.612,
          drawW * 0.072,
          drawH * 0.355,
          true
        );
      }
      // Warm crackling hearth fireplace glow
      this.drawLanternHalo(ctx, leftX + drawW * 0.652, topY + drawH * 0.71, ppu * 2.5, 'amber', 65);
    } else if (loc === 'alchemical_lab') {
      // WINDOWLESS UNDERGROUND LAB: 0% rain visuals, glowing emerald/crimson specimen vats & echoing ceiling water drips!
      this.drawLanternHalo(ctx, leftX + drawW * 0.21, topY + drawH * 0.61, ppu * 2.4, 'emerald', 21);
      this.drawLanternHalo(ctx, leftX + drawW * 0.605, topY + drawH * 0.67, ppu * 2.4, 'emerald', 60);
      this.drawLanternHalo(ctx, leftX + drawW * 0.70, topY + drawH * 0.66, ppu * 2.1, 'crimson', 70);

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
      // Live storm rain clipped strictly inside the tall belfry lancets + slowly turning rusted iron clockwork gears!
      for (const nx of [0.498, 0.752]) {
        this.drawClippedOutsideWindowRain(
          ctx,
          leftX + drawW * nx,
          topY + drawH * 0.662,
          drawW * 0.106,
          drawH * 0.415,
          true
        );
      }
      for (const [gx, gy, gr, spd] of [[0.5, 4.4, 2.0, 0.42], [3.4, 3.0, 1.2, -0.72]]) {
        const [sx, sy] = this.toScreen(gx, gy);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(this.worldElapsed * spd);
        ctx.strokeStyle = 'rgba(18, 22, 28, 0.85)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(0, 0, gr * ppu, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(104, 92, 74, 0.8)';
        ctx.lineWidth = 4;
        ctx.stroke();
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * gr * ppu, Math.sin(a) * gr * ppu);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Floor ripples + Glenn Winston + Combat VFX (ZERO indoor rain!)
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    if (drawGlennInline) {
      this.glennRig.draw(ctx, this.controller.toRenderParams(this.realElapsed), this.toScreen, ppu);
      this.vfx.drawCombatVFX(ctx, this.toScreen, ppu, this.realElapsed);
    }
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

    // Animated diagonal rain streaks visibly pouring outside the glass!
    ctx.strokeStyle = 'rgba(232, 242, 255, 0.44)';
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

  /**
   * Draws a hand-painted transparent sprite strictly anchored with its bottom base flush at `groundY` (`0px` floating!).
   */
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
      g.addColorStop(0, `rgba(255, 234, 174, ${0.46 * flick})`);
      g.addColorStop(0.42, `rgba(242, 172, 78, ${0.2 * flick})`);
      g.addColorStop(1, 'rgba(218, 122, 38, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
