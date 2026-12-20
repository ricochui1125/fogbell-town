import {
  CharacterActionState,
  KeybindMap,
  SkillCooldownInfo,
  StageDef,
  StageId,
  UmbrellaGuardState,
} from '../types/game';
import { getStage } from '../world/WorldStages';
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

export interface ForwardAttackHitbox {
  active: boolean;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  isHeavy: boolean;
  comboStep: number;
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
 * Responsive 2.5D Soulslike Controller for Headless Gentleman Glenn Winston:
 * - Operates across all 14 expansive Hollow Knight-scale stages (`StageId`)
 * - Strict Forward-Only Attacks: `Left Click` 3-hit combo & `Right+Left` heavy thrust strike
 *   strictly in Glenn's facing direction (facing right: x >= playerCenterX; facing left: x <= playerCenterX)
 * - Umbrella strictly CLOSED during all 3 normal attacks & heavy thrust; OPEN on RMB Guard / Glide & S Pogo Glide
 * - SPACE Water-Shift Dodge is 100% SILENT (clear rainwater cluster + full i-frames)
 * - Developer Mode (`devMode`): Infinite HP (0 damage) + 0s instant skill cooldowns (`S`, `E`, `Q`, `SPACE`)
 */
export class GlennController {
  public stageId: StageId = 'map1_entry_plaza';
  public x = 9.5; // Starts inside Map 1 left entry archway, facing right toward plaza & first street lantern!
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  // Smooth volumetric turn-around pivot state
  private turnBlend = 1;
  private turnWhip = 0;

  public hpSeals = 3;
  public readonly maxHpSeals = 3;
  public devMode = false;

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
  private hurtIframes = 0;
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

  // SPACE Water-Shift Dodge (100% SILENT!)
  public readonly dodgeMaxCooldown = 0.5;
  public dodgeCooldown = 0;
  private dodgeStreamTimer = 0;
  private dodgeReformed = false;

  // S Extended Player-Controlled Inverted Open-Umbrella Pogo-Skiff Glide (4.8s duration, 30s CD, A/D steered)
  public readonly skiffMaxCooldown = 30;
  public readonly skiffDuration = 4.8;
  public skiffCooldown = 0;
  private skiffLean = 0;

  // E Deliberate Umbrella Stomp Time Stop (60s CD, 0.50s stomp -> 3s monochrome world freeze)
  public readonly timeStopMaxCooldown = 60;
  public timeStopCooldown = 0;
  private stompImpactTriggered = false;
  public readonly timeStop: TimeStopState = {
    active: false,
    remaining: 0,
    duration: 3.0,
    strength: 0,
    rippleRadius: 0,
    originWorldX: 12.0,
    originWorldY: 0,
  };

  // Q 50% Opacity Full-Color Phantom Form (120s CD, 6s phase)
  public readonly phantomMaxCooldown = 120;
  public phantomCooldown = 0;
  public readonly aqueousDuration = 6.0;
  public aqueousRemaining = 0;
  private phantomDropTimer = 0;

  // Combat lock state for X World Map Travel skill (ready for enemies/bosses + active combat animations)
  private combatEncounterActive = false;
  private recentCombatTimer = 0;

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

  public setCombatEncounterActive(active: boolean): void {
    this.combatEncounterActive = active;
  }

  /**
   * True whenever Glenn is actively fighting (engaged with enemies/bosses, mid-attack/skill, or in brief combat recovery).
   * Used to lock the `X` World Map Travel skill during fighting.
   */
  public get isInCombat(): boolean {
    return (
      this.combatEncounterActive ||
      this.recentCombatTimer > 0 ||
      this.timeStop.active ||
      this.actionState === 'attack1' ||
      this.actionState === 'attack2' ||
      this.actionState === 'attack3' ||
      this.actionState === 'heavy_thrust' ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'hurt'
    );
  }

  public setDevMode(enabled: boolean): void {
    this.devMode = enabled;
    if (enabled) {
      this.hpSeals = this.maxHpSeals;
      this.dodgeCooldown = 0;
      this.skiffCooldown = 0;
      this.timeStopCooldown = 0;
      this.phantomCooldown = 0;
    }
  }

  public get currentStage(): StageDef {
    return getStage(this.stageId);
  }

