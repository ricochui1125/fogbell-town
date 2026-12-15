import { GroundMaterial, PlatformDef, ZoneDef } from '../types/game';

export const WORLD_MIN_X = -42;
export const WORLD_MAX_X = 376;

export const FOGBELL_ZONES: ZoneDef[] = [
  {
    id: 'harbor',
    nameZh: '雾隐旧港与栈桥',
    nameEn: 'Mist-Veiled Harbor & Pier',
    subtitleZh: '第一幕 · 潮湿木栈与海雾灯塔',
    subtitleEn: 'Act I · Weathered Timber Pier & Sea Fog',
    xMin: -46,
    xMax: 22,
    spawnX: -12,
    defaultLighting: 'overcast',
    cameraHeightOffset: 2.8,
    cameraDistance: 16.8,
  },
  {
    id: 'avenue',
    nameZh: '积水石板街与旧城区',
    nameEn: 'Flooded Cobblestone Avenue',
    subtitleZh: '第一幕 · 维多利亚雨巷与煤气路灯',
    subtitleEn: 'Act I · Rain-Slicked Tenements & Gaslamps',
    xMin: 22,
    xMax: 92,
    spawnX: 56,
    defaultLighting: 'overcast',
    cameraHeightOffset: 3.0,
    cameraDistance: 16.5,
  },
  {
    id: 'bridge_gazebo',
    nameZh: '东侧石拱桥与青铜凉亭',
    nameEn: 'East Stone Bridge & Copper Gazebo',
    subtitleZh: '第一幕 · 满月运河与喷泉穹顶',
    subtitleEn: 'Act I · Arched Canal Bridge & Verdigris Fountain',
    xMin: 92,
    xMax: 154,
    spawnX: 112,
    defaultLighting: 'fullmoon',
    cameraHeightOffset: 3.1,
    cameraDistance: 16.8,
  },
  {
    id: 'cathedral_plaza',
    nameZh: '圣所大教堂广场',
    nameEn: 'Sanctum Cathedral Plaza',
    subtitleZh: '第一幕终章 · 彩绘玻璃与红枫雨雾',
    subtitleEn: 'Act I Climax · Stained Glass & Crimson Mist',
    xMin: 154,
    xMax: 228,
    spawnX: 187,
    defaultLighting: 'overcast',
    cameraHeightOffset: 3.2,
    cameraDistance: 16.4,
  },
  {
    id: 'reverse_aqueduct',
    nameZh: '逆流暗渠与炼金阶梯',
    nameEn: 'Reverse-Flow Aqueduct & Cistern',
    subtitleZh: '第二幕 · 违背重力的上行雨渠',
    subtitleEn: 'Act II · Gravity-Defying Drainage Canals',
    xMin: 228,
    xMax: 284,
    spawnX: 254,
    defaultLighting: 'twilight',
    cameraHeightOffset: 3.0,
    cameraDistance: 17.0,
  },
  {
    id: 'bell_tower',
    nameZh: '锈蚀钟楼与水车塔',
    nameEn: 'Rusted Bell Tower & Waterwheel',
    subtitleZh: '第三幕 · 瑟琳娜的雨动铜钟',
    subtitleEn: 'Act III · Rain-Driven Belfry & Bronze Bell',
    xMin: 284,
    xMax: 332,
    spawnX: 304,
    defaultLighting: 'twilight',
    cameraHeightOffset: 3.5,
    cameraDistance: 17.6,
  },
  {
    id: 'abyssal_cliff',
    nameZh: '深渊悬崖观海台',
    nameEn: 'Cliffside Abyssal Overlook',
    subtitleZh: '第三幕终章 · 怒海与古神回响',
    subtitleEn: 'Act III Finale · Endless Sea & Full Moon',
    xMin: 332,
    xMax: 382,
    spawnX: 356,
    defaultLighting: 'fullmoon',
    cameraHeightOffset: 3.1,
    cameraDistance: 17.4,
  },
];

// Bridge curve constants shared by collision & bridge 3D geometry
export const BRIDGE_START_X = 92;
export const BRIDGE_END_X = 126;
export const BRIDGE_BASE_Y = 1.1;
export const BRIDGE_ARCH_HEIGHT = 3.35;

