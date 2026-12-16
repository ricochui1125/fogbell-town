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
 * bench, and Cathedral facade is mathematically anchored flush to y = 0 (groundY).
 */
export const WORLD_MIN_X = -32;
export const WORLD_MAX_X = 356;

export const ZONES: ZoneDef[] = [
  {
    id: 'harbor',
    nameZh: '雾隐旧港与栈桥',
    nameEn: 'Mist-Veiled Harbor & Pier',
    subtitleZh: '海雾弥漫的潮湿木栈与旧港石堤',
    subtitleEn: 'Sea-Mist Timber Pier & Stone Quay',
    xMin: -36,
    xMax: 24,
    lighting: 'overcast',
    weather: 'heavy_fog',
  },
  {
    id: 'avenue',
    nameZh: '积水石板街与旧城区',
    nameEn: 'Flooded Cobblestone Avenue',
    subtitleZh: '三十年未曾停歇的温热暴雨',
    subtitleEn: 'Endless Warm Storm on Wet Cobblestones',
    xMin: 24,
    xMax: 108,
    lighting: 'overcast',
    weather: 'storm_leaves',
  },
  {
    id: 'gazebo_walk',
    nameZh: '水岸长街与青铜凉亭',
    nameEn: 'Waterfront Promenade & Copper Gazebo',
    subtitleZh: '满月运河畔的氧化青铜喷泉穹顶',
    subtitleEn: 'Moonlit Canal & Verdigris Fountain Gazebo',
    xMin: 108,
    xMax: 162,
    lighting: 'fullmoon',
    weather: 'storm_leaves',
  },
  {
    id: 'cathedral_plaza',
    nameZh: '圣所大教堂广场',
    nameEn: 'Sanctum Cathedral Plaza',
    subtitleZh: '风雨教会正门与蓝紫彩绘玻璃',
    subtitleEn: 'Wind & Rain Church Portal · Endless Rain',
    xMin: 162,
    xMax: 234,
    lighting: 'overcast',
    weather: 'storm_leaves',
  },
  {
    id: 'aqueduct_row',
    nameZh: '逆流暗渠与炼金通道',
    nameEn: 'Reverse-Flow Aqueduct Walk',
    subtitleZh: '违背重力向上奔涌的雨渠与地窖铁门',
    subtitleEn: 'Upward-Flowing Canals & Lab Hatch',
    xMin: 234,
    xMax: 290,
    lighting: 'twilight',
    weather: 'drizzle',
  },
  {
    id: 'bell_tower',
    nameZh: '锈蚀钟楼与水车庭院',
    nameEn: 'Rusted Bell Tower & Waterwheel',
    subtitleZh: '雨动水车与沉默的青铜雾钟',
    subtitleEn: 'Rain-Driven Waterwheel & Bronze Fogbell',
    xMin: 290,
    xMax: 332,
    lighting: 'twilight',
    weather: 'storm_leaves',
  },
  {
    id: 'abyssal_cliff',
    nameZh: '深渊海崖观潮台',
    nameEn: 'Cliffside Abyssal Overlook',
    subtitleZh: '满月暴风之下的无尽深渊海',
    subtitleEn: 'Tempestuous Sea Cliff Beneath the Full Moon',
    xMin: 332,
    xMax: 362,
    lighting: 'fullmoon',
    weather: 'tempest',
  },
];

