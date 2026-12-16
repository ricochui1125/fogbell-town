import {
  CharacterActionState,
  KeybindMap,
  LocationId,
  SkillCooldownInfo,
  UmbrellaGuardState,
  ZoneDef,
} from '../types/game';
import {
  getBounds,
  getFloorMaterial,
  getZoneAtX,
} from '../world/WorldLayout';
import { DEFAULT_KEYBINDS } from '../config/SettingsStore';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennRenderParams, RimLightInfo } from './GlennRig';

export interface TimeStopState {
  active: boolean;
  remaining: number;
  duration: number;
  strength: number;
  rippleRadius: number;
  originWorldX: number;
  originWorldY: number;
}

const DEFAULT_RIM: RimLightInfo = {
  dirX: -0.6,
  intensity: 0.55,
  color: [255, 198, 108],
};

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Responsive 2.5D AAA Soulslike Controller for Glenn Winston (格伦·温斯顿):
 * - Smooth volumetric 3/4 Turn-Around Pivot (`turnBlend`) when reversing Left/Right
 * - Jump Anticipation (`0.055s` coil) -> Ascent/Apex/Descent cloth lift -> Weighted Landing Cushion
 * - 3-Hit Diagonal Combo with kinetic hit-stop (`~45ms`), Guard Impact Recoil, Heavy Fencing Lunge & Hurt Stagger
 * - Extended Player-Controlled `S` Inverted Open-Umbrella Pogo-Skiff Ride (`4.8s` duration, `30s` CD):
 *     Player freely steers Left (`A`) and Right (`D`) with dynamic facing & lean (NO automatic forward-and-return!)
 * - `SPACE` Water-Shift Dodge (puddle splash SFX + clear rainwater cluster + i-frames)
 * - `E` Deliberate `0.50s` Umbrella-Tip Stomp Time Stop (single solid heavy knock + 3s monochrome world freeze)
 * - `Q` `50%` Opacity Full-Color Phantom (`120s` CD, `6s` duration)
 */
export class GlennController {
  public location: LocationId = 'exterior';
  public x = 200.5; // Starts poised gracefully beside Sanctum Cathedral warm amber stained glass!
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = -1;

  // Volumetric 3/4 turn-around pivot state (NEVER flips like a flat paper sticker!)
  private turnBlend = -1;
  private turnWhip = 0;

  public hpSeals = 3;
  public readonly maxHpSeals = 3;

  public isGrounded = true;
  public isGliding = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landingTimer = 0;
  private readonly landingDuration = 0.16;
  private footstepTimer = 0;
  private walkPhase = 0;

  public actionState: CharacterActionState = 'idle';
  private actionTimer = 0;
  private actionDuration = 0;

  // AAA kinetic feedback: ~45ms hit-stop, guard recoil & hurt stagger
  private hitStopTimer = 0;
  private guardRecoilTimer = 0;
  private readonly guardRecoilDuration = 0.22;
  private hurtAmount = 0;
  private hitStopPulseFired = false;

  // 3-Hit Combo
  private comboStep = 0;
  private comboResetTimer = 0;
  private queuedAttack = false;

  // Open Umbrella Guard
  public guardState: UmbrellaGuardState = 'closed';
  public readonly guardWindupDuration = 0.22;
  private guardWindupTimer = 0;
  public umbrellaOpenAmount = 0;
  public umbrellaAimAngle = Math.PI * 0.5;

  // SPACE Water-Shift Dodge
  public readonly dodgeMaxCooldown = 0.5;
  public dodgeCooldown = 0;
  private dodgeStreamTimer = 0;
  private dodgeReformed = false;

  // S Extended Player-Controlled Umbrella Pogo-Skiff Ride (4.8s duration, 30s CD, A/D steering!)
  public readonly skiffMaxCooldown = 30;
  public readonly skiffDuration = 4.8;
  public skiffCooldown = 0;
  private skiffLean = 0;
  private skiffWakeTimer = 0;
  private customBounds: { xMin: number; xMax: number } | null = null;

