export const HEX_SIZE = { default: 56, min: 28, max: 120 } as const;

// Status-driven colors (reverses TakeOffTrak spec's user pref).
// hex = SVG stroke; rgb = pdf-lib rgb() (values in [0,1]).
export const STATUS_COLORS = {
  active:       { hex: '#2563EB', rgb: { r: 0.145, g: 0.388, b: 0.922 } }, // blue
  accepted:     { hex: '#16A34A', rgb: { r: 0.086, g: 0.639, b: 0.290 } }, // green
  rejected:     { hex: '#DC2626', rgb: { r: 0.863, g: 0.149, b: 0.149 } }, // red
  pending_nde:  { hex: '#D97706', rgb: { r: 0.851, g: 0.467, b: 0.024 } }, // amber
  retired:      { hex: '#9CA3AF', rgb: { r: 0.612, g: 0.639, b: 0.686 } }, // grey
} as const;

export type WeldStatusColorKey = keyof typeof STATUS_COLORS;

// SVG viewBox for hexagon is 56×56. Only hexagon-pointy supported in v1.
export const SHAPE_SVG_POINTS = {
  'hexagon-pointy': '28,2 52,16 52,42 28,56 4,42 4,16',
} as const;

// PDF-side hex construction for pointy hexagons: 6 vertices around center,
// rotated -90° so the point is up. Used by pdf-lib export.
export const HEX_PDF_ANGLE_OFFSET = -Math.PI / 2;

// On screen hex is 56 px at baseline; in PDF use radius = round((size / 56) * 27).
export const PDF_HEX_RADIUS = (hexSize: number): number =>
  Math.round((hexSize / 56) * 27);

// Repair hexagon offset (pixels at 1.0 zoom) from its parent's symbol position.
export const REPAIR_OFFSET_PX = 20;
