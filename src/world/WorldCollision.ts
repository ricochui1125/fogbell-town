import {
  AcousticEnvironment,
  DoorwayDef,
  GroundMaterial,
  LocationId,
  PlatformDef,
  ZoneDef,
} from '../types/game';

export const WORLD_MIN_X = -42;
export const WORLD_MAX_X = 376;

export const FOGBELL_ZONES: ZoneDef[] = [
  {
    id: 'harbor',
    nameZh: '雾隐旧港与栈桥',
    nameEn: 'Mist-Veiled Harbor & Pier',
    subtitleZh: '浓雾笼罩的旧木栈桥',
    subtitleEn: 'Dense Coastal Fog & Weathered Pier',
    xMin: -46,
    xMax: 22,
    spawnX: -12,
    lighting: 'overcast',
    weather: 'heavy_fog',
    cameraHeightOffset: 2.8,
    cameraDistance: 16.5,
  },
  {
    id: 'avenue',
    nameZh: '积水石板街与旧城区',
    nameEn: 'Flooded Cobblestone Avenue',
    subtitleZh: '三十年未曾停歇的温热暴雨',
    subtitleEn: 'Endless Warm Storm Rain on Wet Cobblestones',
    xMin: 22,
    xMax: 92,
    spawnX: 56,
    lighting: 'overcast',
    weather: 'storm_leaves',
    cameraHeightOffset: 2.9,
    cameraDistance: 16.2,
  },
  {
    id: 'bridge_gazebo',
    nameZh: '东侧石拱桥与青铜凉亭',
    nameEn: 'East Stone Bridge & Copper Gazebo',
    subtitleZh: '满月运河与氧化青铜穹顶',
    subtitleEn: 'Moonlit Canal Bridge & Verdigris Fountain',
    xMin: 92,
    xMax: 154,
    spawnX: 112,
    lighting: 'fullmoon',
    weather: 'storm_leaves',
    cameraHeightOffset: 3.0,
    cameraDistance: 16.5,
  },
  {
    id: 'cathedral_plaza',
    nameZh: '圣所大教堂广场',
    nameEn: 'Sanctum Cathedral Plaza',
    subtitleZh: '风雨教会正门与彩绘玻璃',
    subtitleEn: 'Wind & Rain Church Portal · Endless Storm',
    xMin: 154,
    xMax: 228,
    spawnX: 187,
    lighting: 'overcast',
    weather: 'storm_leaves',
    cameraHeightOffset: 3.1,
    cameraDistance: 16.0,
  },
  {
    id: 'reverse_aqueduct',
    nameZh: '逆流暗渠与炼金阶梯',
    nameEn: 'Reverse-Flow Aqueduct & Cistern',
    subtitleZh: '违背重力向上奔涌的雨渠',
    subtitleEn: 'Upward-Flowing Canals & Lab Hatch',
    xMin: 228,
    xMax: 284,
    spawnX: 254,
    lighting: 'twilight',
    weather: 'drizzle',
    cameraHeightOffset: 2.9,
    cameraDistance: 16.6,
  },
  {
    id: 'bell_tower',
    nameZh: '锈蚀钟楼与水车塔',
    nameEn: 'Rusted Bell Tower & Waterwheel',
    subtitleZh: '雨动水车与寂静青铜雾钟',
    subtitleEn: 'Rain-Driven Belfry & Bronze Fogbell',
    xMin: 284,
    xMax: 332,
    spawnX: 304,
    lighting: 'twilight',
    weather: 'storm_leaves',
    cameraHeightOffset: 3.4,
    cameraDistance: 17.2,
  },
  {
    id: 'abyssal_cliff',
    nameZh: '深渊悬崖观海台',
    nameEn: 'Cliffside Abyssal Overlook',
    subtitleZh: '暴风怒海与满月回响',
    subtitleEn: 'Tempestuous Sea Cliff Beneath the Full Moon',
    xMin: 332,
    xMax: 382,
    spawnX: 356,
    lighting: 'fullmoon',
    weather: 'tempest',
    cameraHeightOffset: 3.0,
    cameraDistance: 17.0,
  },
];

export interface InteriorMeta {
  id: LocationId;
  nameZh: string;
  nameEn: string;
  subtitleZh: string;
  subtitleEn: string;
  acoustic: AcousticEnvironment;
  xMin: number;
  xMax: number;
  cameraHeightOffset: number;
  cameraDistance: number;
  floorMaterial: GroundMaterial;
  platforms: PlatformDef[];
}

