import * as THREE from 'three';
import {
  CharacterActionState,
  LocationId,
  UmbrellaGuardState,
  ZoneDef,
} from '../types/game';
import {
  getBoundsForLocation,
  getGroundHeightForLocation,
  getGroundMaterialForLocation,
  getPlatformsForLocation,
  getZoneAtX,
} from '../world/WorldCollision';
import { GlennModel } from './GlennModel';
import { CombatVFXManager } from '../shaders/CombatVFX';
import { WaterRipplePool } from '../shaders/AtmosphereShaders';
import { UmbrellaRainShield } from '../shaders/WeatherSystem';
import { AudioEngine } from '../audio/AudioEngine';

export interface TimeStopState {
  active: boolean;
  remaining: number;
  duration: number;
  strength: number;
  rippleRadius: number;
  originWorld: THREE.Vector3;
}

export class GlennController {
  public readonly model: GlennModel;

  // Location & Kinematics (2.5D X/Y plane at Z = 0)
  public location: LocationId = 'exterior';
  public x = 187;
  public y = getGroundHeightForLocation('exterior', 187);
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  // 3 Thematic Hit-Point Seals (3 hits = death; NO stamina system!)
  public hpSeals = 3;
  public readonly maxHpSeals = 3;

  // Grounding, Jump & Umbrella Slow-Fall Glide
  public isGrounded = true;
  public isGliding = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private footstepTimer = 0;

  // Action State Machine
  public actionState: CharacterActionState = 'idle';
  private actionTimer = 0;
  private actionDuration = 0;

  // 3-Hit Umbrella Sweep Combo
  public comboStep = 0;
  private comboResetTimer = 0;
  private queuedAttack = false;

  // Open Umbrella Guard (0.22s vulnerable startup -> Active Guard + 360° ground-clamped aiming!)
  public guardState: UmbrellaGuardState = 'closed';
  public readonly guardWindupDuration = 0.22;
  private guardWindupTimer = 0;
  public umbrellaOpenAmount = 0;
  public umbrellaAimAngle = Math.PI * 0.5;

  // SPACE: True Liquid-Water Dodge (dissolves completely into rainwater wave & reforms via splash column!)
  private dodgeCooldown = 0;
  private dodgeSplashTimer = 0;
  private dodgeReformed = false;

  // S: Short Controlled Round-Trip Umbrella Skiff (30s CD; ~38% screen width forward -> automatic smooth return!)
  public readonly skiffMaxCooldown = 30;
  public skiffCooldown = 0;
  private skiffStartX = 0;
  private skiffApexX = 0;
  private skiffPhase: 'forward' | 'turn' | 'return' | 'none' = 'none';
  private skiffWakeTimer = 0;

  // E: Gentleman's Cane-Tap Time Stop (60s CD, 3s freeze, monochrome world except full-color Glenn)
  public readonly timeStopMaxCooldown = 60;
  public timeStopCooldown = 0;
  public readonly timeStop: TimeStopState = {
    active: false,
    remaining: 0,
    duration: 3.0,
    strength: 0,
    rippleRadius: 0,
    originWorld: new THREE.Vector3(),
  };

  // Q: Aqueous Phantom Form (120s CD, 6s translucent liquid pass-through)
  public readonly phantomMaxCooldown = 120;
  public phantomCooldown = 0;
  public readonly aqueousDuration = 6.0;
  public aqueousRemaining = 0;
  private phantomRippleBurst = 0;
  private phantomDropletTimer = 0;

  public cameraShakeImpulse = 0;

  // Inputs
  private readonly keys = new Set<string>();
  private mouseRightDown = false;
  private mouseNdc = new THREE.Vector2(0.2, 0.2);
  private readonly raycaster = new THREE.Raycaster();
  private readonly aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly aimHitPoint = new THREE.Vector3();

  private readonly vfx: CombatVFXManager;
  private readonly ripples: WaterRipplePool;
  private readonly audio: AudioEngine;

