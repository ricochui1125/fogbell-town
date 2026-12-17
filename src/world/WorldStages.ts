import {
  EnvironmentalCheckpointDef,
  StageDef,
  StageId,
  StagePortalDef,
} from '../types/game';

/**
 * EXPANSIVE HOLLOW KNIGHT-SCALE 14-STAGE STITCHED PANORAMA WORLD GRAPH OF FOGBELL TOWN (`雾钟镇：深渊挽歌`):
 * - Every stage is an expansive 20–24 unique edge-to-edge stitched panorama (`180m–216m` wide, `9.0m` per `768×504` panel)
 *   with STRICTLY ZERO horizontal mirroring, ZERO pasted cutout stickers, ZERO coded waterfalls, and 100% empty boss arenas.
 * - Every `[F]` portal sits dead-center on a natural landmark baked directly into the panorama artwork:
 *     * Map 1 Moored Ship Dock (`x=132.5`) <-> Map 2 Return Ship Dock (`x=8.5`)
 *     * Map 3 Mariners' Tenement Oak Door (`x=92.7`) <-> Map 4 Tenement Exit Door (`x=1.9`)
 *     * Map 6 Sanctum Cathedral Main Oak Doors (`x=180.0`) <-> Map 7 Nave West Oak Door (`x=2.7`)
 *     * Map 7 Nave Baked Masonry Bays (STRICTLY INSIDE CATHEDRAL — zero doors over stained glass!):
 *       Spiral Stair Door (`x=54.0`) -> Map 8 Bell Tower
 *       Stone Basement Stairwell (`x=108.0`) -> Map 10 B1 Cistern
 *       Crimson Iron Door (`x=146.4`) -> Map 9 Crimson Reliquary
 *       Grand East Ascending Arch (`x=207.0`) -> Map 13 High Altar
 *     * Map 13 Altar Water Sluice (`x=171.0`) <-> Map 14 B4 Abyssal Reservoir (`x=7.9`, 100% empty chamber!)
 * - Auto-Activating Environmental Checkpoints (ZERO British telephone booths!):
 *     * Exterior Streets & Pier: Vintage Wrought-Iron Street Lantern (`lantern`)
 *     * Cathedral / Tenement / Bell Tower / Reliquary / High Altar: Ornate Brass Candelabra (`candelabra`)
 *     * Cathedral Basement (B1–B3) & Abyssal Reservoir (B4): Wall-Mounted Iron Oil Sconce (`sconce`)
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

const PANEL_WORLD_W = 9.0;

export const STAGES: Record<StageId, StageDef> = {
  // ===========================================================================
  // ACT I — EXTERIOR DISTRICTS (Outdoors: Full Rain & Audio, Straight Roads)
  // ===========================================================================

  // MAP 1: Town Entry & Flooded Plaza (20 panels = 180m)
  map1_entry_plaza: {
    id: 'map1_entry_plaza',
    order: 1,
    actGroup: 'act1',
    mode: 'exterior',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.0,
    xMax: 178.0,
    spawnX: 12.0,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 6.5, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 25.5, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 48.0, y: 3.8, tone: 'amber', radius: 11.0 },
      { x: 74.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 91.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 108.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 132.5, y: 3.4, tone: 'amber', radius: 11.5 },
      { x: 150.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 165.5, y: 4.7, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map1',
      stageId: 'map1_entry_plaza',
      order: 1,
      x: 20.0,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        // Moored Victorian steam-sailing ship baked directly onto the wooden dock (p13..p14)!
        id: 'm1_to_m2_ship',
        fromStage: 'map1_entry_plaza',
        toStage: 'map2_harbor_pier',
        x: 132.5,
        targetX: 11.5,
        actionKind: 'sail',
        targetStageKey: 'map2_harbor_pier',
        promptY: 3.6,
      },
      {
        // Far-East Iron Arch Gate -> Map 3 Flooded Avenue
        id: 'm1_to_m3_east',
        fromStage: 'map1_entry_plaza',
        toStage: 'map3_flooded_avenue',
        x: 172.0,
        targetX: 11.5,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 5.5,
      },
    ],
  },

  // MAP 2: Harbor Pier — Optional Side Stage (20 panels = 180m)
  map2_harbor_pier: {
    id: 'map2_harbor_pier',
    order: 2,
    actGroup: 'act1',
    mode: 'exterior',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 177.5,
    spawnX: 11.5,
    acoustic: 'outdoor',
    music: 'harbor_fog',
    lighting: 'overcast',
    weather: 'heavy_fog',
    floorMaterial: 'wood',
    ambientLights: [
      { x: 8.5, y: 3.4, tone: 'amber', radius: 11.0 },
      { x: 22.0, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 39.5, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 58.5, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 83.0, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 106.0, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 128.0, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 150.0, y: 4.6, tone: 'amber', radius: 9.5 },
      { x: 169.0, y: 4.6, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map2',
      stageId: 'map2_harbor_pier',
      order: 2,
      x: 19.0,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        // Return Moored Ship at Far-West Timber Dock (p00..p01)
        id: 'm2_to_m1_ship',
        fromStage: 'map2_harbor_pier',
        toStage: 'map1_entry_plaza',
        x: 8.5,
        targetX: 130.0,
        actionKind: 'sail',
        targetStageKey: 'map1_entry_plaza',
        promptY: 3.6,
      },
    ],
  },

  // MAP 3: Flooded Avenue & Tenement District (22 panels = 198m)
  map3_flooded_avenue: {
    id: 'map3_flooded_avenue',
    order: 3,
    actGroup: 'act1',
    mode: 'exterior',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.0,
    xMax: 196.0,
    spawnX: 11.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 15.5, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 34.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 60.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 92.7, y: 3.2, tone: 'amber', radius: 10.5 },
      { x: 120.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 146.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 162.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 184.0, y: 4.7, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map3',
      stageId: 'map3_flooded_avenue',
      order: 3,
      x: 20.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm3_to_m1_west',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map1_entry_plaza',
        x: 7.5,
        targetX: 169.0,
        actionKind: 'travel',
        targetStageKey: 'map1_entry_plaza',
        promptY: 5.5,
      },
      {
        // Mariners' Tenement baked arched oak doorway (p10)
        id: 'm3_to_m4_tenement',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map4_mariners_tenement',
        x: 92.7,
        targetX: 5.5,
        actionKind: 'enter',
        targetStageKey: 'map4_mariners_tenement',
        promptY: 3.9,
      },
      {
        id: 'm3_to_m5_east',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map5_fish_market',
        x: 190.0,
        targetX: 11.5,
        actionKind: 'travel',
        targetStageKey: 'map5_fish_market',
        promptY: 5.5,
      },
    ],
  },

  // MAP 4: Mariners' Tenement — Optional Windowed Interior (20 panels = 180m)
  map4_mariners_tenement: {
    id: 'map4_mariners_tenement',
    order: 4,
    actGroup: 'act1',
    mode: 'interior_hall',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 1.4,
    xMax: 178.0,
    spawnX: 5.5,
    acoustic: 'indoor_windowed',
    music: 'tenement',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'tenement_mullion',
    ambientLights: [
      { x: 14.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 42.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 74.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 108.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 142.0, y: 2.3, tone: 'amber', radius: 9.5 },
      { x: 168.0, y: 2.3, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map4',
      stageId: 'map4_mariners_tenement',
      order: 4,
      x: 13.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Painted wooden exit door on p00
        id: 'm4_to_m3_exit',
        fromStage: 'map4_mariners_tenement',
        toStage: 'map3_flooded_avenue',
        x: 1.9,
        targetX: 92.7,
        actionKind: 'exit',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 4.1,
      },
    ],
  },

  // MAP 5: Sunken Fish Market & Reverse-Drain Plaza (22 panels = 198m)
  map5_fish_market: {
    id: 'map5_fish_market',
    order: 5,
    actGroup: 'act1',
    mode: 'exterior',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.0,
    xMax: 196.0,
    spawnX: 11.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 15.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 36.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 54.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 70.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 91.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 111.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 129.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 147.0, y: 4.7, tone: 'emerald', radius: 9.5 },
      { x: 166.0, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 183.0, y: 4.7, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map5',
      stageId: 'map5_fish_market',
      order: 5,
      x: 20.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm5_to_m3_west',
        fromStage: 'map5_fish_market',
        toStage: 'map3_flooded_avenue',
        x: 7.5,
        targetX: 186.5,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 5.5,
      },
      {
        id: 'm5_to_m6_east',
        fromStage: 'map5_fish_market',
        toStage: 'map6_cathedral_steps',
        x: 190.0,
        targetX: 11.5,
        actionKind: 'ascend',
        targetStageKey: 'map6_cathedral_steps',
        promptY: 5.6,
      },
    ],
  },

  // MAP 6: Cathedral Grand Steps (22 panels = 198m)
  map6_cathedral_steps: {
    id: 'map6_cathedral_steps',
    order: 6,
    actGroup: 'act1',
    mode: 'exterior',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.0,
    xMax: 196.0,
    spawnX: 11.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 14.5, y: 4.7, tone: 'amber', radius: 9.5 },
      { x: 34.0, y: 4.7, tone: 'amber', radius: 10.0 },
      { x: 68.0, y: 4.8, tone: 'amber', radius: 10.0 },
      { x: 94.0, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 124.0, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 154.0, y: 5.0, tone: 'amber', radius: 10.5 },
      { x: 173.0, y: 4.4, tone: 'amber', radius: 12.0 },
      { x: 187.0, y: 4.4, tone: 'amber', radius: 12.0 },
    ],
    checkpoint: {
      id: 'cp_map6',
      stageId: 'map6_cathedral_steps',
      order: 6,
      x: 20.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm6_to_m5_west',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map5_fish_market',
        x: 7.5,
        targetX: 186.5,
        actionKind: 'descend',
        targetStageKey: 'map5_fish_market',
        promptY: 5.5,
      },
      {
        // Towering Sanctum Cathedral Carved Oak Double Doors baked dead-center @ x = 180.0m!
        id: 'm6_to_m7_cathedral',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map7_cathedral_nave',
        x: 180.0,
        targetX: 8.0,
        actionKind: 'enter',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.5,
      },
    ],
  },

  // ===========================================================================
  // SANCTUM CATHEDRAL INTERIOR — CENTRAL HUB & UPPER WINGS
  // ===========================================================================

  // MAP 7: Cathedral Main Nave — Grand Central Hub (24 panels = 216m)
  map7_cathedral_nave: {
    id: 'map7_cathedral_nave',
    order: 7,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panelCount: 24,
    panelWorldW: PANEL_WORLD_W,
    xMin: 1.8,
    xMax: 214.0,
    spawnX: 8.0,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'cathedral_amber',
    ambientLights: [
      { x: 14.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 38.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 66.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 92.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 124.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 162.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 188.0, y: 5.2, tone: 'amber', radius: 11.5 },
      { x: 207.0, y: 4.5, tone: 'amber', radius: 12.0 },
    ],
    checkpoint: {
      id: 'cp_map7',
      stageId: 'map7_cathedral_nave',
      order: 7,
      x: 18.0,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Far-West Oak Exit Door baked on p00 @ x = 2.7m
        id: 'm7_to_m6_west',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map6_cathedral_steps',
        x: 2.7,
        targetX: 180.0,
        actionKind: 'exit',
        targetStageKey: 'map6_cathedral_steps',
        promptY: 4.5,
      },
      {
        // West-Center Spiral Stair Door baked inside solid masonry arch bay @ x = 54.0m (STRICTLY INSIDE CATHEDRAL!)
        id: 'm7_to_m8_belltower',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map8_bell_tower',
        x: 54.0,
        targetX: 11.5,
        actionKind: 'ascend',
        targetStageKey: 'map8_bell_tower',
        promptY: 5.4,
      },
      {
        // Center-Right Stone Basement Stairwell baked inside solid masonry arch bay @ x = 108.0m (STRICTLY INSIDE CATHEDRAL!)
        id: 'm7_to_m10_basement',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map10_b1_cistern',
        x: 108.0,
        targetX: 11.5,
        actionKind: 'descend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 5.4,
        isHatch: true,
      },
      {
        // East-Side Crimson Iron Door baked inside solid masonry arch bay @ x = 146.4m
        id: 'm7_to_m9_reliquary',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map9_crimson_reliquary',
        x: 146.4,
        targetX: 11.5,
        actionKind: 'enter',
        targetStageKey: 'map9_crimson_reliquary',
        promptY: 5.4,
      },
      {
        // Far-East Grand Ascending Arch baked inside masonry steps bay @ x = 207.0m -> High Altar
        id: 'm7_to_m13_altar',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map13_high_altar',
        x: 207.0,
        targetX: 11.5,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        promptY: 5.8,
      },
    ],
  },

  // MAP 8: Rusted Bell Tower — Upper Interior (20 panels = 180m)
  map8_bell_tower: {
    id: 'map8_bell_tower',
    order: 8,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 177.5,
    spawnX: 11.5,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'belfry_storm',
    ambientLights: [
      { x: 16.0, y: 3.8, tone: 'amber', radius: 9.5 },
      { x: 52.0, y: 3.8, tone: 'amber', radius: 9.5 },
      { x: 90.0, y: 3.8, tone: 'amber', radius: 10.5 },
      { x: 128.0, y: 3.8, tone: 'amber', radius: 9.5 },
      { x: 162.0, y: 3.8, tone: 'amber', radius: 9.5 },
    ],
    checkpoint: {
      id: 'cp_map8',
      stageId: 'map8_bell_tower',
      order: 8,
      x: 20.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Baked Spiral Stair Door @ x = 7.9m -> Map 7 Cathedral Nave
        id: 'm8_to_m7_descend',
        fromStage: 'map8_bell_tower',
        toStage: 'map7_cathedral_nave',
        x: 7.9,
        targetX: 54.0,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.4,
      },
    ],
  },

  // MAP 9: Crimson Reliquary — Optional Windowless Sacred Room (20 panels = 180m, 0% Rain!)
  map9_crimson_reliquary: {
    id: 'map9_crimson_reliquary',
    order: 9,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 177.5,
    spawnX: 11.5,
    acoustic: 'underground', // Strictly 0% rain visuals & 0% rain audio!
    music: 'reliquary_sacred',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 24.0, y: 5.5, tone: 'crimson', radius: 10.5 },
      { x: 58.0, y: 5.5, tone: 'amber', radius: 10.5 },
      { x: 94.0, y: 5.5, tone: 'crimson', radius: 10.5 },
      { x: 130.0, y: 5.5, tone: 'amber', radius: 10.5 },
      { x: 162.0, y: 5.5, tone: 'crimson', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map9',
      stageId: 'map9_crimson_reliquary',
      order: 9,
      x: 20.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Baked Crimson Iron Double Door @ x = 7.9m -> Map 7 Cathedral Nave
        id: 'm9_to_m7_exit',
        fromStage: 'map9_crimson_reliquary',
        toStage: 'map7_cathedral_nave',
        x: 7.9,
        targetX: 146.4,
        actionKind: 'exit',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.4,
      },
    ],
  },

  // ===========================================================================
  // CATHEDRAL BASEMENT — UNDERGROUND COMPLEX (Windowless: 0% Rain, Echoing Drips!)
  // ===========================================================================

  // MAP 10: B1 Inverted Cistern (22 panels = 198m — Static Hand-Painted Waterfalls!)
  map10_b1_cistern: {
    id: 'map10_b1_cistern',
    order: 10,
    actGroup: 'basement',
    mode: 'interior_hall',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 195.5,
    spawnX: 11.5,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'overcast',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 26.0, y: 4.5, tone: 'emerald', radius: 10.0 },
      { x: 64.0, y: 4.5, tone: 'emerald', radius: 10.0 },
      { x: 104.0, y: 4.5, tone: 'emerald', radius: 10.0 },
      { x: 144.0, y: 4.5, tone: 'emerald', radius: 10.0 },
      { x: 180.0, y: 4.5, tone: 'amber', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map10',
      stageId: 'map10_b1_cistern',
      order: 10,
      x: 20.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm10_to_m7_up',
        fromStage: 'map10_b1_cistern',
        toStage: 'map7_cathedral_nave',
        x: 7.9,
        targetX: 108.0,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm10_to_m11_down',
        fromStage: 'map10_b1_cistern',
        toStage: 'map11_b2_labs',
        x: 189.0,
        targetX: 11.5,
        actionKind: 'descend',
        targetStageKey: 'map11_b2_labs',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 11: B2 Distillation & Experimentation Labs (22 panels = 198m)
  map11_b2_labs: {
    id: 'map11_b2_labs',
    order: 11,
    actGroup: 'basement',
    mode: 'interior_hall',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 195.5,
    spawnX: 11.5,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 28.0, y: 3.8, tone: 'emerald', radius: 10.5 },
      { x: 66.0, y: 3.8, tone: 'crimson', radius: 10.5 },
      { x: 106.0, y: 3.8, tone: 'emerald', radius: 10.5 },
      { x: 146.0, y: 3.8, tone: 'crimson', radius: 10.5 },
      { x: 180.0, y: 3.8, tone: 'emerald', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map11',
      stageId: 'map11_b2_labs',
      order: 11,
      x: 20.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm11_to_m10_up',
        fromStage: 'map11_b2_labs',
        toStage: 'map10_b1_cistern',
        x: 7.9,
        targetX: 185.5,
        actionKind: 'ascend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm11_to_m12_down',
        fromStage: 'map11_b2_labs',
        toStage: 'map12_b3_vault',
        x: 189.0,
        targetX: 11.5,
        actionKind: 'descend',
        targetStageKey: 'map12_b3_vault',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 12: B3 Ten-Month Incubation Vault (22 panels = 198m)
  map12_b3_vault: {
    id: 'map12_b3_vault',
    order: 12,
    actGroup: 'basement',
    mode: 'interior_hall',
    panelCount: 22,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 195.5,
    spawnX: 11.5,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 26.0, y: 4.0, tone: 'amber', radius: 10.5 },
      { x: 64.0, y: 4.0, tone: 'crimson', radius: 10.5 },
      { x: 104.0, y: 4.0, tone: 'amber', radius: 10.5 },
      { x: 144.0, y: 4.0, tone: 'crimson', radius: 10.5 },
      { x: 180.0, y: 4.0, tone: 'amber', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map12',
      stageId: 'map12_b3_vault',
      order: 12,
      x: 20.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm12_to_m11_up',
        fromStage: 'map12_b3_vault',
        toStage: 'map11_b2_labs',
        x: 7.9,
        targetX: 185.5,
        actionKind: 'ascend',
        targetStageKey: 'map11_b2_labs',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm12_shortcut_m7',
        fromStage: 'map12_b3_vault',
        toStage: 'map7_cathedral_nave',
        x: 189.0,
        targetX: 108.0,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.4,
        isHatch: true,
      },
    ],
  },

  // ===========================================================================
  // SUMMIT & DEEPEST SUB-LEVEL
  // ===========================================================================

  // MAP 13: High Altar — Open Shattered Roof Tempest (20 panels = 180m)
  map13_high_altar: {
    id: 'map13_high_altar',
    order: 13,
    actGroup: 'summit',
    mode: 'interior_hall',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 177.5,
    spawnX: 11.5,
    acoustic: 'outdoor', // Shattered roof open to heavy tempest storm rain & outdoor storm audio!
    music: 'cathedral_sacred',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 24.0, y: 4.5, tone: 'amber', radius: 10.0 },
      { x: 64.0, y: 4.5, tone: 'amber', radius: 10.0 },
      { x: 108.0, y: 3.6, tone: 'amber', radius: 12.0 },
      { x: 124.0, y: 3.6, tone: 'amber', radius: 12.0 },
      { x: 158.0, y: 4.5, tone: 'amber', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map13',
      stageId: 'map13_high_altar',
      order: 13,
      x: 20.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        id: 'm13_to_m7_descend',
        fromStage: 'map13_high_altar',
        toStage: 'map7_cathedral_nave',
        x: 7.9,
        targetX: 204.0,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.6,
      },
      {
        // Halo-Free Baked Altar Water Sluice @ x = 171.0m -> Map 14 B4 Abyssal Reservoir
        id: 'm13_to_m14_sluice',
        fromStage: 'map13_high_altar',
        toStage: 'map14_b4_reservoir',
        x: 171.0,
        targetX: 11.5,
        actionKind: 'descend',
        targetStageKey: 'map14_b4_reservoir',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 14: B4 Abyssal Reservoir — Final Sub-Level (20 panels = 180m, 100% EMPTY CHAMBER!)
  map14_b4_reservoir: {
    id: 'map14_b4_reservoir',
    order: 14,
    actGroup: 'summit',
    mode: 'interior_hall',
    panelCount: 20,
    panelWorldW: PANEL_WORLD_W,
    xMin: 2.5,
    xMax: 177.5,
    spawnX: 11.5,
    acoustic: 'underground', // 0% rain visuals & 0% rain audio — echoing drips + deep abyssal rumble!
    music: 'abyssal_cavern',
    lighting: 'fullmoon',
    weather: 'heavy_fog',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 32.0, y: 4.5, tone: 'emerald', radius: 10.5 },
      { x: 76.0, y: 4.5, tone: 'emerald', radius: 10.5 },
      { x: 120.0, y: 4.5, tone: 'emerald', radius: 10.5 },
      { x: 158.0, y: 4.5, tone: 'emerald', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map14',
      stageId: 'map14_b4_reservoir',
      order: 14,
      x: 20.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        // Halo-Free Baked Abyssal Water Sluice @ x = 7.9m -> Map 13 High Altar
        id: 'm14_to_m13_ascend',
        fromStage: 'map14_b4_reservoir',
        toStage: 'map13_high_altar',
        x: 7.9,
        targetX: 168.0,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },
};

export const ALL_CHECKPOINTS: EnvironmentalCheckpointDef[] = STAGE_ORDER.map((id) => STAGES[id].checkpoint);

export function getStage(id: StageId): StageDef {
  return STAGES[id];
}

export function getCheckpointById(id: string): EnvironmentalCheckpointDef | null {
  return ALL_CHECKPOINTS.find((cp) => cp.id === id) ?? null;
}

export function findNearbyStagePortal(stageId: StageId, x: number): StagePortalDef | null {
  const stage = STAGES[stageId];
  let best: StagePortalDef | null = null;
  let bestDist = 3.0;
  for (const p of stage.portals) {
    const dist = Math.abs(p.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}

export function findNearbyCheckpoint(stageId: StageId, x: number): EnvironmentalCheckpointDef | null {
  const cp = STAGES[stageId].checkpoint;
  return Math.abs(cp.x - x) < 2.25 ? cp : null;
}
