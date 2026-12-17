import {
  HudSnapshot,
  KeybindAction,
  Language,
  LightingMode,
  ResolutionPreset,
  SoundSettings,
  StageDef,
  StageId,
  WorldPromptSnapshot,
} from '../types/game';
import {
  ALL_CHECKPOINTS,
  findNearbyCheckpointBooth,
  findNearbyStagePortal,
  getCheckpointById,
  getStage,
} from '../world/WorldStages';
import {
  ArtAssetEntry,
  ArtBank,
  createArtBank,
  getInteriorArt,
  getPortalArt,
  getPropArt,
} from '../world/ArtAssets';
import { SettingsStore } from '../config/SettingsStore';
import { TRANSLATIONS } from '../i18n/translations';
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

interface PendingTransition {
  toStage: StageId;
  targetX: number;
}

const CHECKPOINT_STORAGE_KEY = 'fogbell_town_checkpoints_v1';
const HALL_BAY_WORLD_W = 24.0;
const HALL_BAY_WORLD_H = 14.8; // Ensures 0.855 * bayDrawH >= groundScreenY across all 16:9 / ultrawide viewports (ZERO top black bar!)

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * 14-Stage Expansive Hollow Knight-Scale 2.5D Hand-Painted Engine for Fogbell Town:
 * - 100% painted textures (`贴图`) across all 14 stages, black British telephone booths, Gothic gates/doors/stairwells,
 *   waterfront balustrades, timber piers, maple leaves, and 4 painterly slash-arc VFX PNGs (ZERO coded blocks/arcs!).
 * - Script-accurate map graph: Rusted Bell Tower (Map 8) & Cathedral Basement (Maps 10->11->12) accessed strictly INSIDE Map 7!
 * - Black Victorian British Telephone Booth Checkpoints (`[F]` to activate/restore HP -> `[F]` for single-language Fast Travel).
 * - Developer Mode (`F1` or `~`): all 14 checkpoints unlocked, 0s skill cooldowns, infinite HP, minimal `DEV` corner indicator.
 */
export class Game25D {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly worldCanvas: HTMLCanvasElement;
  private readonly worldCtx: CanvasRenderingContext2D;
  private readonly featheredCache = new Map<string, HTMLCanvasElement>();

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

  private camX = 16;
  private camY = 0;

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  private settingsOpen = false;
  private fastTravelOpen = false;
  private devMode = false;

  // Checkpoint progression state (persisted in localStorage)
  private readonly unlockedBooths = new Set<string>();
  private activeCheckpointId = 'booth_map1';
  private boothFlashTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;

  private curMist: [number, number, number] = [110, 132, 152];
  private curSkyOverlay: [number, number, number, number] = [24, 38, 56, 0.14];
  private curMoonAlpha = 0.48;
  private curBokehAlpha = 0.42;
  private curStoneGlaze = 0.08;

  private fadeOpacity = 0;
  private transitionPhase: 'idle' | 'out' | 'in' = 'idle';
  private pendingTransition: PendingTransition | null = null;

  private readonly undergroundDrips: UndergroundDrip[] = [];
  private undergroundDripTimer = 1.6;
  private fogbellTimer = 14;

  private readonly distantBokeh: { x: number; yNorm: number; r: number; phase: number }[] = [];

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

    this.loadCheckpointProgress();

    this.glennRig = new GlennRig();
    this.controller = new GlennController(this.vfx, this.audio);
    this.controller.setKeybinds(this.settingsStore.data.keybinds);