export function getBridgeArchY(x: number): number {
  if (x <= BRIDGE_START_X || x >= BRIDGE_END_X) return BRIDGE_BASE_Y;
  const t = (x - BRIDGE_START_X) / (BRIDGE_END_X - BRIDGE_START_X);
  // Smooth symmetric Gothic parabolic arch (peaks cleanly at t = 0.5)
  const arch = Math.sin(t * Math.PI);
  return BRIDGE_BASE_Y + Math.pow(arch, 1.35) * BRIDGE_ARCH_HEIGHT;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous base walkable elevation along the entire 420-meter Fogbell Town map.
 * Supports smooth steps, arched stone bridges, cathedral plaza apron, sunken cistern, and sea cliff.
 */
export function getGroundHeight(x: number): number {
  // Zone 1: Harbor pier (y = 0.0) climbing seawall stairs (x = 12..22) to town street level (y = 1.1)
  if (x < 12) return 0.0;
  if (x < 22) return 1.1 * smoothstep(12, 22, x);

  // Zone 2: Flooded Cobblestone Avenue (flat wet street at y = 1.1)
  if (x < BRIDGE_START_X) return 1.1;

  // Zone 3a: East Arched Stone Bridge (sweeping stone curve over canal)
  if (x <= BRIDGE_END_X) return getBridgeArchY(x);

  // Zone 3b: Copper-Domed Gazebo Terrace & Zone 4: Sanctum Cathedral Plaza
  if (x < 180) return 1.1;
  if (x < 184) return 1.1 + 0.45 * smoothstep(180, 184, x);
  if (x <= 202) return 1.55; // Raised Cathedral entrance steps apron
  if (x < 206) return 1.55 - 0.45 * smoothstep(202, 206, x);
  if (x < 228) return 1.1;

  // Zone 5: Reverse-Flow Aqueduct descending stone stairways into sunken cistern (y = -1.1)
  if (x < 238) return 1.1 - 2.2 * smoothstep(228, 238, x);
  if (x < 276) return -1.1;
  if (x < 288) return -1.1 + 2.7 * smoothstep(276, 288, x);

  // Zone 6: Rusted Bell Tower courtyard (y = 1.6)
  if (x < 332) return 1.6;

  // Zone 7: Cliffside Abyssal Overlook ascending craggy basalt steps to y = 3.2
  if (x < 346) return 1.6 + 1.6 * smoothstep(332, 346, x);
  return 3.2;
}

export function getGroundSlopeAngle(x: number): number {
  const dx = 0.25;
  const dy = getGroundHeight(x + dx) - getGroundHeight(x - dx);
  return Math.atan2(dy, dx * 2);
}

export function getGroundMaterial(x: number): GroundMaterial {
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

/**
 * Elevated jumpable & umbrella-glideable stone balconies, harbor cranes, aqueduct catwalks,
 * and multi-story Rusted Bell Tower ascent ledges!
 */
export const WORLD_PLATFORMS: PlatformDef[] = [
  // Harbor cargo scaffold & watch balcony
  { id: 'harbor_crate_1', xMin: -28, xMax: -22, y: 2.3, thickness: 0.35, oneWay: true, material: 'wood' },
  { id: 'harbor_watch_1', xMin: -18, xMax: -9, y: 4.1, thickness: 0.35, oneWay: true, material: 'wood' },
  { id: 'harbor_seawall_balc', xMin: 2, xMax: 10, y: 3.1, thickness: 0.35, oneWay: true, material: 'stone' },

  // Flooded Avenue Victorian wrought-iron balconies & awning ledges (great for jump + umbrella slow-fall!)
  { id: 'ave_balc_1', xMin: 30, xMax: 39, y: 3.8, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_2', xMin: 43, xMax: 52, y: 5.9, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_3', xMin: 58, xMax: 68, y: 4.1, thickness: 0.32, oneWay: true, material: 'stone' },
  { id: 'ave_balc_4', xMin: 73, xMax: 84, y: 5.6, thickness: 0.32, oneWay: true, material: 'stone' },

  // Cathedral cloister flanking ledges
  { id: 'cath_ledge_l', xMin: 162, xMax: 171, y: 4.2, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'cath_ledge_r', xMin: 213, xMax: 222, y: 4.2, thickness: 0.36, oneWay: true, material: 'stone' },

  // Reverse-Flow Aqueduct multi-tier catwalks (test long umbrella-open slow-fall glides!)
  { id: 'aqua_cat_1', xMin: 239, xMax: 248, y: 1.8, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'aqua_cat_2', xMin: 252, xMax: 263, y: 4.0, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'aqua_cat_3', xMin: 266, xMax: 276, y: 2.2, thickness: 0.36, oneWay: true, material: 'stone' },

  // Rusted Bell Tower vertical exterior ascent ledges (climb all the way up to the Bronze Fogbell!)
  { id: 'bell_step_1', xMin: 291, xMax: 299, y: 4.2, thickness: 0.36, oneWay: true, material: 'wood' },
  { id: 'bell_step_2', xMin: 302, xMax: 312, y: 6.7, thickness: 0.36, oneWay: true, material: 'stone' },
  { id: 'bell_step_3', xMin: 294, xMax: 304, y: 9.3, thickness: 0.36, oneWay: true, material: 'wood' },
  { id: 'bell_step_4', xMin: 306, xMax: 318, y: 11.9, thickness: 0.4, oneWay: true, material: 'stone' },
  { id: 'bell_belfry_deck', xMin: 298, xMax: 316, y: 14.4, thickness: 0.45, oneWay: true, material: 'stone' },
  { id: 'bell_east_drop', xMin: 320, xMax: 329, y: 6.4, thickness: 0.36, oneWay: true, material: 'stone' },

  // Cliffside ruin perch
  { id: 'cliff_arch_perch', xMin: 348, xMax: 356, y: 5.7, thickness: 0.4, oneWay: true, material: 'stone' },
];
