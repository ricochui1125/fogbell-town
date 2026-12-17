import { InteriorBackdropKey, PortalSpriteKind, PropSpriteKind } from '../types/game';

export interface ArtAssetEntry {
  img: HTMLImageElement;
  loaded: boolean;
  worldW: number;
  worldH: number;
}

export interface SlashVfxBank {
  up: ArtAssetEntry;
  down: ArtAssetEntry;
  finisher: ArtAssetEntry;
  thrust: ArtAssetEntry;
}

export interface ArtBank {
  // Exterior buildings & props (100% painted textures — ZERO coded shapes!)
  cathedral: ArtAssetEntry;
  townhouse: ArtAssetEntry;
  gazebo: ArtAssetEntry;
  aqueductBay: ArtAssetEntry;
  harborWarehouse: ArtAssetEntry;
  fishMarketStall: ArtAssetEntry;
  brazierPillar: ArtAssetEntry;
  crimsonMaple: ArtAssetEntry;
  ironStreetlamp: ArtAssetEntry;
  stoneBalustrade: ArtAssetEntry;
  crimsonMapleLeaf: ArtAssetEntry;

  // Roads & Far Skyline
  farSkylineBg: ArtAssetEntry;
  cobblestoneRoad: ArtAssetEntry;
  woodPierRoad: ArtAssetEntry;

  // Black British Telephone Booth Checkpoint (Dormant & Illuminated Amber Glass)
  phoneBoothDormant: ArtAssetEntry;
  phoneBoothLit: ArtAssetEntry;

  // Hand-Painted Portals (Gates, Spiral Stair Door, Basement Stairwell, Reliquary Door, Altar Arch, Sluice)
  gateIronArch: ArtAssetEntry;
  doorSpiralTower: ArtAssetEntry;
  stairwellBasement: ArtAssetEntry;
  doorIronReliquary: ArtAssetEntry;
  archEastAltar: ArtAssetEntry;
  sluiceAltarGate: ArtAssetEntry;

  // All 14-Stage Interior & Sanctum Backdrops + Seamless Wing Bays
  cathedralNaveBg: ArtAssetEntry;
  cathedralNaveBay: ArtAssetEntry;
  tenementInteriorBg: ArtAssetEntry;
  tenementBayBg: ArtAssetEntry;
  bellTowerBelfryBg: ArtAssetEntry;
  belfryWingBg: ArtAssetEntry;
  crimsonReliquaryBg: ArtAssetEntry;
  b1CisternBg: ArtAssetEntry;
  alchemicalLabBg: ArtAssetEntry;
  alchemicalLabBay: ArtAssetEntry;
  b3IncubationVaultBg: ArtAssetEntry;
  highAltarBg: ArtAssetEntry;
  highAltarWingBg: ArtAssetEntry;
  b4AbyssalReservoirBg: ArtAssetEntry;
  abyssalWingBg: ArtAssetEntry;

  // 4 Painterly Transparent Slash-Arc VFX Sprites (replaces ALL coded white stroke arcs!)
  slashVfx: SlashVfxBank;
}

function loadAsset(relPath: string, worldW: number, worldH: number): ArtAssetEntry {
  const img = new Image();
  const entry: ArtAssetEntry = { img, loaded: false, worldW, worldH };
  img.decoding = 'async';
  img.onload = () => {
    entry.loaded = true;
  };
  img.src = `./assets/${relPath}`;
  return entry;
}

