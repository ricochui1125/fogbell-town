import { CheckpointFixtureKind, StageId } from '../types/game';
import { validateLoadedPanelImage } from './MapValidator';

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
  url: string;
  img: HTMLImageElement;
  loaded: boolean;
  disposed: boolean;
}

export interface ArtBank {
  /** Drifting autumn maple leaf texture for outdoor storm gusts */
  crimsonMapleLeaf: ArtAssetEntry;

  /** Zone-matched hand-painted Environmental Checkpoints (ZERO British telephone booths!) */
  checkpoints: Record<CheckpointFixtureKind, CheckpointFixturePair>;

  /** 4 High-DPI Painterly Silver-and-Mist Slash VFX Sprites (strictly forward-oriented) */
  slashVfx: SlashVfxBank;

  /** On-demand memory-safe streaming cache for unique lossless 16:9 PNG panels */
  getStagePanel: (stageId: StageId, panelUrl: string) => HTMLImageElement | null;
  preloadStageWindow: (stageId: StageId, panels: string[], centerIndex: number) => void;
  /** Cleanly unloads decoded image memory for a departed map on [F] stage transition */
  unloadStage: (stageId: StageId) => void;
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
  const stageCache = new Map<StageId, Map<string, StagePanelEntry>>();

  const ensureStageMap = (stageId: StageId): Map<string, StagePanelEntry> => {
    let map = stageCache.get(stageId);
    if (!map) {
      map = new Map<string, StagePanelEntry>();
      stageCache.set(stageId, map);
    }
    return map;
  };

  const requestPanel = (stageId: StageId, panelUrl: string): StagePanelEntry => {
    const map = ensureStageMap(stageId);
    let entry = map.get(panelUrl);
    if (!entry || entry.disposed) {
      const img = new Image();
      entry = { url: panelUrl, img, loaded: false, disposed: false };
      img.decoding = 'async';
      let retries = 0;

      img.onload = () => {
        if (entry!.disposed) return;
        if (validateLoadedPanelImage(stageId, panelUrl, img)) {
          entry!.loaded = true;
        }
      };

      img.onerror = () => {
        if (entry!.disposed) return;
        if (retries < 3) {
          retries++;
          const delayMs = retries * 450;
          window.setTimeout(() => {
            if (!entry!.disposed && !entry!.loaded) {
              img.src = `${panelUrl}?r=${retries}`;
            }
          }, delayMs);
        } else {
          console.error(`[Fogbell ArtBank] Failed to load panel image: ${panelUrl}`);
        }
      };

      img.src = panelUrl;
      map.set(panelUrl, entry);
    }
    return entry;
  };

  return {
    crimsonMapleLeaf: loadAsset('props/crimson_maple_leaf.png', 0.45, 0.4),

    // 3 Zone-Matched Hand-Painted Environmental Checkpoints (unlit dormant -> glowing warm amber when lit!)
    checkpoints: {
      lantern: {
        unlit: loadAsset('checkpoints/lantern_unlit.png', 1.48, 3.93),
        lit: loadAsset('checkpoints/lantern_lit.png', 1.48, 3.93),
        glowOffsetY: 3.18,
      },
      candelabra: {
        unlit: loadAsset('checkpoints/candelabra_unlit.png', 1.62, 2.86),
        lit: loadAsset('checkpoints/candelabra_lit.png', 1.62, 2.98),
        glowOffsetY: 2.38,
      },
      sconce: {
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

    getStagePanel(stageId: StageId, panelUrl: string): HTMLImageElement | null {
      const entry = requestPanel(stageId, panelUrl);
      return entry.loaded && !entry.disposed ? entry.img : null;
    },

    preloadStageWindow(stageId: StageId, panels: string[], centerIndex: number): void {
      if (panels.length === 0) return;
      const clamped = Math.max(0, Math.min(panels.length - 1, centerIndex));
      // Preload active 16:9 panel + immediate neighbors (±1 full screen = 76.8m coverage, minimal RAM/bandwidth burst)
      for (let d = 0; d <= 1; d++) {
        if (clamped + d < panels.length) requestPanel(stageId, panels[clamped + d]);
        if (d > 0 && clamped - d >= 0) requestPanel(stageId, panels[clamped - d]);
      }
    },

    unloadStage(stageId: StageId): void {
      const map = stageCache.get(stageId);
      if (!map) return;
      for (const entry of map.values()) {
        entry.disposed = true;
        entry.loaded = false;
        entry.img.onload = null;
        entry.img.onerror = null;
        // Release decoded bitmap memory cleanly for Steam/web 60 FPS stability
        entry.img.src = '';
      }
      map.clear();
      stageCache.delete(stageId);
    },
  };
}