export const INTERIOR_META: Record<Exclude<LocationId, 'exterior'>, InteriorMeta> = {
  tenement_interior: {
    id: 'tenement_interior',
    nameZh: '废弃旧宅室内',
    nameEn: 'Abandoned Tenement Interior',
    subtitleZh: '窗外暴雨如注 · 屋内壁炉余烬',
    subtitleEn: 'Muffled Storm Outside · Hearth Embers Within',
    acoustic: 'indoor_windowed',
    xMin: -15,
    xMax: 15,
    cameraHeightOffset: 2.4,
    cameraDistance: 14.2,
    floorMaterial: 'wood',
    platforms: [
      { id: 'ten_loft_1', xMin: 2, xMax: 14, y: 3.2, thickness: 0.3, oneWay: true, material: 'wood' },
      { id: 'ten_step_1', xMin: -4, xMax: 1.5, y: 1.7, thickness: 0.28, oneWay: true, material: 'wood' },
    ],
  },
  cathedral_nave: {
    id: 'cathedral_nave',
    nameZh: '圣所大教堂 · 中殿',
    nameEn: 'Sanctum Cathedral Nave',
    subtitleZh: '彩窗映照雨痕 · 高坛静默无声',
    subtitleEn: 'Rain-Streaked Stained Glass · Sacred Nave',
    acoustic: 'indoor_windowed',
    xMin: -27,
    xMax: 27,
    cameraHeightOffset: 3.2,
    cameraDistance: 16.4,
    floorMaterial: 'marble',
    platforms: [
      { id: 'nave_balc_l', xMin: -20, xMax: -11, y: 3.8, thickness: 0.35, oneWay: true, material: 'stone' },
      { id: 'nave_balc_r', xMin: 4, xMax: 13, y: 3.8, thickness: 0.35, oneWay: true, material: 'stone' },
    ],
  },
  alchemical_lab: {
    id: 'alchemical_lab',
    nameZh: '地下炼金实验室',
    nameEn: 'Subterranean Alchemical Lab',
    subtitleZh: '隔绝风雨的深层地窖 · 仅闻滴水回响',
    subtitleEn: 'Windowless Underground Vault · Silent of Rain',
    acoustic: 'underground',
    xMin: -23,
    xMax: 23,
    cameraHeightOffset: 2.7,
    cameraDistance: 15.2,
    floorMaterial: 'stone',
    platforms: [
      { id: 'lab_cat_1', xMin: -14, xMax: -4, y: 3.2, thickness: 0.34, oneWay: true, material: 'stone' },
      { id: 'lab_cat_2', xMin: 4, xMax: 15, y: 3.6, thickness: 0.34, oneWay: true, material: 'stone' },
    ],
  },
  bell_tower_interior: {
    id: 'bell_tower_interior',
    nameZh: '锈蚀钟楼内部',
    nameEn: 'Rusted Bell Tower Belfry',
    subtitleZh: '高窗风雨呜咽 · 齿轮低沉转动',
    subtitleEn: 'Muffled Belfry Storm · Turning Waterwheel Gears',
    acoustic: 'indoor_windowed',
    xMin: -11,
    xMax: 11,
    cameraHeightOffset: 2.9,
    cameraDistance: 15.4,
    floorMaterial: 'wood',
    platforms: [
      { id: 'bti_1', xMin: -9, xMax: -1, y: 3.0, thickness: 0.3, oneWay: true, material: 'wood' },
      { id: 'bti_2', xMin: 1, xMax: 9, y: 5.8, thickness: 0.3, oneWay: true, material: 'wood' },
      { id: 'bti_3', xMin: -9, xMax: 1, y: 8.6, thickness: 0.3, oneWay: true, material: 'wood' },
      { id: 'bti_4', xMin: -3, xMax: 9, y: 11.4, thickness: 0.32, oneWay: true, material: 'wood' },
    ],
  },
};

export const BRIDGE_START_X = 92;
export const BRIDGE_END_X = 126;
export const BRIDGE_BASE_Y = 1.1;
export const BRIDGE_ARCH_HEIGHT = 3.35;

