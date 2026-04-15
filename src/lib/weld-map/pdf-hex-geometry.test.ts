import { describe, it, expect } from 'vitest';
import { computeHexVertices } from './pdf-hex-geometry';

describe('computeHexVertices', () => {
  it('returns 6 vertices equidistant from center', () => {
    const verts = computeHexVertices({ cx: 100, cy: 100, radius: 20 });
    expect(verts).toHaveLength(6);
    for (const [x, y] of verts) {
      expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(20, 5);
    }
  });

  it('points up (first vertex is directly above center in PDF y-up space)', () => {
    const verts = computeHexVertices({ cx: 0, cy: 0, radius: 10 });
    const [x, y] = verts[0]!;
    expect(x).toBeCloseTo(0, 5);
    expect(y).toBeCloseTo(10, 5);
  });

  it('all 6 vertices are exactly 60° apart', () => {
    const verts = computeHexVertices({ cx: 0, cy: 0, radius: 10 });
    for (let i = 0; i < 6; i++) {
      const [x1, y1] = verts[i]!;
      const [x2, y2] = verts[(i + 1) % 6]!;
      const angle1 = Math.atan2(y1, x1);
      const angle2 = Math.atan2(y2, x2);
      let diff = angle2 - angle1;
      // Normalize to [-π, π]
      if (diff > Math.PI) diff -= 2 * Math.PI;
      if (diff < -Math.PI) diff += 2 * Math.PI;
      expect(Math.abs(diff)).toBeCloseTo(Math.PI / 3, 5);
    }
  });

  it('radius scales linearly', () => {
    const verts10 = computeHexVertices({ cx: 0, cy: 0, radius: 10 });
    const verts20 = computeHexVertices({ cx: 0, cy: 0, radius: 20 });
    for (let i = 0; i < 6; i++) {
      const [x1, y1] = verts10[i]!;
      const [x2, y2] = verts20[i]!;
      expect(x2).toBeCloseTo(x1 * 2, 5);
      expect(y2).toBeCloseTo(y1 * 2, 5);
    }
  });
});
