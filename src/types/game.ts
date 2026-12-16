export type LightingMode = 'overcast' | 'twilight' | 'fullmoon';

export type WeatherMode = 'mist' | 'heavy_fog' | 'drizzle' | 'storm_leaves' | 'tempest';

export type AcousticEnvironment = 'outdoor' | 'indoor_windowed' | 'underground';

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
  | 'jump'
  | 'fall'
  | 'glide'
  | 'dodge'
  | 'attack1'
  | 'attack2'
  | 'attack3'
  | 'heavy_thrust'
  | 'skiff'
  | 'timestop_cast';

export type GroundMaterial = 'stone' | 'wood' | 'bridge' | 'puddle' | 'cliff' | 'marble';

export interface PlatformDef {
  id: string;
  xMin: number;
  xMax: number;
  y: number;
  thickness: number;
  oneWay: boolean;
  material: GroundMaterial;
  zCenter?: number;
  depth?: number;
}

export interface ZoneDef {
  id: string;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  subtitleEn: string;
  xMin: number;
  xMax: number;
  spawnX: number;
  lighting: LightingMode;
  weather: WeatherMode;
  cameraHeightOffset: number;
  cameraDistance: number;
}

export interface DoorwayDef {
  id: string;
  fromLocation: LocationId;
  toLocation: LocationId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  promptZh: string;
  promptEn: string;
  actionLabelZh: string;
  actionLabelEn: string;
}

export interface HudSnapshot {
  hpSeals: number; // 0..3 Silver Pocket-Watch / Lantern Seals (3 hits = death)
  maxHpSeals: number;
  guardState: UmbrellaGuardState;
  actionState: CharacterActionState;
  timeStopRemaining: number;
  zoneTitleZh: string;
  zoneTitleEn: string;
  zoneSubtitleZh: string;
  zoneSubtitleEn: string;
  locationId: LocationId;
  nearbyDoorway: DoorwayDef | null;
  doorwayScreenPos: { x: number; y: number } | null;
  fadeOpacity: number; // 0..1 smooth black transition when entering/exiting buildings
}
