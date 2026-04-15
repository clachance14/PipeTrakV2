import { describe, it, expect } from 'vitest';
import { HEX_SIZE, STATUS_COLORS, SHAPE_SVG_POINTS, PDF_HEX_RADIUS, HEX_PDF_ANGLE_OFFSET, REPAIR_OFFSET_PX } from './constants';

describe('weld-map constants', () => {
  it('exposes hexagon-pointy SVG points matching 56x56 viewBox', () => {
    expect(SHAPE_SVG_POINTS['hexagon-pointy']).toBe('28,2 52,16 52,42 28,56 4,42 4,16');
  });

  it('defines status colors with both hex and pdf-lib rgb', () => {
    const active = STATUS_COLORS.active;
    expect(active.hex).toMatch(/^#[0-9A-F]{6}$/i);
    expect(active.rgb.r).toBeGreaterThanOrEqual(0);
    expect(active.rgb.r).toBeLessThanOrEqual(1);
  });

  it('defines all 5 status color keys', () => {
    expect(Object.keys(STATUS_COLORS).sort()).toEqual(
      ['accepted', 'active', 'pending_nde', 'rejected', 'retired'].sort()
    );
  });

  it('defines a default hex size within the 28–120 range', () => {
    expect(HEX_SIZE.default).toBe(56);
    expect(HEX_SIZE.min).toBe(28);
    expect(HEX_SIZE.max).toBe(120);
  });

  it('scales PDF hex radius from hex_symbol_size', () => {
    expect(PDF_HEX_RADIUS(56)).toBe(27);
    expect(PDF_HEX_RADIUS(112)).toBe(54);
  });

  it('rotates PDF hex vertices so the point is up', () => {
    expect(HEX_PDF_ANGLE_OFFSET).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('exposes repair offset constant', () => {
    expect(REPAIR_OFFSET_PX).toBe(20);
  });
});
