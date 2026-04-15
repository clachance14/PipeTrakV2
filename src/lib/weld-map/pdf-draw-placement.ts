import { PDFPage, PDFFont, rgb } from 'pdf-lib';
import { STATUS_COLORS, PDF_HEX_RADIUS, type WeldStatusColorKey } from './constants';
import { computeHexVertices } from './pdf-hex-geometry';

export interface DrawPlacementParams {
  page: PDFPage;
  font: PDFFont;
  placement: {
    position_x: number; // normalized 0-1, screen y-down
    position_y: number;
    symbol_x: number;
    symbol_y: number;
  };
  weldNumber: string; // e.g. "W-042" or "W-042.1" for repair
  welderStencil: string; // e.g. "L-17" or "" if unassigned
  status: WeldStatusColorKey;
  hexSize: number; // screen px; converted to PDF radius via PDF_HEX_RADIUS
}

/** Strips the "W-" (or any alpha prefix) and leading zeros from the head.
 *  "W-042" → "42", "W-042.1" → "42.1" */
export function displayNumber(weldNumber: string): string {
  const stripped = weldNumber.replace(/^[A-Za-z]+-?/, '');
  const [head, tail] = stripped.split('.');
  const parsed = parseInt(head ?? '0', 10);
  const headClean = isNaN(parsed) ? '0' : String(parsed);
  return tail !== undefined ? `${headClean}.${tail}` : headClean;
}

export function drawPlacementOnPage(params: DrawPlacementParams): void {
  const { page, font, placement, weldNumber, welderStencil, status, hexSize } = params;
  const { width, height } = page.getSize();
  const c = STATUS_COLORS[status].rgb;
  const color = rgb(c.r, c.g, c.b);
  const hexRadius = PDF_HEX_RADIUS(hexSize);

  // Screen y-down → PDF y-up: flip normalized y before multiplying
  const weldX = placement.position_x * width;
  const weldY = (1 - placement.position_y) * height;
  const symX = placement.symbol_x * width;
  const symY = (1 - placement.symbol_y) * height;

  // 1. Leader line
  page.drawLine({ start: { x: weldX, y: weldY }, end: { x: symX, y: symY }, color, thickness: 2 });

  // 2. Weld dot
  page.drawCircle({ x: weldX, y: weldY, size: 3, color });

  // 3. White background behind hex (occlude original drawing)
  page.drawCircle({ x: symX, y: symY, size: hexRadius * 0.85, color: rgb(1, 1, 1) });

  // 4. Hexagon — 6 line segments
  const verts = computeHexVertices({ cx: symX, cy: symY, radius: hexRadius });
  for (let i = 0; i < 6; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % 6]!;
    page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, color, thickness: 2 });
  }

  // 5. Horizontal center line (width = 2 × apothem = radius × cos(30°) × 2)
  const halfW = hexRadius * Math.cos(Math.PI / 6);
  page.drawLine({
    start: { x: symX - halfW, y: symY },
    end: { x: symX + halfW, y: symY },
    color,
    thickness: 2,
  });

  // 6. Weld number — top half (above center line, PDF y-up → +)
  const numText = displayNumber(weldNumber);
  const numSize = Math.round((hexRadius / 27) * 11);
  const numWidth = font.widthOfTextAtSize(numText, numSize);
  page.drawText(numText, {
    x: symX - numWidth / 2,
    y: symY + hexRadius * 0.25,
    size: numSize,
    font,
    color,
  });

  // 7. Welder stencil — bottom half (only if present)
  if (welderStencil) {
    const stSize = Math.round((hexRadius / 27) * 9);
    const stWidth = font.widthOfTextAtSize(welderStencil, stSize);
    page.drawText(welderStencil, {
      x: symX - stWidth / 2,
      y: symY - hexRadius * 0.25 - stSize * 0.7,
      size: stSize,
      font,
      color,
    });
  }
}
