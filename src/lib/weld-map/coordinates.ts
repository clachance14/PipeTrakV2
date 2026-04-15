export interface CanvasBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export function screenToNormalized(
  clientX: number,
  clientY: number,
  canvas: CanvasBounds,
): NormalizedPoint | null {
  const relX = clientX - canvas.left;
  const relY = clientY - canvas.top;
  if (relX < 0 || relX > canvas.width) return null;
  if (relY < 0 || relY > canvas.height) return null;
  return { x: relX / canvas.width, y: relY / canvas.height };
}

export function normalizedToCanvas(
  p: NormalizedPoint,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  return { x: p.x * canvasWidth, y: p.y * canvasHeight };
}

// Snap target to nearest 45° angle from origin, preserving distance.
export function snapToAngle(origin: NormalizedPoint, target: NormalizedPoint): NormalizedPoint {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return target;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4; // 45°
  const snapped = Math.round(angle / step) * step;
  return {
    x: origin.x + Math.cos(snapped) * dist,
    y: origin.y + Math.sin(snapped) * dist,
  };
}
