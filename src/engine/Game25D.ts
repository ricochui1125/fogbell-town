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
  STAGE_ORDER,
  STAGES,
  findNearbyStagePortal,
  getStage,
} from '../world/WorldStages';
import { validateWorldMaps } from '../world/MapValidator';
import { ArtBank, createArtBank } from '../world/ArtAssets';
import { SettingsStore } from '../config/SettingsStore';
import { TRANSLATIONS } from '../i18n/translations';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRig, RimLightInfo } from './GlennRig';
import { GlennController } from './GlennController';
import { DrownedWalkerRig } from './DrownedWalkerRig';
import { DrownedWalkerAI } from './DrownedWalkerAI';
import { GameHUD } from '../ui/HUD';

interface LightingTint {
  mistColor: [number, number, number];
  atmosphereGlaze: [number, number, number, number];
}

const TINTS: Record<LightingMode, LightingTint> = {
  overcast: {
    mistColor: [110, 132, 152],
    atmosphereGlaze: [16, 26, 40, 0.03],
  },
  twilight: {
    mistColor: [86, 84, 112],
    atmosphereGlaze: [24, 18, 42, 0.07],
  },
  fullmoon: {
    mistColor: [74, 102, 134],
    atmosphereGlaze: [10, 18, 36, 0.05],
  },
};

interface PendingTransition {
  toStage: StageId;
  targetX: number;
  respawnRestoreSeals?: boolean;
}

