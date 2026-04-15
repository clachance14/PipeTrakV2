import { useMemo, useRef, useState } from 'react';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useFieldWelds } from '@/hooks/useFieldWelds';
import { useCreateFieldWeldWithPlacement } from '@/hooks/useCreateFieldWeldWithPlacement';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { screenToNormalized, snapToAngle } from '@/lib/weld-map/coordinates';
import { HEX_SIZE } from '@/lib/weld-map/constants';
import { WeldHexagon } from './WeldHexagon';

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

/** Minimal local type — Phase 4 will refine as status computation is added. */
type WeldLite = {
  id: string;
  component?: { identity_key: Record<string, unknown> } | null;
  welder?: { stencil?: string | null } | null;
};

type DragState = {
  weldX: number;
  weldY: number;
  symbolX: number;
  symbolY: number;
} | null;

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
  const toolActive = useWeldMapToolStore((s) => s.isActive);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<DragState>(null);

  const isInteractive = !readOnly && toolActive;

  const weldById = useMemo(() => {
    const map = new Map<string, WeldLite>();
    const list = (weldsQuery.data ?? []) as WeldLite[];
    for (const w of list) {
      map.set(w.id, w);
    }
    return map;
  }, [weldsQuery.data]);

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
    if (!drag) return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const raw = screenToNormalized(e.clientX, e.clientY, rect);
    if (!raw) return;
    const p = e.shiftKey ? snapToAngle({ x: drag.weldX, y: drag.weldY }, raw) : raw;
    setDrag((prev) => (prev ? { ...prev, symbolX: p.x, symbolY: p.y } : prev));
  };

  const onMouseUp = () => {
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

  if (placementsQuery.isLoading || weldsQuery.isLoading) return null;

  const placements = placementsQuery.data ?? [];

  // If not interactive and no placements, nothing to render
  if (!isInteractive && placements.length === 0) return null;

  return (
    <svg
      ref={svgRef}
      width={canvasWidth}
      height={canvasHeight}
      style={{ position: 'absolute', inset: 0, pointerEvents: isInteractive ? 'auto' : 'none' }}
      data-testid="weld-placement-layer"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
    >
      {placements.map((p) => {
        const weld = weldById.get(p.target_id);
        if (!weld) return null;

        const dotX = p.position_x * canvasWidth;
        const dotY = p.position_y * canvasHeight;
        const symX = p.symbol_x * canvasWidth;
        const symY = p.symbol_y * canvasHeight;

        const leaderVisible = Math.hypot(symX - dotX, symY - dotY) > 1;

        const weldNumber =
          (weld.component?.identity_key as { weld_number?: string } | undefined)?.weld_number ?? '';
        const welderStencil = weld.welder?.stencil ?? '';

        return (
          <g key={p.id} data-testid="weld-placement">
            {leaderVisible && (
              <line x1={dotX} y1={dotY} x2={symX} y2={symY} stroke="#2563EB" strokeWidth={2} />
            )}
            <circle cx={dotX} cy={dotY} r={3} fill="#2563EB" data-testid="weld-dot" />
            <g transform={`translate(${symX - hexSize / 2}, ${symY - hexSize / 2})`}>
              <WeldHexagon
                size={hexSize}
                weldNumber={weldNumber}
                welderStencil={welderStencil}
                status="active"
              />
            </g>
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
