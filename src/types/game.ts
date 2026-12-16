export type LightingMode = 'overcast' | 'twilight' | 'fullmoon';

export type WeatherMode = 'heavy_fog' | 'drizzle' | 'storm_leaves' | 'tempest';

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

export type GroundMaterial = 'cobble' | 'wood' | 'marble' | 'stone';

export interface ZoneDef {
  id: string;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  subtitleEn: string;
  xMin: number;
  xMax: number;
  lighting: LightingMode;
  weather: WeatherMode;
}

export interface InteriorDef {
  id: Exclude<LocationId, 'exterior'>;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  subtitleEn: string;
  acoustic: AcousticEnvironment;
  xMin: number;
  xMax: number;
  floorMaterial: GroundMaterial;
}

export interface DoorwayDef {
  id: string;
  fromLocation: LocationId;
  toLocation: LocationId;
  x: number;
  targetX: number;
  promptZh: string;
  promptEn: string;
  actionLabelZh: string;
  actionLabelEn: string;
  isHatch?: boolean;
}

export interface UmbrellaShieldGeometry {
  active: boolean;
  centerX: number; // world meters
  centerY: number; // world meters above groundY (0)
  radius: number;  // world meters
  aimAngle: number;
}

export interface HudSnapshot {
  hpSeals: number;
  maxHpSeals: number;
  zoneTitleZh: string;
  zoneTitleEn: string;
  zoneSubtitleZh: string;
  locationId: LocationId;
  nearbyDoorway: DoorwayDef | null;
  doorwayScreenPos: { x: number; y: number } | null;
  fadeOpacity: number;
}
