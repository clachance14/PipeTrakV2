/**
 * build-pdf-inputs.ts
 * Assembles WeldMapDrawingInput[] from drawings, placements, and welds.
 * Used by both single-drawing (MappingDrawingViewerPage) and project-wide
 * (WeldLogPage) export flows.
 */

import { supabase } from '@/lib/supabase';
import { computeWeldStatus } from './weld-status';
import type { WeldMapDrawingInput } from './pdf-export';
import type { Placement } from '@/hooks/useDrawingPlacements';
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import type { Database } from '@/types/database.types';

type DrawingRow = Database['public']['Tables']['drawings']['Row'];

export interface BuildWeldMapDrawingInputsParams {
  drawings: DrawingRow[];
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

  const inputs: WeldMapDrawingInput[] = [];

  for (const drawing of drawings) {
    if (!drawing.file_path) {
      console.warn('[buildWeldMapDrawingInputs] Drawing has no file_path, skipping', drawing.drawing_no_raw);
      continue;
    }

    // Get signed URL for the drawing PDF
    const { data, error } = await supabase.storage
      .from('drawing-pdfs')
      .createSignedUrl(drawing.file_path, 3600);

    if (error || !data?.signedUrl) {
      console.warn(
        '[buildWeldMapDrawingInputs] Failed to get signed URL, skipping',
        drawing.drawing_no_raw,
      );
      continue;
    }

    const drawingPlacements = placementsByDrawing.get(drawing.id) ?? [];

    const resolvedPlacements: WeldMapDrawingInput['placements'] = [];
    for (const placement of drawingPlacements) {
      const weld = weldMap.get(placement.target_id);
      if (!weld) {
        // Orphan placement — skip silently
        continue;
      }

      const identityKey = weld.component.identity_key as { weld_number?: string } | null;
      const weldNumber = identityKey?.weld_number ?? '';

      resolvedPlacements.push({
        position_x: placement.position_x,
        position_y: placement.position_y,
        symbol_x: placement.symbol_x,
        symbol_y: placement.symbol_y,
        weldNumber,
        welderStencil: weld.welder?.stencil ?? '',
        status: computeWeldStatus(weld),
      });
    }

    inputs.push({
      sourcePdfUrl: data.signedUrl,
      label: drawing.drawing_no_raw,
      placements: resolvedPlacements,
    });
  }

  return inputs;
}
