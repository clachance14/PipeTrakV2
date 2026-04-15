/**
 * MappingDrawingViewerPage
 * Full-screen mapping viewer for a single drawing — shows the PDF with an
 * interactive weld-placement overlay and the WeldMapToolPanel.
 * Route: /mapping/drawings/:drawingId
 */

import { useCallback, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Loader2, AlertCircle } from 'lucide-react';
import { useDrawingsWithProgress } from '@/hooks/useDrawingsWithProgress';
import { useDrawingFile } from '@/hooks/useDrawingFile';
import { useFieldWelds } from '@/hooks/useFieldWelds';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useDrawings } from '@/hooks/useDrawings';
import { useWeldMapPdfExport } from '@/hooks/useWeldMapPdfExport';
import { useProject } from '@/contexts/ProjectContext';
import { PdfCanvas } from '@/components/drawing-viewer/PdfCanvas';
import { WeldMapToolPanel } from '@/components/weld-map/WeldMapToolPanel';
import { WeldPlacementLayer } from '@/components/weld-map/WeldPlacementLayer';
import { findNextWeldNumber } from '@/lib/weld-numbering';
import { buildWeldMapDrawingInputs } from '@/lib/weld-map/build-pdf-inputs';

export function MappingDrawingViewerPage() {
  const { drawingId } = useParams<{ drawingId: string }>();
  const { selectedProjectId } = useProject();
  const projectId = selectedProjectId ?? '';

  const [currentPage, setCurrentPage] = useState(1);

  const { data: drawings = [], isLoading: drawingsLoading } = useDrawingsWithProgress(projectId);
  const drawing = drawings.find((d) => d.id === drawingId);

  const { data: fileData, isLoading: fileLoading, error: fileError } = useDrawingFile(
    drawing?.file_path ?? null,
  );

  const weldsQuery = useFieldWelds({ projectId, enabled: !!projectId });

  // Placements for this drawing (used for export)
  const { data: drawingPlacements = [] } = useDrawingPlacements({ drawingId: drawingId ?? undefined });

  // All drawings for the project (needed to supply a DrawingRow to buildWeldMapDrawingInputs)
  const { data: allDrawings = [] } = useDrawings(projectId);

  const { exportPdf, isExporting } = useWeldMapPdfExport();

  const handleExport = useCallback(async () => {
    if (!drawing) return;
    // Filter to the single active drawing so the export only covers this page
    const activeDrawing = allDrawings.find((d) => d.id === drawing.id);
    if (!activeDrawing) return;

    const inputs = await buildWeldMapDrawingInputs({
      drawings: [activeDrawing],
      placements: drawingPlacements,
      welds: weldsQuery.data ?? [],
    });

    await exportPdf(inputs, `weld-map-${drawing.drawing_no_raw}.pdf`);
  }, [drawing, allDrawings, drawingPlacements, weldsQuery.data, exportPdf]);

  const existingWeldNumbers = useMemo(
    () =>
      (weldsQuery.data ?? [])
        .map((w) => (w.component?.identity_key as { weld_number?: string } | undefined)?.weld_number)
        .filter((n): n is string => typeof n === 'string'),
    [weldsQuery.data],
  );

  const nextWeldNumber = useMemo(
    () => findNextWeldNumber(existingWeldNumbers),
    [existingWeldNumbers],
  );

  const drawingDefaults = useMemo(
    () => ({
      spec: drawing?.spec ?? null,
      schedule: null,
      material: null,
    }),
    [drawing],
  );

  if (!drawingId || !projectId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <AlertCircle className="h-8 w-8 text-red-500 mr-2" />
        <span>Invalid URL parameters</span>
      </div>
    );
  }

  if (drawingsLoading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-slate-50">
        <Loader2 className="h-6 w-6 text-slate-400 animate-spin" />
        <span className="ml-2 text-slate-500">Loading drawing…</span>
      </div>
    );
  }

  if (!drawing) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-slate-50 gap-4">
        <AlertCircle className="h-8 w-8 text-red-500" />
        <p className="text-slate-600">Drawing not found.</p>
        <Link to="/mapping" className="text-blue-600 hover:underline text-sm">
          ← Back to Mapping
        </Link>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-slate-50">
      {/* Header */}
      <header className="flex items-center gap-4 px-4 py-2 border-b bg-white shrink-0">
        <Link
          to="/mapping"
          className="text-blue-600 hover:underline text-sm whitespace-nowrap"
          aria-label="Back to Mapping"
        >
          ← Back to Mapping
        </Link>
        <h1 className="text-sm font-semibold text-gray-900 truncate">{drawing.drawing_no_raw}</h1>
        {drawing.title && (
          <span className="text-sm text-slate-500 truncate">— {drawing.title}</span>
        )}
      </header>

      {/* Main content */}
      <div className="relative flex-1 min-h-0">
        {fileLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100">
            <Loader2 className="h-6 w-6 text-slate-400 animate-spin" />
          </div>
        )}

        {fileError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <p className="text-sm text-slate-600">Failed to load PDF</p>
          </div>
        )}

        {fileData?.signedUrl && (
          <PdfCanvas
            fileUrl={fileData.signedUrl}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onPageCountChange={() => undefined}
            renderOverlay={({ canvasWidth, canvasHeight }) => (
              <WeldPlacementLayer
                drawingId={drawingId}
                projectId={projectId}
                canvasWidth={canvasWidth}
                canvasHeight={canvasHeight}
                readOnly={false}
                drawingDefaults={drawingDefaults}
                nextWeldNumber={nextWeldNumber}
              />
            )}
          />
        )}

        {/* Floating tool panel — top-right, overlaid on the PDF */}
        <div className="absolute top-4 right-4 z-10">
          <WeldMapToolPanel
            projectId={projectId}
            existingWeldNumbers={existingWeldNumbers}
            onExport={handleExport}
            exporting={isExporting}
          />
        </div>
      </div>
    </div>
  );
}
