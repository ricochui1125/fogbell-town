import * as THREE from 'three';
import { LightingMode, WeatherMode } from '../types/game';
import { createTextureLibrary } from './ProceduralTextures';
import { PostProcessingPipeline } from './PostProcessing';
import { WaterRipplePool } from '../shaders/AtmosphereShaders';
import { WeatherSystem } from '../shaders/WeatherSystem';
import { CombatVFXManager } from '../shaders/CombatVFX';
import { FogbellWorld } from '../world/FogbellWorld';
import { getGroundHeight } from '../world/WorldCollision';
import { GlennModel } from '../character/GlennModel';
import { GlennController } from '../character/GlennController';
import { AudioEngine } from '../audio/AudioEngine';
import { GameHUD } from '../ui/HUD';

const WEATHER_ORDER: WeatherMode[] = ['storm_leaves', 'drizzle', 'heavy_fog', 'mist'];

export class FogbellGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly post: PostProcessingPipeline;

  private readonly world: FogbellWorld;
  private readonly weather: WeatherSystem;
  private readonly ripples: WaterRipplePool;
  private readonly vfx: CombatVFXManager;
  private readonly glennModel: GlennModel;
  private readonly glenn: GlennController;
  private readonly audio: AudioEngine;
  private readonly hud: GameHUD;

  // Atmosphere & simulation state
  private lightingMode: LightingMode = 'overcast';
  private autoLighting = true;
  private weatherMode: WeatherMode = 'storm_leaves';

  private realElapsed = 0;
  private worldElapsed = 0;
  private lastTimestamp = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fps = 60;
  private fogbellChimeTimer = 11;

  // Smooth 2.5D camera tracking
  private camPos = new THREE.Vector3(187, 5.2, 16.4);
  private camLook = new THREE.Vector3(187, 3.0, 0);
  private readonly rippleScreenUv = new THREE.Vector2(0.5, 0.45);
  private readonly projVec = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, hudContainer: HTMLElement) {
    this.canvas = canvas;

    // WebGL2 Renderer with shadow maps (tone mapping handled cleanly in final HDR post-process pass)
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.scene = new THREE.Scene();

    // 2.5D elevated side-scrolling perspective camera (slight elevation matching screenshots!)
    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      190
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Procedural PBR textures
    const textures = createTextureLibrary();

    // Post-Processing (Bokeh DOF + Bloom + TimeStop Selective Monochrome)
    this.post = new PostProcessingPipeline(
      this.renderer,
      window.innerWidth * this.renderer.getPixelRatio(),
      window.innerHeight * this.renderer.getPixelRatio()
    );

    // Systems
    this.audio = new AudioEngine();
    this.world = new FogbellWorld(this.scene, textures);

    this.ripples = new WaterRipplePool(56);
    this.scene.add(this.ripples.group);

    this.weather = new WeatherSystem(textures.mapleLeafMap);
    this.weather.setMode(this.weatherMode);
    this.scene.add(this.weather.group);

    this.vfx = new CombatVFXManager();
    this.scene.add(this.vfx.group);

    // Protagonist: Glenn Winston
    this.glennModel = new GlennModel(textures);
    this.scene.add(this.glennModel.root);
    this.glenn = new GlennController(this.glennModel, this.vfx, this.ripples, this.audio);

    // Subtle personal rim point light illuminating Glenn's silhouette & gold monocle cleanly in heavy mist
    const glennRimLight = new THREE.PointLight(0xffe6bd, 2.2, 5.5, 1.5);
    glennRimLight.position.set(0.3, 1.9, 1.8);
    this.glennModel.root.add(glennRimLight);

    // HUD
    this.hud = new GameHUD(hudContainer, {
      onSelectLighting: (mode) => {
        this.autoLighting = false;
        this.lightingMode = mode;
      },
      onToggleAutoLighting: () => {
        this.autoLighting = !this.autoLighting;
      },
      onSelectWeather: (mode) => {
        this.weatherMode = mode;
        this.weather.setMode(mode);
      },
      onToggleDof: () => {
        this.post.dofEnabled = !this.post.dofEnabled;
      },
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.setMuted(!this.audio.muted);
      },
      onTeleportZone: (x, lighting) => {
        this.audio.unlock();
        this.glenn.teleportToX(x);
        this.camPos.x = x;
        this.camLook.x = x;
        if (this.autoLighting) {
          this.lightingMode = lighting;
        }
      },
      onResetCooldowns: () => {
        this.audio.unlock();
        this.glenn.resetAllCooldowns();
      },
    });

    this.bindEvents();
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      requestAnimationFrame(tick);
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.fps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.step(dt);
    };
    requestAnimationFrame(tick);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h);
      this.post.setSize(w * dpr, h * dpr);
    });

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();

      if (e.code === 'Tab') {
        e.preventDefault();
        this.hud.toggleControlsLegend();
        return;
      }
      if (e.code === 'Digit1') {
        this.autoLighting = false;
        this.lightingMode = 'overcast';
        return;
      }
      if (e.code === 'Digit2') {
        this.autoLighting = false;
        this.lightingMode = 'twilight';
        return;
      }
      if (e.code === 'Digit3') {
        this.autoLighting = false;
        this.lightingMode = 'fullmoon';
        return;
      }
      if (e.code === 'KeyV') {
        const idx = (WEATHER_ORDER.indexOf(this.weatherMode) + 1) % WEATHER_ORDER.length;
        this.weatherMode = WEATHER_ORDER[idx];
        this.weather.setMode(this.weatherMode);
        return;
      }
      if (e.code === 'KeyR') {
        this.glenn.resetAllCooldowns();
        return;
      }
      if (e.code === 'KeyH') {
        this.hud.toggleUiHidden();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
      }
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
      this.glenn.onMouseDown(e.button);
    });
    window.addEventListener('mouseup', (e) => {
      this.glenn.onMouseUp(e.button);
    });
  }

  private step(dt: number): void {
    this.realElapsed += dt;

    // During Glenn's 3-second Cane-Tap Time Stop, the ENTIRE world freezes (worldDt = 0),
    // while Glenn Winston moves, jumps, and slashes at full 1.0x speed!
    const isFrozen = this.glenn.timeStop.active;
    const worldDt = isFrozen ? 0 : dt;
    this.worldElapsed += worldDt;

    // 1. Update Glenn Winston physics, moveset, cloth & umbrella
    this.glenn.update(dt, this.realElapsed, this.camera);

    // 2. Dynamic zone lighting progression (unless manually pinned via 1/2/3)
    const zone = this.glenn.currentZone;
    if (this.autoLighting) {
      this.lightingMode = zone.defaultLighting;
    }

    // 3. Smooth elevated 2.5D side-scrolling camera with directional look-ahead & micro-shake
    const lookAheadX = this.glenn.facing * 1.45 + this.glenn.vx * 0.14;
    const targetCamX = this.glenn.x + lookAheadX;
    const targetCamY = this.glenn.y + zone.cameraHeightOffset + 1.2;
    const targetCamZ = zone.cameraDistance;

    const camLerp = Math.min(1, dt * 5.2);
    this.camPos.x = THREE.MathUtils.lerp(this.camPos.x, targetCamX, camLerp);
    this.camPos.y = THREE.MathUtils.lerp(this.camPos.y, targetCamY, camLerp);
    this.camPos.z = THREE.MathUtils.lerp(this.camPos.z, targetCamZ, Math.min(1, dt * 3.0));

    const shake = this.glenn.cameraShakeImpulse;
    const shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 0.42 : 0;
    const shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 0.42 : 0;

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);

    this.camLook.x = THREE.MathUtils.lerp(this.camLook.x, this.glenn.x + lookAheadX * 0.55, Math.min(1, dt * 7));
    this.camLook.y = THREE.MathUtils.lerp(this.camLook.y, this.glenn.y + 2.25, Math.min(1, dt * 6));
    this.camLook.z = 0;
    this.camera.lookAt(this.camLook);

    // 4. Update World, Weather, Ripples, VFX & Audio
    this.world.update(worldDt, this.worldElapsed, this.camera.position.x, this.lightingMode);
    this.weather.update(
      worldDt,
      this.worldElapsed,
      this.camera.position.x,
      this.camera.position.y,
      getGroundHeight,
      this.ripples
    );
    this.ripples.update(worldDt);
    this.vfx.update(dt, this.realElapsed);
    this.audio.updateAmbience(this.weatherMode, isFrozen);

    // Periodic haunting distant Bronze Fogbell toll when near the Bell Tower or Cathedral
    if (worldDt > 0 && this.glenn.x > 250 && this.glenn.x < 345) {
      this.fogbellChimeTimer -= worldDt;
      if (this.fogbellChimeTimer <= 0) {
        this.fogbellChimeTimer = 14 + Math.random() * 8;
        this.audio.playDistantFogbell();
      }
    }

    // 5. Project Time-Stop cane-tap origin to screen UV so the monochrome ripple radiates from Glenn's umbrella tip
    if (this.glenn.timeStop.strength > 0.002) {
      this.projVec.copy(this.glenn.timeStop.originWorld).project(this.camera);
      this.rippleScreenUv.set(this.projVec.x * 0.5 + 0.5, this.projVec.y * 0.5 + 0.5);
    }

    // 6. Render via PostProcessing Pipeline (Bokeh DOF focused at Z=0 + Bloom + Selective Full-Color Glenn Time Stop!)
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

    // 7. Update Gothic Soulslike HUD
    this.hud.update({
      hp: this.glenn.hp,
      maxHp: this.glenn.maxHp,
      stamina: this.glenn.stamina,
      maxStamina: this.glenn.maxStamina,
      guardState: this.glenn.guardState,
      guardWindupProgress: this.glenn.guardWindupProgress,
      umbrellaOpenAmount: this.glenn.umbrellaOpenAmount,
      umbrellaAngle: this.glenn.umbrellaAimAngle,
      actionState: this.glenn.actionState,
      comboStep: this.glenn.comboStep,
      isInvincible: this.glenn.isInvincible,
      isAirborne: !this.glenn.isGrounded,
      isGliding: this.glenn.isGliding,
      isAqueousPhantom: this.glenn.isAqueousPhantom,
      aqueousRemaining: this.glenn.aqueousRemaining,
      aqueousDuration: this.glenn.aqueousDuration,
      timeStopRemaining: this.glenn.timeStop.remaining,
      timeStopDuration: this.glenn.timeStop.duration,
      skiffRemaining: this.glenn.skiffRemaining,
      skiffCooldown: this.glenn.skiffCooldown,
      skiffMaxCooldown: this.glenn.skiffMaxCooldown,
      timeStopCooldown: this.glenn.timeStopCooldown,
      timeStopMaxCooldown: this.glenn.timeStopMaxCooldown,
      phantomCooldown: this.glenn.phantomCooldown,
      phantomMaxCooldown: this.glenn.phantomMaxCooldown,
      dodgeCooldown: this.glenn.dodgeCooldownRemaining,
      currentZone: zone,
      playerX: this.glenn.x,
      playerY: this.glenn.y,
      facing: this.glenn.facing,
      lightingMode: this.lightingMode,
      autoLighting: this.autoLighting,
      weatherMode: this.weatherMode,
      dofEnabled: this.post.dofEnabled,
      audioMuted: this.audio.muted,
      fps: this.fps,
    });
  }
}