  public get isInvincible(): boolean {
    return (
      this.devMode ||
      this.hurtIframes > 0 ||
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

  /**
   * Strict Forward-Only Melee Hitbox (ZERO behind-the-back attacks!):
   * - Facing Right (+1): strictly ahead [x, x + reach]
   * - Facing Left  (-1): strictly ahead [x - reach, x]
   */
  public getForwardAttackHitbox(): ForwardAttackHitbox {
    const isAttack =
      this.actionState === 'attack1' ||
      this.actionState === 'attack2' ||
      this.actionState === 'attack3' ||
      this.actionState === 'heavy_thrust';
    if (!isAttack || this.actionDuration <= 0) {
      return { active: false, xMin: this.x, xMax: this.x, yMin: this.y, yMax: this.y, isHeavy: false, comboStep: 0 };
    }
    const prog = this.actionTimer / this.actionDuration;
    const inStrikeWindow = prog >= 0.16 && prog <= 0.66;
    if (!inStrikeWindow) {
      return { active: false, xMin: this.x, xMax: this.x, yMin: this.y, yMax: this.y, isHeavy: false, comboStep: 0 };
    }
    const isHeavy = this.actionState === 'heavy_thrust';
    const reach = isHeavy ? 4.4 : this.actionState === 'attack3' ? 4.1 : 3.45;
    const xMin = this.facing > 0 ? this.x : this.x - reach;
    const xMax = this.facing > 0 ? this.x + reach : this.x;
    return {
      active: true,
      xMin,
      xMax,
      yMin: this.y + 0.15,
      yMax: this.y + 2.35,
      isHeavy,
      comboStep: isHeavy ? 4 : this.comboStep,
    };
  }

  public triggerHitStop(durationSec = 0.045): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, durationSec);
  }

