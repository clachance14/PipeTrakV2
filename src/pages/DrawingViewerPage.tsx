/**
 * DrawingViewerPage
 * Full-page layout showing a PDF drawing with a component milestone sidebar.
 * Desktop-only — accessible from drawing table PDF icon.
 * Route: /projects/:projectId/drawings/:drawingId/viewer
 */

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  MapPin,
  ArrowLeftCircle,
  ArrowRightCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { DrawingRow } from '@/types/drawing-table.types';
import { useDrawingsWithProgress } from '@/hooks/useDrawingsWithProgress';
import { useDrawingFile } from '@/hooks/useDrawingFile';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateManualComponent } from '@/hooks/useCreateManualComponent';
import { useFieldWelds, type EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import { useDrawings } from '@/hooks/useDrawings';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useWeldMapPdfExport } from '@/hooks/useWeldMapPdfExport';
import { PdfCanvas } from '@/components/drawing-viewer/PdfCanvas';
import { WeldPlacementLayer } from '@/components/weld-map/WeldPlacementLayer';
import { WeldMapToolPanel } from '@/components/weld-map/WeldMapToolPanel';
import { WeldMapModeBar } from '@/components/weld-map/WeldMapModeBar';
import { WeldMapShortcutsDialog } from '@/components/weld-map/WeldMapShortcutsDialog';
import { useWeldMapKeyboardShortcuts } from '@/hooks/useWeldMapKeyboardShortcuts';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { DrawingComponentSidebar } from '@/components/drawing-viewer/DrawingComponentSidebar';
import { AddComponentModal } from '@/components/component-metadata/AddComponentModal';
import type { CreateManualComponentData } from '@/components/component-metadata/AddComponentModal';
import { ComponentMetadataModal } from '@/components/component-metadata/ComponentMetadataModal';
import { EditWeldDialog } from '@/components/field-welds/EditWeldDialog';
import { WelderAssignDialog } from '@/components/field-welds/WelderAssignDialog';
import { Button } from '@/components/ui/button';
import { findNextWeldNumber } from '@/lib/weld-numbering';
import { buildWeldMapDrawingInputs } from '@/lib/weld-map/build-pdf-inputs';

