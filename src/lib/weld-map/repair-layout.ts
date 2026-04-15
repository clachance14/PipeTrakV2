import { REPAIR_OFFSET_PX } from './constants';

export interface RepairOffsetInput {
  /** Parent symbol X position, normalized [0, 1] */
  parentSymbolX: number;
  /** Parent symbol Y position, normalized [0, 1] */
  parentSymbolY: number;
  /** 1-based repair index (1st repair = 1, 2nd = 2, …) */
  repairIndex: number;
  /** Canvas width in pixels */
  canvasWidth: number;
  /** Canvas height in pixels */
  canvasHeight: number;
  /** Pixel offset per repair step. Defaults to REPAIR_OFFSET_PX (20). */
  offsetPx?: number;
}

/**
 * Compute the normalized symbol position for a repair hexagon stacked
 * diagonally (down-right) from its parent's symbol position.
 *
 * Diagonal stack: each repair marches +offsetPx pixels in both X and Y,
 * which translates to different normalized deltas when the canvas is not square.
 */
export function computeRepairSymbolPosition(input: RepairOffsetInput): { x: number; y: number } {
  const { parentSymbolX, parentSymbolY, repairIndex, canvasWidth, canvasHeight } = input;
  const offset = input.offsetPx ?? REPAIR_OFFSET_PX;

  const offsetNormX = (offset * repairIndex) / canvasWidth;
  const offsetNormY = (offset * repairIndex) / canvasHeight;

  return {
    x: parentSymbolX + offsetNormX,
    y: parentSymbolY + offsetNormY,
  };
}
