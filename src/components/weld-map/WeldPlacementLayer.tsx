import { useMemo, useRef, useState } from 'react';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useFieldWelds, type EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import { useCreateFieldWeldWithPlacement } from '@/hooks/useCreateFieldWeldWithPlacement';
import { useUpdatePlacementPosition } from '@/hooks/useUpdatePlacementPosition';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { screenToNormalized, snapToAngle } from '@/lib/weld-map/coordinates';
import { HEX_SIZE } from '@/lib/weld-map/constants';
import { WeldHexagon } from './WeldHexagon';
import { WeldHexagonPopover } from './WeldHexagonPopover';

interface DrawingDefaults {
  spec: string | null;
  schedule: string | null;
  material: string | null;
}

interface Props {
  drawingId: string;
  projectId: string;
  canvasWidth: number;
  canvasHeight: number;
  hexSize?: number;
  readOnly?: boolean;
  drawingDefaults?: DrawingDefaults;
  nextWeldNumber?: string;
}

/** State for dragging out a new weld placement. */
type CreateDragState = {
  weldX: number;
  weldY: number;
  symbolX: number;
  symbolY: number;
} | null;

/** State for repositioning an existing hexagon. */
type RepositionDragState = {
  placementId: string;
  startSymbolX: number;
  startSymbolY: number;
  symbolX: number;
  symbolY: number;
} | null;

/** Threshold in normalized space (0-1) to distinguish click from drag. ~2px on a 1000px canvas. */
const DRAG_THRESHOLD = 0.002;