export function DrawingViewerPage() {
  const { projectId, drawingId } = useParams<{ projectId: string; drawingId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [initialPageSet, setInitialPageSet] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [metadataModalComponentId, setMetadataModalComponentId] = useState<string | null>(null);
  const [editWeldDialogOpen, setEditWeldDialogOpen] = useState(false);
  const [selectedWeld, setSelectedWeld] = useState<EnrichedFieldWeld | null>(null);
  const [mapWeldsMode, setMapWeldsMode] = useState(searchParams.get('mode') === 'map');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [welderDialogWeldId, setWelderDialogWeldId] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const tool = useWeldMapToolStore((s) => s.tool);
  const { canEditComponents } = usePermissions();
  const { user } = useAuth();
  const createMutation = useCreateManualComponent();

  const { data: drawings } = useDrawingsWithProgress(projectId ?? '');
  const drawing = drawings?.find((d) => d.id === drawingId);

  // Field weld lookup — used to route component clicks to EditWeldDialog
  const { data: fieldWelds = [] } = useFieldWelds({ projectId: projectId ?? '', enabled: !!projectId });

  // Map PDF page numbers to drawing IDs for all drawings sharing the same file
  const pageMap = useMemo(() => {
    if (!drawing || !drawings) return new Map<number, string>();
    const map = new Map<number, string>();
    drawings
      .filter((d) => d.file_path === drawing.file_path && d.file_path !== null)
      .forEach((d) => {
        // Use source_page (original PDF page) if available, fall back to sheet_number
        const page = d.source_page ?? parseInt(d.sheet_number ?? '1', 10);
        if (!isNaN(page)) map.set(page, d.id);
      });
    return map;
  }, [drawings, drawing]);

  // The drawing record for the currently viewed page
  const activeDrawingId = pageMap.get(currentPage) ?? drawingId ?? '';
  const activeDrawing = drawings?.find((d) => d.id === activeDrawingId) ?? drawing;

  // ── Drawing-level navigation ─────────────────────────────────────────────────
  // Sorted list of all non-retired drawings in the project (natural sort by drawing_no_norm).
  const sortedDrawings = useMemo(
    () =>
      (drawings ?? [])
        .filter((d) => !d.is_retired)
        .sort((a, b) =>
          a.drawing_no_norm.localeCompare(b.drawing_no_norm, undefined, { numeric: true }),
        ),
    [drawings],
  );
  const currentIndex = sortedDrawings.findIndex((d) => d.id === activeDrawingId);
  const prevDrawing: DrawingRow | null = currentIndex > 0 ? sortedDrawings[currentIndex - 1] ?? null : null;
  const nextDrawing: DrawingRow | null =
    currentIndex >= 0 && currentIndex < sortedDrawings.length - 1
      ? sortedDrawings[currentIndex + 1] ?? null
      : null;

  /**
   * Preloads a drawing's signed URL and placements into the TanStack Query cache so
   * navigation feels instant. Called on hover of the prev/next buttons.
   */
  const prefetchDrawing = useCallback(
    (d: DrawingRow | null) => {
      if (!d) return;

      if (d.file_path) {
        void queryClient.prefetchQuery({
          queryKey: ['drawing-file', d.file_path],
          queryFn: async () => {
            const { data, error } = await supabase.storage
              .from('drawing-pdfs')
              .createSignedUrl(d.file_path!, 3600);
            if (error) throw new Error(`Failed to get signed URL: ${error.message}`);
            if (!data?.signedUrl) throw new Error('No signed URL returned');
            return { signedUrl: data.signedUrl };
          },
          staleTime: 30 * 60 * 1000,
        });
      }

      void queryClient.prefetchQuery({
        queryKey: ['drawing-placements', { drawingId: d.id, projectId: undefined }],
        queryFn: async () => {
          const { data, error } = await supabase
            .from('drawing_placements')
            .select('*')
            .eq('drawing_id', d.id);
          if (error) throw new Error(error.message);
          return data ?? [];
        },
      });
    },
    [queryClient],
  );

  const goToDrawing = useCallback(
    (d: DrawingRow) => {
      navigate(`/projects/${projectId}/drawings/${d.id}/viewer`);
    },
    [navigate, projectId],
  );

  const handlePrevDrawing = useCallback(() => {
    if (prevDrawing) goToDrawing(prevDrawing);
  }, [prevDrawing, goToDrawing]);

  const handleNextDrawing = useCallback(() => {
    if (nextDrawing) goToDrawing(nextDrawing);
  }, [nextDrawing, goToDrawing]);

  // Map Welds mode: placements + all drawings for export (only fetched when mode is active)
  const { data: drawingPlacements = [] } = useDrawingPlacements({
    drawingId: mapWeldsMode ? (activeDrawingId || undefined) : undefined,
  });
  const { data: allDrawings = [] } = useDrawings(mapWeldsMode ? (projectId ?? '') : '');
  const { exportPdf, isExporting } = useWeldMapPdfExport();

  // Keep URL in sync with the active drawing so it's shareable/bookmarkable
  useEffect(() => {
    if (activeDrawingId && activeDrawingId !== drawingId && projectId && initialPageSet) {
      navigate(`/projects/${projectId}/drawings/${activeDrawingId}/viewer`, { replace: true });
    }
  }, [activeDrawingId, drawingId, projectId, navigate, initialPageSet]);

  // Set initial page to the drawing's source page (original PDF page number)
  useEffect(() => {
    if (drawing && !initialPageSet) {
      const page = drawing.source_page ?? parseInt(drawing.sheet_number ?? '1', 10);
      if (!isNaN(page) && page >= 1) {
        setCurrentPage(page);
      }
      setInitialPageSet(true);
    }
  }, [drawing, initialPageSet]);

  const { data: fileData, isLoading: fileLoading, error: fileError } = useDrawingFile(
    drawing?.file_path ?? null,
  );

  const handleGoBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  const handleAddComponent = useCallback(async (data: CreateManualComponentData) => {
    if (!drawingId || !projectId || !user?.id) return;
    await createMutation.mutateAsync({
      drawing_id: drawingId,
      project_id: projectId,
      component_type: data.component_type,
      identity: { commodity_code: data.commodity_code, size: data.size, spool_id: data.spool_id, weld_number: data.weld_number },
      attributes: { description: data.description, quantity: data.quantity, total_linear_feet: data.total_linear_feet },
      user_id: user.id,
    });
    setAddModalOpen(false);
  }, [drawingId, projectId, user, createMutation]);

  const handleZoomIn = useCallback(() => {
    setZoom((z) => Math.min(z * 1.25, 10));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((z) => Math.max(z / 1.25, 0.1));
  }, []);

  // Map Welds mode — derived values
  const existingWeldNumbers = useMemo(
    () =>
      fieldWelds
        .map((w) => (w.component?.identity_key as { weld_number?: string } | undefined)?.weld_number)
        .filter((n): n is string => typeof n === 'string'),
    [fieldWelds],
  );

  const nextWeldNumber = useMemo(
    () => findNextWeldNumber(existingWeldNumbers),
    [existingWeldNumbers],
  );

  const drawingDefaults = useMemo(
    () => ({
      spec: activeDrawing?.spec ?? null,
      schedule: null as string | null,
      material: null as string | null,
    }),
    [activeDrawing?.spec],
  );

  const handleExport = useCallback(async () => {
    if (!activeDrawing) return;
    const activeDrawingRow = allDrawings.find((d) => d.id === activeDrawingId);
    if (!activeDrawingRow) return;

    const inputs = await buildWeldMapDrawingInputs({
      drawings: [activeDrawingRow],
      placements: drawingPlacements,
      welds: fieldWelds,
    });

    await exportPdf(inputs, `weld-map-${activeDrawing.drawing_no_raw}.pdf`);
  }, [activeDrawing, activeDrawingId, allDrawings, drawingPlacements, fieldWelds, exportPdf]);

  useWeldMapKeyboardShortcuts({
    mapWeldsMode,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onZoomReset: () => setZoom(1),
    onShowHelp: () => setShortcutsOpen(true),
    onPrevDrawing: handlePrevDrawing,
    onNextDrawing: handleNextDrawing,
  });

  // Build metadata chips for the second toolbar line
  const metadataChips = useMemo(() => {
    if (!activeDrawing) return [];
    const chips: { label: string; value: string }[] = [];
    if (activeDrawing.line_number) chips.push({ label: 'Line', value: activeDrawing.line_number });
    if (activeDrawing.area) chips.push({ label: 'Area', value: activeDrawing.area.name });
    if (activeDrawing.system) chips.push({ label: 'System', value: activeDrawing.system.name });
    if (activeDrawing.test_package) chips.push({ label: 'TP', value: activeDrawing.test_package.name });
    if (activeDrawing.spec) chips.push({ label: 'Spec', value: activeDrawing.spec });
    return chips;
  }, [activeDrawing]);

  if (!projectId || !drawingId) {
    return (
      <div className="flex items-center justify-center h-screen">
        <AlertCircle className="h-8 w-8 text-red-500 mr-2" />
        <span>Invalid URL parameters</span>
      </div>
    );
  }

  return (
    <div className="hidden lg:flex flex-col h-screen bg-gray-100">
      {/* Toolbar */}
      <div className="px-4 py-2 bg-white border-b shadow-sm">
        {/* Line 1: Back + drawing number + zoom + page nav */}
        <div className="flex items-center gap-3">
          {/* Back button */}
          <Button variant="ghost" size="sm" onClick={handleGoBack}>
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>

          {/* Drawing number + sheet */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-gray-900 truncate">
                {activeDrawing?.drawing_no_raw ?? 'Loading...'}
              </span>
              {activeDrawing?.sheet_number && (
                <span className="text-xs text-gray-500">Sheet {activeDrawing.sheet_number}</span>
              )}
            </div>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={handleZoomOut}>
              <ZoomOut className="h-4 w-4" />
            </Button>
            <span className="text-xs text-gray-600 w-12 text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={handleZoomIn}>
              <ZoomIn className="h-4 w-4" />
            </Button>
          </div>

          {/* Page navigation */}
          {pageCount > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-gray-600 w-16 text-center">
                {currentPage} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={currentPage >= pageCount}
                onClick={() => setCurrentPage((p) => Math.min(p + 1, pageCount))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Drawing-level navigation: ◀ Drawing N/M ▶ */}
          {sortedDrawings.length > 1 && (
            <div className="flex items-center gap-1" data-testid="drawing-nav-cluster">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!prevDrawing}
                aria-label="Previous drawing"
                data-testid="prev-drawing-btn"
                onClick={handlePrevDrawing}
                onMouseEnter={() => prefetchDrawing(prevDrawing)}
              >
                <ArrowLeftCircle className="h-4 w-4" />
              </Button>
              <span className="text-xs text-gray-600 w-24 text-center" data-testid="drawing-nav-label">
                Drawing {currentIndex >= 0 ? currentIndex + 1 : '–'}/{sortedDrawings.length}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!nextDrawing}
                aria-label="Next drawing"
                data-testid="next-drawing-btn"
                onClick={handleNextDrawing}
                onMouseEnter={() => prefetchDrawing(nextDrawing)}
              >
                <ArrowRightCircle className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Map Welds toggle */}
          <Button
            variant={mapWeldsMode ? 'default' : 'outline'}
            size="sm"
            onClick={() => setMapWeldsMode((m) => !m)}
            data-testid="map-welds-toggle"
          >
            <MapPin className="h-4 w-4 mr-1" />
            {mapWeldsMode ? 'Exit Mapping' : 'Map Welds'}
          </Button>
        </div>

        {/* Line 2: Metadata (only if any chips exist) */}
        {metadataChips.length > 0 && (
          <div className="flex items-center gap-1 ml-[88px] mt-1 text-xs text-gray-500">
            {metadataChips.map((chip, i) => (
              <span key={chip.label} className="flex items-center gap-1">
                {i > 0 && <span className="text-gray-300">|</span>}
                <span>{chip.label}:</span>
                <span className="text-gray-700">{chip.value}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex flex-1 min-h-0">
        {/* PDF Canvas */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* WeldMapModeBar — shown above the PDF canvas in Map Welds mode */}
          {mapWeldsMode && (
            <WeldMapModeBar
              placementCount={drawingPlacements.length}
              onHelp={() => setShortcutsOpen(true)}
            />
          )}
          <div className="flex-1 relative">
          {fileLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-200">
              <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
            </div>
          )}
          {fileError && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-200">
              <div className="text-center">
                <AlertCircle className="h-8 w-8 text-red-500 mx-auto mb-2" />
                <p className="text-sm text-gray-600">Failed to load PDF</p>
              </div>
            </div>
          )}
          {fileData?.signedUrl && (
            <PdfCanvas
              fileUrl={fileData.signedUrl}
              currentPage={currentPage}
              onPageChange={setCurrentPage}
              onPageCountChange={setPageCount}
              zoom={zoom}
              onZoomChange={setZoom}
              panEnabled={!mapWeldsMode || tool === 'pan'}
              keyboardNavEnabled={!mapWeldsMode}
              renderOverlay={
                activeDrawingId && projectId
                  ? ({ canvasWidth, canvasHeight }) => (
                      <WeldPlacementLayer
                        drawingId={activeDrawingId}
                        projectId={projectId}
                        canvasWidth={canvasWidth}
                        canvasHeight={canvasHeight}
                        readOnly={!mapWeldsMode}
                        drawingDefaults={mapWeldsMode ? drawingDefaults : undefined}
                        nextWeldNumber={mapWeldsMode ? nextWeldNumber : undefined}
                      />
                    )
                  : undefined
              }
            />
          )}

          {/* Floating Weld Map tool panel — only visible in Map Welds mode */}
          {mapWeldsMode && projectId && (
            <div className="absolute top-4 right-4 z-10">
              <WeldMapToolPanel
                projectId={projectId}
                existingWeldNumbers={existingWeldNumbers}
                onExport={handleExport}
                exporting={isExporting}
              />
            </div>
          )}
          </div>
        </div>

        {/* Component Sidebar — switches with active page/sheet */}
        <div className="w-80 flex-shrink-0">
          <DrawingComponentSidebar
            drawingId={activeDrawingId}
            canEditComponents={canEditComponents}
            onAddComponent={() => setAddModalOpen(true)}
            onComponentClick={(componentId) => {
              const weld = fieldWelds.find((w) => w.component_id === componentId);
              if (weld) {
                setSelectedWeld(weld);
                setEditWeldDialogOpen(true);
              } else {
                setMetadataModalComponentId(componentId);
              }
            }}
            onWelderRequired={(componentId) => {
              const weld = fieldWelds.find((w) => w.component_id === componentId);
              if (weld) setWelderDialogWeldId(weld.id);
            }}
          />
        </div>
      </div>

      <AddComponentModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddComponent}
        isSubmitting={createMutation.isPending}
      />

      {metadataModalComponentId && (
        <ComponentMetadataModal
          componentId={metadataModalComponentId}
          open={!!metadataModalComponentId}
          onClose={() => setMetadataModalComponentId(null)}
        />
      )}

      {selectedWeld && projectId && (
        <EditWeldDialog
          weld={selectedWeld}
          projectId={projectId}
          open={editWeldDialogOpen}
          onOpenChange={(open) => {
            setEditWeldDialogOpen(open);
            if (!open) setSelectedWeld(null);
          }}
        />
      )}

      <WeldMapShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      {welderDialogWeldId && projectId && (
        <WelderAssignDialog
          fieldWeldId={welderDialogWeldId}
          projectId={projectId}
          open={!!welderDialogWeldId}
          onOpenChange={(open) => {
            if (!open) setWelderDialogWeldId(null);
          }}
          mode="assign"
        />
      )}
    </div>
  );
}
