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
import { GlennRenderParams } from './GlennRig';

export interface TimeStopState {
  active: boolean;
  remaining: number;
  duration: number;
  strength: number;
  rippleRadius: number;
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
 * - Fully rebindable keybinds via Settings + clickable skill bar triggers
 * - Preserves SPACE Water-Shift Dodge, i-frames & clear rainwater cluster
 * - Refined S Umbrella Skiff Dash: glides ~52% of screen width forward -> smooth return (30s CD), clean air-current trails
 * - Deliberate E Cane-Tap Time Stop: 0.48s readable umbrella lift & cobblestone ground-stomp before triggering loud THUD + 3s monochrome world freeze (60s CD)
 * - Fast badminton-racket whip attacks on Left Click & 360° ground-clamped umbrella guard on Hold Right Click
 */
export class GlennController {
  public location: LocationId = 'exterior';
  public x = 200.5; // Starts poised gracefully beside Sanctum Cathedral stained glass (matching reference composition!)
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = -1;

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

  // S Refined Round-Trip Umbrella Skiff (~50-55% screen width forward -> smooth return, 30s CD)
  public readonly skiffMaxCooldown = 30;
  public skiffCooldown = 0;
  private skiffStartX = 0;
  private skiffApexX = 0;
  private skiffPhase: 'forward' | 'turn' | 'return' | 'none' = 'none';
  private skiffWakeTimer = 0;
  private viewWidthMeters = 22.0;
  private customBounds: { xMin: number; xMax: number } | null = null;

  // E Deliberate Umbrella Stomp Time Stop (60s CD, 0.50s readable stomp -> 3s freeze)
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

  // Cloth & camera feedback
  private tailAngle = 0;
  private tailVel = 0;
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

  public setViewWidthMeters(wMeters: number): void {
    if (Number.isFinite(wMeters) && wMeters > 6) {
      this.viewWidthMeters = wMeters;
    }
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
        activeDuration: 1.85,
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
    else if (action === 'skiff') this.tryRoundTripUmbrellaSkiff();
    else if (action === 'timeStop') this.tryCaneTapTimeStop();
    else if (action === 'phantom') this.tryAqueousPhantomForm();
  }

  public applyIncomingHit(): boolean {
    if (this.isInvincible) {
      if (this.aqueousRemaining > 0) {
        this.vfx.spawnClearDroplets(this.x, this.y + 1.05, 16, 0, 2.8, false);
        this.vfx.spawnRipple(this.x, 1.15, 0.55, 0.34);
      }
      return false;
    }
    if (this.guardState === 'active') {
      this.audio.playSlash(1.25);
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
    this.skiffPhase = 'none';
  }

  // === INPUTS (DYNAMIC KEYBIND MAPPING!) ===
  public onKeyDown(code: string): void {
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === this.keybinds.jump || code === 'ArrowUp') {
      this.jumpBufferTimer = 0.13;
    } else if (code === this.keybinds.dodge) {
      this.tryClearRainwaterDodge();
    } else if (code === this.keybinds.skiff) {
      this.tryRoundTripUmbrellaSkiff();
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
    if (this.isLeftHeld()) this.facing = -1;
    else if (this.isRightHeld()) this.facing = 1;

    this.dodgeCooldown = this.dodgeMaxCooldown;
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
      if (this.actionTimer > this.actionDuration * 0.32) this.queuedAttack = true;
      return;
    }
    this.executeComboHit();
  }

  private executeComboHit(): void {
    if (this.isLeftHeld()) this.facing = -1;
    else if (this.isRightHeld()) this.facing = 1;

    this.comboStep = this.comboResetTimer > 0 ? (this.comboStep % 3) + 1 : 1;
    this.comboResetTimer = 1.05;
    this.queuedAttack = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = this.comboStep === 1 ? 'attack1' : this.comboStep === 2 ? 'attack2' : 'attack3';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.42 : 0.32;
    this.vx = this.facing * (this.comboStep === 3 ? 7.6 : 5.4);

    // Fast stick / badminton-racket whip sweep SFX!
    this.audio.playSlash(this.comboStep === 3 ? 1.15 : 0.96 + this.comboStep * 0.07);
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
    this.cameraShake = Math.max(this.cameraShake, 0.24);

    this.audio.playSnapShutHeavyThrust();
    this.vfx.spawnSweepSlash(this.x, this.y, this.facing, 3, true, this.timeStop.active);
    this.vfx.spawnRipple(this.x + this.facing * 1.1, 1.35, 0.68, 0.3);
  }

