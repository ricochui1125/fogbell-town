import {
  AcousticEnvironment,
  DoorwayDef,
  GroundMaterial,
  InteriorDef,
  LocationId,
  ZoneDef,
} from '../types/game';

/**
 * Straight, continuous flat cobblestone avenue across Fogbell Town (y = 0 everywhere).
 * ZERO floating platforms, ZERO mid-air obstacles — every single building, tree, streetlamp,
 * and landmark is mathematically snapped flush to groundY = 0.
 */
export const WORLD_MIN_X = -32;
export const WORLD_MAX_X = 356;

export const ZONES: ZoneDef[] = [
  { id: 'harbor', xMin: -36, xMax: 24, lighting: 'overcast', weather: 'heavy_fog' },
  { id: 'avenue', xMin: 24, xMax: 108, lighting: 'overcast', weather: 'storm_leaves' },
  { id: 'gazebo_walk', xMin: 108, xMax: 162, lighting: 'fullmoon', weather: 'storm_leaves' },
  { id: 'cathedral_plaza', xMin: 162, xMax: 234, lighting: 'overcast', weather: 'storm_leaves' },
  { id: 'aqueduct_row', xMin: 234, xMax: 290, lighting: 'twilight', weather: 'drizzle' },
  { id: 'bell_tower', xMin: 290, xMax: 332, lighting: 'twilight', weather: 'storm_leaves' },
  { id: 'abyssal_cliff', xMin: 332, xMax: 362, lighting: 'fullmoon', weather: 'tempest' },
];

export const INTERIORS: Record<Exclude<LocationId, 'exterior'>, InteriorDef> = {
  tenement_interior: {
    id: 'tenement_interior',
    acoustic: 'indoor_windowed',
    xMin: -11,
    xMax: 11,
    floorMaterial: 'wood',
  },
  cathedral_nave: {
    id: 'cathedral_nave',
    acoustic: 'indoor_windowed',
    xMin: -16,
    xMax: 16,
    floorMaterial: 'marble',
  },
  alchemical_lab: {
    id: 'alchemical_lab',
    acoustic: 'underground',
    xMin: -14,
    xMax: 14,
    floorMaterial: 'stone',
  },
  bell_tower_interior: {
    id: 'bell_tower_interior',
    acoustic: 'indoor_windowed',
    xMin: -11,
    xMax: 11,
    floorMaterial: 'wood',
  },
};

export const DOORWAYS: DoorwayDef[] = [
  // Exterior -> 4 Enterable Interiors
  {
    id: 'enter_tenement',
    fromLocation: 'exterior',
    toLocation: 'tenement_interior',
    x: 56.8,
    targetX: -7.8,
    targetNameKey: 'tenement',
    actionKind: 'enter',
  },
  {
    id: 'enter_cathedral',
    fromLocation: 'exterior',
    toLocation: 'cathedral_nave',
    x: 196.0,
    targetX: -8.6,
    targetNameKey: 'cathedral',
    actionKind: 'enter',
  },
  {
    id: 'enter_lab',
    fromLocation: 'exterior',
    toLocation: 'alchemical_lab',
    x: 262.0,
    targetX: -11.5,
    targetNameKey: 'lab',
    actionKind: 'descend',
    isHatch: true,
  },
  {
    id: 'enter_belltower',
    fromLocation: 'exterior',
    toLocation: 'bell_tower_interior',
    x: 314.0,
    targetX: -7.6,
    targetNameKey: 'belltower',
    actionKind: 'enter',
  },
  // Interiors -> Back Outdoors
  {
    id: 'exit_tenement',
    fromLocation: 'tenement_interior',
    toLocation: 'exterior',
    x: -8.8,
    targetX: 56.8,
    targetNameKey: 'avenue',
    actionKind: 'exit',
  },
  {
    id: 'exit_cathedral',
    fromLocation: 'cathedral_nave',
    toLocation: 'exterior',
    x: -9.8,
    targetX: 196.0,
    targetNameKey: 'plaza',
    actionKind: 'exit',
  },
  {
    id: 'exit_lab',
    fromLocation: 'alchemical_lab',
    toLocation: 'exterior',
    x: -12.3,
    targetX: 262.0,
    targetNameKey: 'aqueduct',
    actionKind: 'ascend',
    isHatch: true,
  },
  {
    id: 'exit_belltower',
    fromLocation: 'bell_tower_interior',
    toLocation: 'exterior',
    x: -8.6,
    targetX: 314.0,
    targetNameKey: 'courtyard',
    actionKind: 'exit',
  },
];

export interface BuildingPlacement {
  x: number;
  kind: 'townhouse' | 'gazebo' | 'cathedral' | 'aqueduct_bay' | 'bell_tower';
  flipX?: boolean;
  scale?: number;
}