  constructor(
    model: GlennModel,
    vfx: CombatVFXManager,
    ripples: WaterRipplePool,
    audio: AudioEngine
  ) {
    this.model = model;
    this.vfx = vfx;
    this.ripples = ripples;
    this.audio = audio;
    this.model.root.position.set(this.x, this.y, 0);
  }

  public get isInvincible(): boolean {
    return (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.aqueousRemaining > 0
    );
  }

  public get isDissolvedInWaterDodge(): boolean {
    return this.actionState === 'dodge' && this.actionTimer >= 0.04 && this.actionTimer <= this.actionDuration - 0.07;
  }

  public get currentZone(): ZoneDef {
    return getZoneAtX(this.x);
  }

  public getRainShield(): UmbrellaRainShield {
    return this.model.getWorldRainShield(
      this.umbrellaOpenAmount,
      this.umbrellaAimAngle,
      this.isDissolvedInWaterDodge
    );
  }

  /**
   * Take 1 hit seal of damage (3 hits = death). Interrupts umbrella deployment if struck even 0.01s before 0.22s!
   */
  public applyIncomingHit(): boolean {
    if (this.isInvincible) {
      if (this.aqueousRemaining > 0) {
        this.phantomRippleBurst = 1.0;
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 1.1, 0), 22, 0, 3.8);
      }
      return false;
    }
    if (this.guardState === 'active') {
      // Blocked / deflected cleanly by fully open umbrella!
      this.audio.playSlash(1.3);
      this.vfx.spawnWaterBurst(new THREE.Vector3(this.x + this.facing * 0.8, this.y + 1.3, 0), 16, this.facing * 3.5, 2.8);
      return false;
    }
    // Interrupted during 0.22s deployment windup OR unguarded -> shatter 1 seal!
    if (this.guardState === 'deploying') {
      this.guardState = 'closed';
      this.guardWindupTimer = 0;
    }
    this.hpSeals = Math.max(0, this.hpSeals - 1);
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.35);
    return true;
  }

  public moveToLocation(newLoc: LocationId, targetX: number, targetY?: number): void {
    this.location = newLoc;
    const bounds = getBoundsForLocation(newLoc);
    this.x = THREE.MathUtils.clamp(targetX, bounds.xMin, bounds.xMax);
    this.y = targetY !== undefined ? targetY : getGroundHeightForLocation(newLoc, this.x);
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.isGliding = false;
    this.actionState = 'idle';
    this.actionTimer = 0;
    this.skiffPhase = 'none';
    this.vfx.updateWaterDodgeWave(false, this.x, this.y, this.facing, 0);
    this.model.root.position.set(this.x, this.y, 0);
  }

  // === INPUT HANDLERS ===
  public onKeyDown(code: string): void {
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === 'KeyW' || code === 'ArrowUp') {
      this.jumpBufferTimer = 0.13;
    } else if (code === 'Space') {
      this.tryLiquidWaterDodge();
    } else if (code === 'KeyS') {
      this.tryRoundTripUmbrellaSkiff();
    } else if (code === 'KeyE') {
      this.tryCaneTapTimeStop();
    } else if (code === 'KeyQ') {
      this.tryAqueousPhantomForm();
    }
  }

  public onKeyUp(code: string): void {
    this.keys.delete(code);
  }

  public onMouseMove(clientX: number, clientY: number, width: number, height: number): void {
    this.mouseNdc.x = (clientX / Math.max(1, width)) * 2 - 1;
    this.mouseNdc.y = -(clientY / Math.max(1, height)) * 2 + 1;
  }

  public onMouseDown(button: number): void {
    if (button === 0) {
      if (this.mouseRightDown && (this.guardState === 'active' || this.guardState === 'deploying')) {
        this.trySnapShutHeavyThrust();
      } else {
        this.trySweepAttack();
      }
    } else if (button === 2) {
      this.mouseRightDown = true;
      this.beginUmbrellaDeploy();
    }
  }

  public onMouseUp(button: number): void {
    if (button === 2) {
      this.mouseRightDown = false;
      if (this.guardState !== 'closed') {
        this.guardState = 'closed';
        this.guardWindupTimer = 0;
        this.audio.playUmbrellaClose();
      }
    }
  }

  public clearInputs(): void {
    this.keys.clear();
    this.mouseRightDown = false;
    this.guardState = 'closed';
  }

  // === COMBAT & SKILL TRIGGERS (NO STAMINA COST!) ===
  private beginUmbrellaDeploy(): void {
    if (this.actionState === 'skiff' || this.actionState === 'timestop_cast' || this.actionState === 'dodge') {
      return;
    }
    if (this.guardState === 'closed') {
      this.guardState = 'deploying';
      this.guardWindupTimer = 0;
      this.audio.playUmbrellaOpen();
    }
  }

  private tryLiquidWaterDodge(): void {
    if (this.dodgeCooldown > 0 || this.actionState === 'skiff' || this.actionState === 'timestop_cast') {
      return;
    }

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    this.dodgeCooldown = 0.52;
    this.dodgeReformed = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.38;
    this.vx = this.facing * 17.2;
    this.vy = Math.max(this.vy, 0);

    this.audio.playWaterShift();
    // Initial dissolve water column & splash droplets
    this.vfx.spawnWaterReformColumn(this.x, this.y);
    this.ripples.spawn(this.x, this.y, 0, 1.45, 0.72, '#c8dcee');
  }

  private trySweepAttack(): void {
    if (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'heavy_thrust'
    ) {
      return;
    }
    if (this.actionState === 'attack1' || this.actionState === 'attack2' || this.actionState === 'attack3') {
      if (this.actionTimer > this.actionDuration * 0.38) this.queuedAttack = true;
      return;
    }
    this.executeComboHit();
  }

  private executeComboHit(): void {
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
    this.comboResetTimer = 0.95;
    this.queuedAttack = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = this.comboStep === 1 ? 'attack1' : this.comboStep === 2 ? 'attack2' : 'attack3';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.38 : 0.31;
    this.vx = this.facing * (this.comboStep === 3 ? 7.4 : 5.2);

    this.audio.playSlash(this.comboStep === 3 ? 1.15 : 0.95 + this.comboStep * 0.06);
    this.vfx.spawnSweepSlash(
      new THREE.Vector3(this.x, this.y, 0),
      this.facing,
      this.comboStep,
      this.timeStop.active
    );
    if (this.comboStep === 3) this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.14);
  }

  private trySnapShutHeavyThrust(): void {
    if (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'heavy_thrust'
    ) {
      return;
    }

    this.guardState = 'closed';
    this.umbrellaOpenAmount = 0;
    this.isGliding = false;

    this.actionState = 'heavy_thrust';
    this.actionTimer = 0;
    this.actionDuration = 0.46;
    this.vx = this.facing * 15.2;
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.28);

    this.model.triggerMonocleFlash();
    this.audio.playSnapShutHeavyThrust();
    this.vfx.spawnHeavyThrust(new THREE.Vector3(this.x, this.y, 0), this.facing, this.timeStop.active);
    this.ripples.spawn(this.x + this.facing * 1.1, this.y, 0, 1.65, 0.78, '#d4e6f5');
  }

  /**
   * S — Short Controlled Round-Trip Umbrella Skiff (30s CD):
   * Invincible glide forward across ~35-40% of screen width (6.8m), then automatic smooth return to exact startX!
   */
  private tryRoundTripUmbrellaSkiff(): void {
    if (this.skiffCooldown > 0 || this.actionState === 'timestop_cast' || this.actionState === 'skiff') return;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    const bounds = getBoundsForLocation(this.location);
    this.skiffCooldown = this.skiffMaxCooldown;
    this.skiffStartX = this.x;
    this.skiffApexX = THREE.MathUtils.clamp(this.x + this.facing * 6.8, bounds.xMin, bounds.xMax);
    this.skiffPhase = 'forward';

    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = 1.04; // 0.46s forward + 0.10s poised pivot + 0.48s smooth return!
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.2);

    this.model.triggerMonocleFlash();
    this.audio.playSkiffLaunch();
    this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.35, 0), 22, -this.facing * 3.8, 3.6);
    this.ripples.spawn(this.x, this.y, 0, 1.85, 0.8, '#cde2f2');
  }

  private tryCaneTapTimeStop(): void {
    if (this.timeStopCooldown > 0 || this.timeStop.active) return;

    this.timeStopCooldown = this.timeStopMaxCooldown;
    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'timestop_cast';
    this.actionTimer = 0;
    this.actionDuration = 0.42;
    this.vx *= 0.2;

    this.timeStop.active = true;
    this.timeStop.remaining = this.timeStop.duration;
    this.timeStop.rippleRadius = 0.01;
    this.timeStop.originWorld.set(this.x + this.facing * 0.45, this.y + 0.15, 0);

    this.model.triggerMonocleFlash();
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.32);
    this.audio.playTimeStopTap();
    this.vfx.spawnCaneTapShockwave(new THREE.Vector3(this.x + this.facing * 0.45, this.y, 0));
    this.ripples.spawn(this.x + this.facing * 0.45, this.y, 0, 3.2, 1.1, '#ffe4a8');
  }

  private tryAqueousPhantomForm(): void {
    if (this.phantomCooldown > 0) return;

    this.phantomCooldown = this.phantomMaxCooldown;
    this.aqueousRemaining = this.aqueousDuration;
    this.phantomRippleBurst = 1.0;

    this.model.triggerMonocleFlash();
    this.audio.playAqueousPhantom();
    this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 1.05, 0), 32, 0, 4.4);
    this.ripples.spawn(this.x, this.y, 0, 2.1, 0.9, '#c8ddee');
  }

  // === MAIN PHYSICS TICK (Always 1.0x real-time for Glenn, even during Time Stop!) ===
  public update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera): void {
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.skiffCooldown > 0) this.skiffCooldown = Math.max(0, this.skiffCooldown - dt);
    if (this.timeStopCooldown > 0) this.timeStopCooldown = Math.max(0, this.timeStopCooldown - dt);
    if (this.phantomCooldown > 0) this.phantomCooldown = Math.max(0, this.phantomCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.cameraShakeImpulse > 0) this.cameraShakeImpulse = Math.max(0, this.cameraShakeImpulse - dt * 1.8);

    // Time Stop countdown & simultaneous delayed slash shatter!
    if (this.timeStop.active) {
      this.timeStop.remaining -= dt;
      this.timeStop.strength = Math.min(1, this.timeStop.strength + dt * 6.5);
      this.timeStop.rippleRadius = Math.min(2.3, this.timeStop.rippleRadius + dt * 3.1);

      if (this.timeStop.remaining <= 0) {
        this.timeStop.active = false;
        this.timeStop.remaining = 0;
        const detonated = this.vfx.releaseFrozenTimeStopSlashes();
        this.audio.playTimeStopResume(detonated > 0);
        if (detonated > 0) this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.36);
      }
    } else if (this.timeStop.strength > 0) {
      this.timeStop.strength = Math.max(0, this.timeStop.strength - dt * 4.5);
    }

    // Aqueous Phantom raindrop ripple bursts
    if (this.aqueousRemaining > 0) {
      this.aqueousRemaining = Math.max(0, this.aqueousRemaining - dt);
      this.phantomRippleBurst = Math.max(0, this.phantomRippleBurst - dt * 2.5);
      this.phantomDropletTimer -= dt;
      if (this.phantomDropletTimer <= 0) {
        this.phantomDropletTimer = 0.14;
        this.phantomRippleBurst = 0.72;
        this.vfx.spawnWaterBurst(
          new THREE.Vector3(this.x + (Math.random() - 0.5) * 0.5, this.y + 0.6 + Math.random() * 1.1, 0),
          5,
          0,
          2.2
        );
      }
    }

    this.updateUmbrellaAim(camera);

    // Umbrella 0.22s windup -> Active Guard
    if (this.mouseRightDown && this.guardState === 'closed' && this.canEnterGuard()) {
      this.beginUmbrellaDeploy();
    }
    if (this.guardState === 'deploying') {
      this.guardWindupTimer += dt;
      if (this.guardWindupTimer >= this.guardWindupDuration) {
        this.guardState = 'active';
        this.model.triggerMonocleFlash();
      }
    }

    const targetOpen =
      this.actionState === 'skiff'
        ? 1.0
        : this.guardState === 'active'
          ? 1.0
          : this.guardState === 'deploying'
            ? Math.min(1, this.guardWindupTimer / this.guardWindupDuration)
            : 0.0;
    const openSpeed = this.actionState === 'heavy_thrust' ? 32 : 13;
    this.umbrellaOpenAmount = THREE.MathUtils.lerp(
      this.umbrellaOpenAmount,
      targetOpen,
      Math.min(1, dt * openSpeed)
    );

    const bounds = getBoundsForLocation(this.location);
    const moveDir =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const prevY = this.y;

    if (this.actionState === 'skiff') {
      // Short Controlled Round-Trip Umbrella Skiff: Forward -> Poised Pivot -> Exact Automatic Return!
      this.actionTimer += dt;
      const forwardEnd = 0.46;
      const turnEnd = 0.56;
      const totalEnd = this.actionDuration;
      const prevX = this.x;

      if (this.actionTimer <= forwardEnd) {
        this.skiffPhase = 'forward';
        const t = this.actionTimer / forwardEnd;
        const easeOut = 1 - Math.pow(1 - t, 2.3);
        this.x = THREE.MathUtils.lerp(this.skiffStartX, this.skiffApexX, easeOut);
      } else if (this.actionTimer <= turnEnd) {
        this.skiffPhase = 'turn';
        this.x = this.skiffApexX;
      } else if (this.actionTimer < totalEnd) {
        this.skiffPhase = 'return';
        const t = (this.actionTimer - turnEnd) / (totalEnd - turnEnd);
        const easeInOut = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.x = THREE.MathUtils.lerp(this.skiffApexX, this.skiffStartX, easeInOut);
      } else {
        this.x = this.skiffStartX;
        this.skiffPhase = 'none';
        this.actionState = 'idle';
        this.vx = 0;
      }

      this.vx = (this.x - prevX) / Math.max(0.001, dt);
      const hopArc = Math.sin(Math.min(1, this.actionTimer / totalEnd) * Math.PI) * 0.28;
      this.y = getGroundHeightForLocation(this.location, this.x) + hopArc;
      this.vy = 0;
      this.isGrounded = true;

      this.skiffWakeTimer -= dt;
      if (this.skiffWakeTimer <= 0 && this.actionState === 'skiff') {
        this.skiffWakeTimer = 0.045;
        const wakeDir = this.skiffPhase === 'return' ? this.facing : -this.facing;
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x + wakeDir * 0.4, this.y + 0.18, 0), 5, wakeDir * 3.2, 2.0);
        this.ripples.spawn(this.x, getGroundHeightForLocation(this.location, this.x), 0, 1.2, 0.56, '#c8dcee');
      }
    } else if (this.actionState === 'dodge') {
      // True Liquid-Water Dodge (`SPACE`): translucent rainwater wave surging across the ground!
      this.actionTimer += dt;
      const p = this.actionTimer / this.actionDuration;
      this.vx = THREE.MathUtils.lerp(this.facing * 17.5, this.facing * 5.2, p);
      this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.vy -= 22 * dt;
      this.y += this.vy * dt;
      this.resolveVerticalCollision(prevY);

      this.vfx.updateWaterDodgeWave(this.isDissolvedInWaterDodge, this.x, this.y, this.facing, p);

      this.dodgeSplashTimer -= dt;
      if (this.dodgeSplashTimer <= 0) {
        this.dodgeSplashTimer = 0.032;
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.48, 0), 6, -this.facing * 2.8, 2.6);
        this.ripples.spawn(this.x, this.y, 0, 0.95, 0.54, '#c4d8ea');
      }

      // Trigger upward splash fountain column right as Glenn reforms into his human form!
      if (!this.dodgeReformed && this.actionTimer >= this.actionDuration - 0.08) {
        this.dodgeReformed = true;
        this.vfx.spawnWaterReformColumn(this.x, this.y);
      }

      if (this.actionTimer >= this.actionDuration) {
        this.vfx.updateWaterDodgeWave(false, this.x, this.y, this.facing, 1);
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'timestop_cast') {
      this.actionTimer += dt;
      this.vx = THREE.MathUtils.lerp(this.vx, 0, dt * 14);
      this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.vy -= 28.5 * dt;
      this.y += this.vy * dt;
      this.resolveVerticalCollision(prevY);
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (
      this.actionState === 'attack1' ||
      this.actionState === 'attack2' ||
      this.actionState === 'attack3' ||
      this.actionState === 'heavy_thrust'
    ) {
      this.actionTimer += dt;
      this.vx = THREE.MathUtils.lerp(this.vx, 0, dt * (this.actionState === 'heavy_thrust' ? 5.2 : 8.2));
      this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.vy -= 28.5 * dt;
      this.y += this.vy * dt;
      this.resolveVerticalCollision(prevY);

      if (this.actionTimer >= this.actionDuration) {
        if (this.queuedAttack) {
          this.executeComboHit();
        } else {
          this.actionState = this.isGrounded ? 'idle' : 'fall';
        }
      }
    } else {
      // Standard locomotion + jump + open-umbrella slow-fall glide!
      const isGuarding = this.guardState !== 'closed';
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.9 : 6.1) : 7.6;
      const accel = this.isGrounded ? 42 : 24;
      this.vx = THREE.MathUtils.lerp(this.vx, moveDir * maxSpeed, Math.min(1, dt * (accel / 4)));
      if (Math.abs(this.vx) < 0.05 && moveDir === 0) this.vx = 0;

      if (!isGuarding && moveDir !== 0) this.facing = moveDir > 0 ? 1 : -1;

      if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
        this.vy = 11.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        const mat = getGroundMaterialForLocation(this.location, this.x);
        this.audio.playJump(mat === 'puddle');
        if (mat === 'puddle' || mat === 'stone') {
          this.ripples.spawn(this.x, this.y, 0, 1.05, 0.65, '#c2d8ea');
        }
      }

      const umbrellaOpenEnough = this.guardState === 'active' || this.umbrellaOpenAmount > 0.55;
      this.isGliding = !this.isGrounded && this.vy < 0 && umbrellaOpenEnough;

      if (this.isGliding) {
        this.vy = Math.max(-2.15, this.vy - 9.5 * dt);
      } else {
        this.vy = Math.max(-24, this.vy - 28.5 * dt);
      }

      this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.y += this.vy * dt;
      this.resolveVerticalCollision(prevY);
    }

    if (
      this.actionState === 'idle' ||
      this.actionState === 'walk' ||
      this.actionState === 'jump' ||
      this.actionState === 'fall' ||
      this.actionState === 'glide'
    ) {
      if (!this.isGrounded) {
        this.actionState = this.isGliding ? 'glide' : this.vy > 0 ? 'jump' : 'fall';
      } else {
        this.actionState = Math.abs(this.vx) > 0.35 ? 'walk' : 'idle';
      }
    }

    // Footsteps & wet puddle splashes
    if (this.isGrounded && Math.abs(this.vx) > 0.8 && this.actionState === 'walk') {
      this.footstepTimer -= dt * (Math.abs(this.vx) / 7.2);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.34;
        const mat = getGroundMaterialForLocation(this.location, this.x);
        this.audio.playFootstep(mat);
        if (this.location === 'exterior' && (mat === 'puddle' || mat === 'stone' || mat === 'bridge')) {
          this.ripples.spawn(this.x, this.y, (Math.random() - 0.5) * 0.28, 0.62, 0.58, '#bfd6e8');
          this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.08, 0), 4, -this.facing * 0.8, 1.3);
        }
      }
    }

    this.model.root.position.set(this.x, this.y, 0);
    this.model.updateVisuals({
      dt,
      elapsed,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      action: this.actionState,
      actionTimer: this.actionTimer,
      actionDuration: this.actionDuration,
      guardState: this.guardState,
      umbrellaOpenAmount: this.umbrellaOpenAmount,
      umbrellaAimAngle: this.umbrellaAimAngle,
      isAirborne: !this.isGrounded,
      isGliding: this.isGliding,
      isDissolvedInWaterDodge: this.isDissolvedInWaterDodge,
      isAqueousPhantom: this.aqueousRemaining > 0,
      phantomRippleBurst: this.phantomRippleBurst,
      skiffPhase: this.skiffPhase,
    });
  }

  private canEnterGuard(): boolean {
    return (
      this.actionState !== 'dodge' &&
      this.actionState !== 'skiff' &&
      this.actionState !== 'timestop_cast' &&
      this.actionState !== 'heavy_thrust'
    );
  }

  private updateUmbrellaAim(camera: THREE.PerspectiveCamera): void {
    this.raycaster.setFromCamera(this.mouseNdc, camera);
    if (!this.raycaster.ray.intersectPlane(this.aimPlane, this.aimHitPoint)) return;

    const dx = this.aimHitPoint.x - this.x;
    const dy = this.aimHitPoint.y - (this.y + 1.28);

    let rawAngle = Math.atan2(dy, dx);
    if (rawAngle < 0) {
      rawAngle = dx >= 0 ? 0.04 : Math.PI - 0.04;
    }
    this.umbrellaAimAngle = THREE.MathUtils.clamp(rawAngle, 0.04, Math.PI - 0.04);

    if (this.guardState !== 'closed' && Math.abs(dx) > 0.35) {
      this.facing = dx >= 0 ? 1 : -1;
    }
  }

  private resolveVerticalCollision(prevY: number): void {
    const baseGroundY = getGroundHeightForLocation(this.location, this.x);
    let landed = false;
    let landingY = baseGroundY;

    if (this.vy <= 0.1) {
      const plats = getPlatformsForLocation(this.location);
      for (const p of plats) {
        if (this.x >= p.xMin - 0.25 && this.x <= p.xMax + 0.25) {
          if (prevY >= p.y - 0.28 && this.y <= p.y + 0.06) {
            if (!landed || p.y > landingY) {
              landingY = p.y;
              landed = true;
            }
          }
        }
      }
    }

    if (!landed) {
      const slopeSnap = this.isGrounded && this.vy <= 0 ? 0.55 : 0.06;
      if (this.y <= baseGroundY + slopeSnap) {
        landingY = baseGroundY;
        landed = true;
      }
    }

    if (landed) {
      const wasAirborne = !this.isGrounded;
      const impactSpeed = Math.abs(this.vy);
      this.y = landingY;
      this.vy = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0.11;

      if (wasAirborne && impactSpeed > 3.5) {
        const mat = getGroundMaterialForLocation(this.location, this.x);
        this.audio.playFootstep(mat, 1.3);
        if (this.location === 'exterior') {
          this.ripples.spawn(this.x, this.y, 0, 1.15, 0.65, '#c6dcf0');
          this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.08, 0), 10, 0, 2.4);
        }
      }
    } else {
      this.isGrounded = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - 0.016);
    }
  }
}
