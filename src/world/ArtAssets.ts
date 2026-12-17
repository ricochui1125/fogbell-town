import { CheckpointFixtureKind, StageId } from '../types/game';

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

export interface CheckpointFixturePair {
  unlit: ArtAssetEntry;
  lit: ArtAssetEntry;
  /** Vertical offset in world meters from sprite bottom to lantern/flame bloom center */
  glowOffsetY: number;
}

export interface StagePanelEntry {
  img: HTMLImageElement;
  loaded: boolean;
}

export interface ArtBank {
  /** Drifting autumn maple leaf texture for outdoor storm gusts */
  crimsonMapleLeaf: ArtAssetEntry;

  /** Zone-matched hand-painted Environmental Checkpoints (ZERO British telephone booths!) */
  checkpoints: Record<CheckpointFixtureKind, CheckpointFixturePair>;

  /** 4 High-DPI Painterly Silver-and-Mist Slash VFX Sprites (strictly forward-oriented) */
  slashVfx: SlashVfxBank;

  /** On-demand lazy streaming cache for 20–24 panel stitched panoramas per stage */
  getStagePanel: (stageId: StageId, index: number) => HTMLImageElement | null;
  preloadStageWindow: (stageId: StageId, panelCount: number, centerIndex: number) => void;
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
  // Persistent per-stage panel cache so revisiting any stage renders instantaneously with zero re-fetch flicker
  const stageCache = new Map<StageId, Map<number, StagePanelEntry>>();

  const ensureStageMap = (stageId: StageId): Map<number, StagePanelEntry> => {
    let map = stageCache.get(stageId);
    if (!map) {
      map = new Map<number, StagePanelEntry>();
      stageCache.set(stageId, map);
    }
    return map;
  };

  const requestPanel = (stageId: StageId, index: number): StagePanelEntry => {
    const map = ensureStageMap(stageId);
    let entry = map.get(index);
    if (!entry) {
      const img = new Image();
      entry = { img, loaded: false };
      img.decoding = 'async';
      const pad = String(index).padStart(2, '0');
      const baseSrc = `./assets/stages/${stageId}/p${pad}.webp`;
      let retries = 0;
      img.onload = () => {
        entry!.loaded = true;
      };
      img.onerror = () => {
        if (retries < 3) {
          retries++;
          const delayMs = retries * 500;
          window.setTimeout(() => {
            if (!entry!.loaded) {
              img.src = `${baseSrc}?r=${retries}`;
            }
          }, delayMs);
        }
      };
      img.src = baseSrc;
      map.set(index, entry);
    }
    return entry;
  };

  return {
    crimsonMapleLeaf: loadAsset('props/crimson_maple_leaf.png', 0.45, 0.4),

    // 3 Zone-Matched Hand-Painted Environmental Checkpoints (unlit dormant -> glowing warm amber when lit!)
    checkpoints: {
      lantern: {
        // 125x332 -> aspect 0.3765 -> stately wrought-iron street / harbor beacon
        unlit: loadAsset('checkpoints/lantern_unlit.png', 1.48, 3.93),
        lit: loadAsset('checkpoints/lantern_lit.png', 1.48, 3.93),
        glowOffsetY: 3.18,
      },
      candelabra: {
        // 179x316 -> aspect 0.566 -> ornate brass cathedral / sanctuary candelabra
        unlit: loadAsset('checkpoints/candelabra_unlit.png', 1.62, 2.86),
        lit: loadAsset('checkpoints/candelabra_lit.png', 1.62, 2.98),
        glowOffsetY: 2.38,
      },
      sconce: {
        // 167x270 -> aspect 0.618 -> wall-mounted iron oil lamp / alchemical glass sconce
        unlit: loadAsset('checkpoints/sconce_unlit.png', 1.22, 1.98),
        lit: loadAsset('checkpoints/sconce_lit.png', 1.22, 1.98),
        glowOffsetY: 1.22,
      },
    },

    // 4 High-DPI Painterly Silver-and-Mist Slash VFX Sprites (strictly forward-oriented!)
    slashVfx: {
      up: loadAsset('vfx/slash_up.png', 3.4, 1.95),
      down: loadAsset('vfx/slash_down.png', 3.3, 2.1),
      finisher: loadAsset('vfx/slash_finisher.png', 4.1, 2.15),
      thrust: loadAsset('vfx/slash_thrust.png', 4.4, 1.28),
    },

    getStagePanel(stageId: StageId, index: number): HTMLImageElement | null {
      const entry = requestPanel(stageId, index);
      return entry.loaded ? entry.img : null;
    },

    preloadStageWindow(stageId: StageId, panelCount: number, centerIndex: number): void {
      const clamped = Math.max(0, Math.min(panelCount - 1, centerIndex));
      // Stream visible panels + 2 neighboring panels on each side (~45m = 2 full screens!)
      for (let d = 0; d <= 2; d++) {
        if (clamped + d < panelCount) requestPanel(stageId, clamped + d);
        if (d > 0 && clamped - d >= 0) requestPanel(stageId, clamped - d);
      }
    },
  };
}
