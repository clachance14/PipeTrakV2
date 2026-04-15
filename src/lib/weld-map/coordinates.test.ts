import { describe, it, expect } from 'vitest';
import { screenToNormalized, normalizedToCanvas, snapToAngle } from './coordinates';

describe('coordinates', () => {
  it('converts a screen click inside the canvas to [0..1]', () => {
    const canvas = { left: 100, top: 50, width: 800, height: 400 };
    expect(screenToNormalized(500, 250, canvas)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('returns null for clicks outside the canvas', () => {
    const canvas = { left: 100, top: 50, width: 800, height: 400 };
    expect(screenToNormalized(50, 250, canvas)).toBeNull();
    expect(screenToNormalized(1000, 250, canvas)).toBeNull();
    expect(screenToNormalized(500, 10, canvas)).toBeNull();
    expect(screenToNormalized(500, 500, canvas)).toBeNull();
  });

  it('converts normalized back to canvas pixels', () => {
    expect(normalizedToCanvas({ x: 0.5, y: 0.5 }, 800, 400)).toEqual({ x: 400, y: 200 });
    expect(normalizedToCanvas({ x: 0, y: 0 }, 800, 400)).toEqual({ x: 0, y: 0 });
    expect(normalizedToCanvas({ x: 1, y: 1 }, 800, 400)).toEqual({ x: 800, y: 400 });
  });

  it('snaps a point to 45° increments from origin', () => {
    const origin = { x: 0.5, y: 0.5 };
    // Point slightly north-northeast of origin should snap to exact NE (45°)
    const snapped = snapToAngle(origin, { x: 0.6, y: 0.41 });
    // Snapped vector from origin should be equal-magnitude in x and y (45°)
    const dx = snapped.x - origin.x;
    const dy = snapped.y - origin.y;
    expect(Math.abs(Math.abs(dx) - Math.abs(dy))).toBeLessThan(1e-9);
  });

  it('snapToAngle returns target unchanged when target equals origin', () => {
    const origin = { x: 0.5, y: 0.5 };
    expect(snapToAngle(origin, origin)).toEqual(origin);
  });

  it('snapToAngle preserves distance', () => {
    const origin = { x: 0.5, y: 0.5 };
    const target = { x: 0.7, y: 0.4 };
    const origDist = Math.hypot(target.x - origin.x, target.y - origin.y);
    const snapped = snapToAngle(origin, target);
    const snappedDist = Math.hypot(snapped.x - origin.x, snapped.y - origin.y);
    expect(snappedDist).toBeCloseTo(origDist, 5);
  });
});
