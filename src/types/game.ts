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

export type LocationId =
  | 'exterior'
  | 'tenement_interior'
  | 'cathedral_nave'
  | 'alchemical_lab'
  | 'bell_tower_interior';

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

export interface ZoneDef {
  id: string;
  xMin: number;
  xMax: number;
  lighting: LightingMode;
  weather: WeatherMode;
}

export interface InteriorDef {
  id: Exclude<LocationId, 'exterior'>;
  acoustic: AcousticEnvironment;
  xMin: number;
  xMax: number;
  floorMaterial: GroundMaterial;
}

export type DoorwayActionKind = 'enter' | 'exit' | 'descend' | 'ascend';

export interface DoorwayDef {
  id: string;
  fromLocation: LocationId;
  toLocation: LocationId;
  x: number;
  targetX: number;
  targetNameKey: string;
  actionKind: DoorwayActionKind;
  isHatch?: boolean;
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

export interface HudSnapshot {
  hpSeals: number;
  maxHpSeals: number;
  zoneId: string;
  locationId: LocationId;
  nearbyDoorway: DoorwayDef | null;
  doorwayScreenPos: { x: number; y: number } | null;
  fadeOpacity: number;
  skills: SkillCooldownInfo[];
  settings: UserSettings;
  settingsOpen: boolean;
}