const DISCOVERED_STAGES_STORAGE_KEY = 'fogbell_town_discovered_stages_v1';
const VIEWPORT_WORLD_HEIGHT = 14.4; // Matches exact 16:9 panels (25.6m × 14.4m -> 0.00% aspect distortion!)

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Crisp 16:9 Lossless Multi-Panel 2.5D Engine for Fogbell Town (`雾钟镇：深渊挽歌`):
 * - Runs `validateWorldMaps(STAGES)` on startup to assert ZERO duplicate panel URLs and ZERO horizontal flips.
 * - Renders every unique lossless 16:9 PNG panel strictly at its real natural aspect ratio:
 *     `scale = viewportHeight / img.naturalHeight; drawWidth = img.naturalWidth * scale;`
 *   placed strictly edge-to-edge (`nextX = prevX + prevDrawWidth`, `+1px` hairline seam fill only — ZERO stretching!).
 * - Zero prop/door/checkpoint sprite overlays: ALL world architecture & doors live strictly inside the background PNGs,
 *   while `[F]` transitions are invisible triggers centered on the real baked doorways/ships/archways.
 * - Strict hard-blocked `[minWalkableX, maxWalkableX]` collision walls at both ends of every map (NO walking off edges).
 * - Character `[X]` World Map Travel skill: opens the 14-stage map menu anywhere outside combat; regions remain locked
 *   until first visited (or unlocked in Developer Mode `F1` / `~`).
 * - Clean unloading of the previous map's decoded images (`art.unloadStage`) on transition for fluent 60 FPS performance.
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
  private readonly drownedWalkerRig: DrownedWalkerRig;
  private readonly drownedWalker: DrownedWalkerAI;
  private readonly hud: GameHUD;

  private W = 1280;
  private H = 720;
  private dpr = 1;
  private ppu = 50;
  private groundScreenY = 616;

  private camX = 12.8;
  private camY = 0;

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastFrameMs = 0;
  private rafId = 0;

  private settingsOpen = false;
  private mapMenuOpen = false;
  private devMode = false;
  private lastDevToggleMs = 0;

  // Discovered stages for the [X] World Map Travel skill (persisted in localStorage; Map 1 always unlocked)
  private readonly discoveredStages = new Set<StageId>(['map1_entry_plaza']);
  private toastText: string | null = null;
  private toastTimer = 0;

  private curMist: [number, number, number] = [110, 132, 152];
  private curGlaze: [number, number, number, number] = [16, 26, 40, 0.03];

  private fadeOpacity = 0;
  private transitionPhase: 'idle' | 'out' | 'in' = 'idle';
  private pendingTransition: PendingTransition | null = null;
  private transitionCooldown = 0;

  // Underground echoing water-drip AUDIO timer (ZERO coded vertical waterfall lines!)
  private undergroundDripTimer = 1.8;
  private fogbellTimer = 13;

  constructor(canvas: HTMLCanvasElement, hudContainer: HTMLElement) {
    // Startup anti-duplication, zero-flip & boundary validation assertion across all 14 stages!
    validateWorldMaps(STAGES);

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

    this.loadDiscoveredStages();

    this.glennRig = new GlennRig();
    this.controller = new GlennController(this.vfx, this.audio);
    this.controller.setKeybinds(this.settingsStore.data.keybinds);

    this.drownedWalkerRig = new DrownedWalkerRig();
    this.drownedWalker = new DrownedWalkerAI(this.vfx, this.audio, {
      onDefeated: () => {
        const t = TRANSLATIONS[this.settingsStore.data.language];
        this.showToast(t.toastEnemyDefeated, 3.4);
      },
    });

    this.hud = new GameHUD(hudContainer, {
      onToggleSettings: (forceOpen) => {
        this.toggleSettings(forceOpen);
      },
      onToggleMapMenu: (forceOpen) => {
        this.toggleMapMenu(forceOpen);
      },
      onFastTravelToStage: (stageId: StageId) => {
        this.beginFastTravelToStage(stageId);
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
        if (this.isPaused() || this.isInputLocked()) return;
        this.controller.triggerSkill(action);
      },
    });

    this.handleResize();
    this.snapCameraImmediate();
    const startStage = this.controller.currentStage;
    this.art.preloadStageWindow(startStage.id, startStage.panels, Math.floor(this.camX / startStage.panelWorldW));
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
    return this.settingsOpen || this.mapMenuOpen;
  }

  /** Strict input lock during fade transitions so holding F or A/D can never double-trigger or bounce back */
  private isInputLocked(): boolean {
    return this.transitionPhase !== 'idle' || this.transitionCooldown > 0;
  }

  private loadDiscoveredStages(): void {
    this.discoveredStages.add('map1_entry_plaza');
    try {
      const raw = window.localStorage.getItem(DISCOVERED_STAGES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && STAGE_ORDER.includes(id as StageId)) {
            this.discoveredStages.add(id as StageId);
          }
        }
      }
    } catch {
      // Ignore storage failures
    }
  }

  private saveDiscoveredStages(): void {
    try {
      window.localStorage.setItem(
        DISCOVERED_STAGES_STORAGE_KEY,
        JSON.stringify(Array.from(this.discoveredStages))
      );
    } catch {
      // Ignore storage failures
    }
  }

  private markStageDiscovered(stageId: StageId, announce = true): void {
    if (this.discoveredStages.has(stageId)) return;
    this.discoveredStages.add(stageId);
    this.saveDiscoveredStages();
    if (announce) {
      const t = TRANSLATIONS[this.settingsStore.data.language];
      this.showToast(`${t.toastStageDiscovered} · ${t.stages[stageId].title}`, 2.6);
    }
  }

  private showToast(msg: string, duration = 2.6): void {
    this.toastText = msg;
    this.toastTimer = duration;
  }

  private toggleDevMode(): void {
    const now = performance.now();
    if (now - this.lastDevToggleMs < 180) return;
    this.lastDevToggleMs = now;
    this.devMode = !this.devMode;
    this.controller.setDevMode(this.devMode);
    const t = TRANSLATIONS[this.settingsStore.data.language];
    this.showToast(this.devMode ? t.toastDevOn : t.toastDevOff, 2.5);
  }

  private toggleSettings(forceOpen?: boolean): void {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !this.settingsOpen;
    this.settingsOpen = next;
    if (next) {
      this.mapMenuOpen = false;
      this.controller.clearInputs();
    }
  }

  /**
   * Character [X] World Map Travel Skill:
   * - Cannot be opened during fighting (`controller.isInCombat`).
   * - Allows teleporting to any previously visited stage (or all 14 in Dev Mode).
   */
  private toggleMapMenu(forceOpen?: boolean): void {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !this.mapMenuOpen;
    if (next) {
      if (this.settingsOpen || this.isInputLocked()) return;
      if (this.controller.isInCombat) {
        const t = TRANSLATIONS[this.settingsStore.data.language];
        this.showToast(t.toastCombatMapLocked, 2.0);
        return;
      }
      this.mapMenuOpen = true;
      this.controller.clearInputs();
    } else {
      this.mapMenuOpen = false;
    }
  }

  private beginFastTravelToStage(destStageId: StageId): void {
    if (this.transitionPhase !== 'idle' || this.controller.isInCombat) return;
    if (!this.devMode && !this.discoveredStages.has(destStageId)) return;

    this.mapMenuOpen = false;
    const destStage = getStage(destStageId);
    if (destStageId === this.controller.stageId) {
      this.controller.x = destStage.spawnX;
      return;
    }

    this.art.preloadStageWindow(
      destStage.id,
      destStage.panels,
      Math.floor(destStage.spawnX / destStage.panelWorldW)
    );
    this.pendingTransition = { toStage: destStageId, targetX: destStage.spawnX };
    this.transitionPhase = 'out';
    this.controller.clearInputs();
    this.audio.playDoorTransition(false);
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

    // Exact 1:1 vertical-to-world scaling: viewportHeight = 14.4m -> 16:9 panel width = 25.6m (ZERO stretching!)
    this.ppu = this.H / VIEWPORT_WORLD_HEIGHT;
    this.groundScreenY = Math.round(this.H * 0.855);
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
        if (this.mapMenuOpen) {
          this.mapMenuOpen = false;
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

      // Character [X] World Map Travel skill toggle (cannot be used during combat!)
      if (e.code === this.settingsStore.data.keybinds.mapTravel && !e.repeat) {
        e.preventDefault();
        this.toggleMapMenu();
        return;
      }

      if (this.mapMenuOpen) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === this.settingsStore.data.keybinds.interact && !e.repeat) {
        if (!this.isInputLocked()) {
          this.tryInteractNearby();
        }
        return;
      }
      if (this.isInputLocked()) return;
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
      if (this.isPaused() || this.isInputLocked()) return;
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

  /**
   * Explicit `[F]` Interaction ONLY — strictly invisible triggers aligned with doors/ships/archways painted in the PNGs!
   */
  private tryInteractNearby(): void {
    if (this.isInputLocked()) return;
    const portal = findNearbyStagePortal(this.controller.stageId, this.controller.x);
    if (!portal) return;

    const destStage = getStage(portal.toStage);
    this.art.preloadStageWindow(destStage.id, destStage.panels, Math.floor(portal.targetX / destStage.panelWorldW));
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
    if (this.transitionCooldown > 0) {
      this.transitionCooldown = Math.max(0, this.transitionCooldown - realDt);
    }

    // Safety: immediately close map menu if combat ever starts while open
    if (this.mapMenuOpen && this.controller.isInCombat) {
      this.mapMenuOpen = false;
    }

    const simDt = this.isPaused() ? 0 : realDt;
    this.realElapsed += simDt;

    if (simDt > 0) {
      // 1. Fade-to-black explicit [F] / [X] stage transition + previous map memory unload!
      if (this.transitionPhase === 'out') {
        this.fadeOpacity = Math.min(1, this.fadeOpacity + simDt * 2.4);
        if (this.fadeOpacity >= 1 && this.pendingTransition) {
          const prevStageId = this.controller.stageId;
          const dest = this.pendingTransition;
          this.pendingTransition = null;

          // Unload old map's decoded lossless PNGs cleanly to keep memory fast & 60 FPS fluent!
          if (prevStageId !== dest.toStage) {
            this.art.unloadStage(prevStageId);
          }

          if (dest.respawnRestoreSeals) {
            this.controller.restoreFullSeals();
          }
          if (dest.toStage === 'map1_entry_plaza' || prevStageId === 'map1_entry_plaza') {
            this.drownedWalker.reset();
            this.drownedWalkerRig.clearAfterimages();
          }

          this.controller.moveToStage(dest.toStage, dest.targetX);
          this.controller.setCombatEncounterActive(false);
          this.markStageDiscovered(dest.toStage, true);
          this.snapCameraImmediate();
          const newStage = this.controller.currentStage;
          this.art.preloadStageWindow(
            newStage.id,
            newStage.panels,
            Math.floor(this.camX / newStage.panelWorldW)
          );
          this.vfx.recenterWorldWeather(this.camX);
          this.transitionPhase = 'in';
        }
      } else if (this.transitionPhase === 'in') {
        this.fadeOpacity = Math.max(0, this.fadeOpacity - simDt * 2.3);
        if (this.fadeOpacity <= 0) {
          this.transitionPhase = 'idle';
          this.transitionCooldown = 0.22; // Brief post-fade guard against accidental double-F bounce!
          this.controller.clearInputs();
        }
      }

      // 2. Player physics & combat (strictly locked during fade transition!)
      if (this.transitionPhase === 'idle') {
        this.controller.update(simDt, this.realElapsed, this.screenToWorld);
      }

      const stage = this.controller.currentStage;
      const worldDt = this.controller.timeStop.active ? 0 : simDt;
      this.worldElapsed += worldDt;

      // 2b. Map 1 Enemy / Boss #1: The Drowned Walker (20 randomized moves + White-Flash Onimusha `一闪` stun!)
      if (stage.id === 'map1_entry_plaza' && this.transitionPhase === 'idle') {
        this.drownedWalker.update(simDt, worldDt, this.controller);
        this.drownedWalkerRig.updateAfterimages(worldDt);
        this.controller.setCombatEncounterActive(this.drownedWalker.isCombatActive);

        // Respawn cleanly at Map 1 entry archway if all 3 Silver Pocket-Watch HP seals shatter
        if (!this.devMode && this.controller.hpSeals <= 0) {
          const tRespawn = TRANSLATIONS[this.settingsStore.data.language];
          this.showToast(tRespawn.toastGlennFallen, 2.8);
          this.pendingTransition = {
            toStage: 'map1_entry_plaza',
            targetX: getStage('map1_entry_plaza').spawnX,
            respawnRestoreSeals: true,
          };
          this.transitionPhase = 'out';
          this.controller.clearInputs();
        }
      } else if (stage.id !== 'map1_entry_plaza') {
        this.controller.setCombatEncounterActive(false);
      }

      // 3. Smooth camera clamped strictly inside the exact stitched map width [0 .. totalStageW]
      const halfViewM = (this.W * 0.5) / this.ppu;
      const totalStageW = stage.panels.length * stage.panelWorldW;
      const leadX = clamp(this.controller.vx * 0.14, -1.3, 1.3);
      const minCam = halfViewM;
      const maxCam = totalStageW - halfViewM;
      const targetCamX =
        minCam <= maxCam
          ? clamp(this.controller.x + leadX, minCam, maxCam)
          : totalStageW * 0.5;
      const targetCamY = 0; // Keep exact 16:9 horizon locked flush to viewport top/bottom (zero vertical gap!)
      this.camX = lerp(this.camX, targetCamX, Math.min(1, simDt * 6.2));
      this.camY = lerp(this.camY, targetCamY, Math.min(1, simDt * 6.0));

      // Stream neighboring panels ahead of the camera
      this.art.preloadStageWindow(stage.id, stage.panels, Math.floor(this.camX / stage.panelWorldW));

      // 4. Smooth stage mist & glaze tint
      const tgt = TINTS[stage.lighting];
      const pr = Math.min(1, simDt * 1.8);
      for (let i = 0; i < 3; i++) this.curMist[i] = lerp(this.curMist[i], tgt.mistColor[i], pr);
      for (let i = 0; i < 4; i++) this.curGlaze[i] = lerp(this.curGlaze[i], tgt.atmosphereGlaze[i], pr);

      // 5. World-anchored rain, umbrella canopy deflection & painted slash VFX
      this.vfx.update(
        simDt,
        worldDt,
        this.worldElapsed,
        this.camX,
        stage.acoustic,
        stage.weather,
        this.glennRig.getRainShield()
      );

      // 6. Echoing subterranean water-drip AUDIO in Basement (B1–B3) & Reservoir (B4) — ZERO coded waterfalls!
      if ((stage.music === 'sewer_drips' || stage.music === 'abyssal_cavern') && worldDt > 0) {
        this.undergroundDripTimer -= worldDt;
        if (this.undergroundDripTimer <= 0) {
          this.undergroundDripTimer = 1.6 + Math.random() * 2.4;
          const dripX = clamp(
            this.controller.x + (Math.random() - 0.5) * 14,
            stage.minWalkableX + 1,
            stage.maxWalkableX - 1
          );
          this.vfx.spawnRipple(dripX, 0.52, 0.6, 0.28);
          this.audio.playUndergroundDrip();
        }
      }

      // 7. Faint distant bronze fogbell pulse inside Rusted Bell Tower (Map 8)
      if (stage.id === 'map8_bell_tower' && worldDt > 0) {
        this.fogbellTimer -= worldDt;
        if (this.fogbellTimer <= 0) {
          this.fogbellTimer = 11 + Math.random() * 7;
          this.audio.playDistantFogbell();
        }
      }

      // 8. Zone-Specific Background Music & Environmental Audio Crossfade
      this.audio.updateAmbience(
        stage.weather,
        stage.acoustic,
        stage.music,
        this.controller.timeStop.active,
        worldDt
      );
    }

    // 9. Build nearby [F] prompt centered dead-on baked Exit Portal inside the background artwork
    const t = TRANSLATIONS[this.settingsStore.data.language];
    let nearbyPrompt: WorldPromptSnapshot | null = null;
    if (!this.isInputLocked() && !this.isPaused()) {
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

    const discoveredList = this.devMode
      ? [...STAGE_ORDER]
      : Array.from(this.discoveredStages);

    const isMap1 = this.controller.stageId === 'map1_entry_plaza';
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
      mapMenuOpen: this.mapMenuOpen,
      inCombat: this.controller.isInCombat,
      discoveredStages: discoveredList,
      toastText: this.toastText,
      bossHud: isMap1 ? this.drownedWalker.getHudSnapshot() : null,
      issenCallout: isMap1 && this.drownedWalker.issenCalloutTimer > 0 ? t.issenCallout : null,
    };
    this.hud.update(snap);
  }

  private snapCameraImmediate(): void {
    const stage = this.controller.currentStage;
    const halfViewM = (this.W * 0.5) / this.ppu;
    const totalStageW = stage.panels.length * stage.panelWorldW;
    const minCam = halfViewM;
    const maxCam = totalStageW - halfViewM;
    this.camX =
      minCam <= maxCam
        ? clamp(this.controller.x, minCam, maxCam)
        : totalStageW * 0.5;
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

    this.renderTrueAspectStage(targetCtx, this.controller.currentStage, !useTimeStopComposite);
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

    // Brief pure-white Onimusha `一闪` counter screen flash!
    if (this.controller.stageId === 'map1_entry_plaza' && this.drownedWalker.issenScreenFlash > 0.01) {
      const f = this.drownedWalker.issenScreenFlash;
      this.ctx.fillStyle = `rgba(255, 255, 255, ${(f * 0.34).toFixed(3)})`;
      this.ctx.fillRect(0, 0, this.W, this.H);
    }
    this.ctx.restore();
  }

  // ============================================================================
  // TRUE 16:9 NATURAL ASPECT-RATIO MULTI-PANEL STAGE RENDERER
  // (ZERO vertical stretching, ZERO horizontal flip, ZERO crossfade blur, ZERO stickers!)
  // ============================================================================
  private renderTrueAspectStage(
    ctx: CanvasRenderingContext2D,
    stage: StageDef,
    drawGlennInline: boolean
  ): void {
    const W = this.W;
    const H = this.H;
    const ppu = this.ppu;
    const gY = this.toScreen(this.camX, 0)[1];

    ctx.fillStyle = '#090e16';
    ctx.fillRect(0, 0, W, H);

    const panels = stage.panels;
    const halfViewM = (W * 0.5) / ppu + 2.0;
    const firstPanel = clamp(Math.floor((this.camX - halfViewM) / stage.panelWorldW), 0, panels.length - 1);
    const lastPanel = clamp(Math.ceil((this.camX + halfViewM) / stage.panelWorldW), 0, panels.length - 1);

    for (let i = firstPanel; i <= lastPanel; i++) {
      const worldX0 = i * stage.panelWorldW;
      const [sx0] = this.toScreen(worldX0, 0);
      const img = this.art.getStagePanel(stage.id, panels[i]);
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        // Strict real aspect-ratio scaling: ZERO stretching (`拉长`), edge-to-edge `+1px` hairline seam fill only!
        const scale = H / img.naturalHeight;
        const drawWidth = img.naturalWidth * scale;
        ctx.drawImage(img, Math.round(sx0), 0, Math.ceil(drawWidth) + 1, H);

        // Live outside rain clipped strictly inside painted window panes on windowed interiors (Maps 4, 7, 8)
        if (stage.windowRainStyle && stage.windowRainStyle !== 'none') {
          this.drawPanelWindowRain(ctx, stage, i, sx0, 0, drawWidth, H);
        }
      }
    }

    // Subtle atmospheric lighting glaze
    if (this.curGlaze[3] > 0.005) {
      ctx.fillStyle = `rgba(${Math.round(this.curGlaze[0])},${Math.round(this.curGlaze[1])},${Math.round(this.curGlaze[2])},${this.curGlaze[3].toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle live ambient lantern shimmer on baked light sources (zero sticker props!)
    for (const light of stage.ambientLights) {
      const [lx, ly] = this.toScreen(light.x, light.y);
      if (lx < -260 || lx > W + 260) continue;
      this.drawLanternHalo(ctx, lx, ly, light.radius * ppu * 0.24, light.tone, light.x * 3.7, 0.5);
    }

    // Wet ground ripples & outdoor / shattered-roof mid-layer rain + drifting crimson maple leaves
    this.vfx.drawRipples(ctx, this.toScreen, ppu);
    if (stage.acoustic === 'outdoor') {
      this.vfx.drawRainLayer(ctx, 'mid', this.toScreen, W, stage.weather, this.glennRig.getRainShield());
      if (stage.mode === 'exterior') {
        this.vfx.drawMapleLeaves(ctx, this.art.crimsonMapleLeaf, false, this.toScreen, W, stage.weather);
      }
    }

    // Map 1 First Enemy / Boss #1: The Drowned Walker (image-based cutout rig; freezes in grayscale during E Time Stop!)
    if (stage.id === 'map1_entry_plaza' && this.drownedWalker.state !== 'dead') {
      this.drownedWalkerRig.draw(
        ctx,
        this.drownedWalker.toRenderParams(
          this.realElapsed,
          this.computeRimLightAt(this.drownedWalker.x, this.drownedWalker.facing)
        ),
        this.toScreen,
        ppu
      );
    }

    // Headless Gentleman Glenn Winston & strictly forward painterly PNG slash VFX
    if (drawGlennInline) {
      this.glennRig.draw(
        ctx,
        this.controller.toRenderParams(this.realElapsed, this.computeGlennRimLight()),
        this.toScreen,
        ppu
      );
      this.vfx.drawCombatVFX(ctx, this.art.slashVfx, this.toScreen, ppu, this.realElapsed);
    }

    // Foreground atmospheric mist, FG rain & drifting painted crimson maple leaves (outdoor / shattered-roof only!)
    if (stage.acoustic === 'outdoor') {
      this.renderForegroundAtmosphere(ctx, gY, stage);
    }
  }

  private drawPanelWindowRain(
    ctx: CanvasRenderingContext2D,
    stage: StageDef,
    panelIdx: number,
    sx0: number,
    topY: number,
    pw: number,
    ph: number
  ): void {
    const style = stage.windowRainStyle;
    if (!style || style === 'none') return;

    const panelStartX = panelIdx * stage.panelWorldW;
    const isNearPortal = (nx: number): boolean => {
      const wx = panelStartX + nx * stage.panelWorldW;
      for (const p of stage.portals) {
        if (Math.abs(p.x - wx) < 4.5) return true;
      }
      return false;
    };

    if (style === 'cathedral_amber') {
      // Exact world-X centers of the 12 intact amber stained-glass windows across the 5-panel Cathedral Nave
      const naveWindowWorldXs = [12.55, 19.14, 27.26, 41.2, 49.31, 55.9, 71.37, 77.96, 86.08, 100.02, 108.13, 114.72];
      const panelEndX = panelStartX + stage.panelWorldW;
      for (const wx of naveWindowWorldXs) {
        if (wx < panelStartX - 1.5 || wx > panelEndX + 1.5) continue;
        const [wsx] = this.toScreen(wx, 0);
        this.drawClippedOutsideWindowRain(ctx, wsx, topY + ph * 0.655, pw * 0.132, ph * 0.41, true);
      }
    } else if (style === 'tenement_mullion') {
      for (const nx of [0.31, 0.42, 0.53]) {
        if (isNearPortal(nx)) continue;
        this.drawClippedOutsideWindowRain(ctx, sx0 + pw * nx, topY + ph * 0.6, pw * 0.068, ph * 0.34, true);
      }
    } else if (style === 'belfry_storm') {
      for (const nx of [0.14, 0.86]) {
        if (isNearPortal(nx)) continue;
        this.drawClippedOutsideWindowRain(ctx, sx0 + pw * nx, topY + ph * 0.76, pw * 0.09, ph * 0.52, true);
      }
    }
  }

  private renderForegroundAtmosphere(ctx: CanvasRenderingContext2D, gY: number, stage: StageDef): void {
    const W = this.W;
    const ppu = this.ppu;

    if (stage.mode === 'exterior') {
      ctx.save();
      const mistAlpha = stage.weather === 'heavy_fog' ? 0.24 : 0.11;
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
    }

    this.vfx.drawRainLayer(ctx, 'fg', this.toScreen, W, stage.weather, this.glennRig.getRainShield());
    if (stage.mode === 'exterior') {
      this.vfx.drawMapleLeaves(ctx, this.art.crimsonMapleLeaf, true, this.toScreen, W, stage.weather);
    }
  }

  private computeGlennRimLight(): RimLightInfo {
    return this.computeRimLightAt(this.controller.x, this.controller.facing);
  }

  private computeRimLightAt(gx: number, facing: 1 | -1): RimLightInfo {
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

    const amber: [number, number, number] = [255, 204, 114];
    const emerald: [number, number, number] = [108, 244, 204];
    const crimson: [number, number, number] = [255, 130, 140];

    for (const light of stage.ambientLights) {
      const col = light.tone === 'emerald' ? emerald : light.tone === 'crimson' ? crimson : amber;
      addLight(light.x, light.radius, 0.92, col);
    }

    const dirX = accumW > 0.04 ? clamp(accumDir / accumW, -1, 1) : -facing * 0.65;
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

    ctx.strokeStyle = 'rgba(255, 244, 212, 0.42)';
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    const xSpan = w + 48;
    const ySpan = h + 44;
    for (let i = 0; i < 22; i++) {
      const seedX = ((i * 73.13 + cx * 0.17) % xSpan + xSpan) % xSpan;
      const seedY = ((i * 139.7 + cx * 0.31) % ySpan + ySpan) % ySpan;
      const spd = 310 + (i % 5) * 48;
      const rx = cx - hw - 16 + (((seedX - this.worldElapsed * spd * 0.24) % xSpan) + xSpan) % xSpan;
      const ry = baseY - h - 16 + ((seedY + this.worldElapsed * spd) % ySpan);
      ctx.beginPath();
      ctx.moveTo(rx, ry - 24);
      ctx.lineTo(rx - 6.0, ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLanternHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    tone: 'amber' | 'emerald' | 'crimson',
    seed: number,
    intensity = 1.0
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 1) return;
    const flick = (0.92 + 0.08 * Math.sin(this.worldElapsed * 4.8 + seed * 1.9)) * intensity;
    const r = radius * (0.94 + 0.06 * Math.sin(this.worldElapsed * 4.8 + seed * 1.9));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (tone === 'emerald') {
      g.addColorStop(0, `rgba(170, 255, 232, ${(0.38 * flick).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(64, 212, 174, ${(0.14 * flick).toFixed(3)})`);
      g.addColorStop(1, 'rgba(35, 175, 140, 0)');
    } else if (tone === 'crimson') {
      g.addColorStop(0, `rgba(255, 150, 150, ${(0.34 * flick).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(215, 48, 66, ${(0.13 * flick).toFixed(3)})`);
      g.addColorStop(1, 'rgba(160, 28, 42, 0)');
    } else {
      g.addColorStop(0, `rgba(255, 230, 162, ${(0.4 * flick).toFixed(3)})`);
      g.addColorStop(0.42, `rgba(242, 168, 72, ${(0.18 * flick).toFixed(3)})`);
      g.addColorStop(1, 'rgba(218, 120, 34, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