  // E Deliberate Umbrella Stomp Time Stop (60s CD, 0.50s stomp -> 3s monochrome freeze)
  public readonly timeStopMaxCooldown = 60;
  public timeStopCooldown = 0;
  private stompImpactTriggered = false;
  public readonly timeStop: TimeStopState = {
    active: false,
    remaining: 0,
    duration: 3.0,
    strength: 0,
    rippleRadius: 0,
    originWorldX: 200.5,
    originWorldY: 0,
  };

  // Q 50% Opacity Full-Color Phantom Form (120s CD, 6s phase)
  public readonly phantomMaxCooldown = 120;
  public phantomCooldown = 0;
  public readonly aqueousDuration = 6.0;
  public aqueousRemaining = 0;
  private phantomDropTimer = 0;

  // Cloth physics & camera feedback
  private tailAngle = 0;
  private tailVel = 0;
  private coatLift = 0;
  private monocleFlash = 0;
  public cameraShake = 0;

  // Input state & dynamic keybinds
  private keybinds: KeybindMap = { ...DEFAULT_KEYBINDS };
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

  public setKeybinds(kb: KeybindMap): void {
    this.keybinds = { ...kb };
  }

  public setViewWidthMeters(_wMeters: number): void {
    // Kept for interface compatibility; S skiff is now freely player-steered for 4.8s!
  }

  public setActiveBounds(bounds: { xMin: number; xMax: number } | null): void {
    this.customBounds = bounds;
    if (bounds) {
      this.x = clamp(this.x, bounds.xMin, bounds.xMax);
    }
  }

