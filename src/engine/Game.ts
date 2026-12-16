import * as THREE from 'three';
import { DoorwayDef, LocationId } from '../types/game';
import { createTextureLibrary } from './ProceduralTextures';
import { PostProcessingPipeline } from './PostProcessing';
import { WaterRipplePool } from '../shaders/AtmosphereShaders';
import { WeatherSystem } from '../shaders/WeatherSystem';
import { CombatVFXManager } from '../shaders/CombatVFX';
import { FogbellWorld } from '../world/FogbellWorld';
import { InteriorManager } from '../world/Interiors';
import {
  findNearbyDoorway,
  getAcousticForLocation,
  getGroundHeightForLocation,
  INTERIOR_META,
} from '../world/WorldCollision';
import { GlennModel } from '../character/GlennModel';
import { GlennController } from '../character/GlennController';
import { AudioEngine } from '../audio/AudioEngine';
import { GameHUD } from '../ui/HUD';

interface FadeTransition {
  phase: 'idle' | 'fading_out' | 'fading_in';
  opacity: number;
  pendingDoorway: DoorwayDef | null;
}

export class FogbellGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly post: PostProcessingPipeline;

  private readonly world: FogbellWorld;
  private readonly interiors: InteriorManager;
  private readonly weather: WeatherSystem;
  private readonly ripples: WaterRipplePool;
  private readonly vfx: CombatVFXManager;
  private readonly glennModel: GlennModel;
  private readonly glenn: GlennController;
  private readonly audio: AudioEngine;
  private readonly hud: GameHUD;

  private activeLocation: LocationId = 'exterior';
  private readonly transition: FadeTransition = {
    phase: 'idle',
    opacity: 0,
    pendingDoorway: null,
  };

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastTimestamp = 0;
  private fogbellChimeTimer = 11;

  // Smooth elevated 2.5D camera
  private camPos = new THREE.Vector3(187, 5.2, 16.0);
  private camLook = new THREE.Vector3(187, 3.0, 0);
  private readonly rippleScreenUv = new THREE.Vector2(0.5, 0.45);
  private readonly projVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, hudContainer: HTMLElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping; // ACESFilmicToneMapping applied cleanly in HDR post-process pass!

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      190
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // 1024x1024 Procedural PBR Textures + PMREM Environment Reflection Cubemap
    const textures = createTextureLibrary(this.renderer);

    this.post = new PostProcessingPipeline(
      this.renderer,
      window.innerWidth * this.renderer.getPixelRatio(),
      window.innerHeight * this.renderer.getPixelRatio()
    );

    this.audio = new AudioEngine();
    this.world = new FogbellWorld(this.scene, textures);
    this.interiors = new InteriorManager(this.scene, this.world.mats, textures);

    this.ripples = new WaterRipplePool(56);
    this.scene.add(this.ripples.group);

    this.weather = new WeatherSystem(textures.mapleLeafMap);
    this.scene.add(this.weather.group);

    this.vfx = new CombatVFXManager();
    this.scene.add(this.vfx.group);

    this.glennModel = new GlennModel(textures);
    this.scene.add(this.glennModel.root);
    this.glenn = new GlennController(this.glennModel, this.vfx, this.ripples, this.audio);

    // Personal aristocratic rim light catching Glenn's monocle, coat weave & silver rapier
    const glennRimLight = new THREE.PointLight(0xffe6bd, 2.3, 6.0, 1.5);
    glennRimLight.position.set(0.3, 1.9, 1.8);
    this.glennModel.root.add(glennRimLight);

    this.hud = new GameHUD(hudContainer);
    this.bindEvents();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      requestAnimationFrame(tick);
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.step(dt);
    };
    requestAnimationFrame(tick);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h);
      this.post.setSize(w * dpr, h * dpr);
    });

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (e.code === 'Space') e.preventDefault();

      // F Key: Enter / Exit nearby building or underground lab hatch with smooth fade-to-black transition!
      if (e.code === 'KeyF') {
        this.tryUseNearbyDoorway();
        return;
      }

      if (this.transition.phase !== 'idle') return;
      this.glenn.onKeyDown(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.glenn.onKeyUp(e.code);
    });

    window.addEventListener('blur', () => {
      this.glenn.clearInputs();
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      this.glenn.onMouseMove(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (e.button === 2) e.preventDefault();
      if (this.transition.phase !== 'idle') return;
      this.glenn.onMouseDown(e.button);
    });
    window.addEventListener('mouseup', (e) => {
      this.glenn.onMouseUp(e.button);
    });
  }

  private tryUseNearbyDoorway(): void {
    if (this.transition.phase !== 'idle') return;
    const door = findNearbyDoorway(this.activeLocation, this.glenn.x, this.glenn.y);
    if (!door) return;

    this.glenn.clearInputs();
    this.transition.phase = 'fading_out';
    this.transition.pendingDoorway = door;
    this.audio.playDoorTransition(door.toLocation === 'alchemical_lab' || door.fromLocation === 'alchemical_lab');
  }

  private completeLocationSwitch(door: DoorwayDef): void {
    this.activeLocation = door.toLocation;
    this.world.setExteriorVisible(this.activeLocation === 'exterior');
    this.interiors.setActiveLocation(this.activeLocation);
    this.glenn.moveToLocation(door.toLocation, door.targetX, door.targetY);

    // Snap camera immediately behind curtain so reveal is crisp and seamless!
    const camCfg = this.getActiveCameraTarget();
    this.camPos.set(this.glenn.x, this.glenn.y + camCfg.height + 1.2, camCfg.distance);
    this.camLook.set(this.glenn.x, this.glenn.y + 2.25, 0);
  }

  private getActiveCameraTarget(): { height: number; distance: number } {
    if (this.activeLocation === 'exterior') {
      const z = this.glenn.currentZone;
      return { height: z.cameraHeightOffset, distance: z.cameraDistance };
    }
    const meta = INTERIOR_META[this.activeLocation];
    return { height: meta.cameraHeightOffset, distance: meta.cameraDistance };
  }

  private step(dt: number): void {
    this.realElapsed += dt;

    // 1. Update smooth fade-to-black building transition
    if (this.transition.phase === 'fading_out') {
      this.transition.opacity = Math.min(1, this.transition.opacity + dt * 2.8);
      if (this.transition.opacity >= 1 && this.transition.pendingDoorway) {
        this.completeLocationSwitch(this.transition.pendingDoorway);
        this.transition.pendingDoorway = null;
        this.transition.phase = 'fading_in';
      }
    } else if (this.transition.phase === 'fading_in') {
      this.transition.opacity = Math.max(0, this.transition.opacity - dt * 2.4);
      if (this.transition.opacity <= 0) {
        this.transition.phase = 'idle';
      }
    }

    const isFrozen = this.glenn.timeStop.active;
    const worldDt = isFrozen ? 0 : dt;
    this.worldElapsed += worldDt;

    // 2. Update Glenn Winston (full-body animation, liquid dodge, round-trip skiff, umbrella aim)
    if (this.transition.phase === 'idle') {
      this.glenn.update(dt, this.realElapsed, this.camera);
    }

    // 3. Environment-Locked Weather & Lighting (zero manual player weather overrides!)
    const exteriorZone = this.glenn.currentZone;
    const lockedLighting = exteriorZone.lighting;
    const lockedWeather = exteriorZone.weather;
    const acoustic = getAcousticForLocation(this.activeLocation);
    this.weather.setMode(lockedWeather);

    // 4. Smooth elevated 2.5D camera tracking
    const camCfg = this.getActiveCameraTarget();
    const lookAheadX = this.glenn.facing * 1.45 + this.glenn.vx * 0.14;
    const targetCamX = this.glenn.x + lookAheadX;
    const targetCamY = this.glenn.y + camCfg.height + 1.15;
    const targetCamZ = camCfg.distance;

    const camLerp = Math.min(1, dt * 5.2);
    this.camPos.x = THREE.MathUtils.lerp(this.camPos.x, targetCamX, camLerp);
    this.camPos.y = THREE.MathUtils.lerp(this.camPos.y, targetCamY, camLerp);
    this.camPos.z = THREE.MathUtils.lerp(this.camPos.z, targetCamZ, Math.min(1, dt * 3.0));

    const shake = this.glenn.cameraShakeImpulse;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 0.4 : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 0.4 : 0;

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camLook.x = THREE.MathUtils.lerp(this.camLook.x, this.glenn.x + lookAheadX * 0.55, Math.min(1, dt * 7));
    this.camLook.y = THREE.MathUtils.lerp(this.camLook.y, this.glenn.y + 2.2, Math.min(1, dt * 6));
    this.camLook.z = 0;
    this.camera.lookAt(this.camLook);

    // 5. Update World, Active Interior, Physical Umbrella-Blocked Weather, Ripples, VFX & 3-Tier Acoustics!
    const activeInteriorLamps = this.interiors.getActiveLamps(this.activeLocation);
    this.world.update(
      worldDt,
      this.worldElapsed,
      this.camera.position.x,
      lockedLighting,
      this.activeLocation,
      activeInteriorLamps
    );
    this.interiors.update(this.activeLocation, worldDt, this.worldElapsed, this.ripples, () =>
      this.audio.playUndergroundDrip()
    );

    const rainShield = this.glenn.getRainShield();
    this.weather.update(
      worldDt,
      this.worldElapsed,
      this.camera.position.x,
      this.camera.position.y,
      acoustic,
      (x) => getGroundHeightForLocation(this.activeLocation, x),
      this.ripples,
      rainShield
    );
    this.ripples.update(worldDt);
    this.vfx.update(dt, this.realElapsed);
    this.audio.updateAmbience(lockedWeather, acoustic, isFrozen);

    // Occasional haunting distant Bronze Fogbell toll near the Bell Tower outdoors or inside belfry
    if (
      worldDt > 0 &&
      (this.activeLocation === 'bell_tower_interior' ||
        (this.activeLocation === 'exterior' && this.glenn.x > 260 && this.glenn.x < 345))
    ) {
      this.fogbellChimeTimer -= worldDt;
      if (this.fogbellChimeTimer <= 0) {
        this.fogbellChimeTimer = 14 + Math.random() * 8;
        this.audio.playDistantFogbell();
      }
    }

    // 6. Project Time-Stop cane-tap origin to screen UV
    if (this.glenn.timeStop.strength > 0.002) {
      this.projVec.copy(this.glenn.timeStop.originWorld).project(this.camera);
      this.rippleScreenUv.set(this.projVec.x * 0.5 + 0.5, this.projVec.y * 0.5 + 0.5);
    }

    // 7. Render Full 3D PBR + Bokeh DOF + UnrealBloom + Selective Full-Color Time Stop!
    const focusDist = this.camera.position.distanceTo(new THREE.Vector3(this.glenn.x, this.glenn.y + 1.2, 0));
    this.post.render(
      this.scene,
      this.camera,
      this.world.group,
      [this.glennModel.root, this.vfx.group],
      focusDist,
      this.realElapsed,
      this.glenn.timeStop.strength,
      this.glenn.timeStop.rippleRadius,
      this.rippleScreenUv
    );

    // 8. Project nearby doorway world position to screen space for minimal `[F]` floating prompt
    const nearbyDoorway = findNearbyDoorway(this.activeLocation, this.glenn.x, this.glenn.y);
    let doorwayScreenPos: { x: number; y: number } | null = null;
    if (nearbyDoorway) {
      this.projVec.set(nearbyDoorway.x, nearbyDoorway.y + 3.15, -1.2).project(this.camera);
      doorwayScreenPos = {
        x: (this.projVec.x * 0.5 + 0.5) * window.innerWidth,
        y: (-this.projVec.y * 0.5 + 0.5) * window.innerHeight,
      };
    }

    const zoneMeta =
      this.activeLocation === 'exterior'
        ? {
            zh: exteriorZone.nameZh,
            en: exteriorZone.nameEn,
            szh: exteriorZone.subtitleZh,
            sen: exteriorZone.subtitleEn,
          }
        : {
            zh: INTERIOR_META[this.activeLocation].nameZh,
            en: INTERIOR_META[this.activeLocation].nameEn,
            szh: INTERIOR_META[this.activeLocation].subtitleZh,
            sen: INTERIOR_META[this.activeLocation].subtitleEn,
          };

    this.hud.update({
      hpSeals: this.glenn.hpSeals,
      maxHpSeals: this.glenn.maxHpSeals,
      guardState: this.glenn.guardState,
      actionState: this.glenn.actionState,
      timeStopRemaining: this.glenn.timeStop.remaining,
      zoneTitleZh: zoneMeta.zh,
      zoneTitleEn: zoneMeta.en,
      zoneSubtitleZh: zoneMeta.szh,
      zoneSubtitleEn: zoneMeta.sen,
      locationId: this.activeLocation,
      nearbyDoorway,
      doorwayScreenPos,
      fadeOpacity: this.transition.opacity,
    });
  }
}
