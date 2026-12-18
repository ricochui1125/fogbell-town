import {
  EnvironmentalCheckpointDef,
  StageDef,
  StageId,
  StagePortalDef,
} from '../types/game';

/**
 * 14-STAGE WORLD GRAPH OF FOGBELL TOWN (`雾钟镇：深渊挽歌`):
 * - Every stage uses strictly unique, non-repeating, non-mirrored native 16:9 (`1344×756`) lossless PNG panels
 *   stored under `public/assets/maps/<stageId>/panel_01.png .. panel_NN.png`.
 * - Every panel renders at its exact natural 16:9 aspect ratio (`25.6m × 14.4m`, ZERO vertical stretching!).
 * - Hard-blocked physical collision walls `[minWalkableX, maxWalkableX]` sit strictly inside each map's
 *   starting barrier (`panel_01.png`) and ending solid wall / exit structure (`panel_NN.png`):
 *   players can NEVER walk directly off a map edge into another map; explicit `[F]` interaction is always required.
 * - Strict script accuracy: Rusted Bell Tower (Map 8) and the entire Cathedral Basement (Maps 10 -> 11 -> 12)
 *   are entered strictly from INSIDE Sanctum Cathedral Main Nave (Map 7) — never outdoors!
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
  //   p01 entry portcullis + crimson maple | p02 Gothic townhouse | p03 copper gazebo
  //   p04 wayside shrine & viaduct | p05 moored ferry quay | p06 solid east gatehouse wall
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
    checkpoint: {
      id: 'cp_map1',
      stageId: 'map1_entry_plaza',
      order: 1,
      x: 17.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        // Moored Victorian steam-sailing ferry + stone boarding gangway painted into panel_05 (102.4..128.0m)!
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
        // Grand pointed-arch oak gate inside the solid East Fortified Gatehouse wall painted into panel_06!
        id: 'm1_to_m3_east',
        fromStage: 'map1_entry_plaza',
        toStage: 'map3_flooded_avenue',
        x: 149.4,
        targetX: 9.0,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 6.2,
      },
    ],
  },

  // MAP 2: Harbor Pier — Optional Side Stage (5 Unique Full-Scene 16:9 Panels = 128.0m)
  //   p01 stone harbor wall + moored return ferry | p02 crane warehouse | p03 fog-bell gantry
  //   p04 iron beacon & shipwreck | p05 fish stall + solid breakwater seawall & floodgate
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
    checkpoint: {
      id: 'cp_map2',
      stageId: 'map2_harbor_pier',
      order: 2,
      x: 19.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        // Return ferry moored alongside the boarding pier painted into panel_01!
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
    minWalkableX: 5.4,
    maxWalkableX: 70.6,
    spawnX: 9.0,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 11.4, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 29.6, y: 4.9, tone: 'amber', radius: 10.0 },
      { x: 34.4, y: 3.2, tone: 'amber', radius: 11.0 },
      { x: 65.0, y: 4.9, tone: 'amber', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map3',
      stageId: 'map3_flooded_avenue',
      order: 3,
      x: 14.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm3_to_m1_west',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map1_entry_plaza',
        x: 6.2,
        targetX: 146.5,
        actionKind: 'travel',
        targetStageKey: 'map1_entry_plaza',
        promptY: 5.5,
      },
      {
        // Mariners' Tenement baked oak doorway in panel_02!
        id: 'm3_to_m4_tenement',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map4_mariners_tenement',
        x: 34.4,
        targetX: 5.8,
        actionKind: 'enter',
        targetStageKey: 'map4_mariners_tenement',
        promptY: 4.0,
      },
      {
        id: 'm3_to_m5_east',
        fromStage: 'map3_flooded_avenue',
        toStage: 'map5_fish_market',
        x: 70.0,
        targetX: 9.0,
        actionKind: 'travel',
        targetStageKey: 'map5_fish_market',
        promptY: 5.5,
      },
    ],
  },

  // MAP 4: Mariners' Tenement — Optional Windowed Interior (2 Unique 16:9 Panels = 51.2m)
  map4_mariners_tenement: {
    id: 'map4_mariners_tenement',
    order: 4,
    actGroup: 'act1',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map4_mariners_tenement', 2),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 2.2,
    maxWalkableX: 47.4,
    spawnX: 5.8,
    acoustic: 'indoor_windowed',
    music: 'tenement',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'tenement_mullion',
    ambientLights: [
      { x: 16.5, y: 2.5, tone: 'amber', radius: 10.5 },
      { x: 38.0, y: 2.5, tone: 'amber', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map4',
      stageId: 'map4_mariners_tenement',
      order: 4,
      x: 11.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Painted oak door in panel_01
        id: 'm4_to_m3_exit',
        fromStage: 'map4_mariners_tenement',
        toStage: 'map3_flooded_avenue',
        x: 2.7,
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
    minWalkableX: 5.4,
    maxWalkableX: 70.6,
    spawnX: 9.0,
    acoustic: 'outdoor',
    music: 'exterior_rain',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'cobble',
    ambientLights: [
      { x: 11.2, y: 4.9, tone: 'emerald', radius: 10.0 },
      { x: 29.8, y: 4.9, tone: 'emerald', radius: 10.0 },
      { x: 65.0, y: 4.9, tone: 'amber', radius: 10.0 },
    ],
    checkpoint: {
      id: 'cp_map5',
      stageId: 'map5_fish_market',
      order: 5,
      x: 14.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm5_to_m3_west',
        fromStage: 'map5_fish_market',
        toStage: 'map3_flooded_avenue',
        x: 6.2,
        targetX: 67.2,
        actionKind: 'travel',
        targetStageKey: 'map3_flooded_avenue',
        promptY: 5.5,
      },
      {
        id: 'm5_to_m6_east',
        fromStage: 'map5_fish_market',
        toStage: 'map6_cathedral_steps',
        x: 70.0,
        targetX: 9.0,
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
    minWalkableX: 5.4,
    maxWalkableX: 67.2,
    spawnX: 9.0,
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
    checkpoint: {
      id: 'cp_map6',
      stageId: 'map6_cathedral_steps',
      order: 6,
      x: 17.5,
      fixture: 'lantern',
      mountY: 0,
    },
    portals: [
      {
        id: 'm6_to_m5_west',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map5_fish_market',
        x: 6.2,
        targetX: 67.2,
        actionKind: 'descend',
        targetStageKey: 'map5_fish_market',
        promptY: 5.5,
      },
      {
        // Towering Sanctum Cathedral Carved Double Oak Doors baked cleanly in panel_03!
        id: 'm6_to_m7_cathedral',
        fromStage: 'map6_cathedral_steps',
        toStage: 'map7_cathedral_nave',
        x: 65.4,
        targetX: 9.5,
        actionKind: 'enter',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 4.6,
      },
    ],
  },

  // ===========================================================================
  // SANCTUM CATHEDRAL INTERIOR — CENTRAL HUB & UPPER WINGS
  // ===========================================================================

  // MAP 7: Cathedral Main Nave — Grand Central Hub (5 Unique 16:9 Panels = 128.0m)
  map7_cathedral_nave: {
    id: 'map7_cathedral_nave',
    order: 7,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map7_cathedral_nave', 5),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 4.8,
    maxWalkableX: 122.0,
    spawnX: 9.5,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'overcast',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'cathedral_amber',
    ambientLights: [
      { x: 14.0, y: 5.2, tone: 'amber', radius: 12.0 },
      { x: 38.4, y: 4.8, tone: 'amber', radius: 12.0 },
      { x: 64.0, y: 4.8, tone: 'amber', radius: 12.0 },
      { x: 89.6, y: 4.8, tone: 'crimson', radius: 11.5 },
      { x: 121.2, y: 4.8, tone: 'amber', radius: 12.5 },
    ],
    checkpoint: {
      id: 'cp_map7',
      stageId: 'map7_cathedral_nave',
      order: 7,
      x: 16.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        // Far-West Oak Exit Door baked in panel_01
        id: 'm7_to_m6_west',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map6_cathedral_steps',
        x: 5.7,
        targetX: 65.4,
        actionKind: 'exit',
        targetStageKey: 'map6_cathedral_steps',
        promptY: 4.6,
      },
      {
        // Spiral Stair Tower Door baked cleanly in solid stone masonry bay (panel_02)!
        id: 'm7_to_m8_belltower',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map8_bell_tower',
        x: 38.4,
        targetX: 9.0,
        actionKind: 'ascend',
        targetStageKey: 'map8_bell_tower',
        promptY: 5.5,
      },
      {
        // Descending Stone Basement Stairwell baked cleanly in solid stone masonry bay (panel_03 — STRICTLY INSIDE CATHEDRAL!)
        id: 'm7_to_m10_basement',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map10_b1_cistern',
        x: 64.0,
        targetX: 9.0,
        actionKind: 'descend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 5.5,
        isHatch: true,
      },
      {
        // Riveted Iron Reliquary Door baked cleanly in solid stone masonry alcove (panel_04)!
        id: 'm7_to_m9_reliquary',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map9_crimson_reliquary',
        x: 89.6,
        targetX: 9.0,
        actionKind: 'enter',
        targetStageKey: 'map9_crimson_reliquary',
        promptY: 5.5,
      },
      {
        // Solid East Sanctum End Wall + Grand Ascending Altar Archway (panel_05)!
        id: 'm7_to_m13_altar',
        fromStage: 'map7_cathedral_nave',
        toStage: 'map13_high_altar',
        x: 121.2,
        targetX: 9.5,
        actionKind: 'ascend',
        targetStageKey: 'map13_high_altar',
        promptY: 5.8,
      },
    ],
  },

  // MAP 8: Rusted Bell Tower — Upper Interior (2 Unique 16:9 Panels = 51.2m)
  map8_bell_tower: {
    id: 'map8_bell_tower',
    order: 8,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map8_bell_tower', 2),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 4.8,
    maxWalkableX: 46.8,
    spawnX: 9.0,
    acoustic: 'indoor_windowed',
    music: 'cathedral_sacred',
    lighting: 'twilight',
    weather: 'storm_leaves',
    floorMaterial: 'wood',
    windowRainStyle: 'belfry_storm',
    ambientLights: [
      { x: 14.0, y: 3.8, tone: 'amber', radius: 10.5 },
      { x: 38.4, y: 4.0, tone: 'amber', radius: 11.5 },
    ],
    checkpoint: {
      id: 'cp_map8',
      stageId: 'map8_bell_tower',
      order: 8,
      x: 15.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        id: 'm8_to_m7_descend',
        fromStage: 'map8_bell_tower',
        toStage: 'map7_cathedral_nave',
        x: 5.6,
        targetX: 38.4,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.4,
      },
    ],
  },

  // MAP 9: Crimson Reliquary — Optional Windowless Sacred Vault (2 Unique 16:9 Panels = 51.2m, 0% Rain!)
  map9_crimson_reliquary: {
    id: 'map9_crimson_reliquary',
    order: 9,
    actGroup: 'cathedral',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map9_crimson_reliquary', 2),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 4.8,
    maxWalkableX: 46.8,
    spawnX: 9.0,
    acoustic: 'underground',
    music: 'reliquary_sacred',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 15.0, y: 5.5, tone: 'crimson', radius: 11.0 },
      { x: 38.0, y: 5.5, tone: 'amber', radius: 11.0 },
    ],
    checkpoint: {
      id: 'cp_map9',
      stageId: 'map9_crimson_reliquary',
      order: 9,
      x: 15.5,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        id: 'm9_to_m7_exit',
        fromStage: 'map9_crimson_reliquary',
        toStage: 'map7_cathedral_nave',
        x: 5.6,
        targetX: 89.6,
        actionKind: 'exit',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.4,
      },
    ],
  },

  // ===========================================================================
  // CATHEDRAL BASEMENT — WINDOWLESS UNDERGROUND COMPLEX (0% Rain, Echoing Drips!)
  // ===========================================================================

  // MAP 10: B1 Inverted Cistern (3 Unique 16:9 Panels = 76.8m — Static Hand-Painted Waterfalls!)
  map10_b1_cistern: {
    id: 'map10_b1_cistern',
    order: 10,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map10_b1_cistern', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 5.0,
    maxWalkableX: 71.0,
    spawnX: 9.0,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'overcast',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 16.0, y: 4.5, tone: 'emerald', radius: 10.5 },
      { x: 38.4, y: 4.5, tone: 'emerald', radius: 11.5 },
      { x: 64.0, y: 4.5, tone: 'amber', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map10',
      stageId: 'map10_b1_cistern',
      order: 10,
      x: 15.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm10_to_m7_up',
        fromStage: 'map10_b1_cistern',
        toStage: 'map7_cathedral_nave',
        x: 5.8,
        targetX: 64.0,
        actionKind: 'ascend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm10_to_m11_down',
        fromStage: 'map10_b1_cistern',
        toStage: 'map11_b2_labs',
        x: 70.2,
        targetX: 9.0,
        actionKind: 'descend',
        targetStageKey: 'map11_b2_labs',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 11: B2 Distillation & Experimentation Labs (3 Unique 16:9 Panels = 76.8m)
  map11_b2_labs: {
    id: 'map11_b2_labs',
    order: 11,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map11_b2_labs', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 5.0,
    maxWalkableX: 71.0,
    spawnX: 9.0,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 16.0, y: 3.8, tone: 'emerald', radius: 10.5 },
      { x: 38.4, y: 3.8, tone: 'crimson', radius: 11.5 },
      { x: 64.0, y: 3.8, tone: 'emerald', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map11',
      stageId: 'map11_b2_labs',
      order: 11,
      x: 15.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm11_to_m10_up',
        fromStage: 'map11_b2_labs',
        toStage: 'map10_b1_cistern',
        x: 5.8,
        targetX: 67.4,
        actionKind: 'ascend',
        targetStageKey: 'map10_b1_cistern',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm11_to_m12_down',
        fromStage: 'map11_b2_labs',
        toStage: 'map12_b3_vault',
        x: 70.2,
        targetX: 9.0,
        actionKind: 'descend',
        targetStageKey: 'map12_b3_vault',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 12: B3 Ten-Month Incubation Vault (3 Unique 16:9 Panels = 76.8m)
  map12_b3_vault: {
    id: 'map12_b3_vault',
    order: 12,
    actGroup: 'basement',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map12_b3_vault', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 5.0,
    maxWalkableX: 71.0,
    spawnX: 9.0,
    acoustic: 'underground',
    music: 'sewer_drips',
    lighting: 'twilight',
    weather: 'drizzle',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 16.0, y: 4.0, tone: 'amber', radius: 10.5 },
      { x: 38.4, y: 4.0, tone: 'crimson', radius: 11.5 },
      { x: 64.0, y: 4.0, tone: 'amber', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map12',
      stageId: 'map12_b3_vault',
      order: 12,
      x: 15.5,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm12_to_m11_up',
        fromStage: 'map12_b3_vault',
        toStage: 'map11_b2_labs',
        x: 5.8,
        targetX: 67.4,
        actionKind: 'ascend',
        targetStageKey: 'map11_b2_labs',
        promptY: 5.3,
        isHatch: true,
      },
      {
        id: 'm12_shortcut_m7',
        fromStage: 'map12_b3_vault',
        toStage: 'map7_cathedral_nave',
        x: 70.2,
        targetX: 64.0,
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

  // MAP 13: High Altar — Shattered Roof Open to Heavy Storm Rain (3 Unique 16:9 Panels = 76.8m)
  map13_high_altar: {
    id: 'map13_high_altar',
    order: 13,
    actGroup: 'summit',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map13_high_altar', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 5.0,
    maxWalkableX: 70.8,
    spawnX: 9.5,
    acoustic: 'outdoor',
    music: 'cathedral_sacred',
    lighting: 'fullmoon',
    weather: 'tempest',
    floorMaterial: 'marble',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 16.0, y: 4.5, tone: 'amber', radius: 10.5 },
      { x: 38.4, y: 3.8, tone: 'amber', radius: 12.5 },
      { x: 64.0, y: 4.5, tone: 'amber', radius: 10.5 },
    ],
    checkpoint: {
      id: 'cp_map13',
      stageId: 'map13_high_altar',
      order: 13,
      x: 16.0,
      fixture: 'candelabra',
      mountY: 0,
    },
    portals: [
      {
        id: 'm13_to_m7_descend',
        fromStage: 'map13_high_altar',
        toStage: 'map7_cathedral_nave',
        x: 6.2,
        targetX: 118.4,
        actionKind: 'descend',
        targetStageKey: 'map7_cathedral_nave',
        promptY: 5.6,
      },
      {
        // Solid Stone Altar Water Sluice Gate baked cleanly into panel_03!
        id: 'm13_to_m14_sluice',
        fromStage: 'map13_high_altar',
        toStage: 'map14_b4_reservoir',
        x: 69.8,
        targetX: 9.5,
        actionKind: 'descend',
        targetStageKey: 'map14_b4_reservoir',
        promptY: 5.3,
        isHatch: true,
      },
    ],
  },

  // MAP 14: B4 Abyssal Reservoir — Final Sub-Level (3 Unique 16:9 Panels = 76.8m — 100% EMPTY CHAMBER!)
  map14_b4_reservoir: {
    id: 'map14_b4_reservoir',
    order: 14,
    actGroup: 'summit',
    mode: 'interior_hall',
    panels: makeSequentialPanels('map14_b4_reservoir', 3),
    allowPanelFlip: false,
    panelWorldW: PANEL_WORLD_W,
    minWalkableX: 5.0,
    maxWalkableX: 71.0,
    spawnX: 9.5,
    acoustic: 'underground',
    music: 'abyssal_cavern',
    lighting: 'fullmoon',
    weather: 'heavy_fog',
    floorMaterial: 'stone',
    windowRainStyle: 'none',
    ambientLights: [
      { x: 16.0, y: 4.5, tone: 'emerald', radius: 11.0 },
      { x: 38.4, y: 4.5, tone: 'emerald', radius: 12.0 },
      { x: 64.0, y: 4.5, tone: 'emerald', radius: 11.0 },
    ],
    checkpoint: {
      id: 'cp_map14',
      stageId: 'map14_b4_reservoir',
      order: 14,
      x: 16.0,
      fixture: 'sconce',
      mountY: 2.1,
    },
    portals: [
      {
        id: 'm14_to_m13_ascend',
        fromStage: 'map14_b4_reservoir',
        toStage: 'map13_high_altar',
        x: 6.2,
        targetX: 67.2,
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

export function findNearbyCheckpoint(stageId: StageId, x: number): EnvironmentalCheckpointDef | null {
  const cp = STAGES[stageId].checkpoint;
  return Math.abs(cp.x - x) < 2.25 ? cp : null;
}
