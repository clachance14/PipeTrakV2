/**
 * build-pdf-inputs.ts
 * Assembles WeldMapDrawingInput[] from drawings, placements, and welds.
 * Used by both single-drawing (MappingDrawingViewerPage) and project-wide
 * (WeldLogPage) export flows.
 */

import { supabase } from '@/lib/supabase';
import { computeWeldStatus } from './weld-status';
import { getWeldNumber } from './weld-display';
import type { WeldMapDrawingInput } from './pdf-export';
import type { Placement } from '@/hooks/useDrawingPlacements';
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import type { Database } from '@/types/database.types';

type DrawingRow = Database['public']['Tables']['drawings']['Row'];

/** Only the fields the export actually needs — callers can pass full rows or
 *  the lighter rows from useDrawingsWithProgress. */
export type ExportDrawing = Pick<DrawingRow, 'id' | 'file_path' | 'drawing_no_raw'>;

export interface BuildWeldMapDrawingInputsParams {
  drawings: ExportDrawing[];
  placements: Placement[];
  welds: EnrichedFieldWeld[];
}

/**
 * Given drawings, placements, and enriched field welds, builds the
 * WeldMapDrawingInput[] required by exportWeldMapPdf.
 *
 * - Groups placements by drawing_id.
 * - Matches each placement to a weld via target_id; skips orphans.
 * - Gets a signed URL from Supabase Storage per drawing.
 * - Skips drawings with no file_path (logs warn, continues).
 * - Skips drawings where signed URL creation fails (logs warn, continues).
 */
export async function buildWeldMapDrawingInputs({
  drawings,
  placements,
  welds,
}: BuildWeldMapDrawingInputsParams): Promise<WeldMapDrawingInput[]> {
  // Build a fast lookup: weld id → EnrichedFieldWeld
  const weldMap = new Map<string, EnrichedFieldWeld>();
  for (const weld of welds) {
    weldMap.set(weld.id, weld);
  }

  // Group placements by drawing_id
  const placementsByDrawing = new Map<string, Placement[]>();
  for (const placement of placements) {
    const bucket = placementsByDrawing.get(placement.drawing_id) ?? [];
    bucket.push(placement);
    placementsByDrawing.set(placement.drawing_id, bucket);
  }

  // Get signed URLs for all drawings in parallel (independent network calls);
  // map() preserves input order so the merged PDF page order is stable.
  const withUrls = await Promise.all(
    drawings.map(async (drawing) => {
      if (!drawing.file_path) {
        console.warn('[buildWeldMapDrawingInputs] Drawing has no file_path, skipping', drawing.drawing_no_raw);
        return null;
      }

      const { data, error } = await supabase.storage
        .from('drawing-pdfs')
        .createSignedUrl(drawing.file_path, 3600);

      if (error || !data?.signedUrl) {
        console.warn(
          '[buildWeldMapDrawingInputs] Failed to get signed URL, skipping',
          drawing.drawing_no_raw,
        );
        return null;
      }

      return { drawing, signedUrl: data.signedUrl };
    }),
  );

  const inputs: WeldMapDrawingInput[] = [];

  for (const entry of withUrls) {
    if (!entry) continue;
    const { drawing, signedUrl } = entry;

    const drawingPlacements = placementsByDrawing.get(drawing.id) ?? [];

    const resolvedPlacements: WeldMapDrawingInput['placements'] = [];
    for (const placement of drawingPlacements) {
      const weld = weldMap.get(placement.target_id);
      if (!weld) {
        // Orphan placement — skip silently
        continue;
      }

      resolvedPlacements.push({
        position_x: placement.position_x,
        position_y: placement.position_y,
        symbol_x: placement.symbol_x,
        symbol_y: placement.symbol_y,
        weldNumber: getWeldNumber(weld.component),
        welderStencil: weld.welder?.stencil ?? '',
        status: computeWeldStatus(weld),
      });
    }

    inputs.push({
      sourcePdfUrl: signedUrl,
      label: drawing.drawing_no_raw,
      placements: resolvedPlacements,
    });
  }

  return inputs;
}