export const INTERIORS: Record<Exclude<LocationId, 'exterior'>, InteriorDef> = {
  tenement_interior: {
    id: 'tenement_interior',
    nameZh: '废弃旧宅室内',
    nameEn: 'Abandoned Tenement Interior',
    subtitleZh: '高窗外雨声低沉 · 炉火余烬未熄',
    subtitleEn: 'Muffled Storm Outside · Dying Hearth Embers',
    acoustic: 'indoor_windowed',
    xMin: -14,
    xMax: 14,
    floorMaterial: 'wood',
  },
  cathedral_nave: {
    id: 'cathedral_nave',
    nameZh: '圣所大教堂 · 中殿',
    nameEn: 'Sanctum Cathedral Nave',
    subtitleZh: '蓝紫彩窗映雨痕 · 圣坛静默无声',
    subtitleEn: 'Rain-Streaked Stained Glass · Sacred Nave',
    acoustic: 'indoor_windowed',
    xMin: -25,
    xMax: 25,
    floorMaterial: 'marble',
  },
  alchemical_lab: {
    id: 'alchemical_lab',
    nameZh: '地下炼金实验室',
    nameEn: 'Subterranean Alchemical Lab',
    subtitleZh: '无窗深层地窖 · 隔绝风雨仅闻滴水',
    subtitleEn: 'Windowless Underground Vault · Silent of Rain',
    acoustic: 'underground',
    xMin: -21,
    xMax: 21,
    floorMaterial: 'stone',
  },
  bell_tower_interior: {
    id: 'bell_tower_interior',
    nameZh: '锈蚀钟楼内部',
    nameEn: 'Rusted Bell Tower Belfry',
    subtitleZh: '高窗风暴低鸣 · 铁齿缓缓转动',
    subtitleEn: 'Muffled Belfry Wind · Turning Waterwheel Gears',
    acoustic: 'indoor_windowed',
    xMin: -12,
    xMax: 12,
    floorMaterial: 'wood',
  },
};

