export type LightingMode = 'overcast' | 'twilight' | 'fullmoon';

export type WeatherMode = 'heavy_fog' | 'drizzle' | 'storm_leaves' | 'tempest';

export type AcousticEnvironment = 'outdoor' | 'indoor_windowed' | 'underground';

export type StageMusicKind =
  | 'exterior_rain'
  | 'harbor_fog'
  | 'tenement'
  | 'cathedral_sacred'
  | 'reliquary_sacred'
  | 'sewer_drips'
  | 'abyssal_cavern';

export type CheckpointFixtureKind = 'lantern' | 'candelabra' | 'sconce';

/** Strictly single-language UI selection: Simplified Chinese, Traditional Chinese, or English */
export type Language = 'zh' | 'zh-TW' | 'en';

export type ResolutionPreset = 'auto' | '1280x720' | '1600x900' | '1920x1080';

export type KeybindAction =
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'dodge'
  | 'skiff'
  | 'timeStop'
  | 'phantom'
  | 'interact';

export type KeybindMap = Record<KeybindAction, string>;

export interface SoundSettings {
  master: number; // 0..1
  rain: number;   // 0..1
  sfx: number;    // 0..1
  muted: boolean;
}

export interface UserSettings {
  language: Language;
  resolution: ResolutionPreset;
  sound: SoundSettings;
  keybinds: KeybindMap;
}

/**
 * 14 Connected 2.5D Stages across Fogbell Town, Sanctum Cathedral,
 * Cathedral Basement Complex (strictly inside Cathedral), High Altar & Abyssal Reservoir.
 */
export type StageId =
  | 'map1_entry_plaza'
  | 'map2_harbor_pier'
  | 'map3_flooded_avenue'
  | 'map4_mariners_tenement'
  | 'map5_fish_market'
  | 'map6_cathedral_steps'
  | 'map7_cathedral_nave'
  | 'map8_bell_tower'
  | 'map9_crimson_reliquary'
  | 'map10_b1_cistern'
  | 'map11_b2_labs'
  | 'map12_b3_vault'
  | 'map13_high_altar'
  | 'map14_b4_reservoir';

export type StageActGroup = 'act1' | 'cathedral' | 'basement' | 'summit';

export type UmbrellaGuardState = 'closed' | 'deploying' | 'active';

export type CharacterActionState =
  | 'idle'
  | 'walk'
  | 'jump_anticipation'
  | 'jump'
  | 'fall'
  | 'glide'
  | 'dodge'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy_thrust'
  | 'skiff'
  | 'timestop_cast'
  | 'hurt';

export type GroundMaterial = 'cobble' | 'wood' | 'marble' | 'stone';

export type DoorwayActionKind = 'enter' | 'exit' | 'descend' | 'ascend' | 'travel' | 'sail';

export interface StagePortalDef {
  id: string;
  fromStage: StageId;
  toStage: StageId;
  /** Exact world X aligned dead-center on the baked doorway / ship / stairway / gate / sluice */
  x: number;
  targetX: number;
  actionKind: DoorwayActionKind;
  targetStageKey: StageId;
  promptY?: number;
  isHatch?: boolean;
}

export interface EnvironmentalCheckpointDef {
  id: string;
  stageId: StageId;
  order: number; // 1..14
  x: number;
  /** Zone-matched fixture: street lantern (streets/pier), brass candelabra (cathedral/tenement), oil sconce (basement/reservoir) */
  fixture: CheckpointFixtureKind;
  /** World height above groundY (0 for ground fixtures, ~2.1m for wall-mounted oil sconces) */
  mountY: number;
}

export interface StageAmbientLight {
  x: number;
  y: number;
  tone: 'amber' | 'emerald' | 'crimson';
  radius: number;
}

export interface StageDef {
  id: StageId;
  order: number; // 1..14
  actGroup: StageActGroup;
  mode: 'exterior' | 'interior_hall';
  /**
   * Ordered list of STRICTLY UNIQUE lossless 16:9 PNG panel URLs (`./assets/maps/<stageId>/panel_01.png`...).
   * Validated at startup by `MapValidator.ts` for zero duplicates and zero horizontal mirroring.
   */
  panels: string[];
  /** Explicit safeguard: background panels MUST NEVER be horizontally flipped */
  allowPanelFlip: false;
  /** World meters spanned by each native 16:9 widescreen panel (`25.6m` at `viewportHeight = 14.4m`) */
  panelWorldW: number;
  /** Hard physical left collision wall just inside the starting structure/door (no walk-off transitions!) */
  minWalkableX: number;
  /** Hard physical right collision wall just inside the final-panel end wall/door/ship rail */
  maxWalkableX: number;
  spawnX: number;
  acoustic: AcousticEnvironment;
  music: StageMusicKind;
  lighting: LightingMode;
  weather: WeatherMode;
  floorMaterial: GroundMaterial;
  /** Window rain streaks clipped strictly inside painted window glass panes */
  windowRainStyle?: 'none' | 'cathedral_amber' | 'tenement_mullion' | 'belfry_storm';
  /** World light positions solely for Glenn rim-lighting & subtle live glow shimmer */
  ambientLights: StageAmbientLight[];
  checkpoint: EnvironmentalCheckpointDef;
  portals: StagePortalDef[];
}

export interface UmbrellaShieldGeometry {
  active: boolean;
  centerX: number; // world meters
  centerY: number; // world meters above groundY (0)
  radius: number;  // world meters
  aimAngle: number;
}

export interface SkillCooldownInfo {
  action: 'dodge' | 'skiff' | 'timeStop' | 'phantom';
  cooldown: number;
  maxCooldown: number;
  activeRemaining: number;
  activeDuration: number;
}

export interface WorldPromptSnapshot {
  kind: 'portal' | 'checkpoint_travel';
  actionText: string;
  targetText: string;
  screenX: number;
  screenY: number;
}

export interface HudSnapshot {
  hpSeals: number;
  maxHpSeals: number;
  stageId: StageId;
  nearbyPrompt: WorldPromptSnapshot | null;
  fadeOpacity: number;
  skills: SkillCooldownInfo[];
  settings: UserSettings;
  settingsOpen: boolean;
  devMode: boolean;
  fastTravelOpen: boolean;
  unlockedCheckpointIds: string[];
  activeCheckpointId: string;
  toastText: string | null;
}
