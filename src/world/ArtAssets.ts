export interface ArtAssetEntry {
  img: HTMLImageElement;
  loaded: boolean;
  worldW: number;
  worldH: number;
}

export interface ArtBank {
  cathedral: ArtAssetEntry;
  townhouse: ArtAssetEntry;
  gazebo: ArtAssetEntry;
  bellTower: ArtAssetEntry;
  aqueductBay: ArtAssetEntry;
  crimsonMaple: ArtAssetEntry;
  ironStreetlamp: ArtAssetEntry;
  fgFoliage: ArtAssetEntry;
  farSkylineBg: ArtAssetEntry;
  cobblestoneRoad: ArtAssetEntry;
  cathedralNaveBg: ArtAssetEntry;
  tenementInteriorBg: ArtAssetEntry;
  alchemicalLabBg: ArtAssetEntry;
  bellTowerInteriorBg: ArtAssetEntry;
  mapleLeaf: HTMLCanvasElement;
  woodPierTile: HTMLCanvasElement;
}

function loadAsset(filename: string, worldW: number, worldH: number): ArtAssetEntry {
  const img = new Image();
  const entry: ArtAssetEntry = { img, loaded: false, worldW, worldH };
  img.decoding = 'async';
  img.onload = () => {
    entry.loaded = true;
  };
  img.src = `./assets/${filename}`;
  return entry;
}

function buildMapleLeafSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.translate(32, 34);
  const g = ctx.createRadialGradient(0, -4, 2, 0, -2, 26);
  g.addColorStop(0, '#e04232');
  g.addColorStop(0.6, '#9c1c20');
  g.addColorStop(1, '#4c0b12');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 16); ctx.lineTo(-2, 7); ctx.lineTo(-17, 10); ctx.lineTo(-11, 2);
  ctx.lineTo(-24, -5); ctx.lineTo(-10, -7); ctx.lineTo(-13, -18); ctx.lineTo(-4, -12);
  ctx.lineTo(0, -28); ctx.lineTo(4, -12); ctx.lineTo(13, -18); ctx.lineTo(10, -7);
  ctx.lineTo(24, -5); ctx.lineTo(11, 2); ctx.lineTo(17, 10); ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,6,8,0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  return c;
}

function buildWoodPierTile(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 200;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 200);
  grad.addColorStop(0, '#2a201a');
  grad.addColorStop(0.25, '#1e1713');
  grad.addColorStop(1, '#0d0b0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 200);

  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#362820' : '#2e221b';
    ctx.fillRect(x + 2, 3, 28, 38);
    ctx.fillStyle = 'rgba(195,212,232,0.08)';
    ctx.fillRect(x + 3, 4, 26, 3);
    ctx.strokeStyle = '#0c0f15';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 2, 3, 28, 38);
  }
  ctx.fillStyle = '#14100e';
  ctx.fillRect(0, 41, 512, 14);
  return c;
}

export function createArtBank(): ArtBank {
  return {
    cathedral: loadAsset('cathedral.webp', 24.8, 14.2),
    townhouse: loadAsset('townhouse.webp', 14.4, 12.1),
    gazebo: loadAsset('gazebo.webp', 11.2, 11.6),
    bellTower: loadAsset('bell_tower.webp', 6.4, 20.4),
    aqueductBay: loadAsset('aqueduct_bay.webp', 14.0, 10.45),
    crimsonMaple: loadAsset('crimson_maple.webp', 10.2, 9.25),
    ironStreetlamp: loadAsset('iron_streetlamp.webp', 0.86, 5.55),
    fgFoliage: loadAsset('fg_foliage.webp', 11.2, 2.74),
    farSkylineBg: loadAsset('far_skyline_bg.webp', 36, 20),
    cobblestoneRoad: loadAsset('cobblestone_road.webp', 13.5, 7.6),
    cathedralNaveBg: loadAsset('cathedral_nave_bg.webp', 38, 21.4),
    tenementInteriorBg: loadAsset('tenement_interior_bg.webp', 27.6, 15.5),
    alchemicalLabBg: loadAsset('alchemical_lab_bg.webp', 33.4, 18.8),
    bellTowerInteriorBg: loadAsset('bell_tower_interior_bg.webp', 27.6, 15.5),
    mapleLeaf: buildMapleLeafSprite(),
    woodPierTile: buildWoodPierTile(),
  };
}
