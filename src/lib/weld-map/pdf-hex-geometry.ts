import { HEX_PDF_ANGLE_OFFSET } from './constants';

export interface ComputeHexVerticesParams {
  cx: number;
  cy: number;
  radius: number;
}

/**
 * Compute the 6 vertices of a pointy-top hexagon centered at (cx, cy).
 *
 * Sign note: HEX_PDF_ANGLE_OFFSET is -π/2 (designed for screen/SVG y-down space).
 * PDF uses y-up coordinates, so we negate the offset here (−(−π/2) = +π/2).
 * This puts vertex 0 at (cx, cy + radius) — directly above center — matching
 * the PDF y-up convention and the pointy-top orientation.
 */
export function computeHexVertices(
  params: ComputeHexVerticesParams,
): Array<[number, number]> {
  const { cx, cy, radius } = params;
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    // Negate HEX_PDF_ANGLE_OFFSET to convert from screen y-down to PDF y-up.
    const a = (Math.PI / 3) * i - HEX_PDF_ANGLE_OFFSET;
    verts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  return verts;
}
