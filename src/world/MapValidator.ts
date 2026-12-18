import { StageDef, StageId } from '../types/game';

export interface MapValidationReport {
  valid: boolean;
  errors: string[];
  totalPanels: number;
}

/**
 * Startup & Runtime Anti-Duplication, Zero-Flip & Natural-Dimension Validator:
 * 1. Confirms every map's `panels[]` array contains ZERO duplicate file paths or URLs (both per-map & globally).
 * 2. Logs an explicit console error if any map sets a horizontal flip flag on a background panel.
 * 3. Validates every stage's hard physical walkable boundaries (`minWalkableX < maxWalkableX`) stay inside map span.
 * 4. Verifies every loaded panel image reports valid non-zero `naturalWidth` and `naturalHeight`.
 */
export function validateWorldMaps(stages: Record<StageId, StageDef>): MapValidationReport {
  const errors: string[] = [];
  const globalSeen = new Set<string>();
  let totalPanels = 0;

  for (const stage of Object.values(stages)) {
    if (!Array.isArray(stage.panels) || stage.panels.length === 0) {
      errors.push(`[MapValidator] Stage "${stage.id}" has an empty panels[] array.`);
      continue;
    }

    if ((stage as { allowPanelFlip?: boolean }).allowPanelFlip !== false) {
      errors.push(`[MapValidator] Stage "${stage.id}" enables horizontal background flipping — strictly forbidden!`);
    }

    const localSeen = new Set<string>();
    for (let i = 0; i < stage.panels.length; i++) {
      const url = stage.panels[i];
      if (!url || typeof url !== 'string') {
        errors.push(`[MapValidator] Stage "${stage.id}" panel index ${i} has an invalid path.`);
        continue;
      }
      if (localSeen.has(url)) {
        errors.push(`[MapValidator] DUPLICATE panel reused inside "${stage.id}" at index ${i}: "${url}"`);
      }
      if (globalSeen.has(url)) {
        errors.push(`[MapValidator] DUPLICATE panel shared across stages in "${stage.id}": "${url}"`);
      }
      localSeen.add(url);
      globalSeen.add(url);
      totalPanels++;
    }

    const worldSpan = stage.panels.length * stage.panelWorldW;
    if (!(stage.minWalkableX >= 0 && stage.minWalkableX < stage.maxWalkableX && stage.maxWalkableX <= worldSpan)) {
      errors.push(
        `[MapValidator] Stage "${stage.id}" has invalid walkable bounds [${stage.minWalkableX}, ${stage.maxWalkableX}] for world span ${worldSpan}m.`
      );
    }
  }

  for (const err of errors) {
    console.error(err);
  }

  return { valid: errors.length === 0, errors, totalPanels };
}

export function validateLoadedPanelImage(stageId: StageId, panelUrl: string, img: HTMLImageElement): boolean {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    console.error(
      `[MapValidator] Panel failed natural dimension check in "${stageId}" (${panelUrl}): ${img.naturalWidth}x${img.naturalHeight}`
    );
    return false;
  }
  return true;
}
