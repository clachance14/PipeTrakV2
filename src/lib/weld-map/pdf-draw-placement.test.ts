import { describe, it, expect, vi } from 'vitest';
import { PDFDocument, PDFPage, PDFFont, StandardFonts } from 'pdf-lib';
import { drawPlacementOnPage, displayNumber } from './pdf-draw-placement';

describe('displayNumber', () => {
  it('strips W- prefix and leading zeros', () => {
    expect(displayNumber('W-042')).toBe('42');
  });
  it('preserves repair suffix', () => {
    expect(displayNumber('W-042.1')).toBe('42.1');
  });
  it('handles no prefix', () => {
    expect(displayNumber('123')).toBe('123');
  });
  it('handles compound alpha prefix', () => {
    expect(displayNumber('FW-007')).toBe('7');
  });
  it('handles missing head gracefully', () => {
    expect(displayNumber('')).toBe('0');
  });
});

describe('drawPlacementOnPage', () => {
  it('draws without throwing for a minimal placement', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    expect(() =>
      drawPlacementOnPage({
        page,
        font,
        placement: { position_x: 0.5, position_y: 0.5, symbol_x: 0.6, symbol_y: 0.4 },
        weldNumber: 'W-042',
        welderStencil: 'L-17',
        status: 'active',
        hexSize: 56,
      }),
    ).not.toThrow();
  });

  it('produces a valid PDF byte stream (round-trip)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    drawPlacementOnPage({
      page,
      font,
      placement: { position_x: 0.5, position_y: 0.5, symbol_x: 0.6, symbol_y: 0.4 },
      weldNumber: 'W-001',
      welderStencil: '',
      status: 'accepted',
      hexSize: 56,
    });
    const bytes = await doc.save();
    expect(bytes.byteLength).toBeGreaterThan(100);
    const reloaded = await PDFDocument.load(bytes);
    expect(reloaded.getPageCount()).toBe(1);
  });

  it('handles empty welderStencil (skips stencil text)', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    expect(() =>
      drawPlacementOnPage({
        page,
        font,
        placement: { position_x: 0.1, position_y: 0.1, symbol_x: 0.1, symbol_y: 0.1 },
        weldNumber: 'W-042',
        welderStencil: '',
        status: 'pending_nde',
        hexSize: 56,
      }),
    ).not.toThrow();
  });

  it('supports all 5 status colors', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const statuses: Array<'active' | 'accepted' | 'rejected' | 'pending_nde' | 'retired'> = [
      'active',
      'accepted',
      'rejected',
      'pending_nde',
      'retired',
    ];
    for (const status of statuses) {
      expect(() =>
        drawPlacementOnPage({
          page,
          font,
          placement: { position_x: 0.5, position_y: 0.5, symbol_x: 0.5, symbol_y: 0.5 },
          weldNumber: 'W-001',
          welderStencil: '',
          status,
          hexSize: 56,
        }),
      ).not.toThrow();
    }
  });

  it('flips PDF Y correctly: position_y=0 maps to PDF height', () => {
    const mockPage = {
      getSize: () => ({ width: 600, height: 800 }),
      drawLine: vi.fn(),
      drawCircle: vi.fn(),
      drawText: vi.fn(),
    } as unknown as PDFPage;
    const mockFont = { widthOfTextAtSize: () => 10 } as unknown as PDFFont;
    drawPlacementOnPage({
      page: mockPage,
      font: mockFont,
      placement: { position_x: 0.5, position_y: 0, symbol_x: 0.5, symbol_y: 0 },
      weldNumber: 'W-1',
      welderStencil: '',
      status: 'active',
      hexSize: 56,
    });
    // Weld dot should be drawn at y=800 (top of PDF)
    const circleCalls = (mockPage.drawCircle as ReturnType<typeof vi.fn>).mock.calls;
    const weldDotCall = circleCalls.find((c) => c[0].size === 3);
    expect(weldDotCall[0].y).toBe(800);
  });

  it('flips PDF Y correctly: position_y=1 maps to y=0', () => {
    const mockPage = {
      getSize: () => ({ width: 600, height: 800 }),
      drawLine: vi.fn(),
      drawCircle: vi.fn(),
      drawText: vi.fn(),
    } as unknown as PDFPage;
    const mockFont = { widthOfTextAtSize: () => 10 } as unknown as PDFFont;
    drawPlacementOnPage({
      page: mockPage,
      font: mockFont,
      placement: { position_x: 0.5, position_y: 1, symbol_x: 0.5, symbol_y: 1 },
      weldNumber: 'W-1',
      welderStencil: '',
      status: 'active',
      hexSize: 56,
    });
    const circleCalls = (mockPage.drawCircle as ReturnType<typeof vi.fn>).mock.calls;
    const weldDotCall = circleCalls.find((c) => c[0].size === 3);
    expect(weldDotCall[0].y).toBe(0);
  });
});