  /**
   * REQUIREMENT #4 (S Skill): Slower Inverted Open-Umbrella Pogo-Skiff Glide (Cooldown: 30s)
   * Glides smoothly without bouncing so the player clearly sees Glenn's pogo-stick riding pose!
   */
  private tryRoundTripUmbrellaSkiff(): void {
    if (this.skiffCooldown > 0 || this.actionState === 'timestop_cast' || this.actionState === 'skiff') return;
    if (this.isLeftHeld()) this.facing = -1;
    else if (this.isRightHeld()) this.facing = 1;

    const bounds = this.getActiveBounds();
    const dashDist = clamp(this.viewWidthMeters * 0.5, 9.4, 13.5);
    this.skiffCooldown = this.skiffMaxCooldown;
    this.skiffStartX = this.x;
    this.skiffApexX = clamp(this.x + this.facing * dashDist, bounds.xMin, bounds.xMax);
    this.skiffPhase = 'forward';

    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = 1.85; // Slower, clearly readable pogo-skiff round-trip glide!
    this.monocleFlash = 0.48;
    this.cameraShake = Math.max(this.cameraShake, 0.14);

    this.audio.playSkiffLaunch();
    this.vfx.spawnSkiffAirCurrent(this.x, 0.24, this.facing);
    this.vfx.spawnRipple(this.x, 1.4, 0.7, 0.28);
  }

  /**
   * REQUIREMENT #4 (E Skill): Clear, readable 0.50s umbrella-tip ground stomp (60s CD)!
   */
  private tryCaneTapTimeStop(): void {
    if (this.timeStopCooldown > 0 || this.timeStop.active || this.actionState === 'timestop_cast') return;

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

    // Q 50% Full-Color Phantom subtle water ripple/droplet impacts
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

    if (this.actionState === 'skiff') {
      // Slower Smooth Inverted Open-Umbrella Pogo-Skiff Glide (NO bouncing!)
      this.actionTimer += dt;
      const forwardEnd = 0.86;
      const turnEnd = 1.0;
      const prevX = this.x;

      if (this.actionTimer <= forwardEnd) {
        this.skiffPhase = 'forward';
        const t = this.actionTimer / forwardEnd;
        const ease = 1 - Math.pow(1 - t, 2.0);
        this.x = lerp(this.skiffStartX, this.skiffApexX, ease);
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
      this.y = 0; // Smooth level hover glide — ZERO bouncing!
      this.vy = 0;
      this.isGrounded = true;

      this.skiffWakeTimer -= dt;
      if (this.skiffWakeTimer <= 0 && this.actionState === 'skiff') {
        this.skiffWakeTimer = 0.055;
        const travelDir: 1 | -1 = this.skiffPhase === 'return' ? (this.facing > 0 ? -1 : 1) : this.facing;
        this.vfx.spawnSkiffAirCurrent(this.x, 0.22, travelDir);
        this.vfx.spawnRipple(this.x, 1.05, 0.52, 0.24);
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

      // Exact 0.50s authoritative metallic umbrella-tip stomp onto floor -> 3s world-frozen grayscale Time Stop!
      if (!this.stompImpactTriggered && this.actionTimer >= 0.5) {
        this.stompImpactTriggered = true;
        this.timeStop.active = true;
        this.timeStop.remaining = this.timeStop.duration;
        this.timeStop.rippleRadius = 0.02;
        this.timeStop.originWorldX = this.x + this.facing * 0.4;
        this.timeStop.originWorldY = this.y + 0.04;

        this.monocleFlash = 0.65;
        this.cameraShake = Math.max(this.cameraShake, 0.38);
        this.audio.playTimeStopTap();
        this.vfx.spawnCaneTapShockwave(this.timeStop.originWorldX);
      }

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
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.8 : 6.0) : 6.8;
      const accel = this.isGrounded ? 9.5 : 6.0;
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
        this.actionState = Math.abs(this.vx) > 0.3 ? 'walk' : 'idle';
      }
    }

    // Calm aristocratic stride phase & gentle wet cobblestone boot splashes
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

    // Smooth spring-damper coat-tail cloth physics
    const targetTail =
      clamp(-this.vx * this.facing * 0.08, -0.82, 0.38) +
      (this.isGliding ? -0.44 : 0) +
      (this.actionState === 'heavy_thrust' ? -0.56 : 0) +
      Math.sin(realElapsed * 3.8) * 0.045;
    const force = (targetTail - this.tailAngle) * 30 - this.tailVel * 7.4;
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
