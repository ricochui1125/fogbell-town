import {
  CharacterActionState,
  LocationId,
  UmbrellaGuardState,
  ZoneDef,
} from '../types/game';
import {
  getBounds,
  getFloorMaterial,
  getZoneAtX,
} from '../world/WorldLayout';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRenderParams } from './GlennRig';

export interface TimeStopState {
  active: boolean;
  remaining: number;
  duration: number;
  strength: number; // 0..1 smooth composite fade
  rippleRadius: number; // normalized expanding wave radius
  originWorldX: number;
  originWorldY: number;
}

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Responsive 2.5D flat-road Soulslike controller for Glenn Winston:
 * - Straight flat road (groundY = 0 everywhere, ZERO mid-air platforms!)
 * - 3 Silver Pocket-Watch / Lantern HP Seals (NO stamina bar!)
 * - SPACE: Clear pale-silver rainwater droplet cluster dodge (i-frames, no blue wave or shrunk humanoid)
 * - W: Jump + Open-Umbrella slow-fall glide
 * - Left Click: 3-hit full-body umbrella sweep combo
 * - Hold Right Click: 0.22s vulnerable deploy startup -> 360° ground-clamped Active Guard (zero NaN/crash!)
 * - Hold Right Click + Left Click: Snap-shut heavy fencing thrust
 * - S: Short controlled round-trip Umbrella Skiff (30s CD, ~36% screen width forward -> auto smooth return!)
 * - E: 3-second Cane-Tap grayscale Time Stop (60s CD) with simultaneous delayed slash detonation
 * - Q: Ghostly translucent Aqueous Phantom Form (120s CD) with clear water impact bursts
 */
export class GlennController {
  public location: LocationId = 'exterior';
  public x = 191; // Spawns cleanly on the flat wet plaza facing Sanctum Cathedral!
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  public hpSeals = 3;
  public readonly maxHpSeals = 3;

  public isGrounded = true;
  public isGliding = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private footstepTimer = 0;
  private walkPhase = 0;

  public actionState: CharacterActionState = 'idle';
  private actionTimer = 0;
  private actionDuration = 0;

  // 3-Hit Combo
  private comboStep = 0;
  private comboResetTimer = 0;
  private queuedAttack = false;

  // Open Umbrella Guard (0.22s vulnerable startup -> Active Guard + 360° ground-clamped aim)
  public guardState: UmbrellaGuardState = 'closed';
  public readonly guardWindupDuration = 0.22;
  private guardWindupTimer = 0;
  public umbrellaOpenAmount = 0;
  public umbrellaAimAngle = Math.PI * 0.5;

  // SPACE Clear Rainwater Dodge
  private dodgeCooldown = 0;
  private dodgeStreamTimer = 0;
  private dodgeReformed = false;

  // S Short Round-Trip Umbrella Skiff (30s CD)
  public readonly skiffMaxCooldown = 30;
  public skiffCooldown = 0;
  private skiffStartX = 0;
  private skiffApexX = 0;
  private skiffPhase: 'forward' | 'turn' | 'return' | 'none' = 'none';
  private skiffWakeTimer = 0;

  // E Cane-Tap Time Stop (60s CD, 3s monochrome freeze)
  public readonly timeStopMaxCooldown = 60;
  public timeStopCooldown = 0;
  public readonly timeStop: TimeStopState = {
    active: false,
    remaining: 0,
    duration: 3.0,
    strength: 0,
    rippleRadius: 0,
    originWorldX: 191,
    originWorldY: 0,
  };

  // Q Ghostly Aqueous Phantom Form (120s CD, 6s translucent phase)
  public readonly phantomMaxCooldown = 120;
  public phantomCooldown = 0;
  public readonly aqueousDuration = 6.0;
  public aqueousRemaining = 0;
  private phantomDropTimer = 0;

  // Secondary cloth & presentation state
  private tailAngle = 0;
  private tailVel = 0;
  private monocleFlash = 0;
  public cameraShake = 0;

  // Input snapshot
  private readonly keys = new Set<string>();
  private mouseRightDown = false;
  private mouseScreenX = 640;
  private mouseScreenY = 260;

  private readonly vfx: WeatherAndWaterSystem;
  private readonly audio: AudioEngine;

  constructor(vfx: WeatherAndWaterSystem, audio: AudioEngine) {
    this.vfx = vfx;
    this.audio = audio;
  }