export const DOORWAYS: DoorwayDef[] = [
  // Exterior -> 4 Enterable Interiors
  {
    id: 'enter_tenement',
    fromLocation: 'exterior',
    toLocation: 'tenement_interior',
    x: 58.0,
    targetX: -10.5,
    promptZh: '废弃旧宅',
    promptEn: 'Abandoned Tenement',
    actionLabelZh: '进入',
    actionLabelEn: 'Enter',
  },
  {
    id: 'enter_cathedral',
    fromLocation: 'exterior',
    toLocation: 'cathedral_nave',
    x: 196.0,
    targetX: -21.0,
    promptZh: '圣所大教堂',
    promptEn: 'Sanctum Cathedral',
    actionLabelZh: '进入',
    actionLabelEn: 'Enter',
  },
  {
    id: 'enter_lab',
    fromLocation: 'exterior',
    toLocation: 'alchemical_lab',
    x: 262.0,
    targetX: -17.5,
    promptZh: '地下炼金实验室',
    promptEn: 'Alchemical Lab Hatch',
    actionLabelZh: '潜入',
    actionLabelEn: 'Descend',
    isHatch: true,
  },
  {
    id: 'enter_belltower',
    fromLocation: 'exterior',
    toLocation: 'bell_tower_interior',
    x: 314.0,
    targetX: -8.5,
    promptZh: '锈蚀钟楼',
    promptEn: 'Rusted Bell Tower',
    actionLabelZh: '进入',
    actionLabelEn: 'Enter',
  },
  // Interiors -> Back Outdoors
  {
    id: 'exit_tenement',
    fromLocation: 'tenement_interior',
    toLocation: 'exterior',
    x: -11.5,
    targetX: 58.0,
    promptZh: '积水石板街',
    promptEn: 'Flooded Avenue',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
  {
    id: 'exit_cathedral',
    fromLocation: 'cathedral_nave',
    toLocation: 'exterior',
    x: -22.2,
    targetX: 196.0,
    promptZh: '圣所大教堂广场',
    promptEn: 'Cathedral Plaza',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
  {
    id: 'exit_lab',
    fromLocation: 'alchemical_lab',
    toLocation: 'exterior',
    x: -18.8,
    targetX: 262.0,
    promptZh: '逆流暗渠',
    promptEn: 'Reverse Aqueduct',
    actionLabelZh: '返回地面',
    actionLabelEn: 'Ascend',
    isHatch: true,
  },
  {
    id: 'exit_belltower',
    fromLocation: 'bell_tower_interior',
    toLocation: 'exterior',
    x: -9.5,
    targetX: 314.0,
    promptZh: '钟楼庭院',
    promptEn: 'Bell Tower Courtyard',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
];

// === STRICTLY GROUND-ANCHORED EXTERIOR PROP PLACEMENTS (ZERO OVERLAP / ZERO FLOATING!) ===
export interface BuildingPlacement {
  x: number;
  kind: 'warehouse' | 'townhouse_tall' | 'townhouse_wide' | 'tenement_enterable' | 'gazebo' | 'cathedral' | 'aqueduct_bay' | 'bell_tower' | 'cliff_arch';
  variant?: number;
}

export const EXTERIOR_BUILDINGS: BuildingPlacement[] = [
  // Zone 1: Harbor warehouses
  { x: -18, kind: 'warehouse', variant: 0 },
  { x: 4, kind: 'warehouse', variant: 1 },
  // Zone 2: Victorian Townhouses & Enterable Abandoned Tenement (x = 58)
  { x: 34, kind: 'townhouse_tall', variant: 0 },
  { x: 46, kind: 'townhouse_wide', variant: 1 },
  { x: 58, kind: 'tenement_enterable', variant: 0 },
  { x: 71, kind: 'townhouse_tall', variant: 1 },
  { x: 84, kind: 'townhouse_wide', variant: 0 },
  { x: 98, kind: 'townhouse_tall', variant: 0 },
  // Zone 3: Iconic Verdigris-Copper Fountain Gazebo (x = 136)
  { x: 136, kind: 'gazebo', variant: 0 },
  // Zone 4: Monumental Sanctum Cathedral Facade (x = 196)
  { x: 196, kind: 'cathedral', variant: 0 },
  // Zone 5: Reverse-Flow Aqueduct Bays (upward-flowing luminescent channels + iron hatch at x = 262)
  { x: 244, kind: 'aqueduct_bay', variant: 0 },
  { x: 256, kind: 'aqueduct_bay', variant: 1 },
  { x: 268, kind: 'aqueduct_bay', variant: 0 },
  { x: 280, kind: 'aqueduct_bay', variant: 1 },
  // Zone 6: Rusted Bell Tower with Rain-Driven Waterwheel (x = 314)
  { x: 314, kind: 'bell_tower', variant: 0 },
  // Zone 7: Cliffside Gothic Sea-Arch
  { x: 346, kind: 'cliff_arch', variant: 0 },
];

export interface TreePlacement {
  x: number;
  scale: number;
  crimson: boolean;
  layer: 'mid' | 'street';
}

// Carefully spaced away from doors/windows so zero trees overlap entrances or clip sprites!
export const EXTERIOR_TREES: TreePlacement[] = [
  { x: 26, scale: 0.96, crimson: true, layer: 'street' },
  { x: 77, scale: 1.08, crimson: true, layer: 'street' },
  { x: 112, scale: 1.12, crimson: false, layer: 'mid' },
  { x: 123, scale: 1.05, crimson: false, layer: 'street' },
  { x: 151, scale: 1.1, crimson: true, layer: 'street' },
  { x: 175, scale: 1.18, crimson: true, layer: 'street' }, // Left of Sanctum Cathedral
  { x: 217, scale: 1.2, crimson: true, layer: 'street' },  // Right of Sanctum Cathedral
  { x: 230, scale: 1.02, crimson: true, layer: 'mid' },
  { x: 294, scale: 1.08, crimson: true, layer: 'street' },
  { x: 328, scale: 1.12, crimson: false, layer: 'street' },
  { x: 353, scale: 1.16, crimson: true, layer: 'street' },
];

export interface LampPlacement {
  x: number;
  kind: 'single' | 'double' | 'emerald';
}

export const EXTERIOR_LAMPS: LampPlacement[] = [
  { x: -24, kind: 'single' },
  { x: -8, kind: 'single' },
  { x: 14, kind: 'single' },
  { x: 30, kind: 'single' },
  { x: 51, kind: 'single' },
  { x: 65, kind: 'double' },
  { x: 91, kind: 'single' },
  { x: 118, kind: 'single' },
  { x: 129, kind: 'double' },
  { x: 144, kind: 'single' },
  { x: 168, kind: 'single' },
  { x: 184, kind: 'single' },
  { x: 208, kind: 'single' },
  { x: 224, kind: 'single' },
  { x: 249, kind: 'emerald' },
  { x: 262, kind: 'emerald' },
  { x: 275, kind: 'emerald' },
  { x: 298, kind: 'single' },
  { x: 323, kind: 'double' },
  { x: 339, kind: 'single' },
];

export const STREET_BENCHES = [40, 88, 179, 213, 336];
export const FOREGROUND_BENCHES = [36, 102, 181, 220, 304];
export const FOREGROUND_LILIES = [48, 94, 149, 203, 228, 322, 344];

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
  let bestDist = 2.4;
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
