import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useFieldWelds, type EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import { useCreateFieldWeldWithPlacement } from '@/hooks/useCreateFieldWeldWithPlacement';
import { useUpdatePlacementPosition } from '@/hooks/useUpdatePlacementPosition';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { screenToNormalized, snapToAngle } from '@/lib/weld-map/coordinates';
import { HEX_SIZE } from '@/lib/weld-map/constants';
import { computeWeldStatus } from '@/lib/weld-map/weld-status';
import { computeRepairSymbolPosition } from '@/lib/weld-map/repair-layout';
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
  /** Full popover id (e.g. "p1:parent") used to open the popover on click. */
  popoverId: string;
  startSymbolX: number;
  startSymbolY: number;
  symbolX: number;
  symbolY: number;
} | null;

/** Threshold in normalized space (0-1) to distinguish click from drag. ~2px on a 1000px canvas. */
const DRAG_THRESHOLD = 0.002;

// ---------------------------------------------------------------------------
// PlacedHexagon — module-level helper component with fully explicit props.
// Renders a single hexagon (parent or repair) wrapped in a popover when editable.
// ---------------------------------------------------------------------------

interface PlacedHexagonProps {
  weld: EnrichedFieldWeld;
  symbolX: number;
  symbolY: number;
  hexSize: number;
  weldNumber: string;
  welderStencil: string;
  /** Unique key used for the popover open/close state, e.g. `p.id:parent`. */
  popoverKey: string;
  /** Only the parent placement is draggable; repairs are not. */
  draggable: boolean;
  readOnly: boolean;
  openPopoverId: string | null;
  onOpenPopoverChange: (id: string | null) => void;
  onHexMouseDown?: (e: React.MouseEvent) => void;
  projectId: string;
}

function PlacedHexagon({
  weld,
  symbolX,
  symbolY,
  hexSize,
  weldNumber,
  welderStencil,
  popoverKey,
  draggable,
  readOnly,
  openPopoverId,
  onOpenPopoverChange,
  onHexMouseDown,
  projectId,
}: PlacedHexagonProps): JSX.Element {
  const hexGroup = (
    <g
      key={`hex-${popoverKey}`}
      transform={`translate(${symbolX - hexSize / 2}, ${symbolY - hexSize / 2})`}
      onMouseDown={draggable ? onHexMouseDown : undefined}
      style={{ cursor: readOnly ? 'default' : draggable ? 'grab' : 'pointer' }}
      pointerEvents="all"
    >
      <WeldHexagon
        size={hexSize}
        weldNumber={weldNumber}
        welderStencil={welderStencil}
        status={computeWeldStatus(weld)}
      />
    </g>
  );

  if (readOnly) return hexGroup;

  return (
    <WeldHexagonPopover
      key={`popover-${popoverKey}`}
      weld={weld}
      projectId={projectId}
      open={openPopoverId === popoverKey}
      onOpenChange={(next) => onOpenPopoverChange(next ? popoverKey : null)}
    >
      {hexGroup}
    </WeldHexagonPopover>
  );
}