    this.hud = new GameHUD(hudContainer, {
      onToggleSettings: (forceOpen) => {
        this.toggleSettings(forceOpen);
      },
      onCloseFastTravel: () => {
        this.fastTravelOpen = false;
      },
      onFastTravelToBooth: (boothId: string) => {
        this.beginFastTravelToBooth(boothId);
      },
      onToggleDevMode: () => {
        this.toggleDevMode();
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
      onTriggerSkill: (action) => {
        this.audio.unlock();
        if (this.isPaused() || this.transitionPhase === 'out') return;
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
        phase: i * 1.1,
      });
    }

    this.handleResize();
    this.snapCameraImmediate();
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

  private isPaused(): boolean {
    return this.settingsOpen || this.fastTravelOpen;
  }

  private loadCheckpointProgress(): void {
    try {
      const raw = window.localStorage.getItem(CHECKPOINT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { unlocked?: string[]; active?: string };
      if (Array.isArray(parsed.unlocked)) {
        for (const id of parsed.unlocked) {
          if (typeof id === 'string' && getCheckpointById(id)) {
            this.unlockedBooths.add(id);
          }
        }
      }
      if (typeof parsed.active === 'string' && getCheckpointById(parsed.active)) {
        this.activeCheckpointId = parsed.active;
      }
    } catch {
      // Ignore storage failures
    }
  }

  private saveCheckpointProgress(): void {
    try {
      window.localStorage.setItem(
        CHECKPOINT_STORAGE_KEY,
        JSON.stringify({
          unlocked: Array.from(this.unlockedBooths),
          active: this.activeCheckpointId,
        })
      );
    } catch {
      // Ignore storage failures
    }
  }

  private showToast(msg: string, duration = 2.6): void {
    this.toastText = msg;
    this.toastTimer = duration;
  }

  private toggleDevMode(): void {
    this.devMode = !this.devMode;
    this.controller.setDevMode(this.devMode);
    const t = TRANSLATIONS[this.settingsStore.data.language];
    this.showToast(this.devMode ? t.toastDevOn : t.toastDevOff, 2.5);
  }

  private toggleSettings(forceOpen?: boolean): void {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !this.settingsOpen;
    this.settingsOpen = next;
    if (next) {
      this.fastTravelOpen = false;
      this.controller.clearInputs();
    }
  }

  private beginFastTravelToBooth(boothId: string): void {
    const booth = getCheckpointById(boothId);
    if (!booth) return;
    this.fastTravelOpen = false;
    if (booth.stageId === this.controller.stageId) {
      this.controller.x = booth.x;
      this.controller.restoreFullSeals();
      return;
    }
    this.activeCheckpointId = booth.id;
    this.saveCheckpointProgress();
    this.pendingTransition = { toStage: booth.stageId, targetX: booth.x };
    this.transitionPhase = 'out';
    this.controller.clearInputs();
    this.audio.playCheckpointActivate();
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
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();

      if (this.settingsOpen && this.hud.handleKeybindCapture(e.code)) {
        e.preventDefault();
        return;
      }

      // Developer Mode Toggle Hotkey (`F1` or `~` / Backquote)
      if ((e.code === 'F1' || e.code === 'Backquote') && !e.repeat) {
        e.preventDefault();
        this.toggleDevMode();
        return;
      }

      if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        if (this.fastTravelOpen) {
          this.fastTravelOpen = false;
        } else {
          this.toggleSettings();
        }
        return;
      }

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

      if (this.fastTravelOpen) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === this.settingsStore.data.keybinds.interact && !e.repeat) {
        this.tryInteractNearby();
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
      if (this.isPaused() || this.transitionPhase === 'out') return;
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

  private tryInteractNearby(): void {
    if (this.transitionPhase !== 'idle') return;
    const stageId = this.controller.stageId;
    const gx = this.controller.x;

    // 1. Check Black Victorian British Telephone Booth Checkpoint first!
    const booth = findNearbyCheckpointBooth(stageId, gx);
    if (booth) {
      const isUnlocked = this.devMode || this.unlockedBooths.has(booth.id);
      if (!isUnlocked) {
        this.unlockedBooths.add(booth.id);
        this.activeCheckpointId = booth.id;
        this.saveCheckpointProgress();
        this.controller.restoreFullSeals();
        this.boothFlashTimer = 1.1;
        this.audio.playCheckpointActivate();
        this.vfx.spawnRipple(booth.x, 2.2, 0.9, 0.34);
        this.vfx.spawnClearDroplets(booth.x, 1.5, 14, 0, 2.2, false);
        const t = TRANSLATIONS[this.settingsStore.data.language];
        this.showToast(t.toastBoothActivated, 2.8);
      } else {
        // Already unlocked (or Dev Mode ON): open single-language Fast-Travel Menu!
        this.activeCheckpointId = booth.id;
        this.controller.restoreFullSeals();
        this.saveCheckpointProgress();
        this.fastTravelOpen = true;
        this.controller.clearInputs();
      }
      return;
    }

    // 2. Check Stage Portals (Doors, Iron Gates, Spiral Stairs, Basement Stairwells, Altar Arch, Sluice)
    const portal = findNearbyStagePortal(stageId, gx);
    if (!portal) return;

    this.pendingTransition = { toStage: portal.toStage, targetX: portal.targetX };
    this.transitionPhase = 'out';
    this.controller.clearInputs();
    this.audio.playDoorTransition(Boolean(portal.isHatch));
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
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - realDt);
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.boothFlashTimer > 0) {
      this.boothFlashTimer = Math.max(0, this.boothFlashTimer - realDt);
    }

    const simDt = this.isPaused() ? 0 : realDt;
    this.realElapsed += simDt;

    if (simDt > 0) {
      // 1. Fade-to-black stage / fast-travel transitions
      if (this.transitionPhase === 'out') {
        this.fadeOpacity = Math.min(1, this.fadeOpacity + simDt * 3.0);
        if (this.fadeOpacity >= 1 && this.pendingTransition) {
          const dest = this.pendingTransition;
          this.pendingTransition = null;
          this.controller.moveToStage(dest.toStage, dest.targetX);
          this.snapCameraImmediate();
          this.vfx.recenterWorldWeather(this.camX);
          this.undergroundDrips.length = 0;
          this.transitionPhase = 'in';
        }
      } else if (this.transitionPhase === 'in') {
        this.fadeOpacity = Math.max(0, this.fadeOpacity - simDt * 2.6);
        if (this.fadeOpacity <= 0) {
          this.transitionPhase = 'idle';
        }
      }

      // 2. Player physics & combat
      if (this.transitionPhase !== 'out') {
        this.controller.update(simDt, this.realElapsed, this.screenToWorld);
      }

      const stage = this.controller.currentStage;
      const worldDt = this.controller.timeStop.active ? 0 : simDt;
      this.worldElapsed += worldDt;

      // 3. Smooth Hollow Knight-style stage camera clamped strictly within stage edges
      const halfViewM = (this.W * 0.5) / this.ppu;
      const leadX = clamp(this.controller.vx * 0.14, -1.3, 1.3);
      const minCam = stage.xMin + halfViewM - 1.2;
      const maxCam = stage.xMax - halfViewM + 1.2;
      const targetCamX =
        minCam <= maxCam
          ? clamp(this.controller.x + leadX, minCam, maxCam)
          : (stage.xMin + stage.xMax) * 0.5;
      const targetCamY = Math.max(0, (this.controller.y - 1.4) * 0.28);
      this.camX = lerp(this.camX, targetCamX, Math.min(1, simDt * 6.2));
      this.camY = lerp(this.camY, targetCamY, Math.min(1, simDt * 4.5));

      // 4. Smooth stage lighting & mist tint
      const tgt = TINTS[stage.lighting];
      const pr = Math.min(1, simDt * 1.8);
      for (let i = 0; i < 3; i++) this.curMist[i] = lerp(this.curMist[i], tgt.mistColor[i], pr);
      for (let i = 0; i < 4; i++) this.curSkyOverlay[i] = lerp(this.curSkyOverlay[i], tgt.skyOverlay[i], pr);
      this.curMoonAlpha = lerp(this.curMoonAlpha, tgt.moonAlpha, pr);
      this.curBokehAlpha = lerp(this.curBokehAlpha, tgt.bokehAlpha, pr);
      this.curStoneGlaze = lerp(this.curStoneGlaze, tgt.stoneGlazeAlpha, pr);

      // 5. World-anchored rain, canopy deflection & painted slash VFX
      this.vfx.update(
        simDt,
        worldDt,
        this.worldElapsed,
        this.camX,
        stage.acoustic,
        stage.weather,
        this.glennRig.getRainShield()
      );

      // 6. Windowless underground / basement echoing water drips (0% rain!)
      if (stage.acoustic === 'underground' && worldDt > 0) {
        this.undergroundDripTimer -= worldDt;
        if (this.undergroundDripTimer <= 0) {
          this.undergroundDripTimer = 1.9 + Math.random() * 2.5;
          const dripX = clamp(this.controller.x + (Math.random() - 0.5) * 16, stage.xMin + 1.5, stage.xMax - 1.5);
          this.undergroundDrips.push({ x: dripX, y: 8.0, vy: 0 });
        }
        for (let i = this.undergroundDrips.length - 1; i >= 0; i--) {
          const d = this.undergroundDrips[i];
          d.vy -= 17 * worldDt;
          d.y += d.vy * worldDt;
          if (d.y <= 0.02) {
            this.undergroundDrips.splice(i, 1);
            this.vfx.spawnRipple(d.x, 0.55, 0.65, 0.32);
            this.vfx.spawnClearDroplets(d.x, 0.06, 4, 0, 1.3, false);
            this.audio.playUndergroundDrip();
          }
        }
      }

      // 7. Faint bronze fogbell resonance in Bell Tower (Map 8) & Cathedral Approach (Map 6)
      if ((stage.id === 'map8_bell_tower' || stage.id === 'map6_cathedral_steps') && worldDt > 0) {
        this.fogbellTimer -= worldDt;
        if (this.fogbellTimer <= 0) {
          this.fogbellTimer = stage.id === 'map8_bell_tower' ? 12 + Math.random() * 8 : 22 + Math.random() * 14;
          this.audio.playDistantFogbell();
        }
      }

      // 8. Dynamic 3-Tier Web Audio acoustics
      this.audio.updateAmbience(stage.weather, stage.acoustic, this.controller.timeStop.active);
    }

    // 9. Build nearby [F] prompt (dead-center on actual Telephone Booth or Stage Portal!)
    const t = TRANSLATIONS[this.settingsStore.data.language];
    let nearbyPrompt: WorldPromptSnapshot | null = null;
    if (this.transitionPhase === 'idle' && !this.isPaused()) {
      const booth = findNearbyCheckpointBooth(this.controller.stageId, this.controller.x);
      if (booth) {
        const isUnlocked = this.devMode || this.unlockedBooths.has(booth.id);
        const [bx, by] = this.toScreen(booth.x, 4.35);
        nearbyPrompt = {
          kind: isUnlocked ? 'booth_travel' : 'booth_activate',
          actionText: isUnlocked ? t.boothTravelAction : t.boothActivateAction,
          targetText: t.boothPropName,
          screenX: clamp(bx, 110, this.W - 110),
          screenY: clamp(by, 80, this.H - 70),
        };
      } else {
        const portal = findNearbyStagePortal(this.controller.stageId, this.controller.x);
        if (portal) {
          const [px, py] = this.toScreen(portal.x, portal.promptY ?? 4.6);
          nearbyPrompt = {
            kind: 'portal',
            actionText: t.doorActions[portal.actionKind],
            targetText: t.stages[portal.targetStageKey].title,
            screenX: clamp(px, 110, this.W - 110),
            screenY: clamp(py, 80, this.H - 70),
          };
        }
      }
    }

    const unlockedList = this.devMode
      ? ALL_CHECKPOINTS.map((b) => b.id)
      : Array.from(this.unlockedBooths);

    const snap: HudSnapshot = {
      hpSeals: this.controller.hpSeals,
      maxHpSeals: this.controller.maxHpSeals,
      stageId: this.controller.stageId,
      nearbyPrompt,
      fadeOpacity: this.fadeOpacity,
      skills: this.controller.getSkillCooldowns(),
      settings: this.settingsStore.data,
      settingsOpen: this.settingsOpen,
      devMode: this.devMode,
      fastTravelOpen: this.fastTravelOpen,
      unlockedBoothIds: unlockedList,
      activeCheckpointId: this.activeCheckpointId,
      toastText: this.toastText,
    };
    this.hud.update(snap);
  }