  public get isInvincible(): boolean {
    return (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.aqueousRemaining > 0
    );
  }

  public get isDissolvedDodge(): boolean {
    return (
      this.actionState === 'dodge' &&
      this.actionTimer >= 0.04 &&
      this.actionTimer <= this.actionDuration - 0.07
    );
  }

  public get currentZone(): ZoneDef {
    return getZoneAtX(this.x);
  }

  /**
   * Take 1 hit seal of damage (3 hits = death). Interrupts umbrella deployment if hit even 0.01s before 0.22s!
   */
  public applyIncomingHit(): boolean {
    if (this.isInvincible) {
      if (this.aqueousRemaining > 0) {
        // Subtle burst of clear, colourless water droplets right at the point of impact!
        this.vfx.spawnClearDroplets(this.x, this.y + 1.05, 16, 0, 2.8, false);
      }
      return false;
    }
    if (this.guardState === 'active') {
      this.audio.playSlash(1.3);
      this.vfx.spawnClearDroplets(this.x + this.facing * 0.75, this.y + 1.2, 12, this.facing * 3.0, 2.2, false);
      return false;
    }
    if (this.guardState === 'deploying') {
      this.guardState = 'closed';
      this.guardWindupTimer = 0;
    }
    this.hpSeals = Math.max(0, this.hpSeals - 1);
    this.cameraShake = Math.max(this.cameraShake, 0.35);
    return true;
  }

  public moveToLocation(newLoc: LocationId, targetX: number): void {
    this.location = newLoc;
    const b = getBounds(newLoc);
    this.x = clamp(targetX, b.xMin, b.xMax);
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.isGliding = false;
    this.actionState = 'idle';
    this.actionTimer = 0;
    this.skiffPhase = 'none';
  }

