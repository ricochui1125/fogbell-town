import {
  CheckpointBoothDef,
  StageDef,
  StageId,
  StagePortalDef,
} from '../types/game';

/**
 * EXPANSIVE HOLLOW KNIGHT-SCALE 14-STAGE WORLD GRAPH OF FOGBELL TOWN (`雾钟镇：深渊挽歌`):
 * - Every stage is a spacious, distinct, self-contained side-scrolling stage (72m–132m = 3 to 5.5 screens)
 *   leaving clean horizontal exploration corridors, regular-enemy room, collectible alcoves & wide boss arenas.
 * - End-of-stage / portal `[F]` transitions sit dead-center on actual painted gates, oak doors, spiral stairs,
 *   stone basement stairwells, iron reliquary doors, ascending altar arches, and the altar water sluice.
 * - STRICT SCRIPT ACCURACY: Both the Rusted Bell Tower (Map 8) and the entire Cathedral Basement
 *   (Maps 10 -> 11 -> 12) are accessed strictly from INSIDE Sanctum Cathedral Main Nave (Map 7) — NEVER outdoors!
 * - All 14 maps include a hand-painted Black Victorian British Telephone Booth (`黑色英式电话亭`) checkpoint.
 */
export const STAGE_ORDER: StageId[] = [
  'map1_entry_plaza',
  'map2_harbor_pier',
  'map3_flooded_avenue',
  'map4_mariners_tenement',
  'map5_fish_market',
  'map6_cathedral_steps',
  'map7_cathedral_nave',
  'map8_bell_tower',
  'map9_crimson_reliquary',
  'map10_b1_cistern',
  'map11_b2_labs',
  'map12_b3_vault',
  'map13_high_altar',
  'map14_b4_reservoir',
];

