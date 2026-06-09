import { PDFDocument, StandardFonts } from 'pdf-lib';
import { drawPlacementOnPage } from './pdf-draw-placement';
import { HEX_SIZE, type WeldStatusColorKey } from './constants';

export interface WeldMapDrawingInput {
  /** Supabase Storage URL or any fetchable URL for the source drawing PDF. */
  sourcePdfUrl: string;
  /** Display label for error reporting (e.g., drawing_no_raw). */
  label: string;
  placements: Array<{
    position_x: number;
    position_y: number;
    symbol_x: number;
    symbol_y: number;
    weldNumber: string;
    welderStencil: string;
    status: WeldStatusColorKey;
  }>;
}

export interface ExportWeldMapPdfParams {
  drawings: WeldMapDrawingInput[];
  hexSize?: number;
  /** Optional fetch implementation override for tests. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

/**
 * Fetches each drawing's source PDF, overlays placements on its first page,
 * and returns a single merged PDF as bytes. Caller is responsible for
 * turning bytes into a Blob and triggering a download.
 */
export async function exportWeldMapPdf(
  params: ExportWeldMapPdfParams,
): Promise<Uint8Array> {
  const { drawings, hexSize = HEX_SIZE.default, fetchImpl = fetch } = params;

  if (drawings.length === 0) {
    throw new Error('exportWeldMapPdf: no drawings provided');
  }

  const mergedDoc = await PDFDocument.create();
  const mergedFont = await mergedDoc.embedFont(StandardFonts.HelveticaBold);

  // Fetch + parse all source PDFs in parallel (independent network calls);
  // the merge loop below stays sequential so page order matches input order.
  const sources = await Promise.all(
    drawings.map(async ({ sourcePdfUrl, label, placements }) => {
      let res: Response;
      try {
        res = await fetchImpl(sourcePdfUrl);
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : String(cause);
        throw new Error(`Failed to fetch drawing "${label}": network error (${msg})`);
      }
      if (!res.ok) {
        throw new Error(`Failed to fetch drawing "${label}": HTTP ${res.status}`);
      }
      return { label, placements, src: await PDFDocument.load(await res.arrayBuffer()) };
    }),
  );

  for (const { label, placements, src } of sources) {
    const copied = await mergedDoc.copyPages(src, [0]);
    const copiedPage = copied[0];
    if (!copiedPage) {
      throw new Error(`exportWeldMapPdf: source PDF for "${label}" has no pages`);
    }
    mergedDoc.addPage(copiedPage);

    for (const p of placements) {
      drawPlacementOnPage({
        page: copiedPage,
        font: mergedFont,
        placement: {
          position_x: p.position_x,
          position_y: p.position_y,
          symbol_x: p.symbol_x,
          symbol_y: p.symbol_y,
        },
        weldNumber: p.weldNumber,
        welderStencil: p.welderStencil,
        status: p.status,
        hexSize,
      });
    }
  }

  return mergedDoc.save();
}