// Carefully non-overlapping placements flush to groundY = 0 across all 7 Fogbell Town districts
export const EXTERIOR_BUILDINGS: BuildingPlacement[] = [
  // Zone 1: Mist-Veiled Harbor & Old Quay
  { x: -16, kind: 'townhouse', flipX: true, scale: 0.92 },
  { x: 4, kind: 'townhouse', flipX: false, scale: 0.96 },
  // Zone 2: Flooded Cobblestone Avenue & Enterable Abandoned Tenement (door aligned at x = 56.8)
  { x: 36, kind: 'townhouse', flipX: true, scale: 1.0 },
  { x: 58, kind: 'townhouse', flipX: false, scale: 1.04 },
  { x: 78, kind: 'townhouse', flipX: true, scale: 0.98 },
  { x: 97, kind: 'townhouse', flipX: false, scale: 1.02 },
  // Zone 3: Waterfront Promenade & Oxidized Copper Fountain Gazebo
  { x: 136, kind: 'gazebo', scale: 1.04 },
  // Zone 4: Monumental Sanctum Cathedral Facade (center door at x = 196)
  { x: 196, kind: 'cathedral', scale: 1.0 },
  // Zone 5: Reverse-Flow Aqueduct Bays (iron cellar hatch at x = 262)
  { x: 244, kind: 'aqueduct_bay', scale: 1.0 },
  { x: 259, kind: 'aqueduct_bay', flipX: true, scale: 1.0 },
  { x: 274, kind: 'aqueduct_bay', scale: 1.0 },
  // Zone 6: Rusted Bell Tower & Rain-Driven Waterwheel (door at x = 314)
  { x: 314, kind: 'bell_tower', scale: 1.02 },
  // Zone 7: Cliffside Ancient Aqueduct Sea-Arch Overlook
  { x: 344, kind: 'aqueduct_bay', flipX: true, scale: 0.92 },
];

export interface TreePlacement {
  x: number;
  scale: number;
  layer: 'mid' | 'street';
  flipX?: boolean;
}

export const EXTERIOR_TREES: TreePlacement[] = [
  { x: 22, scale: 0.96, layer: 'street' },
  { x: 115, scale: 1.06, layer: 'mid', flipX: true },
  { x: 122, scale: 1.0, layer: 'street' },
  { x: 152, scale: 1.08, layer: 'street', flipX: true },
  { x: 174, scale: 1.12, layer: 'street' }, // Left of Sanctum Cathedral
  { x: 218, scale: 1.14, layer: 'street', flipX: true }, // Right of Sanctum Cathedral
  { x: 231, scale: 0.98, layer: 'mid' },
  { x: 294, scale: 1.05, layer: 'street' },
  { x: 329, scale: 1.1, layer: 'street', flipX: true },
];

export interface LampPlacement {
  x: number;
  kind: 'amber' | 'emerald';
  layer: 'mid' | 'street';
}

export const EXTERIOR_LAMPS: LampPlacement[] = [
  // Mid-Background (z = -8) atmospheric foggy lamps along stone railings
  { x: -24, kind: 'amber', layer: 'mid' },
  { x: 18, kind: 'amber', layer: 'mid' },
  { x: 114, kind: 'amber', layer: 'mid' },
  { x: 162, kind: 'amber', layer: 'mid' },
  { x: 212, kind: 'amber', layer: 'mid' }, // Matches reference right-side vintage lamp against dark foggy sky!
  { x: 232, kind: 'amber', layer: 'mid' },
  { x: 298, kind: 'amber', layer: 'mid' },
  { x: 332, kind: 'amber', layer: 'mid' },
  // Street-Edge (z = -1) vintage wrought-iron lamps anchored flush to sidewalk curb
  { x: -8, kind: 'amber', layer: 'street' },
  { x: 12, kind: 'amber', layer: 'street' },
  { x: 28, kind: 'amber', layer: 'street' },
  { x: 48, kind: 'amber', layer: 'street' },
  { x: 68, kind: 'amber', layer: 'street' },
  { x: 88, kind: 'amber', layer: 'street' },
  { x: 126, kind: 'amber', layer: 'street' },
  { x: 146, kind: 'amber', layer: 'street' },
  { x: 180, kind: 'amber', layer: 'street' },
  { x: 211, kind: 'amber', layer: 'street' },
  { x: 251, kind: 'emerald', layer: 'street' },
  { x: 266, kind: 'emerald', layer: 'street' },
  { x: 282, kind: 'emerald', layer: 'street' },
  { x: 304, kind: 'amber', layer: 'street' },
  { x: 324, kind: 'amber', layer: 'street' },
  { x: 350, kind: 'amber', layer: 'street' },
];

export const FOREGROUND_FOLIAGE_XS = [-12, 16, 46, 82, 118, 154, 186, 204, 236, 272, 308, 342];

export function getZoneAtX(x: number): ZoneDef {
  for (const z of ZONES) {
    if (x >= z.xMin && x < z.xMax) return z;
  }
  return x < ZONES[0].xMin ? ZONES[0] : ZONES[ZONES.length - 1];
}

export function getBounds(loc: LocationId): { xMin: number; xMax: number } {
  if (loc === 'exterior') return { xMin: WORLD_MIN_X, xMax: WORLD_MAX_X };
  const m = INTERIORS[loc];
  return { xMin: m.xMin, xMax: m.xMax };
}

export function getAcoustic(loc: LocationId): AcousticEnvironment {
  if (loc === 'exterior') return 'outdoor';
  return INTERIORS[loc].acoustic;
}

export function getFloorMaterial(loc: LocationId, x: number): GroundMaterial {
  if (loc !== 'exterior') return INTERIORS[loc].floorMaterial;
  if (x < 16) return 'wood';
  return 'cobble';
}

export function findNearbyDoorway(loc: LocationId, x: number): DoorwayDef | null {
  let best: DoorwayDef | null = null;
  let bestDist = 2.6;
  for (const d of DOORWAYS) {
    if (d.fromLocation !== loc) continue;
    const dist = Math.abs(d.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}
