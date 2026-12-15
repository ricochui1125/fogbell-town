import * as THREE from 'three';
import {
  CharacterActionState,
  UmbrellaGuardState,
  ZoneDef,
} from '../types/game';
import {
  getGroundHeight,
  getGroundMaterial,
  getZoneAtX,
  WORLD_MAX_X,
  WORLD_MIN_X,
  WORLD_PLATFORMS,
} from '../world/WorldCollision';
import { GlennModel } from './GlennModel';
import { CombatVFXManager } from '../shaders/CombatVFX';
import { WaterRipplePool } from '../shaders/AtmosphereShaders';
import { AudioEngine } from '../audio/AudioEngine';

export interface TimeStopState {
  active: boolean;
  remaining: number;
  duration: number;
  strength: number; // 0..1 smooth fade
  rippleRadius: number;
  originWorld: THREE.Vector3;
}

export class GlennController {
  public readonly model: GlennModel;

  // Position & Kinematics (2.5D X/Y gameplay plane at Z = 0)
  public x = 187; // Spawns gracefully in Sanctum Cathedral Plaza!
  public y = getGroundHeight(187);
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  // Vitality & Stamina (Soulslike attributes)
  public hp = 100;
  public maxHp = 100;
  public stamina = 100;
  public maxStamina = 100;
  private staminaRegenDelay = 0;

  // Grounding, Jump & Umbrella Slow-Fall Glide
  public isGrounded = true;
  public isGliding = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private footstepTimer = 0;

  // Action state machine
  public actionState: CharacterActionState = 'idle';
  private actionTimer = 0;
  private actionDuration = 0;

  // 3-Hit Umbrella Sweep Combo
  public comboStep = 0;
  private comboResetTimer = 0;
  private queuedAttack = false;

  // Open Umbrella Guard (0.22s wind-up vulnerability + 360° ground-clamped mouse aim!)
  public guardState: UmbrellaGuardState = 'closed';
  public readonly guardWindupDuration = 0.22;
  private guardWindupTimer = 0;
  public umbrellaOpenAmount = 0;
  public umbrellaAimAngle = Math.PI * 0.5; // radians (0 = +X, PI/2 = up, PI = -X)

  // Dodge (SPACE: Water-Shift Dodge with full i-frames)
  private dodgeCooldown = 0;
  private dodgeSplashTimer = 0;

  // Skill S: Umbrella Skiff Ride (30s cooldown, invincible rapid glide)
  public readonly skiffMaxCooldown = 30;
  public skiffCooldown = 0;
  public skiffRemaining = 0;
  private skiffWakeTimer = 0;

  // Skill E: Gentleman's Cane-Tap Time Stop (60s cooldown, 3s freeze, monochrome world except full-color Glenn)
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

  // Skill Q: Aqueous Phantom Form (120s cooldown, 6s translucent liquid pass-through)
  public readonly phantomMaxCooldown = 120;
  public phantomCooldown = 0;
  public readonly aqueousDuration = 6.0;
  public aqueousRemaining = 0;
  private phantomRippleBurst = 0;
  private phantomDropletTimer = 0;

  // Screen-shake impulse readable by camera controller
  public cameraShakeImpulse = 0;

  // Input snapshot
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

  public get isAqueousPhantom(): boolean {
    return this.aqueousRemaining > 0;
  }

  public get guardWindupProgress(): number {
    if (this.guardState === 'active') return 1;
    if (this.guardState === 'deploying') {
      return Math.min(1, this.guardWindupTimer / this.guardWindupDuration);
    }
    return 0;
  }

  public get dodgeCooldownRemaining(): number {
    return this.dodgeCooldown;
  }

  public get currentZone(): ZoneDef {
    return getZoneAtX(this.x);
  }