export function getBridgeArchY(x: number): number {
  if (x <= BRIDGE_START_X || x >= BRIDGE_END_X) return BRIDGE_BASE_Y;
  const t = (x - BRIDGE_START_X) / (BRIDGE_END_X - BRIDGE_START_X);
  const arch = Math.sin(t * Math.PI);
  return BRIDGE_BASE_Y + Math.pow(arch, 1.35) * BRIDGE_ARCH_HEIGHT;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getExteriorGroundHeight(x: number): number {
  if (x < 12) return 0.0;
  if (x < 22) return 1.1 * smoothstep(12, 22, x);
  if (x < BRIDGE_START_X) return 1.1;
  if (x <= BRIDGE_END_X) return getBridgeArchY(x);
  if (x < 180) return 1.1;
  if (x < 184) return 1.1 + 0.45 * smoothstep(180, 184, x);
  if (x <= 202) return 1.55;
  if (x < 206) return 1.55 - 0.45 * smoothstep(202, 206, x);
  if (x < 228) return 1.1;
  if (x < 238) return 1.1 - 2.2 * smoothstep(228, 238, x);
  if (x < 276) return -1.1;
  if (x < 288) return -1.1 + 2.7 * smoothstep(276, 288, x);
  if (x < 332) return 1.6;
  if (x < 346) return 1.6 + 1.6 * smoothstep(332, 346, x);
  return 3.2;
}

export function getGroundHeightForLocation(location: LocationId, x: number): number {
  if (location === 'exterior') return getExteriorGroundHeight(x);
  if (location === 'cathedral_nave') {
    // Raised High Altar sanctuary steps at eastern end of Cathedral Nave
    if (x > 14 && x < 18) return 1.2 * smoothstep(14, 18, x);
    if (x >= 18) return 1.2;
    return 0.0;
  }
  return 0.0;
}

export function getGroundHeight(x: number): number {
  return getExteriorGroundHeight(x);
}

export function getGroundMaterialForLocation(location: LocationId, x: number): GroundMaterial {
  if (location !== 'exterior') return INTERIOR_META[location].floorMaterial;
  if (x < 12) return 'wood';
  if (x >= BRIDGE_START_X && x <= BRIDGE_END_X) return 'bridge';
  if (x >= 22 && x < 92) return 'puddle';
  if (x >= 154 && x < 228) return 'puddle';
  if (x >= 238 && x < 276) return 'puddle';
  if (x >= 332) return 'cliff';
  return 'stone';
}

export function getZoneAtX(x: number): ZoneDef {
  for (const z of FOGBELL_ZONES) {
    if (x >= z.xMin && x < z.xMax) return z;
  }
  return x < FOGBELL_ZONES[0].xMin
    ? FOGBELL_ZONES[0]
    : FOGBELL_ZONES[FOGBELL_ZONES.length - 1];
}

export function getBoundsForLocation(location: LocationId): { xMin: number; xMax: number } {
  if (location === 'exterior') return { xMin: WORLD_MIN_X, xMax: WORLD_MAX_X };
  const m = INTERIOR_META[location];
  return { xMin: m.xMin, xMax: m.xMax };
}

export function getPlatformsForLocation(location: LocationId): PlatformDef[] {
  if (location === 'exterior') return WORLD_PLATFORMS;
  return INTERIOR_META[location].platforms;
}

export function getAcousticForLocation(location: LocationId): AcousticEnvironment {
  if (location === 'exterior') return 'outdoor';
  return INTERIOR_META[location].acoustic;
}

export const WORLD_PLATFORMS: PlatformDef[] = [
  { id: 'harbor_crate_1', xMin: -28, xMax: -22, y: 2.3, thickness: 0.35, oneWay: true, material: 'wood' },
  { id: 'harbor_watch_1', xMin: -18, xMax: -9, y: 4.1, thickness: 0.35, oneWay: true, material: 'wood' },
  { id: 'harbor_seawall_balc', xMin: 2, xMax: 10, y: 3.1, thickness: 0.35, oneWay: true, material: 'stone' },
  { id: 'ave_balc_1', xMin: 30, xMax: 39, y: 3.8, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_2', xMin: 43, xMax: 52, y: 5.9, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_3', xMin: 58, xMax: 68, y: 4.1, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_4', xMin: 73, xMax: 84, y: 5.6, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'cath_ledge_l', xMin: 162, xMax: 171, y: 4.2, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'cath_ledge_r', xMin: 213, xMax: 222, y: 4.2, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'aqua_cat_1', xMin: 239, xMax: 248, y: 1.8, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'aqua_cat_2', xMin: 252, xMax: 263, y: 4.0, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'aqua_cat_3', xMin: 266, xMax: 276, y: 2.2, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'bell_step_1', xMin: 291, xMax: 299, y: 4.2, thickness: 0.36, oneWay: true, material: 'wood' },
  { id: 'bell_step_2', xMin: 302, xMax: 312, y: 6.7, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'bell_step_3', xMin: 294, xMax: 304, y: 9.3, thickness: 0.36, oneWay: true, material: 'wood' },
  { id: 'bell_step_4', xMin: 306, xMax: 318, y: 11.9, thickness: 0.4, oneWay: true, material: 'stone' },
  { id: 'bell_belfry_deck', xMin: 298, xMax: 316, y: 14.4, thickness: 0.45, oneWay: true, material: 'stone' },
  { id: 'bell_east_drop', xMin: 320, xMax: 329, y: 6.4, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'cliff_arch_perch', xMin: 348, xMax: 356, y: 5.7, thickness: 0.4, oneWay: true, material: 'stone' },
];

/**
 * Bidirectional enterable building & underground hatch doorways triggered by the `F` key.
 */
export const WORLD_DOORWAYS: DoorwayDef[] = [
  // Exterior -> Interiors
  {
    id: 'enter_tenement',
    fromLocation: 'exterior',
    toLocation: 'tenement_interior',
    x: 48.5,
    y: 1.1,
    targetX: -11.5,
    targetY: 0,
    promptZh: '废弃旧宅',
    promptEn: 'Abandoned Tenement',
    actionLabelZh: '进入',
    actionLabelEn: 'Enter',
  },
  {
    id: 'enter_cathedral',
    fromLocation: 'exterior',
    toLocation: 'cathedral_nave',
    x: 191.0,
    y: 1.55,
    targetX: -22.5,
    targetY: 0,
    promptZh: '圣所大教堂',
    promptEn: 'Sanctum Cathedral',
    actionLabelZh: '进入',
    actionLabelEn: 'Enter',
  },
  {
    id: 'enter_lab',
    fromLocation: 'exterior',
    toLocation: 'alchemical_lab',
    x: 256.0,
    y: -1.1,
    targetX: -19.0,
    targetY: 0,
    promptZh: '地下炼金实验室',
    promptEn: 'Underground Lab Hatch',
    actionLabelZh: '潜入',
    actionLabelEn: 'Descend',
  },
  {
    id: 'enter_belltower',
    fromLocation: 'exterior',
    toLocation: 'bell_tower_interior',
    x: 307.0,
    y: 1.6,
    targetX: -7.5,
    targetY: 0,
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
    x: -12.5,
    y: 0,
    targetX: 48.5,
    targetY: 1.1,
    promptZh: '积水石板街',
    promptEn: 'Flooded Avenue',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
  {
    id: 'exit_cathedral',
    fromLocation: 'cathedral_nave',
    toLocation: 'exterior',
    x: -24.0,
    y: 0,
    targetX: 191.0,
    targetY: 1.55,
    promptZh: '圣所大教堂广场',
    promptEn: 'Cathedral Plaza',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
  {
    id: 'exit_lab',
    fromLocation: 'alchemical_lab',
    toLocation: 'exterior',
    x: -20.5,
    y: 0,
    targetX: 256.0,
    targetY: -1.1,
    promptZh: '逆流暗渠',
    promptEn: 'Reverse Aqueduct',
    actionLabelZh: '返回地面',
    actionLabelEn: 'Ascend',
  },
  {
    id: 'exit_belltower',
    fromLocation: 'bell_tower_interior',
    toLocation: 'exterior',
    x: -8.5,
    y: 0,
    targetX: 307.0,
    targetY: 1.6,
    promptZh: '钟楼庭院',
    promptEn: 'Bell Tower Courtyard',
    actionLabelZh: '离开',
    actionLabelEn: 'Exit',
  },
];

export function findNearbyDoorway(location: LocationId, x: number, y: number): DoorwayDef | null {
  let best: DoorwayDef | null = null;
  let bestDist = 2.6;
  for (const d of WORLD_DOORWAYS) {
    if (d.fromLocation !== location) continue;
    const dist = Math.hypot(d.x - x, (d.y - y) * 1.4);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}
