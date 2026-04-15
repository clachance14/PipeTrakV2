import { describe, it, expect } from 'vitest';
import { computeRepairSymbolPosition } from './repair-layout';

describe('computeRepairSymbolPosition', () => {
  describe('basic diagonal offset', () => {
    it('repairIndex=1, symmetric 1000×1000 canvas → +0.02 in both axes', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 1,
        canvasWidth: 1000,
        canvasHeight: 1000,
      });
      expect(result.x).toBeCloseTo(0.52, 10);
      expect(result.y).toBeCloseTo(0.52, 10);
    });

    it('repairIndex=2 → +0.04 in both axes', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 2,
        canvasWidth: 1000,
        canvasHeight: 1000,
      });
      expect(result.x).toBeCloseTo(0.54, 10);
      expect(result.y).toBeCloseTo(0.54, 10);
    });

    it('repairIndex=3 → +0.06 in both axes', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 3,
        canvasWidth: 1000,
        canvasHeight: 1000,
      });
      expect(result.x).toBeCloseTo(0.56, 10);
      expect(result.y).toBeCloseTo(0.56, 10);
    });
  });

  describe('asymmetric canvas', () => {
    it('canvasWidth=500 doubles the X offset relative to canvasHeight=1000', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 1,
        canvasWidth: 500,
        canvasHeight: 1000,
      });
      // offsetNormX = 20 / 500 = 0.04, offsetNormY = 20 / 1000 = 0.02
      expect(result.x).toBeCloseTo(0.54, 10);
      expect(result.y).toBeCloseTo(0.52, 10);
    });

    it('canvasHeight=500 doubles the Y offset relative to canvasWidth=1000', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 1,
        canvasWidth: 1000,
        canvasHeight: 500,
      });
      // offsetNormX = 20 / 1000 = 0.02, offsetNormY = 20 / 500 = 0.04
      expect(result.x).toBeCloseTo(0.52, 10);
      expect(result.y).toBeCloseTo(0.54, 10);
    });
  });

  describe('custom offsetPx', () => {
    it('uses provided offsetPx instead of the default 20', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.5,
        parentSymbolY: 0.5,
        repairIndex: 1,
        canvasWidth: 1000,
        canvasHeight: 1000,
        offsetPx: 10,
      });
      // offsetNormX = 10 / 1000 = 0.01
      expect(result.x).toBeCloseTo(0.51, 10);
      expect(result.y).toBeCloseTo(0.51, 10);
    });
  });

  describe('parent position passthrough', () => {
    it('offset is relative to the parent symbol position, not the origin', () => {
      const result = computeRepairSymbolPosition({
        parentSymbolX: 0.1,
        parentSymbolY: 0.2,
        repairIndex: 1,
        canvasWidth: 1000,
        canvasHeight: 1000,
      });
      expect(result.x).toBeCloseTo(0.12, 10);
      expect(result.y).toBeCloseTo(0.22, 10);
    });
  });
});