  public teleportToX(targetX: number): void {
    this.x = THREE.MathUtils.clamp(targetX, WORLD_MIN_X, WORLD_MAX_X);
    this.y = getGroundHeight(this.x);
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.isGliding = false;
    this.actionState = 'idle';
    this.actionTimer = 0;
    this.skiffRemaining = 0;
    this.model.root.position.set(this.x, this.y, 0);
  }

  public resetAllCooldowns(): void {
    this.skiffCooldown = 0;
    this.timeStopCooldown = 0;
    this.phantomCooldown = 0;
    this.dodgeCooldown = 0;
    this.stamina = this.maxStamina;
    this.hp = this.maxHp;
    this.model.triggerMonocleFlash();
  }

  // === INPUT HANDLERS ===
  public onKeyDown(code: string): void {
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === 'KeyW' || code === 'ArrowUp') {
      this.jumpBufferTimer = 0.13;
    } else if (code === 'Space') {
      this.tryWaterShiftDodge();
    } else if (code === 'KeyS') {
      this.tryUmbrellaSkiffRide();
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
      // Left Click: if Right Click is held (open umbrella), Snap-Shut Heavy Thrust! Else Sweep Combo!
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

  // === COMBAT & SKILL TRIGGERS ===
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

  private tryWaterShiftDodge(): void {
    if (
      this.dodgeCooldown > 0 ||
      this.stamina < 18 ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast'
    ) {
      return;
    }

    // Face input direction if held
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    this.stamina = Math.max(0, this.stamina - 22);
    this.staminaRegenDelay = 0.55;
    this.dodgeCooldown = 0.52;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.34;
    this.vx = this.facing * 16.8;
    this.vy = Math.max(this.vy, 0);

    this.audio.playWaterShift();
    this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.9, 0), 22, -this.facing * 2.5, 3.8);
    this.ripples.spawn(this.x, this.y, 0, 1.35, 0.72, '#86dbff');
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

    const inAttack =
      this.actionState === 'attack1' || this.actionState === 'attack2' || this.actionState === 'attack3';
    if (inAttack) {
      if (this.actionTimer > this.actionDuration * 0.42) {
        this.queuedAttack = true;
      }
      return;
    }

    if (this.stamina < 12) return;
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

    this.stamina = Math.max(0, this.stamina - 14);
    this.staminaRegenDelay = 0.5;

    this.actionState = this.comboStep === 1 ? 'attack1' : this.comboStep === 2 ? 'attack2' : 'attack3';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.34 : 0.27;
    this.vx = this.facing * (this.comboStep === 3 ? 6.8 : 4.6);

