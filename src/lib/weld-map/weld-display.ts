/**
 * weld-display.ts
 * Shared weld presentation/identity helpers used by both the SVG overlay
 * (WeldPlacementLayer/WeldHexagon) and the PDF renderer (pdf-draw-placement).
 * Kept free of pdf-lib imports so the SVG path doesn't pull the PDF bundle.
 */

/** Strips the "W-" (or any alpha prefix) and leading zeros from the head.
 *  "W-042" → "42", "W-042.1" → "42.1", "123" → "123". */
export function displayNumber(weldNumber: string): string {
  const stripped = weldNumber.replace(/^[A-Za-z]+-?/, '');
  const [head, tail] = stripped.split('.');
  const parsed = parseInt(head ?? '0', 10);
  const headClean = isNaN(parsed) ? '0' : String(parsed);
  return tail !== undefined ? `${headClean}.${tail}` : headClean;
}

/** Reads weld_number out of a component's identity_key jsonb. Returns '' when
 *  the component or key is missing. */
export function getWeldNumber(
  component: { identity_key?: unknown } | null | undefined,
): string {
  const key = component?.identity_key as { weld_number?: string } | null | undefined;
  return typeof key?.weld_number === 'string' ? key.weld_number : '';
}