  private getActiveBounds(): { xMin: number; xMax: number } {
    return this.customBounds ?? getBounds(this.location);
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

  public triggerHitStop(durationSec = 0.045): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  public getSkillCooldowns(): SkillCooldownInfo[] {
    return [
      {
        action: 'dodge',
        cooldown: this.dodgeCooldown,
        maxCooldown: this.dodgeMaxCooldown,
        activeRemaining: this.actionState === 'dodge' ? Math.max(0, this.actionDuration - this.actionTimer) : 0,
        activeDuration: 0.36,
      },
      {
        action: 'skiff',
        cooldown: this.skiffCooldown,
        maxCooldown: this.skiffMaxCooldown,
        activeRemaining: this.actionState === 'skiff' ? Math.max(0, this.actionDuration - this.actionTimer) : 0,
        activeDuration: this.skiffDuration,
      },
      {
        action: 'timeStop',
        cooldown: this.timeStopCooldown,
        maxCooldown: this.timeStopMaxCooldown,
        activeRemaining: this.timeStop.active ? this.timeStop.remaining : 0,
        activeDuration: this.timeStop.duration,
      },
      {
        action: 'phantom',
        cooldown: this.phantomCooldown,
        maxCooldown: this.phantomMaxCooldown,
        activeRemaining: this.aqueousRemaining,
        activeDuration: this.aqueousDuration,
      },
    ];
  }

  public triggerSkill(action: 'dodge' | 'skiff' | 'timeStop' | 'phantom'): void {
    if (action === 'dodge') this.tryClearRainwaterDodge();
    else if (action === 'skiff') this.tryControllableUmbrellaSkiff();
    else if (action === 'timeStop') this.tryCaneTapTimeStop();
    else if (action === 'phantom') this.tryAqueousPhantomForm();
  }

  /**
   * Handles incoming enemy/boss strikes cleanly:
   * - Invincible / Q Phantom: passes harmlessly with water droplet impact ripple
   * - Active Umbrella Guard: blocks/deflects with ~45ms hit-stop + braced Guard Impact Recoil!
   * - Vulnerable (including 0.01s before umbrella finishes opening!): interrupts deploy, shatters 1 Silver Pocket-Watch HP seal, triggers Hurt Stagger!
   */
  public applyIncomingHit(fromDirection?: 1 | -1): boolean {
    if (this.isInvincible) {
      if (this.aqueousRemaining > 0) {
        this.vfx.spawnClearDroplets(this.x, this.y + 1.05, 16, 0, 2.8, false);
        this.vfx.spawnRipple(this.x, 1.15, 0.55, 0.34);
      }
      return false;
    }
    if (this.guardState === 'active') {
      this.guardRecoilTimer = this.guardRecoilDuration;
      this.triggerHitStop(0.045);
      this.vx -= this.facing * 2.8;
      this.cameraShake = Math.max(this.cameraShake, 0.16);
      this.audio.playGuardBlock();
      this.vfx.spawnClearDroplets(this.x + this.facing * 0.75, this.y + 1.25, 14, this.facing * 3.2, 2.4, false);
      return false;
    }
    if (this.guardState === 'deploying') {
      this.guardState = 'closed';
      this.guardWindupTimer = 0;
    }

    this.hpSeals = Math.max(0, this.hpSeals - 1);
    this.actionState = 'hurt';
    this.actionTimer = 0;
    this.actionDuration = 0.38;
    this.hurtAmount = 1.0;
    this.isGliding = false;
    const knockDir = fromDirection ?? -this.facing;
    this.vx = knockDir * 5.6;
    this.triggerHitStop(0.045);
    this.cameraShake = Math.max(this.cameraShake, 0.38);
    this.audio.playHurt();
    this.vfx.spawnClearDroplets(this.x, this.y + 1.1, 10, knockDir * 2.4, 2.0, false);
    return true;
  }

  public restoreFullSeals(): void {
    this.hpSeals = this.maxHpSeals;
  }

  public moveToLocation(newLoc: LocationId, targetX: number, boundsOverride?: { xMin: number; xMax: number } | null): void {
    this.location = newLoc;
    this.customBounds = boundsOverride ?? null;
    const b = this.getActiveBounds();
    this.x = clamp(targetX, b.xMin, b.xMax);
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.isGliding = false;
    this.actionState = 'idle';
    this.actionTimer = 0;
    this.skiffLean = 0;
    this.landingTimer = 0;
  }

  private setFacing(next: 1 | -1): void {
    if (this.facing !== next) {
      this.facing = next;
      // Trigger dedicated volumetric turn-around coat-tail whip!
      this.turnWhip = next * 1.0;
      this.tailVel += -next * 6.5;
    }
  }

  // === INPUTS ===
  public onKeyDown(code: string): void {
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === this.keybinds.jump || code === 'ArrowUp') {
      this.jumpBufferTimer = 0.13;
    } else if (code === this.keybinds.dodge) {
      this.tryClearRainwaterDodge();
    } else if (code === this.keybinds.skiff) {
      this.tryControllableUmbrellaSkiff();
    } else if (code === this.keybinds.timeStop) {
      this.tryCaneTapTimeStop();
    } else if (code === this.keybinds.phantom) {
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

  private isLeftHeld(): boolean {
    return this.keys.has(this.keybinds.moveLeft) || this.keys.has('ArrowLeft');
  }

  private isRightHeld(): boolean {
    return this.keys.has(this.keybinds.moveRight) || this.keys.has('ArrowRight');
  }

  // === COMBAT & SKILLS ===
  private beginUmbrellaDeploy(): void {
    if (
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'dodge' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.guardState === 'closed') {
      this.guardState = 'deploying';
      this.guardWindupTimer = 0;
      this.audio.playUmbrellaOpen();
    }
  }

  private tryClearRainwaterDodge(): void {
    if (
      this.dodgeCooldown > 0 ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.isLeftHeld()) this.setFacing(-1);
    else if (this.isRightHeld()) this.setFacing(1);

    this.dodgeCooldown = this.dodgeMaxCooldown;
    this.dodgeReformed = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.36;
    this.vx = this.facing * 16.8;
    this.vy = Math.max(this.vy, 0);

    // Realistic stepping-in-a-water-puddle splash SFX!
    this.audio.playWaterShift();
    this.vfx.spawnDodgeRainCluster(this.x, this.y, this.facing);
  }

  private trySweepAttack(): void {
    if (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'heavy_thrust' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.actionState === 'attack1' || this.actionState === 'attack2' || this.actionState === 'attack3') {
      if (this.actionTimer > this.actionDuration * 0.3) this.queuedAttack = true;
      return;
    }
    this.executeComboHit();
  }

  private executeComboHit(): void {
    if (this.isLeftHeld()) this.setFacing(-1);
    else if (this.isRightHeld()) this.setFacing(1);

    this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
    this.comboResetTimer = 1.05;
    this.queuedAttack = false;
    this.guardState = 'closed';
    this.isGliding = false;
    this.hitStopPulseFired = false;

    this.actionState = this.comboStep === 1 ? 'attack1' : this.comboStep === 2 ? 'attack2' : 'attack3';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.44 : 0.33;
    this.vx = this.facing * (this.comboStep === 3 ? 7.8 : 5.6);

    // Fast badminton-racket / rigid whip sweep SFX!
    this.audio.playSlash(this.comboStep === 3 ? 1.15 : 0.96 + this.comboStep * 0.07);
    this.vfx.spawnSweepSlash(this.x, this.y, this.facing, this.comboStep, false, this.timeStop.active);
    if (this.comboStep === 3) this.cameraShake = Math.max(this.cameraShake, 0.14);
  }

  private trySnapShutHeavyThrust(): void {
    if (
      this.actionState === 'dodge' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'heavy_thrust' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    this.guardState = 'closed';
    this.umbrellaOpenAmount = 0;
    this.isGliding = false;
    this.hitStopPulseFired = false;

    this.actionState = 'heavy_thrust';
    this.actionTimer = 0;
    this.actionDuration = 0.46;
    this.vx = this.facing * 15.0;
    this.monocleFlash = 0.55;
    this.cameraShake = Math.max(this.cameraShake, 0.24);

    this.audio.playSnapShutHeavyThrust();
    this.vfx.spawnSweepSlash(this.x, this.y, this.facing, 3, true, this.timeStop.active);
    this.vfx.spawnRipple(this.x + this.facing * 1.1, 1.35, 0.68, 0.3);
  }

  /**
   * REQUIREMENT #2 (S Skill): Extended Player-Controlled Umbrella Pogo-Skiff Ride (~4.8s, 30s CD)!
   * - NO automatic forward-and-back path!
   * - Player freely steers Left (A) and Right (D), turning Glenn's facing & lean dynamically!
   */
  private tryControllableUmbrellaSkiff(): void {
    if (
      this.skiffCooldown > 0 ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'skiff' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.isLeftHeld()) this.setFacing(-1);
    else if (this.isRightHeld()) this.setFacing(1);

    this.skiffCooldown = this.skiffMaxCooldown;
    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = this.skiffDuration; // 4.8 seconds of full player-controlled pogo-skiff riding!
    this.vx = this.facing * 8.2;
    this.skiffLean = this.facing * 0.65;
    this.monocleFlash = 0.48;
    this.cameraShake = Math.max(this.cameraShake, 0.14);

    this.audio.playSkiffLaunch();
    this.vfx.spawnSkiffAirCurrent(this.x, 0.24, this.facing);
    this.vfx.spawnRipple(this.x, 1.4, 0.7, 0.28);
  }

  /**
   * REQUIREMENT #4 (E Skill): Readable 0.50s umbrella-tip stomp -> Single Solid Heavy Knock + 3s Time Stop!
   */
  private tryCaneTapTimeStop(): void {
    if (
      this.timeStopCooldown > 0 ||
      this.timeStop.active ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'hurt'
    ) {
      return;
    }

    this.timeStopCooldown = this.timeStopMaxCooldown;
    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'timestop_cast';
    this.actionTimer = 0;
    this.actionDuration = 0.76;
    this.stompImpactTriggered = false;
    this.vx *= 0.18;
    this.monocleFlash = 0.55;
  }

  private tryAqueousPhantomForm(): void {
    if (this.phantomCooldown > 0) return;

    this.phantomCooldown = this.phantomMaxCooldown;
    this.aqueousRemaining = this.aqueousDuration;
    this.monocleFlash = 0.45;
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
    if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (this.guardRecoilTimer > 0) this.guardRecoilTimer = Math.max(0, this.guardRecoilTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    if (this.monocleFlash > 0) this.monocleFlash = Math.max(0, this.monocleFlash - dt);

    // Kinetic ~45ms hit-stop pause (顿帧) freezes Glenn's action frames briefly for crisp AAA strike weight!
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Smooth volumetric 3/4 turn-around pivot (`turnBlend` sweeps -1 <-> +1 over ~0.15s!)
    const turnDiff = this.facing - this.turnBlend;
    if (Math.abs(turnDiff) > 0.002) {
      const step = Math.sign(turnDiff) * Math.min(Math.abs(turnDiff), dt * 13.5);
      this.turnBlend = clamp(this.turnBlend + step, -1, 1);
    } else {
      this.turnBlend = this.facing;
    }
    this.turnWhip = lerp(this.turnWhip, 0, Math.min(1, dt * 8.5));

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

    // Q 50% Full-Color Phantom subtle water droplets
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

    // Safe 360° Ground-Clamped Mouse Aiming
    const [mwx, mwy] = screenToWorld(this.mouseScreenX, this.mouseScreenY);
    if (Number.isFinite(mwx) && Number.isFinite(mwy)) {
      const dx = mwx - this.x;
      const dy = mwy - (this.y + 1.25);
      let rawAngle = Math.atan2(dy, dx);
      if (!Number.isFinite(rawAngle)) rawAngle = Math.PI * 0.5;
      if (rawAngle < 0) rawAngle = dx >= 0 ? 0.04 : Math.PI - 0.04;
      this.umbrellaAimAngle = clamp(rawAngle, 0.04, Math.PI - 0.04);

      if (this.guardState !== 'closed' && Math.abs(dx) > 0.35) {
        this.setFacing(dx >= 0 ? 1 : -1);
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
        this.monocleFlash = 0.38;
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

    const bounds = this.getActiveBounds();
    const moveDir = (this.isRightHeld() ? 1 : 0) - (this.isLeftHeld() ? 1 : 0);

    // =========================================================================
    // STATE MACHINE
    // =========================================================================
    if (this.actionState === 'hurt') {
      this.actionTimer += dt;
      this.hurtAmount = Math.max(0, 1 - this.actionTimer / this.actionDuration);
      this.vx = lerp(this.vx, 0, Math.min(1, dt * 7.5));
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);
      if (this.actionTimer >= this.actionDuration) {
        this.hurtAmount = 0;
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'skiff') {
      // REQUIREMENT #2: Extended 4.8s Player-Controlled Inverted Open-Umbrella Pogo-Skiff Ride!
      // Steer Left (`A`) -> face Left + lean Left; Steer Right (`D`) -> face Right + lean Right; release -> poised coast!
      this.actionTimer += dt;
      const skiffMaxSpeed = 10.6;
      if (moveDir !== 0) {
        this.setFacing(moveDir > 0 ? 1 : -1);
        this.vx = lerp(this.vx, moveDir * skiffMaxSpeed, Math.min(1, dt * 7.2));
        this.skiffLean = lerp(this.skiffLean, moveDir, Math.min(1, dt * 8.5));
      } else {
        // Gracefully decelerates to a poised hover-coast when no directional key is held
        this.vx = lerp(this.vx, 0, Math.min(1, dt * 3.8));
        this.skiffLean = lerp(this.skiffLean, 0, Math.min(1, dt * 6.0));
      }

      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.y = 0; // Smooth level hover glide above wet cobblestones — ZERO bouncing!
      this.vy = 0;
      this.isGrounded = true;

      this.skiffWakeTimer -= dt;
      if (this.skiffWakeTimer <= 0 && Math.abs(this.vx) > 1.2) {
        this.skiffWakeTimer = 0.055;
        const travelDir: 1 | -1 = this.vx >= 0 ? 1 : -1;
        this.vfx.spawnSkiffAirCurrent(this.x, 0.22, travelDir);
        this.vfx.spawnRipple(this.x, 1.05, 0.52, 0.24);
      }

      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.skiffLean = 0;
        this.landingTimer = this.landingDuration * 0.85; // graceful dismount landing cushion!
        const mat = getFloorMaterial(this.location, this.x);
        this.audio.playFootstep(mat, 1.15);
        if (this.location === 'exterior' && mat === 'cobble') {
          this.vfx.spawnRipple(this.x, 0.9, 0.52, 0.25);
        }
      }
    } else if (this.actionState === 'dodge') {
      this.actionTimer += dt;
      const p = clamp(this.actionTimer / this.actionDuration, 0, 1);
      this.vx = lerp(this.facing * 17.2, this.facing * 5.0, p);
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.vy -= 22 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
        this.isGrounded = true;
      }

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
      this.vx = lerp(this.vx, 0, dt * 12);
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);

      // Exact 0.50s solid umbrella-tip ground knock -> 3s world-frozen grayscale Time Stop!
      if (!this.stompImpactTriggered && this.actionTimer >= 0.5) {
        this.stompImpactTriggered = true;
        this.timeStop.active = true;
        this.timeStop.remaining = this.timeStop.duration;
        this.timeStop.rippleRadius = 0.02;
        this.timeStop.originWorldX = this.x + this.facing * 0.4;
        this.timeStop.originWorldY = this.y + 0.04;

        this.monocleFlash = 0.65;
        this.cameraShake = Math.max(this.cameraShake, 0.36);
        this.audio.playTimeStopTap();
        this.vfx.spawnCaneTapShockwave(this.timeStop.originWorldX);
      }

      if (this.actionTimer >= this.actionDuration) {
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'jump_anticipation') {
      // Crisp 0.055s athletic knee-bend crouch spring before launching skyward!
      this.actionTimer += dt;
      this.vx = lerp(this.vx, moveDir * 5.2, Math.min(1, dt * 8));
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      if (moveDir !== 0) this.setFacing(moveDir > 0 ? 1 : -1);

      if (this.actionTimer >= this.actionDuration) {
        this.vy = 11.6;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.actionState = 'jump';
        this.actionTimer = 0;
        this.coatLift = -0.7; // Coat flares downward cleanly on launch!
        const mat = getFloorMaterial(this.location, this.x);
        this.audio.playJump(mat === 'cobble');
        if (mat === 'cobble') {
          this.vfx.spawnRipple(this.x, 1.0, 0.58, 0.28);
          this.vfx.spawnClearDroplets(this.x, 0.06, 5, 0, 1.5, false);
        }
      }
    } else if (
      this.actionState === 'attack1' ||
      this.actionState === 'attack2' ||
      this.actionState === 'attack3' ||
      this.actionState === 'heavy_thrust'
    ) {
      this.actionTimer += dt;
      // Subtle ~42ms kinetic strike-peak hit-stop feel on Finisher (Hit 3) and Heavy Fencing Lunge!
      const peakRatio = this.actionState === 'heavy_thrust' ? 0.34 : 0.38;
      if (
        !this.hitStopPulseFired &&
        (this.actionState === 'attack3' || this.actionState === 'heavy_thrust') &&
        this.actionTimer >= this.actionDuration * peakRatio
      ) {
        this.hitStopPulseFired = true;
        this.triggerHitStop(0.042);
      }

      this.vx = lerp(this.vx, 0, dt * (this.actionState === 'heavy_thrust' ? 5.2 : 8.2));
      this.x = clamp(this.x + this.vx * dt, bounds.xMin, bounds.xMax);
      this.integrateGravityFlatGround(dt);
      if (this.actionTimer >= this.actionDuration) {
        if (this.queuedAttack) this.executeComboHit();
        else this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else {
      const isGuarding = this.guardState !== 'closed';
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.8 : 6.0) : 6.8;
      const accel = this.isGrounded ? 9.5 : 6.0;
      this.vx = lerp(this.vx, moveDir * maxSpeed, Math.min(1, dt * accel));
      if (Math.abs(this.vx) < 0.05 && moveDir === 0) this.vx = 0;

      if (!isGuarding && moveDir !== 0) this.setFacing(moveDir > 0 ? 1 : -1);

      if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
        this.jumpBufferTimer = 0;
        if (this.isGrounded) {
          // Grounded jump: brief 0.055s athletic launch anticipation crouch!
          this.actionState = 'jump_anticipation';
          this.actionTimer = 0;
          this.actionDuration = 0.055;
        } else {
          // Coyote-time midair jump: instant launch
          this.vy = 11.6;
          this.isGrounded = false;
          this.coyoteTimer = 0;
          const mat = getFloorMaterial(this.location, this.x);
          this.audio.playJump(mat === 'cobble');
        }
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
        this.actionState = Math.abs(this.vx) > 0.3 ? 'walk' : 'idle';
      }
    }

    // Aristocratic stride cadence & subtle wet cobblestone splashes
    if (this.isGrounded && Math.abs(this.vx) > 0.4) {
      this.walkPhase += dt * Math.abs(this.vx) * 1.08;
      if (this.actionState === 'walk') {
        this.footstepTimer -= dt * (Math.abs(this.vx) / 6.8);
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.4;
          const mat = getFloorMaterial(this.location, this.x);
          this.audio.playFootstep(mat);
          if (this.location === 'exterior' && mat === 'cobble') {
            this.vfx.spawnRipple(this.x, 0.55, 0.5, 0.22);
            this.vfx.spawnClearDroplets(this.x, 0.05, 3, -this.facing * 0.8, 1.0, false);
          }
        }
      }
    }

    // Spring-damper coat-tail & vertical jump/fall billow physics!
    const targetTail =
      clamp(-this.vx * this.facing * 0.085, -0.92, 0.42) +
      (this.isGliding ? -0.48 : 0) +
      (this.actionState === 'heavy_thrust' ? -0.6 : 0) +
      this.turnWhip * -0.45 +
      Math.sin(realElapsed * 3.8) * 0.045;
    const force = (targetTail - this.tailAngle) * 32 - this.tailVel * 7.2;
    this.tailVel += force * dt;
    this.tailAngle += this.tailVel * dt;

    // Vertical cloth lift: flares downward on ascent (-), billows upward on descent (+)
    const targetCoatLift = !this.isGrounded
      ? clamp(-this.vy * 0.075, -0.68, 0.85) + (this.isGliding ? 0.28 : 0)
      : this.landingTimer > 0
        ? Math.sin((this.landingTimer / this.landingDuration) * Math.PI) * 0.32
        : 0;
    this.coatLift = lerp(this.coatLift, targetCoatLift, Math.min(1, dt * 10));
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

      if (wasAirborne && impact > 2.8) {
        // Weighted knee-bend landing cushion!
        this.landingTimer = this.landingDuration * clamp(impact / 11, 0.55, 1.0);
        const mat = getFloorMaterial(this.location, this.x);
        this.audio.playFootstep(mat, 1.28);
        if (this.location === 'exterior' && mat === 'cobble') {
          this.vfx.spawnRipple(this.x, 1.0, 0.58, 0.28);
          this.vfx.spawnClearDroplets(this.x, 0.08, 8, 0, 1.9, false);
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
      this.actionState !== 'heavy_thrust' &&
      this.actionState !== 'hurt'
    );
  }

  public toRenderParams(realElapsed: number, rimLight: RimLightInfo = DEFAULT_RIM): GlennRenderParams {
    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      turnBlend: this.turnBlend,
      turnWhip: this.turnWhip,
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
      skiffLean: this.skiffLean,
      landingAmount: this.landingDuration > 0 ? clamp(this.landingTimer / this.landingDuration, 0, 1) : 0,
      guardRecoil: this.guardRecoilDuration > 0 ? clamp(this.guardRecoilTimer / this.guardRecoilDuration, 0, 1) : 0,
      hurtAmount: this.hurtAmount,
      hitStopActive: this.hitStopTimer > 0,
      coatLift: this.coatLift,
      walkPhase: this.walkPhase,
      tailAngle: this.tailAngle,
      monocleFlash: this.monocleFlash,
      realElapsed,
      rimLight,
    };
  }
}
