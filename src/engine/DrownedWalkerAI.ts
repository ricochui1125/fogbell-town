import { BossHudSnapshot } from '../types/game';
import { AudioEngine } from '../audio/AudioEngine';
import { GlennController } from './GlennController';
import { RimLightInfo } from './GlennRig';
import { WeatherAndWaterSystem } from './WeatherAndWater';
import {
  ActiveIssenBurst,
  ActiveWaterSlash,
  DWMoveKind,
  DWPoseProfile,
  DWState,
  DrownedWalkerRenderParams,
  WaterProjectile,
} from './DrownedWalkerRig';

export interface DWMoveDef {
  id: string;
  kind: DWMoveKind;
  profile: DWPoseProfile;
  weapon: 'dagger' | 'longblade';
  minRange: number;
  maxRange: number;
  windup: number;
  /** Heavy moves only: brief white-light Onimusha (`一闪`) counter timing window [flashStart .. flashEnd] */
  flashStart: number;
  flashEnd: number;
  activeStart: number;
  activeEnd: number;
  totalDur: number;
  /** Timestamps (seconds from move start) when strike bursts & hit checks fire (supports 1/2/3-hit combos!) */
  hitTimes: number[];
  reach: number;
  dashVx: number;
  /** Optional negative windup hop velocity (e.g., feint backstep before lunging) */
  windupVx?: number;
  jumpVy?: number;
  slashStyle: 'arc' | 'thrust';
  slashAngle: number;
  projectile?: 'kunai' | 'surge_wave';
}

/**
 * 20 DISTINCT ASSASSIN MOVES FOR THE DROWNED WALKER (12 Light Moves + 8 Heavy Moves with White-Flash `一闪` Timing):
 * Selected randomly (`随机出招`) based on distance with a 4-move anti-repeat buffer so combat stays dynamic & unpredictable!
 */
