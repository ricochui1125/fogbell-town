import {
  StageDef,
  StageId,
  StagePortalDef,
} from '../types/game';

/**
 * 14-STAGE WORLD GRAPH OF FOGBELL TOWN (`雾钟镇：深渊挽歌`):
 * - Every stage uses strictly unique, non-repeating, non-mirrored native 16:9 (`1344×756`) lossless PNG panels
 *   stored under `public/assets/maps/<stageId>/panel_01.png .. panel_NN.png`.
 * - Every panel renders at its exact natural 16:9 aspect ratio (`25.6m × 14.4m`, ZERO vertical stretching!).
 * - Zero prop/door/checkpoint sprite overlays: ALL doorways, archways, stairwells, ships & lanterns are part of
 *   the background PNGs themselves, while `[F]` transitions are strictly invisible triggers centered on those doors.
 * - Checkpoints removed: character `[X]` World Map Travel skill opens the 14-stage map anywhere outside combat
 *   (stages remain locked until first visited, or unlocked in Developer Mode `F1` / `~`).
 * - Hard-blocked physical collision walls `[minWalkableX, maxWalkableX]` sit inside every stage's start/end walls:
 *   players can NEVER walk directly off a map edge into another map; explicit `[F]` or `[X]` travel is required.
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

const PANEL_WORLD_W = 25.6; // Exact 16:9 natural aspect width when viewportHeight = 14.4m!

function makeSequentialPanels(stageId: StageId, count: number): string[] {
  const list: string[] = [];
  for (let i = 1; i <= count; i++) {
    list.push(`./assets/maps/${stageId}/panel_${String(i).padStart(2, '0')}.png`);
  }
  return list;
}

export const STAGES: Record<StageId, StageDef> = {
  // ===========================================================================
  // ACT I — EXTERIOR DISTRICTS (Outdoors: Full Rain & Audio, Straight Roads)
  // ===========================================================================

  // MAP 1: Town Entry & Flooded Plaza (6 Unique Full-Scene 16:9 Panels = 153.6m)
  map1_entry_plaza: {
    id: 'map1_entry_plaza',
    order: 1,
    actGroup: 'act1',
    mode: 'exterior',
    panels: makeSequentialPanels('map1_entry_plaza', 6),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 4.2,
    maxWalkableX: 150.2,
    spawnX: 9.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 31.7, y: 6.6, tone: 'amber', radius: 9.0 },
      { x: 45.1, y: 6.6, tone: 'amber', radius: 9.0 },
      { x: 64.0, y: 6.8, tone: 'amber', radius: 9.5 },
      { x: 85.3, y: 6.2, tone: 'amber', radius: 8.5 },
      { x: 115.0, y: 6.8, tone: 'amber', radius: 10.0 },
      { x: 131.7, y: 8.0, tone: 'amber', radius: 9.0 },
      { x: 146.2, y: 6.6, tone: 'amber', radius: 8.5 },
      { x: 151.2, y: 6.6, tone: 'amber', radius: 8.5 },
    ],
    portals: [
      {
        // Moored Victorian steam-sailing ferry painted into panel_05
        id: 'm1_to_m2_ship',
        fromStage: 'map1_entry_plaza',
        toStage: 'map2_harbor_pier',
        x: 118.0,
        targetX: 13.5,
        actionKind: 'sail',
        targetStageKey: 'map2_harbor_pier',
        promptY: 4.2,
      },
      {
        // Solid East Fortified Gatehouse double oak doors painted into panel_06
        id: 'm1_to_m3_east',
        fromStage: 'map1_entry_plaza',
        toStage: 'map3_flooded_avenue',
        x: 149.4,
        targetX: 5.5,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 6.2,
      },
    ],
  },

  // MAP 2: Harbor Pier — Optional Side Stage (5 Unique Full-Scene 16:9 Panels = 128.0m)
  map2_harbor_pier: {
    id: 'map2_harbor_pier',
    order: 2,
    actGroup: 'act1',
    mode: 'exterior',
    panels: makeSequentialPanels('map2_harbor_pier', 5),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 4.6,
    maxWalkableX: 121.0,
    spawnX: 13.5,
    acoustic: 'outdoor',
    music: 'harbor_fog',
    lighting: 'overcast',
    weather: 'heavy_fog',
    floorMaterial: 'wood',
    ambientLights: [
      { x: 14.1, y: 5.8, tone: 'amber', radius: 9.5 },
      { x: 38.0, y: 5.6, tone: 'amber', radius: 9.0 },
      { x: 43.4, y: 5.8, tone: 'amber', radius: 8.5 },
      { x: 65.3, y: 6.5, tone: 'amber', radius: 9.5 },
      { x: 85.9, y: 10.4, tone: 'amber', radius: 11.0 },
      { x: 109.4, y: 6.8, tone: 'amber', radius: 9.0 },
    ],
    portals: [
      {
        // Return ferry moored alongside the boarding pier painted into panel_01
        id: 'm2_to_m1_ship',
        fromStage: 'map2_harbor_pier',
        toStage: 'map1_entry_plaza',
        x: 9.5,
        targetX: 115.5,
        actionKind: 'sail',
        targetStageKey: 'map1_entry_plaza',
        promptY: 4.2,
      },
    ],
  },

  // MAP 3: Flooded Avenue & Tenement District (3 Unique 16:9 Panels = 76.8m)
  map3_flooded_avenue: {
    id: 'map3_flooded_avenue',
    order: 3,
    actGroup: 'act1',
    mode: 'exterior',
    panels: makeSequentialPanels('map3_flooded_avenue', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 73.4,
    spawnX: 5.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 11.4, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 29.6, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 34.4, y: 3.2, tone: 'amber', radius: 11.0 },
      { x: 65.4, y: 4.9, tone: 'amber', radius: 10.0 },
    ],
    portals: [
      {
        // West stone portcullis archway painted into panel_01
        id: 'm3_to_m1_west',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map1_entry_plaza',
        x: 2.3,
        targetX: 146.5,
        actionKind: 'travel',
        targetStageKey: 'map1_entry_plaza',
        promptY: 5.5,
      },
      {
        // Mariners' Tenement arched oak front doorway painted into panel_02
        id: 'm3_to_m4_tenement',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map4_mariners_tenement',
        x: 34.4,
        targetX: 5.0,
        actionKind: 'enter',
        targetStageKey: 'map4_mariners_tenement',
        promptY: 4.0,
      },
      {
        // East fortified oak gatehouse painted into panel_03
        id: 'm3_to_m5_east',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map5_fish_market',
        x: 73.4,
        targetX: 5.5,
        actionKind: 'travel',
        targetStageKey: 'map5_fish_market',
        promptY: 5.6,
      },
    ],
  },

  // MAP 4: Mariners' Tenement — Optional Windowed Interior (Pristine Unbroken 16:9 Stage = 25.6m)
  map4_mariners_tenement: {
    id: 'map4_mariners_tenement',
    order: 4,
    actGroup: 'act1',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map4_mariners_tenement', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 1.8,
    maxWalkableX: 23.6,
    spawnX: 5.0,
    acoustic: 'indoor_windowed',
    music: 'tenement',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'tenement_mullion',
    ambientLights: [
      { x: 16.5, y: 2.5, tone: 'amber', radius: 11.5 },
    ],
    portals: [
      {
        // Painted oak entrance door on the left wall of panel_01
        id: 'm4_to_m3_exit',
        fromStage: 'map4_mariners_tenement',
        toStage: 'map3_flooded_avenue',
        x: 2.6,
        targetX: 34.4,
        actionKind: 'exit',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 4.2,
      },
    ],
  },

  // MAP 5: Sunken Fish Market & Reverse-Drain Plaza (3 Unique 16:9 Panels = 76.8m)
  map5_fish_market: {
    id: 'map5_fish_market',
    order: 5,
    actGroup: 'act1',
    mode: 'exterior',
    panels: makeSequentialPanels('map5_fish_market', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 73.4,
    spawnX: 5.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 11.2, y: 4.9, tone: 'emerald', radius: 10.0 },
      { x: 29.8, y: 4.9, tone: 'emerald', radius: 10.0 },
      { x: 65.4, y: 4.9, tone: 'amber', radius: 10.0 },
    ],
    portals: [
      {
        // West stone portcullis archway painted into panel_01
        id: 'm5_to_m3_west',
        fromStage: 'map5_fish_market',
        toStage: 'map3_flooded_avenue',
        x: 2.3,
        targetX: 70.6,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 5.5,
      },
      {
        // East fortified gatehouse painted into panel_03
        id: 'm5_to_m6_east',
        fromStage: 'map5_fish_market',
        toStage: 'map6_cathedral_steps',
        x: 73.4,
        targetX: 5.5,
        actionKind: 'ascend',
        targetStageKey: 'map6_cathedral_steps',
        promptY: 5.6,
      },
    ],
  },

  // MAP 6: Cathedral Grand Steps (3 Unique 16:9 Panels = 76.8m)
  map6_cathedral_steps: {
    id: 'map6_cathedral_steps',
    order: 6,
    actGroup: 'act1',
    mode: 'exterior',
    panels: makeSequentialPanels('map6_cathedral_steps', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 67.2,
    spawnX: 5.5,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 14.5, y: 4.8, tone: 'amber', radius: 10.5 },
      { x: 31.6, y: 4.9, tone: 'amber', radius: 10.5 },
      { x: 38.6, y: 4.9, tone: 'amber', radius: 10.5 },
      { x: 45.6, y: 4.9, tone: 'amber', radius: 10.5 },
      { x: 61.2, y: 4.6, tone: 'amber', radius: 12.0 },
      { x: 69.6, y: 4.6, tone: 'amber', radius: 12.0 },
    ],
    portals: [
      {
        // West stone portcullis archway painted into panel_01
        id: 'm6_to_m5_west',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map5_fish_market',
        x: 2.3,
        targetX: 70.6,
        actionKind: 'descend',
        targetStageKey: 'map5_fish_market',
        promptY: 5.5,
      },
      {
        // Towering Sanctum Cathedral Carved Double Oak Doors painted into panel_03
        id: 'm6_to_m7_cathedral',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map7_cathedral_nave',
        x: 65.4,
        targetX: 8.2,
        actionKind: 'enter',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
      },
    ],
  },

  // ===========================================================================
  // SANCTUM CATHEDRAL INTERIOR — CENTRAL HUB & UPPER WINGS
  // ===========================================================================

  // MAP 7: Cathedral Main Nave — Seamless 5-Panel Column-Aligned Central Hub (128.0m)
  map7_cathedral_nave: {
    id: 'map7_cathedral_nave',
    order: 7,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map7_cathedral_nave', 5),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 3.4,
    maxWalkableX: 124.2,
    spawnX: 8.2,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'cathedral_amber',
    ambientLights: [
      { x: 12.6, y: 5.2, tone: 'amber', radius: 12.0 },
      { x: 34.8, y: 4.8, tone: 'amber', radius: 12.0 },
      { x: 64.2, y: 4.8, tone: 'emerald', radius: 11.5 },
      { x: 93.7, y: 4.8, tone: 'crimson', radius: 11.5 },
      { x: 123.1, y: 4.8, tone: 'amber', radius: 12.5 },
    ],
    portals: [
      {
        // Native Gothic West Oak Double Doors (Bay 0)
        id: 'm7_to_m6_west',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map6_cathedral_steps',
        x: 5.43,
        targetX: 65.4,
        actionKind: 'exit',
        targetStageKey: 'map6_cathedral_steps',
        promptY: 4.6,
      },
      {
        // Native Gothic Archway to Rusted Bell Tower (Bay 4)
        id: 'm7_to_m8_belltower',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map8_bell_tower',
        x: 34.84,
        targetX: 5.4,
        actionKind: 'ascend',
        targetStageKey: 'map8_bell_tower',
        promptY: 4.8,
      },
      {
        // Native Gothic Crypt Archway to Cathedral Basement (Bay 8 — STRICTLY INSIDE CATHEDRAL!)
        id: 'm7_to_m10_basement',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map10_b1_cistern',
        x: 64.25,
        targetX: 6.2,
        actionKind: 'descend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 4.8,
        isHatch: true,
      },
      {
        // Native Gothic Crimson Doors to Crimson Reliquary (Bay 12)
        id: 'm7_to_m9_reliquary',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map9_crimson_reliquary',
        x: 93.66,
        targetX: 5.2,
        actionKind: 'enter',
        targetStageKey: 'map9_crimson_reliquary',
        promptY: 4.8,
      },
      {
        // Native Gothic Sanctum Archway to High Altar (Bay 16)
        id: 'm7_to_m13_altar',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map13_high_altar',
        x: 123.07,
        targetX: 5.6,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        promptY: 4.8,
      },
    ],
  },

  // MAP 8: Rusted Bell Tower — Upper Interior (Pristine Unbroken 16:9 Stage = 25.6m)
  map8_bell_tower: {
    id: 'map8_bell_tower',
    order: 8,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map8_bell_tower', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.2,
    maxWalkableX: 23.4,
    spawnX: 5.4,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'belfry_storm',
    ambientLights: [
      { x: 6.2, y: 4.2, tone: 'amber', radius: 10.5 },
      { x: 19.4, y: 4.2, tone: 'amber', radius: 10.5 },
    ],
    portals: [
      {
        // Left arched stone bay descending back to Cathedral Main Nave
        id: 'm8_to_m7_descend',
        fromStage: 'map8_bell_tower',
        toStage: 'map7_cathedral_nave',
        x: 3.2,
        targetX: 34.84,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
      },
    ],
  },

  // MAP 9: Crimson Reliquary — Optional Windowless Sacred Vault (Pristine Unbroken 16:9 Stage = 25.6m, 0% Rain!)
  map9_crimson_reliquary: {
    id: 'map9_crimson_reliquary',
    order: 9,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map9_crimson_reliquary', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 23.6,
    spawnX: 5.2,
    acoustic: 'underground',
    music: 'reliquary_sacred',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 6.5, y: 5.5, tone: 'crimson', radius: 11.5 },
      { x: 19.0, y: 5.5, tone: 'amber', radius: 11.5 },
    ],
    portals: [
      {
        // Far-left vaulted entrance archway back to Cathedral Main Nave
        id: 'm9_to_m7_exit',
        fromStage: 'map9_crimson_reliquary',
        toStage: 'map7_cathedral_nave',
        x: 2.8,
        targetX: 93.66,
        actionKind: 'exit',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
      },
    ],
  },

  // ===========================================================================
  // CATHEDRAL BASEMENT — WINDOWLESS UNDERGROUND COMPLEX (0% Rain, Echoing Drips!)
  // ===========================================================================

  // MAP 10: B1 Inverted Cistern (Pristine Unbroken 16:9 Stage = 25.6m — Unbroken Pipes & Static Painted Waterfalls!)
  map10_b1_cistern: {
    id: 'map10_b1_cistern',
    order: 10,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map10_b1_cistern', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 23.6,
    spawnX: 6.2,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'overcast',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 4.6, y: 4.2, tone: 'emerald', radius: 10.5 },
      { x: 20.8, y: 4.2, tone: 'amber', radius: 10.5 },
    ],
    portals: [
      {
        // Left lantern-lit stone archway painted in panel_01 ascending to Cathedral Nave
        id: 'm10_to_m7_up',
        fromStage: 'map10_b1_cistern',
        toStage: 'map7_cathedral_nave',
        x: 4.6,
        targetX: 64.25,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
        isHatch: true,
      },
      {
        // Right lantern-lit stone archway painted in panel_01 descending to B2 Labs
        id: 'm10_to_m11_down',
        fromStage: 'map10_b1_cistern',
        toStage: 'map11_b2_labs',
        x: 20.8,
        targetX: 5.2,
        actionKind: 'descend',
        targetStageKey: 'map11_b2_labs',
        promptY: 4.6,
        isHatch: true,
      },
    ],
  },

  // MAP 11: B2 Distillation & Experimentation Labs (Pristine Unbroken 16:9 Stage = 25.6m)
  map11_b2_labs: {
    id: 'map11_b2_labs',
    order: 11,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map11_b2_labs', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 1.8,
    maxWalkableX: 23.8,
    spawnX: 5.2,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 5.5, y: 3.8, tone: 'emerald', radius: 10.5 },
      { x: 15.6, y: 3.8, tone: 'emerald', radius: 10.5 },
      { x: 18.2, y: 3.8, tone: 'crimson', radius: 10.0 },
    ],
    portals: [
      {
        // Left recessed iron ladder passage painted into panel_01 ascending to B1 Cistern
        id: 'm11_to_m10_up',
        fromStage: 'map11_b2_labs',
        toStage: 'map10_b1_cistern',
        x: 2.6,
        targetX: 19.2,
        actionKind: 'ascend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 4.6,
        isHatch: true,
      },
      {
        // Right recessed stone passage painted into panel_01 descending to B3 Vault
        id: 'm11_to_m12_down',
        fromStage: 'map11_b2_labs',
        toStage: 'map12_b3_vault',
        x: 23.2,
        targetX: 5.2,
        actionKind: 'descend',
        targetStageKey: 'map12_b3_vault',
        promptY: 4.6,
        isHatch: true,
      },
    ],
  },

  // MAP 12: B3 Ten-Month Incubation Vault (Pristine Unbroken 16:9 Stage = 25.6m)
  map12_b3_vault: {
    id: 'map12_b3_vault',
    order: 12,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map12_b3_vault', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 1.8,
    maxWalkableX: 23.8,
    spawnX: 5.2,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 5.2, y: 4.0, tone: 'crimson', radius: 10.5 },
      { x: 12.8, y: 4.0, tone: 'amber', radius: 11.5 },
      { x: 20.4, y: 4.0, tone: 'crimson', radius: 10.5 },
    ],
    portals: [
      {
        // Left arched stone bay ascending to B2 Labs
        id: 'm12_to_m11_up',
        fromStage: 'map12_b3_vault',
        toStage: 'map11_b2_labs',
        x: 2.4,
        targetX: 20.6,
        actionKind: 'ascend',
        targetStageKey: 'map11_b2_labs',
        promptY: 4.6,
        isHatch: true,
      },
      {
        // Right arched stone bay shortcut ascending directly back to Cathedral Main Nave
        id: 'm12_shortcut_m7',
        fromStage: 'map12_b3_vault',
        toStage: 'map7_cathedral_nave',
        x: 23.2,
        targetX: 64.25,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
        isHatch: true,
      },
    ],
  },

  // ===========================================================================
  // SUMMIT & DEEPEST SUB-LEVEL
  // ===========================================================================

  // MAP 13: High Altar — Shattered Roof Open to Heavy Storm Rain (Pristine Unbroken 16:9 Stage = 25.6m)
  map13_high_altar: {
    id: 'map13_high_altar',
    order: 13,
    actGroup: 'summit',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map13_high_altar', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 23.6,
    spawnX: 5.6,
    acoustic: 'outdoor',
    music: 'cathedral_sacred',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 8.4, y: 3.6, tone: 'amber', radius: 11.5 },
      { x: 17.2, y: 3.6, tone: 'amber', radius: 11.5 },
    ],
    portals: [
      {
        // Left Gothic colonnade archway descending back to Cathedral Main Nave
        id: 'm13_to_m7_descend',
        fromStage: 'map13_high_altar',
        toStage: 'map7_cathedral_nave',
        x: 3.2,
        targetX: 120.0,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.8,
      },
      {
        // Right Gothic colonnade archway descending to B4 Abyssal Reservoir
        id: 'm13_to_m14_sluice',
        fromStage: 'map13_high_altar',
        toStage: 'map14_b4_reservoir',
        x: 22.4,
        targetX: 5.4,
        actionKind: 'descend',
        targetStageKey: 'map14_b4_reservoir',
        promptY: 4.8,
        isHatch: true,
      },
    ],
  },

  // MAP 14: B4 Abyssal Reservoir — Final Sub-Level (Pristine 100% EMPTY Chained Sea Cavern = 25.6m)
  map14_b4_reservoir: {
    id: 'map14_b4_reservoir',
    order: 14,
    actGroup: 'summit',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map14_b4_reservoir', 1),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.0,
    maxWalkableX: 23.6,
    spawnX: 5.4,
    acoustic: 'underground',
    music: 'abyssal_cavern',
    lighting: 'fullmoon',
    weather: 'heavy_fog',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 12.8, y: 4.5, tone: 'emerald', radius: 12.5 },
    ],
    portals: [
      {
        // Left cavern stone archway ascending back to High Altar
        id: 'm14_to_m13_ascend',
        fromStage: 'map14_b4_reservoir',
        toStage: 'map13_high_altar',
        x: 2.8,
        targetX: 20.0,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        promptY: 4.8,
        isHatch: true,
      },
    ],
  },
};

export function getStage(id: StageId): StageDef {
  return STAGES[id];
}

export function findNearbyStagePortal(stageId: StageId, x: number): StagePortalDef | null {
  const stage = STAGES[stageId];
  let best: StagePortalDef | null = null;
  let bestDist = 3.2;
  for (const p of stage.portals) {
    const dist = Math.abs(p.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      best = p;
    }
  }
  return best;
}