  private snapCameraImmediate(): void {
    const stage = this.controller.currentStage;
    const halfViewM = (this.W * 0.5) / this.ppu;
    const minCam = stage.xMin + halfViewM - 1.2;
    const maxCam = stage.xMax - halfViewM + 1.2;
    this.camX =
      minCam <= maxCam
        ? clamp(this.controller.x, minCam, maxCam)
        : (stage.xMin + stage.xMax) * 0.5;
    this.camY = 0;
  }

  private render(): void {
    const ts = this.controller.timeStop;
    const useTimeStopComposite = ts.strength > 0.01;
    const targetCtx = useTimeStopComposite ? this.worldCtx : this.ctx;

    const shake = this.isPaused() ? 0 : this.controller.cameraShake;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 18 : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;

    targetCtx.save();
    targetCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    targetCtx.imageSmoothingEnabled = true;
    targetCtx.imageSmoothingQuality = 'high';
    targetCtx.translate(shakeX, shakeY);

    const stage = this.controller.currentStage;
    if (stage.mode === 'exterior') {
      this.renderExteriorStage(targetCtx, stage, !useTimeStopComposite);
    } else {
      this.renderInteriorHallStage(targetCtx, stage, !useTimeStopComposite);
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
        this.ctx.lineWidth = 2.6;
        this.ctx.beginPath();
        this.ctx.arc(ox, oy, waveR, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.restore();
      }

      // Draw Glenn Winston & stacked painterly PNG slashes in FULL COLOR above the monochrome frozen world!
      this.ctx.save();
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.ctx.translate(shakeX, shakeY);
      this.glennRig.draw(
        this.ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        this.ppu
      );
      this.vfx.drawCombatVFX(this.ctx, this.art.slashVfx, this.toScreen, this.ppu, this.realElapsed);
      this.ctx.restore();

      this.ctx.restore();
    }

    // Subtle Gothic edge vignette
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
  // EXTERIOR MULTI-PLANE STAGES (Maps 1, 2, 3, 5, 6 — 100% PAINTED ASSETS!)
  // ============================================================================
  private renderExteriorStage(
    ctx: CanvasRenderingContext2D,
    stage: StageDef,
    drawGlennInline: boolean
  ): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];

