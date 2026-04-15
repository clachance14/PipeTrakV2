import { useMemo } from 'react';
import { useDrawingPlacements } from '@/hooks/useDrawingPlacements';
import { useFieldWelds } from '@/hooks/useFieldWelds';
import { HEX_SIZE } from '@/lib/weld-map/constants';
import { WeldHexagon } from './WeldHexagon';

interface Props {
  drawingId: string;
  projectId: string;
  canvasWidth: number;
  canvasHeight: number;
  hexSize?: number;
  // readOnly preserved for future Phases; Phase 1 treats all layers as read-only.
  readOnly?: boolean;
}

/** Minimal local type — Phase 4 will refine as status computation is added. */
type WeldLite = {
  id: string;
  component?: { identity_key: Record<string, unknown> } | null;
  welder?: { stencil?: string | null } | null;
};

export function WeldPlacementLayer({
  drawingId,
  projectId,
  canvasWidth,
  canvasHeight,
  hexSize = HEX_SIZE.default,
}: Props) {
  const placementsQuery = useDrawingPlacements({ drawingId });
  const weldsQuery = useFieldWelds({ projectId });

  const weldById = useMemo(() => {
    const map = new Map<string, WeldLite>();
    const list = (weldsQuery.data ?? []) as WeldLite[];
    for (const w of list) {
      map.set(w.id, w);
    }
    return map;
  }, [weldsQuery.data]);

  if (placementsQuery.isLoading || weldsQuery.isLoading) return null;

  const placements = placementsQuery.data ?? [];
  if (placements.length === 0) return null;

  return (
    <svg
      width={canvasWidth}
      height={canvasHeight}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      data-testid="weld-placement-layer"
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
    </svg>
  );
}