// ---------------------------------------------------------------------------
// WeldPlacementLayer
// ---------------------------------------------------------------------------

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
  const tool = useWeldMapToolStore((s) => s.tool);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<CreateDragState>(null);
  const [repositionDrag, setRepositionDrag] = useState<RepositionDragState>(null);
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);

  const isInteractive = !readOnly && tool === 'add-field-weld';

  const { weldById, repairsByParent } = useMemo(() => {
    const byId = new Map<string, EnrichedFieldWeld>();
    const byParent = new Map<string, EnrichedFieldWeld[]>();
    const list = (weldsQuery.data ?? []) as EnrichedFieldWeld[];
    for (const w of list) {
      byId.set(w.id, w);
      if (w.is_repair && w.original_weld_id != null) {
        const existing = byParent.get(w.original_weld_id) ?? [];
        existing.push(w);
        byParent.set(w.original_weld_id, existing);
      }
    }
    // Sort each parent's repairs by created_at ascending so index 0 = earliest = repair #1
    for (const repairs of byParent.values()) {
      repairs.sort((a, b) => a.created_at.localeCompare(b.created_at));
    }
    return { weldById: byId, repairsByParent: byParent };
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

  // Commit logic extracted so it can be called from window-level mouseup
  const commitDragRef = useRef<() => void>(() => {});
  commitDragRef.current = () => {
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
        setOpenPopoverId(repositionDrag.popoverId);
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

  // Window-level mouseup captures releases even when cursor leaves the SVG
  const isDragging = drag !== null || repositionDrag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const handler = () => commitDragRef.current();
    window.addEventListener('mouseup', handler);
    return () => window.removeEventListener('mouseup', handler);
  }, [isDragging]);

  // ---- Per-hexagon mouse handler ----------------------------------------

  const makeHexMouseDown = (
    placementId: string,
    popoverId: string,
    currentSymbolX: number,
    currentSymbolY: number,
  ) =>
    (e: React.MouseEvent) => {
      if (readOnly) return;
      if (e.button !== 0) return;
      e.stopPropagation(); // prevent create-drag from starting
      setRepositionDrag({
        placementId,
        popoverId,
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

        // Repairs attached to this placement's weld (sorted by created_at ascending).
        // Pre-compute pixel positions once so both leader lines and hexagons share the
        // same values — avoids calling computeRepairSymbolPosition twice per repair.
        const repairs = repairsByParent.get(weld.id) ?? [];
        const repairItems = repairs.map((repair, idx) => {
          const repairPos = computeRepairSymbolPosition({
            parentSymbolX: p.symbol_x,
            parentSymbolY: p.symbol_y,
            repairIndex: idx + 1,
            canvasWidth,
            canvasHeight,
          });
          return {
            repair,
            repairSymX: repairPos.x * canvasWidth,
            repairSymY: repairPos.y * canvasHeight,
            weldNumber:
              (repair.component?.identity_key as { weld_number?: string } | undefined)?.weld_number ?? '',
            welderStencil: repair.welder?.stencil ?? '',
            popoverKey: `repair-${repair.id}`,
          };
        });

        return (
          <g key={p.id} data-testid="weld-placement">
            {/* Leader line from dot to parent symbol */}
            {leaderVisible && (
              <line x1={dotX} y1={dotY} x2={symX} y2={symY} stroke="#2563EB" strokeWidth={2} />
            )}

            {/* Leader lines from dot to each repair symbol */}
            {repairItems.map(({ repair, repairSymX, repairSymY }) => (
              <line
                key={`leader-repair-${repair.id}`}
                x1={dotX}
                y1={dotY}
                x2={repairSymX}
                y2={repairSymY}
                stroke="#2563EB"
                strokeWidth={2}
              />
            ))}

            <circle cx={dotX} cy={dotY} r={3} fill="#2563EB" data-testid="weld-dot" />

            {/* Parent hexagon — draggable */}
            <PlacedHexagon
              weld={weld}
              symbolX={symX}
              symbolY={symY}
              hexSize={hexSize}
              weldNumber={weldNumber}
              welderStencil={welderStencil}
              popoverKey={`${p.id}:parent`}
              draggable={true}
              readOnly={readOnly}
              openPopoverId={openPopoverId}
              onOpenPopoverChange={setOpenPopoverId}
              onHexMouseDown={makeHexMouseDown(p.id, `${p.id}:parent`, p.symbol_x, p.symbol_y)}
              projectId={projectId}
            />

            {/* Repair hexagons — stacked diagonally, not draggable */}
            {repairItems.map(({ repair, repairSymX, repairSymY, weldNumber: rNum, welderStencil: rStencil, popoverKey }) => (
              <PlacedHexagon
                key={popoverKey}
                weld={repair}
                symbolX={repairSymX}
                symbolY={repairSymY}
                hexSize={hexSize}
                weldNumber={rNum}
                welderStencil={rStencil}
                popoverKey={`${p.id}:${popoverKey}`}
                draggable={false}
                readOnly={readOnly}
                openPopoverId={openPopoverId}
                onOpenPopoverChange={setOpenPopoverId}
                projectId={projectId}
              />
            ))}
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