export const STAGES: Record<StageId, StageDef> = {
  // ===========================================================================
  // ACT I — EXTERIOR DISTRICTS (Outdoors: Full Rain & Audio, Straight Roads)
  // ===========================================================================

  // MAP 1: Town Entry & Flooded Plaza (110m — Boss #1: Drowned Walker space @ x=66..94)
  map1_entry_plaza: {
    id: 'map1_entry_plaza',
    order: 1,
    actGroup: 'act1',
    mode: 'exterior',
    xMin: 2,
    xMax: 110,
    spawnX: 12,
    acoustic: 'outdoor',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    roadKind: 'cobble',
    props: [
      { x: 10, kind: 'townhouse', flipX: true, scale: 0.96 },
      { x: 29, kind: 'townhouse', flipX: false, scale: 1.0 },
      { x: 56, kind: 'gazebo', scale: 1.02 },
      { x: 96, kind: 'townhouse', flipX: true, scale: 0.98 },
    ],
    trees: [
      { x: 21, scale: 0.98, layer: 'mid', flipX: true },
      { x: 48, scale: 1.04, layer: 'street' },
      { x: 67, scale: 1.08, layer: 'mid', flipX: true },
      { x: 86, scale: 1.05, layer: 'street', flipX: true },
    ],
    lamps: [
      { x: 8, kind: 'amber', layer: 'street' },
      { x: 24, kind: 'amber', layer: 'street' },
      { x: 37, kind: 'amber', layer: 'mid' },
      { x: 46, kind: 'amber', layer: 'street' },
      { x: 64, kind: 'amber', layer: 'street' },
      { x: 80, kind: 'amber', layer: 'street' },
      { x: 95, kind: 'amber', layer: 'mid' },
      { x: 101, kind: 'amber', layer: 'street' },
    ],
    checkpoint: { id: 'booth_map1', stageId: 'map1_entry_plaza', order: 1, x: 18 },
    portals: [
      {
        id: 'm1_to_m2_pier',
        fromStage: 'map1_entry_plaza',
        toStage: 'map2_harbor_pier',
        x: 42,
        targetX: 8,
        actionKind: 'enter',
        targetStageKey: 'map2_harbor_pier',
        visual: 'gate_iron_arch',
        scale: 0.96,
        promptY: 5.8,
      },
      {
        id: 'm1_to_m3_east',
        fromStage: 'map1_entry_plaza',
        toStage: 'map3_flooded_avenue',
        x: 104,
        targetX: 9,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        visual: 'gate_iron_arch',
        scale: 1.02,
        promptY: 6.1,
      },
    ],
  },

  // MAP 2: Harbor Pier — Optional Side Stage (96m — Wet Timber Docks, Boss #2: Harbor Master @ x=62..88)
  map2_harbor_pier: {
    id: 'map2_harbor_pier',
    order: 2,
    actGroup: 'act1',
    mode: 'exterior',
    xMin: 2,
    xMax: 96,
    spawnX: 8,
    acoustic: 'outdoor',
    lighting: 'overcast',
    weather: 'heavy_fog',
    floorMaterial: 'wood',
    roadKind: 'wood_pier',
    props: [
      { x: 24, kind: 'harbor_warehouse', scale: 1.0 },
      { x: 42, kind: 'fish_market_stall', scale: 0.94 },
      { x: 56, kind: 'harbor_warehouse', flipX: true, scale: 0.95 },
      { x: 88, kind: 'fish_market_stall', flipX: true, scale: 0.92 },
    ],
    trees: [],
    lamps: [
      { x: 10, kind: 'amber', layer: 'street' },
      { x: 29, kind: 'amber', layer: 'street' },
      { x: 47, kind: 'amber', layer: 'street' },
      { x: 65, kind: 'amber', layer: 'street' },
      { x: 82, kind: 'amber', layer: 'street' },
      { x: 92, kind: 'amber', layer: 'mid' },
    ],
    checkpoint: { id: 'booth_map2', stageId: 'map2_harbor_pier', order: 2, x: 15 },
    portals: [
      {
        id: 'm2_to_m1_return',
        fromStage: 'map2_harbor_pier',
        toStage: 'map1_entry_plaza',
        x: 6,
        targetX: 42,
        actionKind: 'exit',
        targetStageKey: 'map1_entry_plaza',
        visual: 'gate_iron_arch',
        scale: 0.96,
        promptY: 5.8,
      },
    ],
  },

  // MAP 3: Flooded Avenue & Tenement District (124m — Tenement Entrance @ x=58, East Market Gate @ x=118)
  map3_flooded_avenue: {
    id: 'map3_flooded_avenue',
    order: 3,
    actGroup: 'act1',
    mode: 'exterior',
    xMin: 2,
    xMax: 124,
    spawnX: 9,
    acoustic: 'outdoor',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    roadKind: 'cobble',
    props: [
      { x: 24, kind: 'townhouse', flipX: true, scale: 1.0 },
      { x: 41, kind: 'townhouse', flipX: false, scale: 0.96 },
      // Mariners' Tenement facade: oak doorway aligns dead-center at x = 58.0!
      { x: 59.2, kind: 'townhouse', flipX: false, scale: 1.04 },
      { x: 78, kind: 'gazebo', scale: 1.04 },
      { x: 99, kind: 'townhouse', flipX: true, scale: 1.0 },
    ],
    trees: [
      { x: 33, scale: 1.02, layer: 'mid' },
      { x: 69, scale: 1.06, layer: 'street' },
      { x: 88, scale: 1.1, layer: 'street', flipX: true },
      { x: 109, scale: 1.0, layer: 'mid', flipX: true },
    ],
    lamps: [
      { x: 10, kind: 'amber', layer: 'street' },
      { x: 28, kind: 'amber', layer: 'street' },
      { x: 48, kind: 'amber', layer: 'street' },
      { x: 66, kind: 'amber', layer: 'street' },
      { x: 84, kind: 'amber', layer: 'street' },
      { x: 104, kind: 'amber', layer: 'street' },
      { x: 114, kind: 'amber', layer: 'mid' },
    ],
    checkpoint: { id: 'booth_map3', stageId: 'map3_flooded_avenue', order: 3, x: 16 },
    portals: [
      {
        id: 'm3_to_m1_west',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map1_entry_plaza',
        x: 6,
        targetX: 102,
        actionKind: 'travel',
        targetStageKey: 'map1_entry_plaza',
        visual: 'gate_iron_arch',
        scale: 1.0,
        promptY: 6.0,
      },
      {
        id: 'm3_to_m4_tenement',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map4_mariners_tenement',
        x: 58,
        targetX: 5.5,
        actionKind: 'enter',
        targetStageKey: 'map4_mariners_tenement',
        visual: 'embedded_facade',
        promptY: 3.9,
      },
      {
        id: 'm3_to_m5_east',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map5_fish_market',
        x: 118,
        targetX: 9,
        actionKind: 'travel',
        targetStageKey: 'map5_fish_market',
        visual: 'gate_iron_arch',
        scale: 1.02,
        promptY: 6.1,
      },
    ],
  },

  // MAP 4: Mariners' Tenement — Optional Windowed Interior (72m — Boss #3: Weeping Widow & Captain's Log @ x=38..64)
  map4_mariners_tenement: {
    id: 'map4_mariners_tenement',
    order: 4,
    actGroup: 'act1',
    mode: 'interior_hall',
    xMin: 1.5,
    xMax: 72,
    spawnX: 5.5,
    acoustic: 'indoor_windowed',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    hallWestEntryArt: 'tenementInteriorBg',
    hallBayArt: 'tenementBayBg',
    windowRainStyle: 'tenement_mullion',
    interiorLights: [
      { x: 15.6, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 34.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 56.0, y: 2.3, tone: 'amber', radius: 9.5 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map4', stageId: 'map4_mariners_tenement', order: 4, x: 11.5 },
    portals: [
      {
        id: 'm4_to_m3_exit',
        fromStage: 'map4_mariners_tenement',
        toStage: 'map3_flooded_avenue',
        // Painted oak door in tenement_interior_bg.webp (24m wide) sits at normalized x = 0.105 -> 2.52m!
        x: 2.55,
        targetX: 58,
        actionKind: 'exit',
        targetStageKey: 'map3_flooded_avenue',
        visual: 'embedded_facade',
        promptY: 4.1,
      },
    ],
  },

  // MAP 5: Sunken Fish Market & Reverse-Drain Plaza (118m — Reverse Drains, Boss #4: Goblin Shark & Music Box @ x=62..100)
  map5_fish_market: {
    id: 'map5_fish_market',
    order: 5,
    actGroup: 'act1',
    mode: 'exterior',
    xMin: 2,
    xMax: 118,
    spawnX: 9,
    acoustic: 'outdoor',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    roadKind: 'cobble',
    reverseDrainXs: [38, 56, 86, 100],
    props: [
      { x: 24, kind: 'fish_market_stall', scale: 1.02 },
      { x: 38, kind: 'aqueduct_bay', scale: 1.0 },
      { x: 56, kind: 'aqueduct_bay', flipX: true, scale: 1.0 },
      { x: 70, kind: 'fish_market_stall', flipX: true, scale: 0.98 },
      { x: 86, kind: 'aqueduct_bay', scale: 1.0 },
      { x: 100, kind: 'aqueduct_bay', flipX: true, scale: 1.0 },
    ],
    trees: [
      { x: 31, scale: 0.96, layer: 'mid' },
      { x: 78, scale: 1.02, layer: 'mid', flipX: true },
    ],
    lamps: [
      { x: 11, kind: 'amber', layer: 'street' },
      { x: 30, kind: 'emerald', layer: 'street' },
      { x: 47, kind: 'emerald', layer: 'street' },
      { x: 64, kind: 'emerald', layer: 'street' },
      { x: 80, kind: 'emerald', layer: 'street' },
      { x: 94, kind: 'emerald', layer: 'street' },
      { x: 108, kind: 'amber', layer: 'street' },
    ],
    checkpoint: { id: 'booth_map5', stageId: 'map5_fish_market', order: 5, x: 16 },
    portals: [
      {
        id: 'm5_to_m3_west',
        fromStage: 'map5_fish_market',
        toStage: 'map3_flooded_avenue',
        x: 6,
        targetX: 116,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        visual: 'gate_iron_arch',
        scale: 1.0,
        promptY: 6.0,
      },
      {
        id: 'm5_to_m6_east',
        fromStage: 'map5_fish_market',
        toStage: 'map6_cathedral_steps',
        x: 112,
        targetX: 9,
        actionKind: 'ascend',
        targetStageKey: 'map6_cathedral_steps',
        visual: 'gate_iron_arch',
        scale: 1.04,
        promptY: 6.2,
      },
    ],
  },

  // MAP 6: Cathedral Grand Steps (110m — Boss #8: Abyssal Bishop @ x=44..74, Sanctum Cathedral Oak Doors @ x=90)
  map6_cathedral_steps: {
    id: 'map6_cathedral_steps',
    order: 6,
    actGroup: 'act1',
    mode: 'exterior',
    xMin: 2,
    xMax: 110,
    spawnX: 9,
    acoustic: 'outdoor',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'cobble',
    roadKind: 'cobble',
    props: [
      { x: 26, kind: 'brazier_pillar', scale: 1.0 },
      { x: 42, kind: 'brazier_pillar', scale: 1.05 },
      { x: 58, kind: 'brazier_pillar', scale: 1.05 },
      { x: 74, kind: 'brazier_pillar', scale: 1.08 },
      // Towering Sanctum Cathedral facade with warm yellow stained-glass windows & oak doors centered at x = 90!
      { x: 90, kind: 'cathedral', scale: 1.0 },
    ],
    trees: [
      { x: 20, scale: 1.08, layer: 'street' },
      { x: 35, scale: 1.02, layer: 'mid', flipX: true },
      { x: 67, scale: 1.12, layer: 'mid' },
      { x: 105, scale: 1.1, layer: 'street', flipX: true },
    ],
    lamps: [
      { x: 12, kind: 'amber', layer: 'street' },
      { x: 33, kind: 'amber', layer: 'mid' },
      { x: 50, kind: 'amber', layer: 'mid' },
      { x: 77, kind: 'amber', layer: 'street' },
      { x: 103, kind: 'amber', layer: 'street' },
    ],
    checkpoint: { id: 'booth_map6', stageId: 'map6_cathedral_steps', order: 6, x: 16 },
    portals: [
      {
        id: 'm6_to_m5_west',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map5_fish_market',
        x: 6,
        targetX: 110,
        actionKind: 'descend',
        targetStageKey: 'map5_fish_market',
        visual: 'gate_iron_arch',
        scale: 1.0,
        promptY: 6.0,
      },
      {
        id: 'm6_to_m7_cathedral',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map7_cathedral_nave',
        x: 90,
        targetX: 9,
        actionKind: 'enter',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'embedded_facade',
        promptY: 4.5,
      },
    ],
  },

  // ===========================================================================
  // SANCTUM CATHEDRAL INTERIOR — CENTRAL HUB & UPPER WINGS
  // ===========================================================================

  // MAP 7: Cathedral Main Nave — Grand Central Hub (132m — Warm Yellow Stained Glass, ALL 5 Cathedral Portals!)
  map7_cathedral_nave: {
    id: 'map7_cathedral_nave',
    order: 7,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 132,
    spawnX: 9,
    acoustic: 'indoor_windowed',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    hallWestEntryArt: 'cathedralNaveBg',
    hallBayArt: 'cathedralNaveBay',
    windowRainStyle: 'cathedral_amber',
    interiorLights: [
      { x: 12.0, y: 5.2, tone: 'amber', radius: 10 },
      { x: 30.0, y: 5.2, tone: 'amber', radius: 10 },
      { x: 54.0, y: 5.2, tone: 'amber', radius: 10 },
      { x: 78.0, y: 5.2, tone: 'amber', radius: 10 },
      { x: 102.0, y: 5.2, tone: 'amber', radius: 10 },
      { x: 122.0, y: 5.2, tone: 'amber', radius: 10 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map7', stageId: 'map7_cathedral_nave', order: 7, x: 18 },
    portals: [
      {
        // Far-West Oak Door: painted oak door in cathedral_nave_bg.webp (24m wide) sits at 0.222 -> x = 5.33m!
        id: 'm7_to_m6_west',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map6_cathedral_steps',
        x: 5.33,
        targetX: 90,
        actionKind: 'exit',
        targetStageKey: 'map6_cathedral_steps',
        visual: 'embedded_facade',
        promptY: 4.5,
      },
      {
        // West-Center Spiral Stair Door -> Map 8 Rusted Bell Tower (strictly inside Cathedral!)
        id: 'm7_to_m8_belltower',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map8_bell_tower',
        x: 34,
        targetX: 8,
        actionKind: 'ascend',
        targetStageKey: 'map8_bell_tower',
        visual: 'door_spiral_tower',
        scale: 0.96,
        promptY: 5.8,
      },
      {
        // Center-Right Stone Basement Stairwell -> Map 10 B1 Inverted Cistern (strictly inside Cathedral!)
        id: 'm7_to_m10_basement',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map10_b1_cistern',
        x: 62,
        targetX: 9,
        actionKind: 'descend',
        targetStageKey: 'map10_b1_cistern',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
      {
        // East-Side Iron Door -> Map 9 Crimson Reliquary (optional windowless interior)
        id: 'm7_to_m9_reliquary',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map9_crimson_reliquary',
        x: 84,
        targetX: 8,
        actionKind: 'enter',
        targetStageKey: 'map9_crimson_reliquary',
        visual: 'door_iron_reliquary',
        scale: 0.98,
        promptY: 5.8,
      },
      {
        // East Nave Hall (Boss #9 Choir of Silent Bells @ x=92..116) -> East Ascending Arch to Map 13 High Altar!
        id: 'm7_to_m13_altar',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map13_high_altar',
        x: 124,
        targetX: 9,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        visual: 'arch_east_altar',
        scale: 1.02,
        promptY: 6.2,
      },
    ],
  },

  // MAP 8: Rusted Bell Tower — Upper Interior (76m — Muffled Rain + Bronze Bell Pulse, Sister Serena Alcove @ x=64)
  map8_bell_tower: {
    id: 'map8_bell_tower',
    order: 8,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 76,
    spawnX: 8,
    acoustic: 'indoor_windowed',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    hallBayArt: 'belfryWingBg',
    // Unique colossal green-bronze fogbell centerpiece sits in heart of the belfry (x=24..48m)!
    hallCenterArt: 'bellTowerBelfryBg',
    hallCenterStartX: 26,
    hallCenterWidth: 24,
    windowRainStyle: 'belfry_storm',
    interiorLights: [
      { x: 10, y: 4.0, tone: 'amber', radius: 8.5 },
      { x: 32, y: 3.4, tone: 'amber', radius: 9.0 },
      { x: 44, y: 3.4, tone: 'amber', radius: 9.0 },
      { x: 64, y: 3.8, tone: 'amber', radius: 8.5 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map8', stageId: 'map8_bell_tower', order: 8, x: 16 },
    portals: [
      {
        id: 'm8_to_m7_descend',
        fromStage: 'map8_bell_tower',
        toStage: 'map7_cathedral_nave',
        x: 6.5,
        targetX: 34,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'door_spiral_tower',
        scale: 0.94,
        promptY: 5.7,
      },
    ],
  },

  // MAP 9: Crimson Reliquary — Optional Windowless Interior (82m — 0% Rain, Boss #10: Saint Vane @ x=38..68)
  map9_crimson_reliquary: {
    id: 'map9_crimson_reliquary',
    order: 9,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 82,
    spawnX: 8,
    acoustic: 'underground', // 0% rain visuals & 0% rain audio!
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'marble',
    hallBayArt: 'crimsonReliquaryBg',
    windowRainStyle: 'none',
    interiorLights: [
      { x: 14, y: 6.2, tone: 'crimson', radius: 9.5 },
      { x: 36, y: 6.2, tone: 'amber', radius: 9.5 },
      { x: 58, y: 6.2, tone: 'crimson', radius: 9.5 },
      { x: 74, y: 5.5, tone: 'amber', radius: 8.5 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map9', stageId: 'map9_crimson_reliquary', order: 9, x: 16 },
    portals: [
      {
        id: 'm9_to_m7_exit',
        fromStage: 'map9_crimson_reliquary',
        toStage: 'map7_cathedral_nave',
        x: 6.5,
        targetX: 84,
        actionKind: 'exit',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'door_iron_reliquary',
        scale: 0.96,
        promptY: 5.8,
      },
    ],
  },

  // ===========================================================================
  // CATHEDRAL BASEMENT — UNDERGROUND COMPLEX (0% Rain Visuals & 0% Rain Audio!)
  // ===========================================================================

  // MAP 10: B1 Inverted Cistern (112m — Upward Drainpipes, Boss #5: Amalgam of the Rejected @ x=62..94)
  map10_b1_cistern: {
    id: 'map10_b1_cistern',
    order: 10,
    actGroup: 'basement',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 112,
    spawnX: 9,
    acoustic: 'underground',
    lighting: 'overcast',
    weather: 'drizzle',
    floorMaterial: 'stone',
    hallBayArt: 'b1CisternBg',
    windowRainStyle: 'none',
    reverseDrainXs: [16, 40, 64, 88],
    interiorLights: [
      { x: 18, y: 4.8, tone: 'emerald', radius: 9.0 },
      { x: 44, y: 4.8, tone: 'emerald', radius: 9.0 },
      { x: 72, y: 4.8, tone: 'emerald', radius: 9.0 },
      { x: 98, y: 4.8, tone: 'amber', radius: 9.0 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map10', stageId: 'map10_b1_cistern', order: 10, x: 17 },
    portals: [
      {
        id: 'm10_to_m7_up',
        fromStage: 'map10_b1_cistern',
        toStage: 'map7_cathedral_nave',
        x: 7,
        targetX: 62,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
      {
        id: 'm10_to_m11_down',
        fromStage: 'map10_b1_cistern',
        toStage: 'map11_b2_labs',
        x: 105,
        targetX: 9,
        actionKind: 'descend',
        targetStageKey: 'map11_b2_labs',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
    ],
  },

  // MAP 11: B2 Distillation & Experimentation Labs (118m — Boss #6: Malakor & Elixir @ x=62..96)
  map11_b2_labs: {
    id: 'map11_b2_labs',
    order: 11,
    actGroup: 'basement',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 118,
    spawnX: 9,
    acoustic: 'underground',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    hallBayArt: 'alchemicalLabBay',
    windowRainStyle: 'none',
    interiorLights: [
      { x: 20, y: 3.8, tone: 'emerald', radius: 9.5 },
      { x: 46, y: 3.8, tone: 'crimson', radius: 9.5 },
      { x: 74, y: 3.8, tone: 'emerald', radius: 9.5 },
      { x: 96, y: 3.8, tone: 'crimson', radius: 9.5 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map11', stageId: 'map11_b2_labs', order: 11, x: 17 },
    portals: [
      {
        id: 'm11_to_m10_up',
        fromStage: 'map11_b2_labs',
        toStage: 'map10_b1_cistern',
        x: 7,
        targetX: 103,
        actionKind: 'ascend',
        targetStageKey: 'map10_b1_cistern',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
      {
        id: 'm11_to_m12_down',
        fromStage: 'map11_b2_labs',
        toStage: 'map12_b3_vault',
        x: 111,
        targetX: 9,
        actionKind: 'descend',
        targetStageKey: 'map12_b3_vault',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
    ],
  },

  // MAP 12: B3 Ten-Month Incubation Vault (114m — Boss #7: Ten-Month Twins @ x=52..88 + Shortcut to Nave!)
  map12_b3_vault: {
    id: 'map12_b3_vault',
    order: 12,
    actGroup: 'basement',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 114,
    spawnX: 9,
    acoustic: 'underground',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    hallBayArt: 'b3IncubationVaultBg',
    windowRainStyle: 'none',
    interiorLights: [
      { x: 18, y: 4.0, tone: 'amber', radius: 9.5 },
      { x: 42, y: 4.0, tone: 'crimson', radius: 9.5 },
      { x: 66, y: 4.0, tone: 'amber', radius: 9.5 },
      { x: 90, y: 4.0, tone: 'crimson', radius: 9.5 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map12', stageId: 'map12_b3_vault', order: 12, x: 17 },
    portals: [
      {
        id: 'm12_to_m11_up',
        fromStage: 'map12_b3_vault',
        toStage: 'map11_b2_labs',
        x: 7,
        targetX: 109,
        actionKind: 'ascend',
        targetStageKey: 'map11_b2_labs',
        visual: 'stairwell_basement',
        scale: 0.98,
        promptY: 5.5,
      },
      {
        id: 'm12_shortcut_m7',
        fromStage: 'map12_b3_vault',
        toStage: 'map7_cathedral_nave',
        x: 107,
        targetX: 62,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'stairwell_basement',
        scale: 1.0,
        promptY: 5.6,
      },
    ],
  },

  // ===========================================================================
  // SUMMIT & DEEPEST SUB-LEVEL
  // ===========================================================================

  // MAP 13: High Altar — Open Shattered Roof Tempest (104m — Boss #11: Sea-Abyss Pontiff @ x=46..80)
  map13_high_altar: {
    id: 'map13_high_altar',
    order: 13,
    actGroup: 'summit',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 104,
    spawnX: 9,
    acoustic: 'outdoor', // Shattered roof open to heavy tempest storm rain & full outdoor rain audio!
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'marble',
    hallBayArt: 'highAltarWingBg',
    // Unique shattered rose-window & Pontiff Throne dais centerpiece at x=47..77m (feathered edges!)
    hallCenterArt: 'highAltarBg',
    hallCenterStartX: 47,
    hallCenterWidth: 30,
    windowRainStyle: 'none',
    interiorLights: [
      { x: 16, y: 4.5, tone: 'amber', radius: 9.0 },
      { x: 38, y: 4.5, tone: 'amber', radius: 9.0 },
      { x: 56, y: 3.4, tone: 'amber', radius: 10.5 },
      { x: 68, y: 3.4, tone: 'amber', radius: 10.5 },
      { x: 88, y: 4.5, tone: 'amber', radius: 9.0 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map13', stageId: 'map13_high_altar', order: 13, x: 17 },
    portals: [
      {
        id: 'm13_to_m7_descend',
        fromStage: 'map13_high_altar',
        toStage: 'map7_cathedral_nave',
        x: 7,
        targetX: 122,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        visual: 'arch_east_altar',
        scale: 1.0,
        promptY: 6.1,
      },
      {
        id: 'm13_to_m14_sluice',
        fromStage: 'map13_high_altar',
        toStage: 'map14_b4_reservoir',
        x: 96,
        targetX: 9,
        actionKind: 'descend',
        targetStageKey: 'map14_b4_reservoir',
        visual: 'sluice_altar_gate',
        scale: 1.0,
        promptY: 5.5,
      },
    ],
  },

  // MAP 14: B4 Abyssal Reservoir — Final Sub-Level (116m — Colossal Chained Old God & Boss #12 Arena @ x=70..108)
  map14_b4_reservoir: {
    id: 'map14_b4_reservoir',
    order: 14,
    actGroup: 'summit',
    mode: 'interior_hall',
    xMin: 2,
    xMax: 116,
    spawnX: 9,
    acoustic: 'underground', // 0% rain visuals & audio — cavernous drips & echoes only!
    lighting: 'fullmoon',
    weather: 'heavy_fog',
    floorMaterial: 'stone',
    hallBayArt: 'abyssalWingBg',
    // Unique colossal shackled Old God fills the entire grand eastern cavern sanctum (x=80..118m)!
    hallCenterArt: 'b4AbyssalReservoirBg',
    hallCenterStartX: 80,
    hallCenterWidth: 38,
    windowRainStyle: 'none',
    interiorLights: [
      { x: 24, y: 4.5, tone: 'emerald', radius: 9.5 },
      { x: 54, y: 4.5, tone: 'emerald', radius: 9.5 },
      { x: 93, y: 5.2, tone: 'amber', radius: 13.0 },
    ],
    props: [],
    trees: [],
    lamps: [],
    checkpoint: { id: 'booth_map14', stageId: 'map14_b4_reservoir', order: 14, x: 17 },
    portals: [
      {
        id: 'm14_to_m13_ascend',
        fromStage: 'map14_b4_reservoir',
        toStage: 'map13_high_altar',
        x: 7,
        targetX: 94,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        visual: 'sluice_altar_gate',
        scale: 1.0,
        promptY: 5.5,
      },
    ],
  },
};

export const ALL_CHECKPOINTS: CheckpointBoothDef[] = STAGE_ORDER.map((id) => STAGES[id].checkpoint);

export function getStage(id: StageId): StageDef {
  return STAGES[id];
}

export function getCheckpointById(id: string): CheckpointBoothDef | null {
  return ALL_CHECKPOINTS.find((b) => b.id === id) ?? null;
}

export function findNearbyStagePortal(stageId: StageId, x: number): StagePortalDef | null {
  const stage = STAGES[stageId];
  let best: StagePortalDef | null = null;
  let bestDist = 2.6;
  for (const p of stage.portals) {
    const dist = Math.abs(p.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}

export function findNearbyCheckpointBooth(stageId: StageId, x: number): CheckpointBoothDef | null {
  const booth = STAGES[stageId].checkpoint;
  return Math.abs(booth.x - x) < 2.35 ? booth : null;
}
