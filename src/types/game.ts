export type LightingMode = 'overcast' | 'twilight' | 'fullmoon';

export type WeatherMode = 'heavy_fog' | 'drizzle' | 'storm_leaves' | 'tempest';

export type AcousticEnvironment = 'outdoor' | 'indoor_windowed' | 'underground';

export type Language = 'zh' | 'en';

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
 * 14 Expansive Hollow Knight-Scale Stages across Fogbell Town, Sanctum Cathedral,
 * Cathedral Underground Complex (strictly inside Cathedral), High Altar & Abyssal Reservoir.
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

export type DoorwayActionKind = 'enter' | 'exit' | 'descend' | 'ascend' | 'travel';

export type PortalSpriteKind =
  | 'gate_iron_arch'
  | 'door_spiral_tower'
  | 'stairwell_basement'
  | 'door_iron_reliquary'
  | 'arch_east_altar'
  | 'sluice_altar_gate'
  | 'embedded_facade'; // Centered directly on an existing painted building/wall door

export type PropSpriteKind =
  | 'cathedral'
  | 'townhouse'
  | 'gazebo'
  | 'aqueduct_bay'
  | 'harbor_warehouse'
  | 'fish_market_stall'
  | 'brazier_pillar';

export type InteriorBackdropKey =
  | 'cathedralNaveBg'
  | 'cathedralNaveBay'
  | 'tenementInteriorBg'
  | 'tenementBayBg'
  | 'bellTowerBelfryBg'
  | 'belfryWingBg'
  | 'crimsonReliquaryBg'
  | 'b1CisternBg'
  | 'alchemicalLabBg'
  | 'alchemicalLabBay'
  | 'b3IncubationVaultBg'
  | 'highAltarBg'
  | 'highAltarWingBg'
  | 'b4AbyssalReservoirBg'
  | 'abyssalWingBg';

export interface StagePortalDef {
  id: string;
  fromStage: StageId;
  toStage: StageId;
  x: number;
  targetX: number;
  actionKind: DoorwayActionKind;
  targetStageKey: StageId;
  visual: PortalSpriteKind;
  scale?: number;
  promptY?: number;
  isHatch?: boolean;
}

export interface CheckpointBoothDef {
  id: string;
  stageId: StageId;
  order: number; // 1..14
  x: number;
}

export interface StagePropDef {
  x: number;
  kind: PropSpriteKind;
  scale?: number;
  flipX?: boolean;
}

export interface StageTreeDef {
  x: number;
  scale: number;
  layer: 'mid' | 'street';
  flipX?: boolean;
}

export interface StageLampDef {
  x: number;
  kind: 'amber' | 'emerald' | 'crimson';
  layer: 'mid' | 'street';
}

export interface StageDef {
  id: StageId;
  order: number; // 1..14
  actGroup: StageActGroup;
  mode: 'exterior' | 'interior_hall';
  xMin: number;
  xMax: number;
  spawnX: number;
  acoustic: AcousticEnvironment;
  lighting: LightingMode;
  weather: WeatherMode;
  floorMaterial: GroundMaterial;
  roadKind?: 'cobble' | 'wood_pier';
  /** Interior multi-bay painted backdrop config (100% hand-painted, zero coded walls) */
  hallBayArt?: InteriorBackdropKey;
  hallWestEntryArt?: InteriorBackdropKey;
  hallCenterArt?: InteriorBackdropKey;
  hallCenterStartX?: number;
  hallCenterWidth?: number;
  /** Window rain streak cutouts strictly inside painted window glass panes */
  windowRainStyle?: 'none' | 'cathedral_amber' | 'tenement_mullion' | 'belfry_storm';
  /** World X coordinates of upward-flowing reverse-gravity water channels (Map 5 & Map 10) */
  reverseDrainXs?: number[];
  /** Interior warm/emerald/crimson ambient light positions (world X) for Glenn rim-lighting & halos */
  interiorLights?: { x: number; y: number; tone: 'amber' | 'emerald' | 'crimson'; radius: number }[];
  props: StagePropDef[];
  trees: StageTreeDef[];
  lamps: StageLampDef[];
  checkpoint: CheckpointBoothDef;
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
  kind: 'portal' | 'booth_activate' | 'booth_travel';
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
  unlockedBoothIds: string[];
  activeCheckpointId: string;
  toastText: string | null;
}