  public getSkillCooldowns(): SkillCooldownInfo[] {
    return [
      {
        action: 'dodge',
        cooldown: this.devMode ? 0 : this.dodgeCooldown,
        maxCooldown: this.dodgeMaxCooldown,
        activeRemaining: this.actionState === 'dodge' ? Math.max(0, this.actionDuration - this.actionTimer) : 0,
        activeDuration: 0.36,
      },
      {
        action: 'skiff',
        cooldown: this.devMode ? 0 : this.skiffCooldown,
        maxCooldown: this.skiffMaxCooldown,
        activeRemaining: this.actionState === 'skiff' ? Math.max(0, this.actionDuration - this.actionTimer) : 0,
        activeDuration: this.skiffDuration,
      },
      {
        action: 'timeStop',
        cooldown: this.devMode ? 0 : this.timeStopCooldown,
        maxCooldown: this.timeStopMaxCooldown,
        activeRemaining: this.timeStop.active ? this.timeStop.remaining : 0,
        activeDuration: this.timeStop.duration,
      },
      {
        action: 'phantom',
        cooldown: this.devMode ? 0 : this.phantomCooldown,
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
   * Handles incoming hits cleanly:
   * - Developer Mode: infinite HP (zero HP loss, all 3 Silver Pocket-Watch seals stay full!)
   * - Invincible / Q Phantom: passes harmlessly with clear water droplet burst
   * - Active Guard: blocks/deflects with ~45ms hit-stop + braced recoil
   * - Vulnerable (including 0.01s before open): shatters 1 Silver Pocket-Watch HP seal
   */
  public applyIncomingHit(fromDirection?: 1 | -1): boolean {
    if (this.devMode) {
      this.hpSeals = this.maxHpSeals;
      return false;
    }
    if (this.isInvincible) {
      if (this.aqueousRemaining > 0) {
        this.vfx.spawnClearDroplets(this.x, this.y + 1.05, 16, 0, 2.8, false);
        this.vfx.spawnRipple(this.x, 1.15, 0.55, 0.34);
      }
      return false;
    }
    if (this.guardState === 'active') {
      this.guardRecoilTimer = this.guardRecoilDuration;
      this.recentCombatTimer = Math.max(this.recentCombatTimer, 2.0);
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
    this.recentCombatTimer = Math.max(this.recentCombatTimer, 2.5);
    this.actionState = 'hurt';
    this.actionTimer = 0;
    this.actionDuration = 0.38;
    this.hurtAmount = 1.0;
    this.hurtIframes = 0.95;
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
    this.hurtIframes = 0;
  }

  public moveToStage(newStageId: StageId, targetX: number): void {
    const stage = getStage(newStageId);
    this.stageId = newStageId;
    this.x = clamp(targetX, stage.minWalkableX, stage.maxWalkableX);
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.isGliding = false;
    this.actionState = 'idle';
    this.actionTimer = 0;
    this.hurtIframes = 0;
    this.skiffLean = 0;
    this.landingTimer = 0;
    this.combatEncounterActive = false;
    this.recentCombatTimer = 0;
    // Face cleanly inward into the newly entered stage
    const mid = (stage.minWalkableX + stage.maxWalkableX) * 0.5;
    this.facing = this.x <= mid ? 1 : -1;
    this.turnBlend = this.facing;
    // Cancel active time stop cleanly across stage transitions
    this.timeStop.active = false;
    this.timeStop.remaining = 0;
    this.timeStop.strength = 0;
  }

  private setFacing(next: 1 | -1): void {
    if (this.facing !== next) {
      this.facing = next;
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
      (!this.devMode && this.dodgeCooldown > 0) ||
      this.actionState === 'skiff' ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.isLeftHeld()) this.setFacing(-1);
    else if (this.isRightHeld()) this.setFacing(1);

    this.dodgeCooldown = this.devMode ? 0 : this.dodgeMaxCooldown;
    this.dodgeReformed = false;
    this.guardState = 'closed';
    this.isGliding = false;

    this.actionState = 'dodge';
    this.actionTimer = 0;
    this.actionDuration = 0.36;
    this.vx = this.facing * 16.8;
    this.vy = Math.max(this.vy, 0);

    // SPACE Water-Shift Dodge is 100% SILENT — zero audio playback!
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
    this.recentCombatTimer = Math.max(this.recentCombatTimer, 1.8);
    this.queuedAttack = false;
    this.guardState = 'closed';
    this.umbrellaOpenAmount = 0; // Strictly CLOSED during all 3 normal light attacks!
    this.isGliding = false;
    this.hitStopPulseFired = false;

    this.actionState = this.comboStep === 1 ? 'attack1' : this.comboStep === 2 ? 'attack2' : 'attack3';
    this.actionTimer = 0;
    this.actionDuration = this.comboStep === 3 ? 0.44 : 0.33;
    this.vx = this.facing * (this.comboStep === 3 ? 7.8 : 5.6);

    // Crisp badminton-racket / whip-stick swish!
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
    this.recentCombatTimer = Math.max(this.recentCombatTimer, 2.0);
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

  private tryControllableUmbrellaSkiff(): void {
    if (
      (!this.devMode && this.skiffCooldown > 0) ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'skiff' ||
      this.actionState === 'hurt'
    ) {
      return;
    }
    if (this.isLeftHeld()) this.setFacing(-1);
    else if (this.isRightHeld()) this.setFacing(1);

    this.skiffCooldown = this.devMode ? 0 : this.skiffMaxCooldown;
    this.recentCombatTimer = Math.max(this.recentCombatTimer, 2.0);
    this.guardState = 'closed';
    this.isGliding = false;
    this.actionState = 'skiff';
    this.actionTimer = 0;
    this.actionDuration = this.skiffDuration;
    this.vx = this.facing * 8.2;
    this.skiffLean = this.facing * 0.65;
    this.monocleFlash = 0.48;
    this.cameraShake = Math.max(this.cameraShake, 0.14);

    this.audio.playSkiffLaunch();
  }

  private tryCaneTapTimeStop(): void {
    if (
      (!this.devMode && this.timeStopCooldown > 0) ||
      this.timeStop.active ||
      this.actionState === 'timestop_cast' ||
      this.actionState === 'hurt'
    ) {
      return;
    }

    this.timeStopCooldown = this.devMode ? 0 : this.timeStopMaxCooldown;
    this.recentCombatTimer = Math.max(this.recentCombatTimer, 2.0);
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
    if (!this.devMode && this.phantomCooldown > 0) return;

    this.phantomCooldown = this.devMode ? 0 : this.phantomMaxCooldown;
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
    if (this.devMode) {
      this.hpSeals = this.maxHpSeals;
      this.dodgeCooldown = 0;
      this.skiffCooldown = 0;
      this.timeStopCooldown = 0;
      this.phantomCooldown = 0;
    } else {
      if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
      if (this.skiffCooldown > 0) this.skiffCooldown = Math.max(0, this.skiffCooldown - dt);
      if (this.timeStopCooldown > 0) this.timeStopCooldown = Math.max(0, this.timeStopCooldown - dt);
      if (this.phantomCooldown > 0) this.phantomCooldown = Math.max(0, this.phantomCooldown - dt);
    }

    if (this.recentCombatTimer > 0) this.recentCombatTimer = Math.max(0, this.recentCombatTimer - dt);
    if (this.hurtIframes > 0) this.hurtIframes = Math.max(0, this.hurtIframes - dt);
    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (this.guardRecoilTimer > 0) this.guardRecoilTimer = Math.max(0, this.guardRecoilTimer - dt);
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    if (this.monocleFlash > 0) this.monocleFlash = Math.max(0, this.monocleFlash - dt);

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Smooth volumetric turn-around pivot
    const turnDiff = this.facing - this.turnBlend;
    if (Math.abs(turnDiff) > 0.002) {
      const step = Math.sign(turnDiff) * Math.min(Math.abs(turnDiff), dt * 16.0);
      this.turnBlend = clamp(this.turnBlend + step, -1, 1);
    } else {
      this.turnBlend = this.facing;
    }
    this.turnWhip = lerp(this.turnWhip, 0, Math.min(1, dt * 8.5));

    // Time-Stop timer & delayed painted-slash burst detonation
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

    const stage = this.currentStage;

    // Q 50% Full-Color Phantom subtle water droplets
    if (this.aqueousRemaining > 0) {
      this.aqueousRemaining = Math.max(0, this.aqueousRemaining - dt);
      if (stage.acoustic === 'outdoor') {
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

    // STRICT HARD PHYSICAL MAP WALLS: block walking, jumping, dodging, lunging & skiff gliding past [minWalkableX, maxWalkableX]
    const minWall = stage.minWalkableX;
    const maxWall = stage.maxWalkableX;
    const stepXWithHardWalls = (deltaT: number): void => {
      const nextX = this.x + this.vx * deltaT;
      if (nextX <= minWall) {
        this.x = minWall;
        if (this.vx < 0) this.vx = 0;
      } else if (nextX >= maxWall) {
        this.x = maxWall;
        if (this.vx > 0) this.vx = 0;
      } else {
        this.x = nextX;
      }
    };
    const moveDir = (this.isRightHeld() ? 1 : 0) - (this.isLeftHeld() ? 1 : 0);

    // =========================================================================
    // STATE MACHINE
    // =========================================================================
    if (this.actionState === 'hurt') {
      this.actionTimer += dt;
      this.hurtAmount = Math.max(0, 1 - this.actionTimer / this.actionDuration);
      this.vx = lerp(this.vx, 0, Math.min(1, dt * 7.5));
      stepXWithHardWalls(dt);
      this.integrateGravityFlatGround(dt);
      if (this.actionTimer >= this.actionDuration) {
        this.hurtAmount = 0;
        this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else if (this.actionState === 'skiff') {
      this.actionTimer += dt;
      const skiffMaxSpeed = 10.6;
      if (moveDir !== 0) {
        this.setFacing(moveDir > 0 ? 1 : -1);
        this.vx = lerp(this.vx, moveDir * skiffMaxSpeed, Math.min(1, dt * 7.2));
        this.skiffLean = lerp(this.skiffLean, moveDir, Math.min(1, dt * 8.5));
      } else {
        this.vx = lerp(this.vx, 0, Math.min(1, dt * 3.8));
        this.skiffLean = lerp(this.skiffLean, 0, Math.min(1, dt * 6.0));
      }

      stepXWithHardWalls(dt);
      this.y = 0;
      this.vy = 0;
      this.isGrounded = true;

      if (this.actionTimer >= this.actionDuration) {
        this.actionState = 'idle';
        this.skiffLean = 0;
        this.landingTimer = this.landingDuration * 0.85;
        this.audio.playFootstep(stage.floorMaterial, 1.15);
      }
    } else if (this.actionState === 'dodge') {
      this.actionTimer += dt;
      const p = clamp(this.actionTimer / this.actionDuration, 0, 1);
      this.vx = lerp(this.facing * 17.2, this.facing * 5.0, p);
      stepXWithHardWalls(dt);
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
      stepXWithHardWalls(dt);
      this.integrateGravityFlatGround(dt);

      // Exact 0.50s solid umbrella-tip ground knock -> UNTOUCHED E stomp sound + 3s grayscale freeze!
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
      this.actionTimer += dt;
      this.vx = lerp(this.vx, moveDir * 5.2, Math.min(1, dt * 8));
      stepXWithHardWalls(dt);
      if (moveDir !== 0) this.setFacing(moveDir > 0 ? 1 : -1);

      if (this.actionTimer >= this.actionDuration) {
        this.vy = 11.6;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.actionState = 'jump';
        this.actionTimer = 0;
        this.coatLift = -0.7;
        this.audio.playJump(stage.floorMaterial === 'cobble');
        if (stage.acoustic === 'outdoor' && stage.floorMaterial === 'cobble') {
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
      stepXWithHardWalls(dt);
      this.integrateGravityFlatGround(dt);
      if (this.actionTimer >= this.actionDuration) {
        if (this.queuedAttack) this.executeComboHit();
        else this.actionState = this.isGrounded ? 'idle' : 'fall';
      }
    } else {
      const isGuarding = this.guardState !== 'closed';
      const maxSpeed = isGuarding ? (this.isGrounded ? 3.8 : 6.0) : 7.2;
      const accel = this.isGrounded ? 9.5 : 6.0;
      this.vx = lerp(this.vx, moveDir * maxSpeed, Math.min(1, dt * accel));
      if (Math.abs(this.vx) < 0.05 && moveDir === 0) this.vx = 0;

      if (!isGuarding && moveDir !== 0) this.setFacing(moveDir > 0 ? 1 : -1);

      if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
        this.jumpBufferTimer = 0;
        if (this.isGrounded) {
          this.actionState = 'jump_anticipation';
          this.actionTimer = 0;
          this.actionDuration = 0.055;
        } else {
          this.vy = 11.6;
          this.isGrounded = false;
          this.coyoteTimer = 0;
          this.audio.playJump(stage.floorMaterial === 'cobble');
        }
      }

      const openEnough = this.guardState === 'active' || this.umbrellaOpenAmount > 0.55;
      this.isGliding = !this.isGrounded && this.vy < 0 && openEnough;

      stepXWithHardWalls(dt);
      this.integrateGravityFlatGround(dt);
    }

    // Final invariant clamp so Glenn can never leave [minWalkableX, maxWalkableX]
    if (this.x < minWall) {
      this.x = minWall;
      if (this.vx < 0) this.vx = 0;
    } else if (this.x > maxWall) {
      this.x = maxWall;
      if (this.vx > 0) this.vx = 0;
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
      this.walkPhase += dt * Math.abs(this.vx) * 1.05;
      if (this.actionState === 'walk') {
        this.footstepTimer -= dt * (Math.abs(this.vx) / 7.2);
        if (this.footstepTimer <= 0) {
          this.footstepTimer = 0.39;
          this.audio.playFootstep(stage.floorMaterial);
          if (stage.acoustic === 'outdoor' && stage.floorMaterial === 'cobble') {
            this.vfx.spawnRipple(this.x, 0.55, 0.5, 0.22);
            this.vfx.spawnClearDroplets(this.x, 0.05, 3, -this.facing * 0.8, 1.0, false);
          }
        }
      }
    }

    // Spring-damper coat-tail & vertical jump/fall billow physics
    const targetTail =
      clamp(-this.vx * this.facing * 0.085, -0.92, 0.42) +
      (this.isGliding ? -0.48 : 0) +
      (this.actionState === 'heavy_thrust' ? -0.6 : 0) +
      this.turnWhip * -0.45 +
      Math.sin(realElapsed * 3.8) * 0.045;
    const force = (targetTail - this.tailAngle) * 32 - this.tailVel * 7.2;
    this.tailVel += force * dt;
    this.tailAngle += this.tailVel * dt;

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
        const stage = this.currentStage;
        this.landingTimer = this.landingDuration * clamp(impact / 11, 0.55, 1.0);
        this.audio.playFootstep(stage.floorMaterial, 1.28);
        if (stage.acoustic === 'outdoor' && stage.floorMaterial === 'cobble') {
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
