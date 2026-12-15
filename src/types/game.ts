export type LightingMode = 'overcast' | 'twilight' | 'fullmoon';

export type WeatherMode = 'mist' | 'heavy_fog' | 'drizzle' | 'storm_leaves';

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

export type GroundMaterial = 'stone' | 'wood' | 'bridge' | 'puddle' | 'cliff';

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
  defaultLighting: LightingMode;
  cameraHeightOffset: number;
  cameraDistance: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  guardState: UmbrellaGuardState;
  guardWindupProgress: number; // 0..1 during 0.22s startup
  umbrellaOpenAmount: number; // 0..1 visual open
  umbrellaAngle: number; // radians, clamped above ground
  actionState: CharacterActionState;
  comboStep: number;
  isInvincible: boolean;
  isAirborne: boolean;
  isGliding: boolean;
  isAqueousPhantom: boolean;
  aqueousRemaining: number;
  aqueousDuration: number;
  timeStopRemaining: number;
  timeStopDuration: number;
  skiffRemaining: number;
  skiffCooldown: number;
  skiffMaxCooldown: number;
  timeStopCooldown: number;
  timeStopMaxCooldown: number;
  phantomCooldown: number;
  phantomMaxCooldown: number;
  dodgeCooldown: number;
  currentZone: ZoneDef;
  playerX: number;
  playerY: number;
  facing: 1 | -1;
  lightingMode: LightingMode;
  autoLighting: boolean;
  weatherMode: WeatherMode;
  dofEnabled: boolean;
  audioMuted: boolean;
  fps: number;
}