export const DROWNED_WALKER_MOVES: DWMoveDef[] = [
  // ======================== 12 LIGHT ATTACKS (Fast Water-Dagger Moves) ========================
  {
    id: 'L01_quick_flick',
    kind: 'light',
    profile: 'flick_horiz',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 3.4,
    windup: 0.24,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.24,
    activeEnd: 0.38,
    totalDur: 0.56,
    hitTimes: [0.25],
    reach: 2.65,
    dashVx: 5.5,
    slashStyle: 'arc',
    slashAngle: 0.05,
  },
  {
    id: 'L02_reverse_backhand',
    kind: 'light',
    profile: 'reverse_up',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 3.6,
    windup: 0.26,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.26,
    activeEnd: 0.42,
    totalDur: 0.60,
    hitTimes: [0.27],
    reach: 2.75,
    dashVx: 6.2,
    slashStyle: 'arc',
    slashAngle: -0.58,
  },
  {
    id: 'L03_twin_scissor',
    kind: 'light',
    profile: 'twin_scissor',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 3.8,
    windup: 0.28,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.28,
    activeEnd: 0.56,
    totalDur: 0.78,
    hitTimes: [0.29, 0.44],
    reach: 2.85,
    dashVx: 6.5,
    slashStyle: 'arc',
    slashAngle: 0.34,
  },
  {
    id: 'L04_low_ankle_sweep',
    kind: 'light',
    profile: 'low_sweep',
    weapon: 'dagger',
    minRange: 0.8,
    maxRange: 4.8,
    windup: 0.28,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.28,
    activeEnd: 0.48,
    totalDur: 0.68,
    hitTimes: [0.30],
    reach: 3.05,
    dashVx: 10.5,
    slashStyle: 'thrust',
    slashAngle: 0.14,
  },
  {
    id: 'L05_stepping_jab',
    kind: 'light',
    profile: 'step_jab',
    weapon: 'dagger',
    minRange: 1.0,
    maxRange: 4.6,
    windup: 0.25,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.25,
    activeEnd: 0.41,
    totalDur: 0.60,
    hitTimes: [0.26],
    reach: 3.15,
    dashVx: 9.8,
    slashStyle: 'thrust',
    slashAngle: 0.0,
  },
  {
    id: 'L06_shadow_flurry',
    kind: 'light',
    profile: 'flurry_3hit',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 3.6,
    windup: 0.30,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.30,
    activeEnd: 0.72,
    totalDur: 0.94,
    hitTimes: [0.31, 0.46, 0.61],
    reach: 2.85,
    dashVx: 5.2,
    slashStyle: 'arc',
    slashAngle: -0.18,
  },
  {
    id: 'L07_feint_backstep_slash',
    kind: 'light',
    profile: 'feint_step',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 4.2,
    windup: 0.34,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.34,
    activeEnd: 0.52,
    totalDur: 0.74,
    hitTimes: [0.36],
    reach: 3.0,
    windupVx: -6.8,
    dashVx: 12.8,
    slashStyle: 'arc',
    slashAngle: 0.26,
  },
  {
    id: 'L08_vault_kick_slash',
    kind: 'light',
    profile: 'vault_slash',
    weapon: 'dagger',
    minRange: 2.2,
    maxRange: 6.4,
    windup: 0.30,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.32,
    activeEnd: 0.54,
    totalDur: 0.78,
    hitTimes: [0.38],
    reach: 2.95,
    dashVx: 9.2,
    jumpVy: 8.6,
    slashStyle: 'arc',
    slashAngle: 0.55,
  },
  {
    id: 'L09_spinning_whirl',
    kind: 'light',
    profile: 'whirl_spin',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 4.0,
    windup: 0.28,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.28,
    activeEnd: 0.58,
    totalDur: 0.80,
    hitTimes: [0.30, 0.47],
    reach: 2.9,
    dashVx: 7.4,
    slashStyle: 'arc',
    slashAngle: 0.0,
  },
  {
    id: 'L10_rising_uppercut',
    kind: 'light',
    profile: 'rising_fang',
    weapon: 'dagger',
    minRange: 0,
    maxRange: 3.5,
    windup: 0.26,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.26,
    activeEnd: 0.46,
    totalDur: 0.68,
    hitTimes: [0.28],
    reach: 2.75,
    dashVx: 5.8,
    jumpVy: 5.8,
    slashStyle: 'arc',
    slashAngle: -0.78,
  },
  {
    id: 'L11_phantom_step_cut',
    kind: 'light',
    profile: 'blink_cut',
    weapon: 'dagger',
    minRange: 2.4,
    maxRange: 7.2,
    windup: 0.28,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.28,
    activeEnd: 0.50,
    totalDur: 0.74,
    hitTimes: [0.36],
    reach: 3.05,
    dashVx: 15.6,
    slashStyle: 'thrust',
    slashAngle: -0.10,
  },
  {
    id: 'L12_water_knife_throw',
    kind: 'light',
    profile: 'throw_kunai',
    weapon: 'dagger',
    minRange: 3.8,
    maxRange: 13.5,
    windup: 0.30,
    flashStart: -1,
    flashEnd: -1,
    activeStart: 0.30,
    activeEnd: 0.44,
    totalDur: 0.66,
    hitTimes: [0.31],
    reach: 1.8,
    windupVx: -2.2,
    dashVx: 1.0,
    slashStyle: 'thrust',
    slashAngle: 0.0,
    projectile: 'kunai',
  },

  // ======================== 8 HEAVY ATTACKS (Brief White Flash `一闪` Counter Window!) ========================
  {
    id: 'H01_crimson_cleave',
    kind: 'heavy',
    profile: 'heavy_cleave',
    weapon: 'longblade',
    minRange: 0,
    maxRange: 4.5,
    windup: 0.56,
    flashStart: 0.33,
    flashEnd: 0.55,
    activeStart: 0.56,
    activeEnd: 0.76,
    totalDur: 1.06,
    hitTimes: [0.58],
    reach: 3.65,
    dashVx: 8.4,
    slashStyle: 'arc',
    slashAngle: 0.52,
  },
  {
    id: 'H02_iaijutsu_draw',
    kind: 'heavy',
    profile: 'heavy_iai',
    weapon: 'longblade',
    minRange: 2.0,
    maxRange: 8.5,
    windup: 0.60,
    flashStart: 0.37,
    flashEnd: 0.59,
    activeStart: 0.60,
    activeEnd: 0.80,
    totalDur: 1.12,
    hitTimes: [0.63],
    reach: 3.9,
    dashVx: 19.5,
    slashStyle: 'arc',
    slashAngle: -0.06,
  },
  {
    id: 'H03_piercing_lunge',
    kind: 'heavy',
    profile: 'heavy_skewer',
    weapon: 'longblade',
    minRange: 2.4,
    maxRange: 9.0,
    windup: 0.58,
    flashStart: 0.35,
    flashEnd: 0.57,
    activeStart: 0.58,
    activeEnd: 0.80,
    totalDur: 1.10,
    hitTimes: [0.60],
    reach: 4.05,
    dashVx: 18.2,
    slashStyle: 'thrust',
    slashAngle: 0.0,
  },
  {
    id: 'H04_diving_guillotine',
    kind: 'heavy',
    profile: 'heavy_guillotine',
    weapon: 'longblade',
    minRange: 2.2,
    maxRange: 7.8,
    windup: 0.62,
    flashStart: 0.38,
    flashEnd: 0.60,
    activeStart: 0.62,
    activeEnd: 0.86,
    totalDur: 1.18,
    hitTimes: [0.66],
    reach: 3.6,
    dashVx: 11.4,
    jumpVy: 11.2,
    slashStyle: 'arc',
    slashAngle: 0.78,
  },
  {
    id: 'H05_double_crescent_rend',
    kind: 'heavy',
    profile: 'heavy_double_rend',
    weapon: 'longblade',
    minRange: 0,
    maxRange: 4.8,
    windup: 0.56,
    flashStart: 0.33,
    flashEnd: 0.55,
    activeStart: 0.56,
    activeEnd: 0.92,
    totalDur: 1.20,
    hitTimes: [0.58, 0.78],
    reach: 3.7,
    dashVx: 9.6,
    slashStyle: 'arc',
    slashAngle: -0.35,
  },
  {
    id: 'H06_backflip_breaker',
    kind: 'heavy',
    profile: 'heavy_backflip_break',
    weapon: 'longblade',
    minRange: 0,
    maxRange: 5.2,
    windup: 0.62,
    flashStart: 0.39,
    flashEnd: 0.61,
    activeStart: 0.62,
    activeEnd: 0.84,
    totalDur: 1.14,
    hitTimes: [0.64],
    reach: 3.75,
    windupVx: -7.2,
    dashVx: 16.4,
    slashStyle: 'arc',
    slashAngle: 0.42,
  },
  {
    id: 'H07_whirlpool_execution',
    kind: 'heavy',
    profile: 'heavy_execution_spin',
    weapon: 'longblade',
    minRange: 0,
    maxRange: 4.6,
    windup: 0.58,
    flashStart: 0.35,
    flashEnd: 0.57,
    activeStart: 0.58,
    activeEnd: 0.92,
    totalDur: 1.22,
    hitTimes: [0.60, 0.78],
    reach: 3.65,
    dashVx: 9.2,
    slashStyle: 'arc',
    slashAngle: 0.0,
  },
  {
    id: 'H08_surge_wave_slash',
    kind: 'heavy',
    profile: 'heavy_surge_wave',
    weapon: 'longblade',
    minRange: 3.4,
    maxRange: 13.5,
    windup: 0.58,
    flashStart: 0.35,
    flashEnd: 0.57,
    activeStart: 0.58,
    activeEnd: 0.78,
    totalDur: 1.08,
    hitTimes: [0.60],
    reach: 3.5,
    dashVx: 4.2,
    slashStyle: 'arc',
    slashAngle: 0.25,
    projectile: 'surge_wave',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return (lo + hi) * 0.5;
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

export interface DrownedWalkerEvents {
  onIssenTriggered?: () => void;
  onDefeated?: () => void;
}

/**
 * Combat AI & Encounter Controller for **The Drowned Walker (`溺亡行者`)** in Map 1 (`map1_entry_plaza`):
 * - 20 distinct randomized assassin moves (`12 Light + 8 Heavy`) with anti-repeat randomizer (`随机出招`).
 * - Brief White-Light Flash (`一闪`) counter window on every Heavy Attack: hitting during that short window cancels
 *   the Heavy Attack, triggers Onimusha-style hit-stop + white burst + critical damage + 2.85s Stun!
 * - Freezes completely during Glenn's `E` Time Stop (accumulating delayed slash damage & even queued Issen counters).
 * - Thrown water knives & razor surge waves can be deflected straight back at him with Glenn's open umbrella (`Right Click`).
 */
export class DrownedWalkerAI {
  public readonly spawnX = 38.0;
  public readonly arenaMinX = 11.5;
  public readonly arenaMaxX = 112.0;

  public x = 38.0;
  public y = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = -1;

  public readonly maxHp = 260;
  public hp = 260;

  public state: DWState = 'idle';
  public stateTimer = 0;
  public stateDuration = 0.6;
  public engaged = false;

  public currentMove: DWMoveDef = DROWNED_WALKER_MOVES[0];
  private readonly recentMoves: string[] = [];
  private lightStreak = 0;
  private firedHitIndices = new Set<number>();
  private tellSoundFired = false;
  private moveJumpFired = false;

  // Player-hit deduplication so one single player swing never hits 20 frames in a row
  private lastPlayerAttackToken = '';
  private skiffHitCooldown = 0;

  // Hit-stop, hurt flash, stun & Time-Stop delayed execution
  public hitStopTimer = 0;
  public hurtFlash = 0;
  public stunRemaining = 0;
  public readonly stunDuration = 2.85;
  public issenScreenFlash = 0;
  public issenCalloutTimer = 0;
  private pendingTimeStopDamage = 0;
  private pendingTimeStopIssen = false;
  private wasTimeStopped = false;

  // Physics aesthetics
  private walkPhase = 0;
  private cloakAngle = 0;
  private cloakVel = 0;
  public dissolveAlpha = 1.0;

  // Live image-based VFX & projectiles
  private nextProjId = 1;
  public readonly slashes: ActiveWaterSlash[] = [];
  public readonly projectiles: WaterProjectile[] = [];
  public readonly issenBursts: ActiveIssenBurst[] = [];

  private readonly vfx: WeatherAndWaterSystem;
  private readonly audio: AudioEngine;
  private readonly events: DrownedWalkerEvents;

  constructor(vfx: WeatherAndWaterSystem, audio: AudioEngine, events: DrownedWalkerEvents = {}) {
    this.vfx = vfx;
    this.audio = audio;
    this.events = events;
  }

  public reset(): void {
    this.x = this.spawnX;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = 0.5;
    this.engaged = false;
    this.recentMoves.length = 0;
    this.lightStreak = 0;
    this.firedHitIndices.clear();
    this.tellSoundFired = false;
    this.moveJumpFired = false;
    this.lastPlayerAttackToken = '';
    this.skiffHitCooldown = 0;
    this.hitStopTimer = 0;
    this.hurtFlash = 0;
    this.stunRemaining = 0;
    this.issenScreenFlash = 0;
    this.issenCalloutTimer = 0;
    this.pendingTimeStopDamage = 0;
    this.pendingTimeStopIssen = false;
    this.wasTimeStopped = false;
    this.dissolveAlpha = 1.0;
    this.slashes.length = 0;
    this.projectiles.length = 0;
    this.issenBursts.length = 0;
  }

  public get isAlive(): boolean {
    return this.state !== 'dead' && this.state !== 'dying';
  }

  public get isCombatActive(): boolean {
    return this.engaged && this.isAlive;
  }

  /** True strictly during the brief white-light flash frame of a Heavy Attack (`一闪` window!) */
  public isInIssenWindow(): boolean {
    if (this.state !== 'attack' || this.currentMove.kind !== 'heavy') return false;
    return (
      this.stateTimer >= this.currentMove.flashStart &&
      this.stateTimer <= this.currentMove.flashEnd
    );
  }

  public getIssenTellProgress(): number {
    if (!this.isInIssenWindow()) return 0;
    const span = Math.max(0.04, this.currentMove.flashEnd - this.currentMove.flashStart);
    return clamp((this.stateTimer - this.currentMove.flashStart) / span, 0, 1);
  }

  public getHudSnapshot(): BossHudSnapshot | null {
    if (!this.engaged || this.state === 'dead') return null;
    return {
      visible: true,
      nameKey: 'drowned_walker',
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      stunned: this.state === 'stunned',
      stunRemaining: this.stunRemaining,
      stunDuration: this.stunDuration,
    };
  }

  public update(simDt: number, worldDt: number, glenn: GlennController): void {
    // Visual flash/callout timers run in real sim time
    if (this.issenScreenFlash > 0) this.issenScreenFlash = Math.max(0, this.issenScreenFlash - simDt * 3.8);
    if (this.issenCalloutTimer > 0) this.issenCalloutTimer = Math.max(0, this.issenCalloutTimer - simDt);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - simDt * 4.5);
    if (this.skiffHitCooldown > 0) this.skiffHitCooldown = Math.max(0, this.skiffHitCooldown - simDt);

    // Update Issen impact bursts in real sim time so counters shine crisply even during hit-stop!
    for (let i = this.issenBursts.length - 1; i >= 0; i--) {
      this.issenBursts[i].age += simDt;
      if (this.issenBursts[i].age >= this.issenBursts[i].maxAge) this.issenBursts.splice(i, 1);
    }

    if (this.state === 'dead') return;

    // 1. Check Glenn's attacks & skills against Drowned Walker (works even during E Time Stop!)
    if (this.isAlive) {
      this.checkPlayerAttacks(glenn);
    }

    // 2. Detonate accumulated E Time-Stop delayed damage the instant time resumes!
    const isTimeStopped = glenn.timeStop.active;
    if (this.wasTimeStopped && !isTimeStopped) {
      this.wasTimeStopped = false;
      if (this.pendingTimeStopDamage > 0 && this.isAlive) {
        const dmg = this.pendingTimeStopDamage;
        const doIssen = this.pendingTimeStopIssen;
        this.pendingTimeStopDamage = 0;
        this.pendingTimeStopIssen = false;
        if (doIssen) {
          this.triggerIssenCounter(glenn, dmg);
        } else {
          this.applyDamage(dmg, glenn.facing, true);
        }
      }
    } else if (isTimeStopped) {
      this.wasTimeStopped = true;
      return; // Frozen in exact world-space pose & projectiles during E Time Stop!
    }

    if (worldDt <= 0) return;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - worldDt);
      return;
    }

    // 3. Update active water-knife slashes & projectiles
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].age += worldDt;
      if (this.slashes[i].age >= this.slashes[i].maxAge) this.slashes.splice(i, 1);
    }
    this.updateProjectiles(worldDt, glenn);

    // 4. Dying dissolution animation
    if (this.state === 'dying') {
      this.stateTimer += worldDt;
      this.dissolveAlpha = Math.max(0, 1 - this.stateTimer / this.stateDuration);
      if (Math.random() < 0.55) {
        this.vfx.spawnClearDroplets(
          this.x + (Math.random() - 0.5) * 0.9,
          this.y + 0.4 + Math.random() * 1.4,
          4,
          0,
          2.2,
          false
        );
      }
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'dead';
        this.engaged = false;
      }
      return;
    }

    // 5. Engage the player when within sight radius in Map 1
    const dx = glenn.x - this.x;
    const absDx = Math.abs(dx);
    if (!this.engaged) {
      this.facing = dx >= 0 ? 1 : -1;
      if (absDx <= 14.5) {
        this.engaged = true;
        this.state = 'stalk';
        this.stateTimer = 0;
        this.stateDuration = 0.55;
      }
      this.integrateCloak(worldDt);
      return;
    }

    // 6. State machine
    this.stateTimer += worldDt;

    if (this.state === 'stunned') {
      this.stunRemaining = Math.max(0, this.stunRemaining - worldDt);
      this.vx = lerp(this.vx, 0, Math.min(1, worldDt * 7.0));
      this.integratePosition(worldDt);
      if (this.stunRemaining <= 0) {
        this.facing = dx >= 0 ? 1 : -1;
        this.startBackstep(dx);
      }
    } else if (this.state === 'hurt') {
      this.vx = lerp(this.vx, 0, Math.min(1, worldDt * 8.0));
      this.integratePosition(worldDt);
      if (this.stateTimer >= this.stateDuration) {
        this.chooseNextAction(dx, absDx);
      }
    } else if (this.state === 'idle') {
      this.facing = dx >= 0 ? 1 : -1;
      this.vx = lerp(this.vx, 0, Math.min(1, worldDt * 10));
      this.integratePosition(worldDt);
      if (this.stateTimer >= this.stateDuration) {
        this.chooseNextAction(dx, absDx);
      }
    } else if (this.state === 'stalk') {
      this.facing = dx >= 0 ? 1 : -1;
      const stalkSpeed = absDx > 6.5 ? 5.8 : 4.2;
      this.vx = lerp(this.vx, this.facing * stalkSpeed, Math.min(1, worldDt * 8));
      this.walkPhase += worldDt * 7.8;
      this.integratePosition(worldDt);
      if (this.stateTimer >= this.stateDuration || absDx <= 2.8) {
        this.chooseNextAction(dx, absDx);
      }
    } else if (this.state === 'dash_in') {
      this.vx = lerp(this.vx, this.facing * 14.5, Math.min(1, worldDt * 12));
      this.integratePosition(worldDt);
      if (Math.random() < 0.35) {
        this.vfx.spawnClearDroplets(this.x, 0.25, 2, -this.facing * 2.2, 1.4, false);
      }
      if (this.stateTimer >= this.stateDuration || absDx <= 2.5) {
        this.startRandomAttack(absDx, dx);
      }
    } else if (this.state === 'backstep') {
      const p = clamp(this.stateTimer / this.stateDuration, 0, 1);
      this.vx = -this.facing * lerp(11.5, 2.0, p);
      this.integratePosition(worldDt);
      if (this.stateTimer >= this.stateDuration) {
        this.chooseNextAction(dx, absDx);
      }
    } else if (this.state === 'attack') {
      this.updateAttackState(worldDt, glenn);
    }

    this.integrateCloak(worldDt);
  }

  private chooseNextAction(dx: number, absDx: number): void {
    this.facing = dx >= 0 ? 1 : -1;
    const r = Math.random();

    if (absDx > 11.5) {
      if (r < 0.55) {
        this.startDashIn();
      } else if (r < 0.82) {
        this.startRandomAttack(absDx, dx); // Long-range kunai / surge wave!
      } else {
        this.state = 'stalk';
        this.stateTimer = 0;
        this.stateDuration = 0.65;
      }
      return;
    }

    if (absDx < 2.2 && r < 0.22) {
      this.startBackstep(dx);
      return;
    }

    if (absDx > 5.2 && r < 0.34) {
      this.startDashIn();
      return;
    }

    if (r < 0.14) {
      this.state = 'stalk';
      this.stateTimer = 0;
      this.stateDuration = 0.32 + Math.random() * 0.28;
      return;
    }

    this.startRandomAttack(absDx, dx);
  }

  private startDashIn(): void {
    this.state = 'dash_in';
    this.stateTimer = 0;
    this.stateDuration = 0.28 + Math.random() * 0.14;
    this.vfx.spawnClearDroplets(this.x, 0.5, 8, -this.facing * 3.0, 2.0, false);
  }

  private startBackstep(dx: number): void {
    this.facing = dx >= 0 ? 1 : -1;
    this.state = 'backstep';
    this.stateTimer = 0;
    this.stateDuration = 0.26;
    this.vfx.spawnClearDroplets(this.x, 0.35, 6, this.facing * 2.4, 1.6, false);
  }

  /**
   * True Randomized 20-Move Selector (`随机出招`):
   * - Excludes the last 4 moves so he constantly varies his 20-move Light & Heavy repertoire.
   * - Ensures Heavy Attacks (with brief White-Light `一闪` counter frames!) occur regularly (~40% base, guaranteed after 3 Lights).
   */
  private startRandomAttack(absDx: number, dx: number): void {
    this.facing = dx >= 0 ? 1 : -1;

    const wantHeavy = this.lightStreak >= 3 ? true : Math.random() < 0.42;
    const targetKind: DWMoveKind = wantHeavy ? 'heavy' : 'light';

    // Filter moves of chosen kind fitting range & not in recent 4 moves
    let pool = DROWNED_WALKER_MOVES.filter(
      (m) =>
        m.kind === targetKind &&
        absDx >= m.minRange - 0.8 &&
        absDx <= m.maxRange + 1.4 &&
        !this.recentMoves.includes(m.id)
    );
    if (pool.length === 0) {
      pool = DROWNED_WALKER_MOVES.filter(
        (m) => m.kind === targetKind && !this.recentMoves.includes(m.id)
      );
    }
    if (pool.length === 0) {
      pool = DROWNED_WALKER_MOVES.filter((m) => !this.recentMoves.includes(m.id));
    }

    const picked = pool[Math.floor(Math.random() * pool.length)];
    this.currentMove = picked;
    this.recentMoves.push(picked.id);
    if (this.recentMoves.length > 4) this.recentMoves.shift();
    this.lightStreak = picked.kind === 'heavy' ? 0 : this.lightStreak + 1;

    this.state = 'attack';
    this.stateTimer = 0;
    this.stateDuration = picked.totalDur;
    this.firedHitIndices.clear();
    this.tellSoundFired = false;
    this.moveJumpFired = false;
  }

  private updateAttackState(dt: number, glenn: GlennController): void {
    const m = this.currentMove;

    // 1. Trigger crisp metallic white-flash glint sound at exact start of Heavy Attack `一闪` frame!
    if (m.kind === 'heavy' && !this.tellSoundFired && this.stateTimer >= m.flashStart) {
      this.tellSoundFired = true;
      this.audio.playIssenTellGlint();
    }

    // 2. Movement curve (windup coil/feint -> active assassin dash/leap -> follow-through brake)
    if (this.stateTimer < m.activeStart) {
      // Track player slightly during early windup before committing
      if (this.stateTimer < m.windup * 0.52) {
        this.facing = glenn.x >= this.x ? 1 : -1;
      }
      if (m.windupVx) {
        this.vx = lerp(this.vx, this.facing * m.windupVx, Math.min(1, dt * 10));
      } else {
        this.vx = lerp(this.vx, 0, Math.min(1, dt * 10));
      }
      if (m.jumpVy && !this.moveJumpFired && this.stateTimer >= m.windup * 0.42) {
        this.moveJumpFired = true;
        this.vy = m.jumpVy;
      }
    } else if (this.stateTimer <= m.activeEnd) {
      const aProg = (this.stateTimer - m.activeStart) / Math.max(0.05, m.activeEnd - m.activeStart);
      this.vx = this.facing * m.dashVx * (1 - aProg * 0.45);
      // Plunge downward rapidly during diving guillotine
      if (m.profile === 'heavy_guillotine' && this.y > 0.05) {
        this.vy = Math.min(this.vy, -18.5);
      }
    } else {
      this.vx = lerp(this.vx, 0, Math.min(1, dt * 11));
    }

    this.integratePosition(dt);

    // 3. Fire strike visuals, SFX, projectiles & player hit detection at each hit timestamp
    for (let i = 0; i < m.hitTimes.length; i++) {
      if (this.firedHitIndices.has(i)) continue;
      if (this.stateTimer >= m.hitTimes[i]) {
        this.firedHitIndices.add(i);
        this.executeStrikeHit(m, i, glenn);
      }
    }

    // 4. End of move -> brief assassin recovery before next randomized decision
    if (this.stateTimer >= this.stateDuration) {
      this.state = 'idle';
      this.stateTimer = 0;
      this.stateDuration = m.kind === 'heavy' ? 0.42 + Math.random() * 0.24 : 0.20 + Math.random() * 0.18;
    }
  }

  private executeStrikeHit(m: DWMoveDef, hitIdx: number, glenn: GlennController): void {
    this.audio.playWaterKnifeSlash(m.kind === 'heavy');

    // Spawn painted water-knife slash VFX in front of Drowned Walker
    const slashX = this.x + this.facing * (m.kind === 'heavy' ? 1.45 : 1.05);
    const slashY = this.y + (m.profile === 'low_sweep' ? 0.62 : 1.22);
    const angleJitter = hitIdx % 2 === 1 ? -m.slashAngle - 0.25 : m.slashAngle;
    this.slashes.push({
      x: slashX,
      y: slashY,
      facing: this.facing,
      angle: angleJitter,
      scale: m.kind === 'heavy' ? 1.18 : 0.92,
      style: m.slashStyle,
      heavy: m.kind === 'heavy',
      age: 0,
      maxAge: m.kind === 'heavy' ? 0.28 : 0.20,
    });
    this.vfx.spawnClearDroplets(slashX, slashY, m.kind === 'heavy' ? 14 : 7, this.facing * 4.5, 2.5, false);

    // Optional projectile launch (`L12` water kunai or `H08` compressed razor surge wave)
    if (m.projectile && hitIdx === 0) {
      const isWave = m.projectile === 'surge_wave';
      this.projectiles.push({
        id: this.nextProjId++,
        x: this.x + this.facing * 1.1,
        y: isWave ? 1.15 : 1.32,
        vx: this.facing * (isWave ? 13.8 : 16.5),
        vy: 0,
        facing: this.facing,
        kind: m.projectile,
        spin: 0,
        age: 0,
        maxAge: 2.2,
        deflected: false,
        hitPlayer: false,
      });
    }

    // Melee hitbox check strictly ahead of Drowned Walker (or both sides for whirl/execution spins)
    const isSpin = m.profile === 'whirl_spin' || m.profile === 'heavy_execution_spin';
    const xMin = isSpin ? this.x - m.reach * 0.8 : this.facing > 0 ? this.x - 0.35 : this.x - m.reach;
    const xMax = isSpin ? this.x + m.reach * 0.8 : this.facing > 0 ? this.x + m.reach : this.x + 0.35;
    const yMin = this.y - 0.2;
    const yMax = this.y + (m.kind === 'heavy' ? 2.65 : 2.25);

    if (glenn.x >= xMin && glenn.x <= xMax && glenn.y + 1.0 >= yMin && glenn.y <= yMax) {
      glenn.applyIncomingHit(this.facing);
    }
  }

  private updateProjectiles(dt: number, glenn: GlennController): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.kind === 'kunai') {
        pr.spin += pr.facing * dt * 22.0;
      }

      if (pr.age >= pr.maxAge || pr.x < this.arenaMinX - 8 || pr.x > this.arenaMaxX + 8) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (!pr.deflected && !pr.hitPlayer) {
        const hitDistX = pr.kind === 'surge_wave' ? 1.05 : 0.72;
        if (Math.abs(pr.x - glenn.x) <= hitDistX && Math.abs(pr.y - (glenn.y + 1.05)) <= 1.25) {
          // If Glenn is actively guarding with his open umbrella -> DEFLECT projectile back at Drowned Walker!
          if (glenn.guardState === 'active') {
            pr.deflected = true;
            pr.vx = -pr.vx * 1.35;
            pr.facing = pr.vx >= 0 ? 1 : -1;
            pr.age = 0;
            glenn.triggerHitStop(0.045);
            this.audio.playGuardBlock();
            this.vfx.spawnClearDroplets(pr.x, pr.y, 16, pr.facing * 5.0, 2.8, false);
            continue;
          }
          pr.hitPlayer = true;
          glenn.applyIncomingHit(pr.facing);
          if (pr.kind === 'kunai') {
            this.projectiles.splice(i, 1);
            continue;
          }
        }
      } else if (pr.deflected && this.isAlive) {
        if (Math.abs(pr.x - this.x) <= 0.95 && Math.abs(pr.y - (this.y + 1.1)) <= 1.45) {
          this.applyDamage(pr.kind === 'surge_wave' ? 32 : 20, pr.facing, true);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private checkPlayerAttacks(glenn: GlennController): void {
    // 1. Glenn's `S` Pogo-Skiff glide deals heavy pass-through damage with per-pass cooldown
    if (glenn.actionState === 'skiff' && this.skiffHitCooldown <= 0) {
      if (Math.abs(glenn.x - this.x) <= 1.55 && Math.abs(glenn.y - this.y) <= 1.65) {
        this.skiffHitCooldown = 0.48;
        this.engaged = true;
        const hitDir: 1 | -1 = glenn.vx >= 0 ? 1 : -1;
        if (glenn.timeStop.active) {
          this.pendingTimeStopDamage += 28;
          this.hurtFlash = 0.75;
          this.audio.playEnemyHit(false);
        } else {
          this.applyDamage(28, hitDir, false);
        }
      }
    }

    // 2. Glenn's strict forward-only melee attacks (`Left Click` 1/2/3 & `Right+Left` Heavy Thrust)
    const hb = glenn.getForwardAttackHitbox();
    if (!hb.active) {
      this.lastPlayerAttackToken = '';
      return;
    }

    const token = `${glenn.actionState}:${hb.comboStep}`;
    if (token === this.lastPlayerAttackToken) return;

    const enemyHalfW = 0.62;
    const overlapX = hb.xMax >= this.x - enemyHalfW && hb.xMin <= this.x + enemyHalfW;
    const overlapY = hb.yMax >= this.y && hb.yMin <= this.y + 2.25;
    if (!overlapX || !overlapY) return;

    this.lastPlayerAttackToken = token;
    this.engaged = true;

    const baseDmg = hb.isHeavy ? 32 : hb.comboStep === 3 ? 26 : 18;
    const issenHit = this.isInIssenWindow();

    if (glenn.timeStop.active) {
      // Queue delayed strike (and even delayed Issen counter if frozen on the white flash!)
      this.pendingTimeStopDamage += issenHit ? Math.round(baseDmg * 2.6) : baseDmg;
      if (issenHit) this.pendingTimeStopIssen = true;
      this.hurtFlash = 0.85;
      this.audio.playEnemyHit(issenHit);
      this.vfx.spawnClearDroplets(this.x, this.y + 1.2, 10, glenn.facing * 3.5, 2.2, false);
      return;
    }

    if (issenHit) {
      // ONIMUSHA `一闪` (ISSEN) COUNTER HIT!!
      const critDmg = hb.isHeavy ? 68 : 54;
      this.triggerIssenCounter(glenn, critDmg);
    } else {
      // Bonus damage while stunned!
      const finalDmg = this.state === 'stunned' ? Math.round(baseDmg * 1.35) : baseDmg;
      glenn.triggerHitStop(0.045);
      this.applyDamage(finalDmg, glenn.facing, hb.isHeavy || hb.comboStep === 3);
    }
  }

  /**
   * ONIMUSHA-STYLE `一闪` (ISSEN) CRITICAL COUNTER:
   * Triggered when Glenn strikes the Drowned Walker during a Heavy Attack's brief white-light flash frame!
   */
  private triggerIssenCounter(glenn: GlennController, dmg: number): void {
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtFlash = 1.0;
    this.issenScreenFlash = 1.0;
    this.issenCalloutTimer = 1.35;

    // Dramatic freeze-frame hit-stop on BOTH characters!
    glenn.triggerHitStop(0.11);
    this.hitStopTimer = 0.11;
    glenn.cameraShake = Math.max(glenn.cameraShake, 0.55);

    // Explosive painted white Issen star burst + clear water spray!
    this.issenBursts.push({
      x: this.x,
      y: this.y + 1.32,
      age: 0,
      maxAge: 0.36,
      scale: 1.15,
    });
    this.vfx.spawnClearDroplets(this.x, this.y + 1.2, 28, glenn.facing * 6.5, 4.2, false);
    this.vfx.spawnRipple(this.x, 1.9, 0.85, 0.42);
    this.audio.playIssenCounter();

    if (this.hp <= 0) {
      this.beginDefeat();
      return;
    }

    // Cancel Heavy Attack immediately -> put Drowned Walker into 2.85s Stunned kneel!
    this.state = 'stunned';
    this.stateTimer = 0;
    this.stateDuration = this.stunDuration;
    this.stunRemaining = this.stunDuration;
    this.vx = glenn.facing * 7.8;
    this.vy = Math.min(this.vy, 0);
    this.events.onIssenTriggered?.();
  }

  private applyDamage(dmg: number, hitDir: 1 | -1, heavyImpact: boolean): void {
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtFlash = 1.0;
    this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);
    this.audio.playEnemyHit(heavyImpact);
    this.vfx.spawnClearDroplets(this.x, this.y + 1.15, heavyImpact ? 16 : 10, hitDir * 4.2, 2.5, false);

    if (this.hp <= 0) {
      this.beginDefeat();
      return;
    }

    // Light hits stagger him out of Idle/Stalk/Light windup, while Heavy Attack poise requires Issen (`一闪`) to break!
    if (this.state === 'stunned') {
      // Keep stunned so Glenn can unload a full punish combo without popping him out early
      this.vx = hitDir * 2.4;
    } else if (this.state !== 'attack' || (this.currentMove.kind === 'light' && heavyImpact)) {
      this.state = 'hurt';
      this.stateTimer = 0;
      this.stateDuration = 0.24;
      this.vx = hitDir * (heavyImpact ? 6.5 : 4.0);
    }
  }

  private beginDefeat(): void {
    this.state = 'dying';
    this.stateTimer = 0;
    this.stateDuration = 0.88;
    this.vx = 0;
    this.vy = 0;
    this.stunRemaining = 0;
    this.projectiles.length = 0;
    this.audio.playEnemyDefeat();
    this.vfx.spawnClearDroplets(this.x, this.y + 1.1, 34, 0, 4.4, false);
    this.vfx.spawnRipple(this.x, 2.2, 0.95, 0.45);
    this.events.onDefeated?.();
  }

  private integratePosition(dt: number): void {
    this.x = clamp(this.x + this.vx * dt, this.arenaMinX, this.arenaMaxX);
    if (this.y > 0 || this.vy !== 0) {
      this.vy -= 28.0 * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
      }
    }
  }

  private integrateCloak(dt: number): void {
    const targetCloak = clamp((-this.vx * this.facing) * 0.048 + (this.vy < -2 ? 0.35 : 0), -0.55, 0.78);
    const accel = (targetCloak - this.cloakAngle) * 28 - this.cloakVel * 6.5;
    this.cloakVel += accel * dt;
    this.cloakAngle = clamp(this.cloakAngle + this.cloakVel * dt, -0.75, 0.85);
  }

  public toRenderParams(realElapsed: number, rimLight: RimLightInfo): DrownedWalkerRenderParams {
    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      facing: this.facing,
      state: this.state,
      stateTimer: this.stateTimer,
      stateDuration: this.stateDuration,
      moveProfile: this.currentMove.profile,
      moveKind: this.currentMove.kind,
      moveWeapon: this.currentMove.weapon,
      moveWindup: this.currentMove.windup,
      moveActiveStart: this.currentMove.activeStart,
      moveActiveEnd: this.currentMove.activeEnd,
      issenTellActive: this.isInIssenWindow(),
      issenTellProgress: this.getIssenTellProgress(),
      hurtFlash: this.hurtFlash,
      stunRemaining: this.stunRemaining,
      walkPhase: this.walkPhase,
      cloakAngle: this.cloakAngle,
      dissolveAlpha: this.dissolveAlpha,
      realElapsed,
      rimLight,
      slashes: this.slashes,
      projectiles: this.projectiles,
      issenBursts: this.issenBursts,
    };
  }
}
