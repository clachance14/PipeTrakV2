#!/usr/bin/env tsx
/**
 * Generates committed PDF fixtures for weld-map tests.
 * Re-run only if test expectations change.
 * Usage: npx tsx scripts/generate-weld-map-fixtures.ts
 */

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../tests/fixtures/weld-map');

async function createBlankIso(label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  // Fix timestamps for deterministic output
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  // ISO A-size ~ ANSI B (11×17) at 72 dpi = 792 × 1224 points. Pick a representative landscape size.
  const page = doc.addPage([1224, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // Faint border and label for debugging (so visual diffs can identify which fixture is which)
  page.drawRectangle({
    x: 20, y: 20, width: 1184, height: 752,
    borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 1,
  });
  page.drawText(`Blank ISO ${label}`, {
    x: 40, y: 740, size: 14, font, color: rgb(0.6, 0.6, 0.6),
  });
  return doc.save({ useObjectStreams: false });
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  for (const label of ['A', 'B']) {
    const bytes = await createBlankIso(label);
    const out = resolve(OUT_DIR, `blank-iso-${label}.pdf`);
    await writeFile(out, bytes);
    console.log(`Wrote ${out} (${bytes.byteLength} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