export function createArtBank(): ArtBank {
  return {
    // Exterior buildings & architectural props
    cathedral: loadAsset('cathedral.webp', 22.8, 13.05),
    townhouse: loadAsset('townhouse.webp', 14.0, 11.75),
    gazebo: loadAsset('gazebo.webp', 11.0, 11.4),
    aqueductBay: loadAsset('aqueduct_bay.webp', 13.8, 10.3),
    harborWarehouse: loadAsset('props/harbor_warehouse.png', 10.2, 10.45),
    fishMarketStall: loadAsset('props/fish_market_stall.png', 8.4, 5.9),
    brazierPillar: loadAsset('props/brazier_pillar.png', 2.8, 5.8),
    crimsonMaple: loadAsset('crimson_maple.webp', 10.0, 9.05),
    ironStreetlamp: loadAsset('iron_streetlamp.webp', 0.86, 5.55),
    stoneBalustrade: loadAsset('props/stone_balustrade.png', 5.2, 1.82),
    crimsonMapleLeaf: loadAsset('props/crimson_maple_leaf.png', 0.45, 0.4),

    // Roads & Far Skyline
    farSkylineBg: loadAsset('far_skyline_bg.webp', 36, 20),
    cobblestoneRoad: loadAsset('cobblestone_road.webp', 14.5, 7.6),
    woodPierRoad: loadAsset('wood_pier_road.webp', 13.5, 5.0),

    // Checkpoints: Black Victorian British Telephone Booths (364x688 aspect = 0.529 -> 2.15m x 4.06m!)
    phoneBoothDormant: loadAsset('props/phone_booth_dormant.png', 2.15, 4.06),
    phoneBoothLit: loadAsset('props/phone_booth_lit.png', 2.15, 4.06),

    // Hand-Painted Portals
    gateIronArch: loadAsset('props/gate_iron_arch.png', 4.6, 6.65),
    doorSpiralTower: loadAsset('props/door_spiral_tower.png', 3.4, 7.1),
    stairwellBasement: loadAsset('props/stairwell_basement.png', 4.4, 6.35),
    doorIronReliquary: loadAsset('props/door_iron_reliquary.png', 3.9, 7.05),
    archEastAltar: loadAsset('props/arch_east_altar.png', 6.8, 6.72),
    sluiceAltarGate: loadAsset('props/sluice_altar_gate.png', 5.4, 5.86),

    // 14-Stage Interior / Sanctum Backdrops & Seamless Wing Bays (all 1344x756 -> 24m x 13.5m)
    cathedralNaveBg: loadAsset('cathedral_nave_bg.webp', 24, 13.5),
    cathedralNaveBay: loadAsset('cathedral_nave_bay.webp', 24, 13.5),
    tenementInteriorBg: loadAsset('tenement_interior_bg.webp', 24, 13.5),
    tenementBayBg: loadAsset('tenement_bay_bg.webp', 24, 13.5),
    bellTowerBelfryBg: loadAsset('bell_tower_belfry_bg.webp', 24, 13.5),
    belfryWingBg: loadAsset('belfry_wing_bg.webp', 24, 13.5),
    crimsonReliquaryBg: loadAsset('crimson_reliquary_bg.webp', 24, 13.5),
    b1CisternBg: loadAsset('b1_cistern_bg.webp', 24, 13.5),
    alchemicalLabBg: loadAsset('alchemical_lab_bg.webp', 24, 13.5),
    alchemicalLabBay: loadAsset('alchemical_lab_bay.webp', 24, 13.5),
    b3IncubationVaultBg: loadAsset('b3_incubation_vault_bg.webp', 24, 13.5),
    highAltarBg: loadAsset('high_altar_bg.webp', 24, 13.5),
    highAltarWingBg: loadAsset('high_altar_wing_bg.webp', 24, 13.5),
    b4AbyssalReservoirBg: loadAsset('b4_abyssal_reservoir_bg.webp', 24, 13.5),
    abyssalWingBg: loadAsset('abyssal_wing_bg.webp', 24, 13.5),

    // 4 High-DPI Painterly Silver-and-Mist Slash VFX Sprites (strictly forward-oriented!)
    slashVfx: {
      up: loadAsset('vfx/slash_up.png', 3.4, 1.95),
      down: loadAsset('vfx/slash_down.png', 3.3, 2.1),
      finisher: loadAsset('vfx/slash_finisher.png', 4.1, 2.15),
      thrust: loadAsset('vfx/slash_thrust.png', 4.4, 1.28),
    },
  };
}

export function getPropArt(bank: ArtBank, kind: PropSpriteKind): ArtAssetEntry {
  switch (kind) {
    case 'cathedral': return bank.cathedral;
    case 'gazebo': return bank.gazebo;
    case 'aqueduct_bay': return bank.aqueductBay;
    case 'harbor_warehouse': return bank.harborWarehouse;
    case 'fish_market_stall': return bank.fishMarketStall;
    case 'brazier_pillar': return bank.brazierPillar;
    default: return bank.townhouse;
  }
}

export function getPortalArt(bank: ArtBank, kind: PortalSpriteKind): ArtAssetEntry | null {
  switch (kind) {
    case 'gate_iron_arch': return bank.gateIronArch;
    case 'door_spiral_tower': return bank.doorSpiralTower;
    case 'stairwell_basement': return bank.stairwellBasement;
    case 'door_iron_reliquary': return bank.doorIronReliquary;
    case 'arch_east_altar': return bank.archEastAltar;
    case 'sluice_altar_gate': return bank.sluiceAltarGate;
    default: return null;
  }
}

export function getInteriorArt(bank: ArtBank, key: InteriorBackdropKey): ArtAssetEntry {
  return bank[key];
}