  // === INPUTS ===
  public onKeyDown(code: string): void {
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === 'KeyW' || code === 'ArrowUp') {
      this.jumpBufferTimer = 0.13;
    } else if (code === 'Space') {
      this.tryClearRainwaterDodge();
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

  public onMouseMove(screenX: number, screenY: number): void {
    if (Number.isFinite(screenX)) this.mouseScreenX = screenX;
    if (Number.isFinite(screenY)) this.mouseScreenY = screenY;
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
    this.guardWindupTimer = 0;
  }

  // === COMBAT & SKILLS ===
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

  private tryClearRainwaterDodge(): void {
    if (this.dodgeCooldown > 0 || this.actionState === 'skiff' || this.actionState === 'timestop_cast') return;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    this.dodgeCooldown = 0.5;
    this.dodgeReformed = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.36;
    this.vx = this.facing * 16.8;
    this.vy = Math.max(this.vy, 0);

    this.audio.playWaterShift();
    this.vfx.spawnDodgeRainCluster(this.x, this.y, this.facing);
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
    this.actionDuration = this.comboStep === 3 ? 0.38 : 0.3;
    this.vx = this.facing * (this.comboStep === 3 ? 7.2 : 5.0);

    this.audio.playSlash(this.comboStep === 3 ? 1.15 : 0.95 + this.comboStep * 0.06);
    this.vfx.spawnSweepSlash(this.x, this.y, this.facing, this.comboStep, false, this.timeStop.active);
    if (this.comboStep === 3) this.cameraShake = Math.max(this.cameraShake, 0.14);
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
    this.actionDuration = 0.45;
    this.vx = this.facing * 14.8;
    this.monocleFlash = 0.55;
    this.cameraShake = Math.max(this.cameraShake, 0.26);

    this.audio.playSnapShutHeavyThrust();
    this.vfx.spawnSweepSlash(this.x, this.y, this.facing, 3, true, this.timeStop.active);
    this.vfx.spawnRipple(this.x + this.facing * 1.1, 1.35, 0.68, 0.3);
  }

  private tryRoundTripUmbrellaSkiff(): void {
    if (this.skiffCooldown > 0 || this.actionState === 'timestop_cast' || this.actionState === 'skiff') return;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.facing = -1;
    else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.facing = 1;

    const bounds = getBounds(this.location);
    this.skiffCooldown = this.skiffMaxCooldown;
    this.skiffStartX = this.x;
    this.skiffApexX = clamp(this.x + this.facing * 6.8, bounds.xMin, bounds.xMax);
    this.skiffPhase = 'forward';

    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = 1.04;
    this.monocleFlash = 0.55;
    this.cameraShake = Math.max(this.cameraShake, 0.18);

    this.audio.playSkiffLaunch();
    this.vfx.spawnClearDroplets(this.x, 0.25, 14, -this.facing * 3.5, 2.4, true);
    this.vfx.spawnRipple(this.x, 1.5, 0.72, 0.3);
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
    this.timeStop.rippleRadius = 0.02;
    this.timeStop.originWorldX = this.x + this.facing * 0.42;
    this.timeStop.originWorldY = this.y + 0.08;

    this.monocleFlash = 0.65;
    this.cameraShake = Math.max(this.cameraShake, 0.3);
    this.audio.playTimeStopTap();
    this.vfx.spawnCaneTapShockwave(this.timeStop.originWorldX);
  }

  private tryAqueousPhantomForm(): void {
    if (this.phantomCooldown > 0) return;

    this.phantomCooldown = this.phantomMaxCooldown;
    this.aqueousRemaining = this.aqueousDuration;
    this.monocleFlash = 0.5;
    this.audio.playAqueousPhantom();
    this.vfx.spawnClearDroplets(this.x, this.y + 1.0, 20, 0, 3.0, false);
    this.vfx.spawnRipple(this.x, 1.6, 0.78, 0.28);
  }

  // === MAIN PHYSICS STEP ===
  public update(
    dt: number,
    realElapsed: number,
    screenToWorld: (sx: number, sy: number) => [number, number]
  ): void {
    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.skiffCooldown > 0) this.skiffCooldown = Math.max(0, this.skiffCooldown - dt);
    if (this.timeStopCooldown > 0) this.timeStopCooldown = Math.max(0, this.timeStopCooldown - dt);
    if (this.phantomCooldown > 0) this.phantomCooldown = Math.max(0, this.phantomCooldown - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    if (this.monocleFlash > 0) this.monocleFlash = Math.max(0, this.monocleFlash - dt);

    // Time-Stop timer & delayed slash detonation
    if (this.timeStop.active) {
      this.timeStop.remaining -= dt;
      this.timeStop.strength = Math.min(1, this.timeStop.strength + dt * 6.5);
      this.timeStop.rippleRadius = Math.min(2.3, this.timeStop.rippleRadius + dt * 2.9);
      if (this.timeStop.remaining <= 0) {
        this.timeStop.active = false;
        this.timeStop.remaining = 0;
        const detonated = this.vfx.releaseFrozenSlashes();
        this.audio.playTimeStopResume(detonated > 0);
        if (detonated > 0) this.cameraShake = Math.max(this.cameraShake, 0.34);
      }
    } else if (this.timeStop.strength > 0) {
      this.timeStop.strength = Math.max(0, this.timeStop.strength - dt * 4.5);
    }

    // Q Ghostly Aqueous Phantom subtle clear droplet impacts from passing rain
    if (this.aqueousRemaining > 0) {
      this.aqueousRemaining = Math.max(0, this.aqueousRemaining - dt);
      if (this.location === 'exterior') {
        this.phantomDropTimer -= dt;
        if (this.phantomDropTimer <= 0) {
          this.phantomDropTimer = 0.16;
          this.vfx.spawnClearDroplets(
            this.x + (Math.random() - 0.5) * 0.45,
            this.y + 0.65 + Math.random() * 1.0,
            3,
            0,
            1.6,
            false
          );
        }
      }
    }

    // Safe 360° Ground-Clamped Mouse Aiming (strictly NaN-proof!)
    const [mwx, mwy] = screenToWorld(this.mouseScreenX, this.mouseScreenY);
    if (Number.isFinite(mwx) && Number.isFinite(mwy)) {
      const dx = mwx - this.x;
      const dy = mwy - (this.y + 1.25);
      let rawAngle = Math.atan2(dy, dx);
      if (!Number.isFinite(rawAngle)) rawAngle = Math.PI * 0.5;
      if (rawAngle < 0) rawAngle = dx >= 0 ? 0.04 : Math.PI - 0.04;
      this.umbrellaAimAngle = clamp(rawAngle, 0.04, Math.PI - 0.04);

      if (this.guardState !== 'closed' && Math.abs(dx) > 0.35) {
        this.facing = dx >= 0 ? 1 : -1;
      }
    }

    // Umbrella 0.22s windup -> Active Guard
    if (this.mouseRightDown && this.guardState === 'closed' && this.canEnterGuard()) {
      this.beginUmbrellaDeploy();
    }
    if (this.guardState === 'deploying') {
      this.guardWindupTimer += dt;
      if (this.guardWindupTimer >= this.guardWindupDuration) {
        this.guardState = 'active';
        this.monocleFlash = 0.42;
      }
    }

    const targetOpen =
      this.actionState === 'skiff'
        ? 1.0
        : this.guardState === 'active'
          ? 1.0
          : this.guardState === 'deploying'
            ? clamp(this.guardWindupTimer / this.guardWindupDuration, 0, 1)
            : 0.0;
    const openSpeed = this.actionState === 'heavy_thrust' ? 32 : 14;
    this.umbrellaOpenAmount = lerp(this.umbrellaOpenAmount, targetOpen, Math.min(1, dt * openSpeed));

    const bounds = getBounds(this.location);
    const moveDir =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    if (this.actionState === 'skiff') {
      // Short Controlled Round-Trip Umbrella Skiff: Forward -> Poised Pivot -> Exact Automatic Return!
      this.actionTimer += dt;
      const forwardEnd = 0.46;
      const turnEnd = 0.56;
      const prevX = this.x;

      if (this.actionTimer <= forwardEnd) {
        this.skiffPhase = 'forward';
        const t = this.actionTimer / forwardEnd;
        this.x = lerp(this.skiffStartX, this.skiffApexX, 1 - Math.pow(1 - t, 2.3));
      } else if (this.actionTimer <= turnEnd) {
        this.skiffPhase = 'turn';
        this.x = this.skiffApexX;
      } else if (this.actionTimer < this.actionDuration) {
        this.skiffPhase = 'return';
        const t = (this.actionTimer - turnEnd) / (this.actionDuration - turnEnd);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.x = lerp(this.skiffApexX, this.skiffStartX, ease);
      } else {
        this.x = this.skiffStartX;
        this.skiffPhase = 'none';
        this.actionState = 'idle';
        this.vx = 0;
      }
      this.vx = (this.x - prevX) / Math.max(0.001, dt);
      this.y = Math.sin(clamp(this.actionTimer / this.actionDuration, 0, 1) * Math.PI) * 0.22;
      this.vy = 0;
      this.isGrounded = true;

      this.skiffWakeTimer -= dt;
      if (this.skiffWakeTimer <= 0 && this.actionState === 'skiff') {
        this.skiffWakeTimer = 0.05;
        const wDir = this.skiffPhase === 'return' ? this.facing : -this.facing;
        this.vfx.spawnClearDroplets(this.x + wDir * 0.4, 0.16, 4, wDir * 2.8, 1.5, true);
        this.vfx.spawnRipple(this.x, 1.05, 0.52, 0.24);
      }
    } else if (this.actionState === 'dodge') {
      this.actionTimer += dt;
      const p = clamp(this.actionTimer / this.actionDuration, 0, 1);
      this.vx = lerp(this.facing * 17.2, this.facing * 5.0, p);
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.vy -= 22 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.isGrounded = true; }

      this.dodgeStreamTimer -= dt;
      if (this.dodgeStreamTimer <= 0) {
        this.dodgeStreamTimer = 0.028;
        this.vfx.spawnDodgeRainCluster(this.x, this.y, this.facing);
      }
      if (!this.dodgeReformed && this.actionTimer >= this.actionDuration - 0.07) {
        this.dodgeReformed = true;
        this.vfx.spawnClearDroplets(this.x, this.y + 0.7, 14, 0, 2.4, false);
      }
      if (this.actionTimer >= this.actionDuration) {
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'timestop_cast') {
      this.actionTimer += dt;
      this.vx = lerp(this.vx, 0, dt * 14);
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);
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
      this.vx = lerp(this.vx, 0, dt * (this.actionState === 'heavy_thrust' ? 5.2 : 8.2));
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);
      if (this.actionTimer >= this.actionDuration) {
        if (this.queuedAttack) this.executeComboHit();
        else this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else {
      const isGuarding = this.guardState !== 'closed';
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.8 : 6.0) : 7.6;
      const accel = this.isGrounded ? 10.5 : 6.0;
      this.vx = lerp(this.vx, moveDir * maxSpeed, Math.min(1, dt * accel));
      if (Math.abs(this.vx) < 0.05 && moveDir === 0) this.vx = 0;

      if (!isGuarding && moveDir !== 0) this.facing = moveDir > 0 ? 1 : -1;

      if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
        this.vy = 11.4;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        const mat = getFloorMaterial(this.location, this.x);
        this.audio.playJump(mat === 'cobble');
        if (mat === 'cobble') this.vfx.spawnRipple(this.x, 0.95, 0.56, 0.25);
      }

      const openEnough = this.guardState === 'active' || this.umbrellaOpenAmount > 0.55;
      this.isGliding = !this.isGrounded && this.vy < 0 && openEnough;

      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);
    }

    if (['idle', 'walk', 'jump', 'fall', 'glide'].includes(this.actionState)) {
      if (!this.isGrounded) {
        this.actionState = this.isGliding ? 'glide' : this.vy > 0 ? 'jump' : 'fall';
      } else {
        this.actionState = Math.abs(this.vx) > 0.35 ? 'walk' : 'idle';
      }
    }

    // Stride animation phase & wet cobblestone boot splashes
    if (this.isGrounded && Math.abs(this.vx) > 0.5) {
      this.walkPhase += dt * Math.abs(this.vx) * 1.35;
      if (this.actionState === 'walk') {
        this.footstepTimer -= dt * (Math.abs(this.vx) / 7.2);
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.34;
          const mat = getFloorMaterial(this.location, this.x);
          this.audio.playFootstep(mat);
          if (this.location === 'exterior' && mat === 'cobble') {
            this.vfx.spawnRipple(this.x, 0.58, 0.5, 0.22);
            this.vfx.spawnClearDroplets(this.x, 0.06, 3, -this.facing * 0.8, 1.1, false);
          }
        }
      }
    }

    // Spring-damper coat-tail cloth physics
    const targetTail =
      clamp(-this.vx * this.facing * 0.075, -0.82, 0.42) +
      (this.isGliding ? -0.45 : 0) +
      (this.actionState === 'heavy_thrust' ? -0.58 : 0) +
      Math.sin(realElapsed * 4.4) * 0.055;
    const force = (targetTail - this.tailAngle) * 34 - this.tailVel * 7.2;
    this.tailVel += force * dt;
    this.tailAngle += this.tailVel * dt;
  }

  private integrateGravityFlatGround(dt: number): void {
    if (this.isGliding) {
      this.vy = Math.max(-2.1, this.vy - 9.5 * dt);
    } else {
      this.vy = Math.max(-24, this.vy - 28.5 * dt);
    }
    this.y += this.vy * dt;

    if (this.y <= 0) {
      const wasAirborne = !this.isGrounded;
      const impact = Math.abs(this.vy);
      this.y = 0;
      this.vy = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0.11;

      if (wasAirborne && impact > 3.5) {
        const mat = getFloorMaterial(this.location, this.x);
        this.audio.playFootstep(mat, 1.25);
        if (this.location === 'exterior' && mat === 'cobble') {
          this.vfx.spawnRipple(this.x, 0.95, 0.56, 0.26);
          this.vfx.spawnClearDroplets(this.x, 0.08, 7, 0, 1.8, false);
        }
      }
    } else {
      this.isGrounded = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
  }

  private canEnterGuard(): boolean {
    return (
      this.actionState !== 'dodge' &&
      this.actionState !== 'skiff' &&
      this.actionState !== 'timestop_cast' &&
      this.actionState !== 'heavy_thrust'
    );
  }

  public toRenderParams(realElapsed: number): GlennRenderParams {
    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      action: this.actionState,
      actionTimer: this.actionTimer,
      actionDuration: this.actionDuration,
      guardState: this.guardState,
      umbrellaOpenAmount: this.umbrellaOpenAmount,
      umbrellaAimAngle: this.umbrellaAimAngle,
      isGrounded: this.isGrounded,
      isGliding: this.isGliding,
      isDissolvedDodge: this.isDissolvedDodge,
      isPhantom: this.aqueousRemaining > 0,
      skiffPhase: this.skiffPhase,
      walkPhase: this.walkPhase,
      tailAngle: this.tailAngle,
      monocleFlash: this.monocleFlash,
      realElapsed,
    };
  }
}