    // 1. FAR BACKGROUND: Moonlit Overcast Gothic Skyline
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

    const moonX = W * 0.8 - (this.camX - 40) * 1.1;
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

    // Soft distant warm lantern bokeh orbs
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

    // 2. MID-BACKGROUND PLANE: Painted Stone Balustrade, Mist, Mid Trees & Mid Streetlamps
    const mistGrad = ctx.createLinearGradient(0, gY - ppu * 4.2, 0, gY);
    mistGrad.addColorStop(0, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0)`);
    mistGrad.addColorStop(0.55, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.24)`);
    mistGrad.addColorStop(1, `rgba(${Math.round(this.curMist[0])},${Math.round(this.curMist[1])},${Math.round(this.curMist[2])}, 0.44)`);
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, gY - ppu * 4.2, W, ppu * 4.2);

    // Painted Gothic Stone Waterfront Balustrade (`stone_balustrade.png`, ZERO coded wireframe lines!)
    if (this.art.stoneBalustrade.loaded) {
      const bal = this.art.stoneBalustrade;
      const bw = bal.worldW * ppu * 0.85;
      const bh = bal.worldH * ppu * 0.85;
      const bOff = -(((this.camX * ppu * 0.68) % bw) + bw) % bw;
      ctx.save();
      ctx.globalAlpha = 0.88;
      for (let bx = bOff - bw; bx < W + bw; bx += bw - 2) {
        ctx.drawImage(bal.img, bx, gY - bh + 2, bw, bh);
      }
      ctx.restore();
    }

    for (const t of stage.trees) {
      if (t.layer !== 'mid') continue;
      const sx = W * 0.5 + (t.x - this.camX) * ppu * 0.78;
      this.drawPaintedGroundSprite(ctx, this.art.crimsonMaple, sx, gY, t.scale * 0.84, Boolean(t.flipX), 0.65, 0.8);
    }

    for (const l of stage.lamps) {
      if (l.layer !== 'mid') continue;
      const sx = W * 0.5 + (l.x - this.camX) * ppu * 0.82;
      if (sx < -120 || sx > W + 120) continue;
      this.drawPaintedGroundSprite(ctx, this.art.ironStreetlamp, sx, gY, 0.9, false, 0.92, 0.5);
      this.drawLanternHalo(ctx, sx, gY - 4.45 * ppu, ppu * 2.8, l.kind, l.x);
    }

    // 3. MAIN ARCHITECTURE PLANE: Painted Buildings, Reverse Drains, Portals, Black Phone Booth, Trees & Lamps
    for (const b of stage.props) {
      const entry = getPropArt(this.art, b.kind);
      const scale = b.scale ?? 1.0;
      const [sx] = this.toScreen(b.x, 0);
      const drawW = entry.worldW * scale * ppu;
      if (sx + drawW * 0.65 < -80 || sx - drawW * 0.65 > W + 80) continue;

      this.drawPaintedGroundSprite(ctx, entry, sx, gY, scale, Boolean(b.flipX), 1.0, 0);

      if (b.kind === 'cathedral') {
        for (const side of [-1, 1]) {
          this.drawLanternHalo(ctx, sx + side * 3.88 * ppu, gY - 4.82 * ppu, ppu * 3.1, 'amber', b.x + side);
          this.drawLanternHalo(ctx, sx + side * 7.05 * ppu, gY - 4.25 * ppu, ppu * 4.1, 'amber', b.x + side * 7);
        }
        this.drawLanternHalo(ctx, sx, gY - 10.5 * ppu, ppu * 3.4, 'amber', 99);
      } else if (b.kind === 'gazebo') {
        this.drawLanternHalo(ctx, sx, gY - 4.4 * ppu, ppu * 3.0, 'amber', b.x);
      } else if (b.kind === 'brazier_pillar') {
        this.drawLanternHalo(ctx, sx, gY - 4.95 * scale * ppu, ppu * 2.8, 'amber', b.x);
      }
    }

    // Reverse-gravity upward water streams in Map 5 Fish Market aqueduct channels
    if (stage.reverseDrainXs) {
      for (const rxWorld of stage.reverseDrainXs) {
        this.drawReverseDrainStreams(ctx, rxWorld, gY);
      }
    }

    // Painted Stage Portals (Iron Gates, Arches, etc. anchored flush at gY)
    this.renderStagePortals(ctx, stage, gY);

    // Street-level painted crimson maple trees anchored flush at gY
    for (const t of stage.trees) {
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

    // Hand-Painted Black Victorian British Telephone Booth Checkpoint!
    this.renderCheckpointBooth(ctx, stage, gY);

    // Street-edge vintage wrought-iron lamps + warm amber/emerald halos
    for (const l of stage.lamps) {
      if (l.layer !== 'street') continue;
      const [sx] = this.toScreen(l.x, 0);
      if (sx < -120 || sx > W + 120) continue;
      this.drawPaintedGroundSprite(ctx, this.art.ironStreetlamp, sx, gY, 1.0, false, 1.0, 0);
      this.drawLanternHalo(ctx, sx, gY - 4.95 * ppu, ppu * 3.1, l.kind, l.x);
    }

    // 4. PLAYABLE ROAD PLANE: Painted Cobblestone OR Painted Wet Timber Harbor Pier!
    this.renderExteriorRoad(ctx, stage, gY);
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    this.vfx.drawRainLayer(ctx, 'mid', this.toScreen, W, stage.weather, this.glennRig.getRainShield());
    this.vfx.drawMapleLeaves(ctx, this.art.crimsonMapleLeaf, false, this.toScreen, W, stage.weather);

    if (drawGlennInline) {
      this.glennRig.draw(
        ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        ppu
      );
      this.vfx.drawCombatVFX(ctx, this.art.slashVfx, this.toScreen, ppu, this.realElapsed);
    }

    // 5. FOREGROUND ATMOSPHERE (mist, FG rain & painted crimson maple leaves)
    this.renderForegroundAtmosphere(ctx, gY, stage.weather);
  }

  private renderExteriorRoad(ctx: CanvasRenderingContext2D, stage: StageDef, gY: number): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const roadH = Math.max(88, H - gY + 34);

    if (stage.roadKind === 'wood_pier') {
      // Hand-painted rain-soaked timber harbor pier (`wood_pier_road.webp`, ZERO coded planks!)
      const pier = this.art.woodPierRoad;
      if (pier.loaded) {
        const tileW = 14.5 * ppu;
        const off = -(((this.camX * ppu) % tileW) + tileW) % tileW;
        for (let tx = off - tileW; tx < W + tileW; tx += tileW) {
          ctx.drawImage(pier.img, tx, gY - 4, tileW + 1, roadH + 10);
        }
      } else {
        ctx.fillStyle = '#1b1613';
        ctx.fillRect(0, gY, W, roadH);
      }
    } else {
      const cobble = this.art.cobblestoneRoad;
      if (cobble.loaded) {
        const img = cobble.img;
        const tileW = 14.5 * ppu;
        const off = -(((this.camX * ppu) % tileW) + tileW) % tileW;
        for (let tx = off - tileW; tx < W + tileW; tx += tileW) {
          ctx.drawImage(img, 0, img.naturalHeight * 0.04, img.naturalWidth, img.naturalHeight * 0.96, tx, gY - 2, tileW + 1, roadH + 4);
        }
      } else {
        ctx.fillStyle = '#1b222e';
        ctx.fillRect(0, gY, W, roadH);
      }
    }

    // Soft curb ambient occlusion
    const curbAO = ctx.createLinearGradient(0, gY - 10, 0, gY + 12);
    curbAO.addColorStop(0, 'rgba(6, 10, 16, 0)');
    curbAO.addColorStop(0.5, 'rgba(6, 10, 16, 0.42)');
    curbAO.addColorStop(1, 'rgba(6, 10, 16, 0)');
    ctx.fillStyle = curbAO;
    ctx.fillRect(0, gY - 10, W, 22);

    // Wet ground reflections from lamps, lit telephone booth, and Sanctum Cathedral amber stained glass
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gY + 2, W, roadH);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';

    for (const l of stage.lamps) {
      const sx = l.layer === 'street' ? this.toScreen(l.x, 0)[0] : W * 0.5 + (l.x - this.camX) * ppu * 0.82;
      if (sx < -200 || sx > W + 200) continue;
      const shim = 0.88 + 0.12 * Math.sin(this.worldElapsed * 4.0 + l.x);
      const rg = ctx.createRadialGradient(sx, gY + roadH * 0.34, 4, sx, gY + roadH * 0.42, ppu * 2.2);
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
      ctx.ellipse(sx, gY + roadH * 0.38, ppu * 1.65, roadH * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lit Telephone Booth warm amber ground puddle reflection!
    const boothLit = this.devMode || this.unlockedBooths.has(stage.checkpoint.id);
    if (boothLit) {
      const [bx] = this.toScreen(stage.checkpoint.x, 0);
      if (bx > -200 && bx < W + 200) {
        const bg = ctx.createRadialGradient(bx, gY + roadH * 0.3, 4, bx, gY + roadH * 0.35, ppu * 2.0);
        bg.addColorStop(0, 'rgba(255, 196, 98, 0.28)');
        bg.addColorStop(1, 'rgba(220, 132, 46, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bx, gY + roadH * 0.34, ppu * 1.6, roadH * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sanctum Cathedral warm golden stained-glass reflections on Map 6!
    for (const prop of stage.props) {
      if (prop.kind !== 'cathedral') continue;
      const [cathSx] = this.toScreen(prop.x, 0);
      if (cathSx < -ppu * 16 || cathSx > W + ppu * 16) continue;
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
      }
    }
    ctx.restore();
  }

  // ============================================================================
  // EXPANSIVE MULTI-BAY INTERIOR & SANCTUM STAGES (Maps 4, 7–14 — 100% PAINTED!)
  // ============================================================================
  private renderInteriorHallStage(
    ctx: CanvasRenderingContext2D,
    stage: StageDef,
    drawGlennInline: boolean
  ): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, W, H);

    // 1:1 world-anchored multi-bay painted hall spanning [0 .. stage.xMax + 4] with ZERO top/bottom black strips!
    const bayDrawW = HALL_BAY_WORLD_W * ppu;
    const bayDrawH = Math.max(HALL_BAY_WORLD_H * ppu, (gY + 6) / 0.855);
    const topY = gY - bayDrawH * 0.855;
    const totalBays = Math.ceil((stage.xMax + 8) / HALL_BAY_WORLD_W);

    const bayArt = stage.hallBayArt ? getInteriorArt(this.art, stage.hallBayArt) : null;
    const westArt = stage.hallWestEntryArt ? getInteriorArt(this.art, stage.hallWestEntryArt) : null;
    // Non-pre-mirrored raw backdrops alternate horizontal flip across bays so pipes, arches & stones align 100% seamlessly!
    const shouldAlternateMirror =
      stage.hallBayArt === 'b1CisternBg' ||
      stage.hallBayArt === 'crimsonReliquaryBg' ||
      stage.hallBayArt === 'b3IncubationVaultBg' ||
      stage.hallBayArt === 'highAltarWingBg';

    for (let i = 0; i < totalBays; i++) {
      const worldX0 = i * HALL_BAY_WORLD_W;
      const [sx0] = this.toScreen(worldX0, 0);
      if (sx0 + bayDrawW < -40 || sx0 > W + 40) continue;
      const entry = i === 0 && westArt ? westArt : bayArt;
      if (entry && entry.loaded) {
        const flipBay = shouldAlternateMirror && i % 2 === 1;
        if (flipBay) {
          ctx.save();
          ctx.translate(sx0 + bayDrawW + 1, topY);
          ctx.scale(-1, 1);
          ctx.drawImage(entry.img, 0, 0, bayDrawW + 2, bayDrawH);
          ctx.restore();
        } else {
          ctx.drawImage(entry.img, sx0, topY, bayDrawW + 2, bayDrawH);
        }
      }

      // Live outside rain clipped strictly to painted windows in windowed interiors (Maps 4, 7, 8)!
      if (stage.windowRainStyle && stage.windowRainStyle !== 'none') {
        this.drawHallBayWindowRain(ctx, stage.windowRainStyle, i === 0 && Boolean(westArt), sx0, topY, bayDrawW, bayDrawH);
      }
    }

    // Unique centerpiece landmark painting with soft horizontal feathered alpha mask (ZERO hard vertical cutoff seams!)
    if (stage.hallCenterArt && typeof stage.hallCenterStartX === 'number') {
      const centerEntry = getInteriorArt(this.art, stage.hallCenterArt);
      const cw = (stage.hallCenterWidth ?? HALL_BAY_WORLD_W) * ppu;
      const [csx] = this.toScreen(stage.hallCenterStartX, 0);
      if (centerEntry.loaded && csx + cw > -40 && csx < W + 40) {
        this.drawFeatheredCenterpiece(ctx, centerEntry.img, csx, topY, cw, bayDrawH, stage.id !== 'map14_b4_reservoir');
        if (stage.windowRainStyle === 'belfry_storm') {
          for (const nx of [0.132, 0.862]) {
            this.drawClippedOutsideWindowRain(ctx, csx + cw * nx, topY + bayDrawH * 0.77, cw * 0.088, bayDrawH * 0.56, true);
          }
        }
      }
    }

    // Subtle upward-rising water streams inside Map 10 B1 Inverted Cistern arches
    if (stage.reverseDrainXs) {
      for (const rxWorld of stage.reverseDrainXs) {
        this.drawReverseDrainStreams(ctx, rxWorld, gY);
      }
    }

    // Warm/emerald/crimson interior ambient lantern halos
    if (stage.interiorLights) {
      for (const il of stage.interiorLights) {
        const [lx, ly] = this.toScreen(il.x, il.y);
        if (lx < -260 || lx > W + 260) continue;
        this.drawLanternHalo(ctx, lx, ly, il.radius * ppu * 0.34, il.tone, il.x * 7);
      }
    }

    // Painted portals mounted flush at gY (Bell Tower Spiral Door, Basement Stairwells, Reliquary Door, East Altar Arch, Water Sluice!)
    this.renderStagePortals(ctx, stage, gY);

    // Hand-Painted Black Victorian British Telephone Booth Checkpoint!
    this.renderCheckpointBooth(ctx, stage, gY);

    // Underground echoing water drips (0% rain!)
    if (stage.acoustic === 'underground' && this.undergroundDrips.length > 0) {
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
    }

    this.vfx.drawRipples(ctx, this.toScreen, ppu);

    // Map 13 High Altar shattered open roof -> full outdoor tempest rain & canopy deflection!
    if (stage.acoustic === 'outdoor') {
      this.vfx.drawRainLayer(ctx, 'mid', this.toScreen, W, stage.weather, this.glennRig.getRainShield());
    }

    if (drawGlennInline) {
      this.glennRig.draw(
        ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        ppu
      );
      this.vfx.drawCombatVFX(ctx, this.art.slashVfx, this.toScreen, ppu, this.realElapsed);
    }

    if (stage.acoustic === 'outdoor') {
      this.vfx.drawRainLayer(ctx, 'fg', this.toScreen, W, stage.weather, this.glennRig.getRainShield());
    }
  }

  private drawFeatheredCenterpiece(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    featherRight: boolean
  ): void {
    const key = `${img.src}:${featherRight ? 'lr' : 'l'}`;
    let cached = this.featheredCache.get(key);
    if (!cached && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const cctx = c.getContext('2d')!;
      cctx.drawImage(img, 0, 0);
      cctx.globalCompositeOperation = 'destination-in';
      const grad = cctx.createLinearGradient(0, 0, c.width, 0);
      grad.addColorStop(0.0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.09, 'rgba(0,0,0,1)');
      if (featherRight) {
        grad.addColorStop(0.91, 'rgba(0,0,0,1)');
        grad.addColorStop(1.0, 'rgba(0,0,0,0)');
      } else {
        grad.addColorStop(1.0, 'rgba(0,0,0,1)');
      }
      cctx.fillStyle = grad;
      cctx.fillRect(0, 0, c.width, c.height);
      this.featheredCache.set(key, c);
      cached = c;
    }
    if (cached) {
      ctx.drawImage(cached, dx, dy, dw, dh);
    } else {
      ctx.drawImage(img, dx, dy, dw, dh);
    }
  }

  private drawHallBayWindowRain(
    ctx: CanvasRenderingContext2D,
    style: 'cathedral_amber' | 'tenement_mullion' | 'belfry_storm',
    isWestEntryBay: boolean,
    sx0: number,
    topY: number,
    bw: number,
    bh: number
  ): void {
    if (style === 'cathedral_amber') {
      const xs = isWestEntryBay ? [0.498, 0.752] : [0.125, 0.34, 0.66, 0.875];
      for (const nx of xs) {
        this.drawClippedOutsideWindowRain(ctx, sx0 + bw * nx, topY + bh * 0.662, bw * 0.102, bh * 0.415, true);
      }
    } else if (style === 'tenement_mullion') {
      const xs = isWestEntryBay ? [0.29, 0.395, 0.5] : [0.12, 0.25, 0.75, 0.88];
      for (const nx of xs) {
        this.drawClippedOutsideWindowRain(ctx, sx0 + bw * nx, topY + bh * 0.612, bw * 0.068, bh * 0.355, true);
      }
    } else if (style === 'belfry_storm') {
      for (const nx of [0.22, 0.78]) {
        this.drawClippedOutsideWindowRain(ctx, sx0 + bw * nx, topY + bh * 0.76, bw * 0.11, bh * 0.54, true);
      }
    }
  }

  private renderStagePortals(ctx: CanvasRenderingContext2D, stage: StageDef, gY: number): void {
    const W = this.W;
    const ppu = this.ppu;
    for (const p of stage.portals) {
      if (p.visual === 'embedded_facade') continue;
      const art = getPortalArt(this.art, p.visual);
      if (!art || !art.loaded) continue;
      const scale = p.scale ?? 1.0;
      const [sx] = this.toScreen(p.x, 0);
      const drawW = art.worldW * scale * ppu;
      if (sx + drawW * 0.7 < -80 || sx - drawW * 0.7 > W + 80) continue;

      this.drawPaintedGroundSprite(ctx, art, sx, gY, scale, false, 1.0, 0);

      // Subtle guiding warm lantern glow on key architectural portals
      if (p.visual === 'door_spiral_tower') {
        this.drawLanternHalo(ctx, sx, gY - 5.1 * scale * ppu, ppu * 1.9, 'amber', p.x);
      } else if (p.visual === 'arch_east_altar') {
        this.drawLanternHalo(ctx, sx, gY - 3.6 * scale * ppu, ppu * 2.8, 'amber', p.x);
      } else if (p.visual === 'door_iron_reliquary') {
        this.drawLanternHalo(ctx, sx, gY - 3.3 * scale * ppu, ppu * 2.1, 'crimson', p.x);
      }
    }
  }

  private renderCheckpointBooth(ctx: CanvasRenderingContext2D, stage: StageDef, gY: number): void {
    const booth = stage.checkpoint;
    const [sx] = this.toScreen(booth.x, 0);
    if (sx < -180 || sx > this.W + 180) return;

    const isUnlocked = this.devMode || this.unlockedBooths.has(booth.id);
    const sprite = isUnlocked ? this.art.phoneBoothLit : this.art.phoneBoothDormant;
    this.drawPaintedGroundSprite(ctx, sprite, sx, gY, 1.0, false, 1.0, 0);

    // Soft warm amber glow emanating from unlocked British telephone booth glass!
    if (isUnlocked) {
      const pulseBoost = this.boothFlashTimer > 0 ? 1 + Math.sin(this.boothFlashTimer * Math.PI) * 0.65 : 1.0;
      this.drawLanternHalo(ctx, sx, gY - 2.35 * this.ppu, this.ppu * 2.4 * pulseBoost, 'amber', booth.order * 13);
    }
  }

  private drawReverseDrainStreams(ctx: CanvasRenderingContext2D, worldX: number, gY: number): void {
    const ppu = this.ppu;
    const [sx] = this.toScreen(worldX, 0);
    if (sx < -220 || sx > this.W + 220) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx - 2.3 * ppu, gY - 6.8 * ppu, 4.6 * ppu, 6.8 * ppu);
    ctx.clip();
    const colGrad = ctx.createLinearGradient(sx, gY, sx, gY - 6.8 * ppu);
    colGrad.addColorStop(0, 'rgba(130, 198, 214, 0.22)');
    colGrad.addColorStop(1, 'rgba(130, 198, 214, 0.02)');
    ctx.fillStyle = colGrad;
    ctx.fillRect(sx - 1.3 * ppu, gY - 6.8 * ppu, 2.6 * ppu, 6.8 * ppu);
    ctx.strokeStyle = 'rgba(220, 245, 252, 0.42)';
    ctx.lineCap = 'round';
    for (let s = 0; s < 10; s++) {
      const lane = ((s * 0.47) % 2.2) - 1.1;
      const speed = 2.6 + (s % 4) * 0.65;
      const riseY = (this.worldElapsed * speed + s * 1.1) % 6.6;
      const len = (0.5 + (s % 3) * 0.22) * ppu;
      const rx = sx + lane * ppu + Math.sin(this.worldElapsed * 2.5 + s) * 2.2;
      const ry = gY - riseY * ppu;
      ctx.lineWidth = 1.2 + (s % 2) * 0.6;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry - len);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderForegroundAtmosphere(ctx: CanvasRenderingContext2D, gY: number, weather: StageDef['weather']): void {
    const W = this.W;
    const ppu = this.ppu;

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
    this.vfx.drawMapleLeaves(ctx, this.art.crimsonMapleLeaf, true, this.toScreen, W, weather);
  }

  private computeGlennRimLight(): RimLightInfo {
    const gx = this.controller.x;
    const stage = this.controller.currentStage;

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
    const crimson: [number, number, number] = [255, 130, 140];

    // Illuminated Telephone Booth casts soft warm amber rim light onto Glenn!
    if (this.devMode || this.unlockedBooths.has(stage.checkpoint.id)) {
      addLight(stage.checkpoint.x, 8.5, 0.9, amber);
    }

    if (stage.mode === 'exterior') {
      for (const l of stage.lamps) {
        if (l.layer !== 'street') continue;
        addLight(l.x, 9.5, 0.92, l.kind === 'emerald' ? emerald : l.kind === 'crimson' ? crimson : amber);
      }
      for (const prop of stage.props) {
        if (prop.kind === 'cathedral') {
          addLight(prop.x - 3.88, 9.0, 0.95, amber);
          addLight(prop.x + 3.88, 9.0, 0.95, amber);
          addLight(prop.x - 7.05, 11.5, 1.0, goldGlass);
          addLight(prop.x + 7.05, 11.5, 1.0, goldGlass);
        } else if (prop.kind === 'gazebo' || prop.kind === 'brazier_pillar') {
          addLight(prop.x, 9.0, 0.88, amber);
        }
      }
    } else if (stage.interiorLights) {
      for (const il of stage.interiorLights) {
        const col = il.tone === 'emerald' ? emerald : il.tone === 'crimson' ? crimson : goldGlass;
        addLight(il.x, il.radius, 0.95, col);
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

    ctx.strokeStyle = 'rgba(255, 244, 212, 0.44)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    const xSpan = w + 48;
    const ySpan = h + 44;
    for (let i = 0; i < 28; i++) {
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