export function WeldPlacementLayer({
  drawingId,
  projectId,
  canvasWidth,
  canvasHeight,
  hexSize = HEX_SIZE.default,
  readOnly = true,
  drawingDefaults,
  nextWeldNumber,
}: Props) {
  const placementsQuery = useDrawingPlacements({ drawingId });
  const weldsQuery = useFieldWelds({ projectId });
  const createWeld = useCreateFieldWeldWithPlacement();
  const updatePlacement = useUpdatePlacementPosition();
  const toolActive = useWeldMapToolStore((s) => s.isActive);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<CreateDragState>(null);
  const [repositionDrag, setRepositionDrag] = useState<RepositionDragState>(null);
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);

  const isInteractive = !readOnly && toolActive;

  const weldById = useMemo(() => {
    const map = new Map<string, EnrichedFieldWeld>();
    const list = (weldsQuery.data ?? []) as EnrichedFieldWeld[];
    for (const w of list) {
      map.set(w.id, w);
    }
    return map;
  }, [weldsQuery.data]);

  // ---- SVG-level mouse handlers ----------------------------------------

  const onMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isInteractive) return;
    if (e.button !== 0) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const p = screenToNormalized(e.clientX, e.clientY, rect);
    if (!p) return;
    setDrag({ weldX: p.x, weldY: p.y, symbolX: p.x, symbolY: p.y });
  };

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (repositionDrag) {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const raw = screenToNormalized(e.clientX, e.clientY, rect);
      if (!raw) return;
      setRepositionDrag((prev) =>
        prev ? { ...prev, symbolX: raw.x, symbolY: raw.y } : prev,
      );
      return;
    }
    if (!drag) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const raw = screenToNormalized(e.clientX, e.clientY, rect);
    if (!raw) return;
    const p = e.shiftKey ? snapToAngle({ x: drag.weldX, y: drag.weldY }, raw) : raw;
    setDrag((prev) => (prev ? { ...prev, symbolX: p.x, symbolY: p.y } : prev));
  };

  const onMouseUp = () => {
    // --- Reposition drag commit ---
    if (repositionDrag) {
      const dx = repositionDrag.symbolX - repositionDrag.startSymbolX;
      const dy = repositionDrag.symbolY - repositionDrag.startSymbolY;
      const moved = Math.hypot(dx, dy) > DRAG_THRESHOLD;
      if (moved) {
        updatePlacement.mutate({
          placementId: repositionDrag.placementId,
          symbolX: repositionDrag.symbolX,
          symbolY: repositionDrag.symbolY,
        });
      } else {
        // Click (no meaningful drag) — open the popover
        setOpenPopoverId(repositionDrag.placementId);
      }
      setRepositionDrag(null);
      return;
    }

    // --- Create drag commit ---
    if (!drag) return;
    if (!projectId || !drawingId || !nextWeldNumber) {
      setDrag(null);
      return;
    }
    createWeld.mutate({
      projectId,
      drawingId,
      weldNumber: nextWeldNumber,
      weldType: 'BW',
      weldSize: '',
      spec: drawingDefaults?.spec ?? null,
      schedule: drawingDefaults?.schedule ?? null,
      baseMetal: drawingDefaults?.material ?? null,
      positionX: drag.weldX,
      positionY: drag.weldY,
      symbolX: drag.symbolX,
      symbolY: drag.symbolY,
    });
    setDrag(null);
  };

  // ---- Per-hexagon mouse handler ----------------------------------------

  const makeHexMouseDown = (placementId: string, currentSymbolX: number, currentSymbolY: number) =>
    (e: React.MouseEvent) => {
      if (readOnly) return;
      if (e.button !== 0) return;
      e.stopPropagation(); // prevent create-drag from starting
      setRepositionDrag({
        placementId,
        startSymbolX: currentSymbolX,
        startSymbolY: currentSymbolY,
        symbolX: currentSymbolX,
        symbolY: currentSymbolY,
      });
    };

  // ---- Early exits --------------------------------------------------------

  if (placementsQuery.isLoading || weldsQuery.isLoading) return null;

  const placements = placementsQuery.data ?? [];

  // If read-only and no placements, nothing to render
  if (readOnly && placements.length === 0) return null;
  // If not editable at all and no placements, nothing to render
  if (!isInteractive && !readOnly && placements.length === 0) return null;

  return (
    <svg
      ref={svgRef}
      width={canvasWidth}
      height={canvasHeight}
      style={{
        position: 'absolute',
        inset: 0,
        // Enable pointer events whenever editable (popover + drag) or when tool active (create).
        // readOnly → none (pure display).
        pointerEvents: readOnly ? 'none' : 'auto',
      }}
      data-testid="weld-placement-layer"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
    >
      {placements.map((p) => {
        const weld = weldById.get(p.target_id);
        if (!weld) return null;

        // Use live reposition drag coords when this placement is being dragged
        const isBeingDragged = repositionDrag?.placementId === p.id;
        const symX = (isBeingDragged ? repositionDrag!.symbolX : p.symbol_x) * canvasWidth;
        const symY = (isBeingDragged ? repositionDrag!.symbolY : p.symbol_y) * canvasHeight;

        const dotX = p.position_x * canvasWidth;
        const dotY = p.position_y * canvasHeight;

        const leaderVisible = Math.hypot(symX - dotX, symY - dotY) > 1;

        const weldNumber =
          (weld.component?.identity_key as { weld_number?: string } | undefined)?.weld_number ?? '';
        const welderStencil = weld.welder?.stencil ?? '';

        const hexagonGroup = (
          <g
            transform={`translate(${symX - hexSize / 2}, ${symY - hexSize / 2})`}
            onMouseDown={makeHexMouseDown(p.id, p.symbol_x, p.symbol_y)}
            style={{ cursor: readOnly ? 'default' : 'grab' }}
            pointerEvents="all"
          >
            <WeldHexagon
              size={hexSize}
              weldNumber={weldNumber}
              welderStencil={welderStencil}
              status="active"
            />
          </g>
        );

        return (
          <g key={p.id} data-testid="weld-placement">
            {leaderVisible && (
              <line x1={dotX} y1={dotY} x2={symX} y2={symY} stroke="#2563EB" strokeWidth={2} />
            )}
            <circle cx={dotX} cy={dotY} r={3} fill="#2563EB" data-testid="weld-dot" />
            {readOnly ? (
              hexagonGroup
            ) : (
              <WeldHexagonPopover
                weld={weld}
                projectId={projectId}
                open={openPopoverId === p.id}
                onOpenChange={(next) => setOpenPopoverId(next ? p.id : null)}
              >
                {hexagonGroup}
              </WeldHexagonPopover>
            )}
          </g>
        );
      })}

      {drag && (
        <g data-testid="weld-placement-preview">
          {/* dot */}
          <circle cx={drag.weldX * canvasWidth} cy={drag.weldY * canvasHeight} r={3} fill="#2563EB" />
          {/* leader line */}
          <line
            x1={drag.weldX * canvasWidth}
            y1={drag.weldY * canvasHeight}
            x2={drag.symbolX * canvasWidth}
            y2={drag.symbolY * canvasHeight}
            stroke="#2563EB"
            strokeWidth={2}
          />
          {/* preview hexagon */}
          <g transform={`translate(${drag.symbolX * canvasWidth - hexSize / 2}, ${drag.symbolY * canvasHeight - hexSize / 2})`}>
            <WeldHexagon
              size={hexSize}
              weldNumber={nextWeldNumber ?? ''}
              welderStencil=""
              status="active"
            />
          </g>
        </g>
      )}
    </svg>
  );
}