    this.audio.playSlash(this.comboStep === 3 ? 1.15 : 0.95 + this.comboStep * 0.06);
    this.vfx.spawnSweepSlash(
      new THREE.Vector3(this.x, this.y, 0),
      this.facing,
      this.comboStep,
      this.timeStop.active
    );
    if (this.comboStep === 3) {
      this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.14);
    }
  }

  private trySnapShutHeavyThrust(): void {
    if (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'heavy_thrust' ||
      this.stamina < 24
    ) {
      return;
    }

    // Snap umbrella shut instantaneously with crisp mechanical click -> high-stagger lunging thrust!
    this.guardState = 'closed';
    this.umbrellaOpenAmount = 0;
    this.isGliding = false;
    this.stamina = Math.max(0, this.stamina - 28);
    this.staminaRegenDelay = 0.7;

    this.actionState = 'heavy_thrust';
    this.actionTimer = 0;
    this.actionDuration = 0.44;
    this.vx = this.facing * 14.5;
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.28);

    this.model.triggerMonocleFlash();
    this.audio.playSnapShutHeavyThrust();
    this.vfx.spawnHeavyThrust(new THREE.Vector3(this.x, this.y, 0), this.facing, this.timeStop.active);
    this.ripples.spawn(this.x + this.facing * 1.1, this.y, 0, 1.65, 0.78, '#d4f2ff');
  }

  private tryUmbrellaSkiffRide(): void {
    if (this.skiffCooldown > 0 || this.actionState === 'timestop_cast') return;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    this.skiffCooldown = this.skiffMaxCooldown;
    this.skiffRemaining = 1.65;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = 1.65;
    this.vy = 2.6; // graceful little hop onto the open umbrella skiff!
    this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.22);

    this.model.triggerMonocleFlash();
    this.audio.playSkiffLaunch();
    this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.35, 0), 28, -this.facing * 4.5, 4.2);
    this.ripples.spawn(this.x, this.y, 0, 2.0, 0.85, '#9ce4ff');
  }

  private tryCaneTapTimeStop(): void {
    if (this.timeStopCooldown > 0 || this.timeStop.active) return;

    this.timeStopCooldown = this.timeStopMaxCooldown;
    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'timestop_cast';
    this.actionTimer = 0;
    this.actionDuration = 0.4;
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
    this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 1.05, 0), 34, 0, 4.8);
    this.ripples.spawn(this.x, this.y, 0, 2.2, 0.9, '#7be2ff');
  }

  // === MAIN PHYSICS & STATE TICK (Always runs at full 1.0x real-time for Glenn, even during Time Stop!) ===
  public update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera): void {
    // Cooldowns & buffs
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.skiffCooldown > 0) this.skiffCooldown = Math.max(0, this.skiffCooldown - dt);
    if (this.timeStopCooldown > 0) this.timeStopCooldown = Math.max(0, this.timeStopCooldown - dt);
    if (this.phantomCooldown > 0) this.phantomCooldown = Math.max(0, this.phantomCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.cameraShakeImpulse > 0) this.cameraShakeImpulse = Math.max(0, this.cameraShakeImpulse - dt * 1.8);

    // Stamina regeneration
    if (this.staminaRegenDelay > 0) {
      this.staminaRegenDelay -= dt;
    } else if (this.stamina < this.maxStamina) {
      const rate = this.guardState === 'active' ? 14 : 34;
      this.stamina = Math.min(this.maxStamina, this.stamina + rate * dt);
    }

    // Time-Stop timer & delayed-execution shatter release
    if (this.timeStop.active) {
      this.timeStop.remaining -= dt;
      this.timeStop.strength = Math.min(1, this.timeStop.strength + dt * 6.5);
      this.timeStop.rippleRadius = Math.min(2.3, this.timeStop.rippleRadius + dt * 3.1);

      if (this.timeStop.remaining <= 0) {
        this.timeStop.active = false;
        this.timeStop.remaining = 0;
        const detonated = this.vfx.releaseFrozenTimeStopSlashes();
        this.audio.playTimeStopResume(detonated > 0);
        if (detonated > 0) {
          this.cameraShakeImpulse = Math.max(this.cameraShakeImpulse, 0.36);
        }
      }
    } else if (this.timeStop.strength > 0) {
      this.timeStop.strength = Math.max(0, this.timeStop.strength - dt * 4.5);
    }

    // Aqueous Phantom Form active timer & ambient raindrop water-impact bursts!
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

    // 360° Mouse Aiming (Ground-Clamped so open umbrella NEVER dips below the ground plane!)
    this.updateUmbrellaAim(camera);

    // Umbrella Deploy Wind-up (`0.22s` vulnerable startup -> Active Guard!)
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

    // Animate visual umbrellaOpenAmount smoothly
    const targetOpen =
      this.actionState === 'skiff'
        ? 1.0
        : this.guardState === 'active'
          ? 1.0
          : this.guardState === 'deploying'
            ? this.guardWindupProgress
            : 0.0;
    const openSpeed = this.actionState === 'heavy_thrust' ? 30 : 12;
    this.umbrellaOpenAmount = THREE.MathUtils.lerp(
      this.umbrellaOpenAmount,
      targetOpen,
      Math.min(1, dt * openSpeed)
    );

    // Horizontal & Vertical Action / Movement Physics
    const moveDir =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    if (this.actionState === 'skiff') {
      this.actionTimer += dt;
      this.skiffRemaining = Math.max(0, this.skiffRemaining - dt);
      // Slight steering allowed while gliding rapidly atop the umbrella skiff!
      if (moveDir !== 0 && moveDir !== this.facing) {
        this.vx = THREE.MathUtils.lerp(this.vx, this.facing * 12.5, dt * 4);
      } else {
        this.vx = this.facing * 17.4;
      }

      // Continuous hydro-wake droplets & ripples beneath umbrella skiff
      this.skiffWakeTimer -= dt;
      if (this.skiffWakeTimer <= 0) {
        this.skiffWakeTimer = 0.045;
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x - this.facing * 0.4, this.y + 0.25, 0), 5, -this.facing * 3.8, 2.2);
        this.ripples.spawn(this.x, getGroundHeight(this.x), 0, 1.25, 0.6, '#9ce4ff');
      }

      if (this.skiffRemaining <= 0) {
        this.actionState = 'idle';
        this.vx *= 0.45;
      }
    } else if (this.actionState === 'dodge') {
      this.actionTimer += dt;
      this.vx = THREE.MathUtils.lerp(this.vx, this.facing * 6.0, dt * 3.2);
      this.dodgeSplashTimer -= dt;
      if (this.dodgeSplashTimer <= 0) {
        this.dodgeSplashTimer = 0.05;
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.65, 0), 4, -this.facing * 2.0, 2.4);
        this.ripples.spawn(this.x, this.y, 0, 0.85, 0.55, '#7dd6ff');
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'timestop_cast') {
      this.actionTimer += dt;
      this.vx = THREE.MathUtils.lerp(this.vx, 0, dt * 14);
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
      this.vx = THREE.MathUtils.lerp(this.vx, 0, dt * (this.actionState === 'heavy_thrust' ? 5.5 : 8.5));
      if (this.actionTimer >= this.actionDuration) {
        if (this.queuedAttack && this.stamina >= 12) {
          this.executeComboHit();
        } else {
          this.actionState = this.isGrounded ? 'idle' : 'fall';
        }
      }
    } else {
      // Standard locomotion (walking, guarding pace, or airborne movement / umbrella glide!)
      const isGuarding = this.guardState !== 'closed';
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.9 : 6.1) : 7.6;
      const accel = this.isGrounded ? 42 : 24;
      const targetVx = moveDir * maxSpeed;
      this.vx = THREE.MathUtils.lerp(this.vx, targetVx, Math.min(1, dt * (accel / 4)));
      if (Math.abs(this.vx) < 0.05 && moveDir === 0) this.vx = 0;

      if (!isGuarding && moveDir !== 0) {
        this.facing = moveDir > 0 ? 1 : -1;
      }

      // Jump execution with coyote time & jump buffer
      if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
        this.vy = 11.8;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.audio.playJump(getGroundMaterial(this.x) === 'puddle');
        this.ripples.spawn(this.x, this.y, 0, 1.05, 0.65, '#bfe2f8');
      }
    }

    // Umbrella Open Slow-Fall Glide!
    // If umbrella is open originally OR opened in mid-air while descending, fall gracefully slowly!
    const umbrellaOpenEnough = this.guardState === 'active' || this.umbrellaOpenAmount > 0.55;
    this.isGliding = !this.isGrounded && this.vy < 0 && umbrellaOpenEnough && this.actionState !== 'skiff';

    // Gravity & vertical integration
    const prevY = this.y;
    if (this.actionState === 'skiff') {
      // Skiff hovers effortlessly right above terrain contours!
      const groundAtX = getGroundHeight(this.x);
      this.vy -= 14 * dt;
      this.y += this.vy * dt;
      if (this.y <= groundAtX) {
        this.y = groundAtX;
        this.vy = 0;
        this.isGrounded = true;
      }
    } else if (this.isGliding) {
      // Slow-fall umbrella descent!
      this.vy = Math.max(-2.15, this.vy - 9.5 * dt);
      this.y += this.vy * dt;
    } else {
      this.vy -= 28.5 * dt;
      this.vy = Math.max(-24, this.vy);
      this.y += this.vy * dt;
    }

    // Horizontal movement clamped to Fogbell Town boundaries
    this.x = THREE.MathUtils.clamp(this.x + this.vx * dt, WORLD_MIN_X, WORLD_MAX_X);

    // Terrain & Elevated Platform landing collision
    this.resolveVerticalCollision(prevY);

    // Update idle / walk / jump / fall / glide presentation state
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

    // Wet cobblestone footstep splashes & acoustics
    if (this.isGrounded && Math.abs(this.vx) > 0.8 && this.actionState === 'walk') {
      this.footstepTimer -= dt * (Math.abs(this.vx) / 7.2);
      if (this.footstepTimer <= 0) {
        this.footstepTimer = 0.34;
        const mat = getGroundMaterial(this.x);
        this.audio.playFootstep(mat);
        if (mat === 'puddle' || mat === 'stone' || mat === 'bridge') {
          this.ripples.spawn(this.x, this.y, (Math.random() - 0.5) * 0.28, 0.62, 0.58, '#b6dcf5');
          this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.08, 0), 4, -this.facing * 0.8, 1.3);
        }
      }
    }

    // Sync 3D model transform & skeletal/cloth/umbrella animations!
    this.model.root.position.set(this.x, this.y, 0);
    this.model.updateVisuals({
      dt,
      elapsed,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      action: this.actionState,
      actionTimer: this.actionTimer,
      guardState: this.guardState,
      umbrellaOpenAmount: this.umbrellaOpenAmount,
      umbrellaAimAngle: this.umbrellaAimAngle,
      isAirborne: !this.isGrounded,
      isGliding: this.isGliding,
      isAqueousDodge: this.actionState === 'dodge',
      isAqueousPhantom: this.aqueousRemaining > 0,
      phantomRippleBurst: this.phantomRippleBurst,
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

    const shoulderX = this.x;
    const shoulderY = this.y + 1.28;
    const dx = this.aimHitPoint.x - shoulderX;
    const dy = this.aimHitPoint.y - shoulderY;

    // 360° aiming around Glenn, strictly clamped so umbrella angle NEVER dips below ground plane!
    let rawAngle = Math.atan2(dy, dx);
    if (rawAngle < 0) {
      // Below horizontal: clamp smoothly to ground-level horizontal on whichever side the cursor points!
      rawAngle = dx >= 0 ? 0.04 : Math.PI - 0.04;
    }
    this.umbrellaAimAngle = THREE.MathUtils.clamp(rawAngle, 0.04, Math.PI - 0.04);

    // While actively guarding, face toward the aimed side (with slight deadzone straight overhead)
    if (this.guardState !== 'closed' && Math.abs(dx) > 0.35) {
      this.facing = dx >= 0 ? 1 : -1;
    }
  }

  private resolveVerticalCollision(prevY: number): void {
    const baseGroundY = getGroundHeight(this.x);
    let landed = false;
    let landingY = baseGroundY;

    // 1. Check elevated one-way Gothic platforms when falling or standing atop them
    if (this.vy <= 0.1 && this.actionState !== 'skiff') {
      for (const p of WORLD_PLATFORMS) {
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

    // 2. Check continuous town terrain / arched bridge / stairs
    if (!landed) {
      // Snap cleanly when walking down slopes or arched bridge so Glenn never "hops" off stairs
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
        this.audio.playFootstep(getGroundMaterial(this.x), 1.3);
        this.ripples.spawn(this.x, this.y, 0, 1.15, 0.65, '#c4e6ff');
        this.vfx.spawnWaterBurst(new THREE.Vector3(this.x, this.y + 0.08, 0), 10, 0, 2.4);
      }
    } else {
      this.isGrounded = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - 0.016);
    }
  }
}
