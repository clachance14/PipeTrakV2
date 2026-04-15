import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { exportWeldMapPdf } from './pdf-export';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(__dirname, '../../../tests/fixtures/weld-map');

async function loadFixture(name: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(resolve(FIXTURES, name)));
}

function mockFetch(map: Record<string, Uint8Array>): typeof fetch {
  return (async (url: RequestInfo | URL) => {
    const key = String(url);
    const bytes = map[key];
    if (!bytes) return new Response('not found', { status: 404 });
    return new Response(bytes, { status: 200 });
  }) as typeof fetch;
}

describe('exportWeldMapPdf', () => {
  it('produces a valid PDF with one page per input drawing', async () => {
    const a = await loadFixture('blank-iso-A.pdf');
    const b = await loadFixture('blank-iso-B.pdf');

    const out = await exportWeldMapPdf({
      drawings: [
        {
          sourcePdfUrl: 'http://fake/a.pdf',
          label: 'DWG-A',
          placements: [
            {
              position_x: 0.5,
              position_y: 0.5,
              symbol_x: 0.6,
              symbol_y: 0.4,
              weldNumber: 'W-001',
              welderStencil: 'L-17',
              status: 'active',
            },
            {
              position_x: 0.3,
              position_y: 0.7,
              symbol_x: 0.3,
              symbol_y: 0.7,
              weldNumber: 'W-002',
              welderStencil: '',
              status: 'pending_nde',
            },
          ],
        },
        {
          sourcePdfUrl: 'http://fake/b.pdf',
          label: 'DWG-B',
          placements: [
            {
              position_x: 0.2,
              position_y: 0.2,
              symbol_x: 0.2,
              symbol_y: 0.2,
              weldNumber: 'W-003',
              welderStencil: 'G-02',
              status: 'accepted',
            },
          ],
        },
      ],
      fetchImpl: mockFetch({ 'http://fake/a.pdf': a, 'http://fake/b.pdf': b }),
    });

    expect(out.byteLength).toBeGreaterThan(500);
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(2);
  });

  it('throws when a fetch returns non-OK', async () => {
    await expect(
      exportWeldMapPdf({
        drawings: [
          { sourcePdfUrl: 'http://fake/missing.pdf', label: 'DWG-X', placements: [] },
        ],
        fetchImpl: mockFetch({}),
      }),
    ).rejects.toThrow(/DWG-X/);
  });

  it('throws on empty drawings array', async () => {
    await expect(
      exportWeldMapPdf({ drawings: [], fetchImpl: mockFetch({}) }),
    ).rejects.toThrow(/no drawings/i);
  });

  it('copies only the first page of multi-page source PDFs', async () => {
    const multi = await PDFDocument.create();
    multi.addPage([100, 100]);
    multi.addPage([100, 100]);
    multi.addPage([100, 100]);
    const bytes = await multi.save();

    const out = await exportWeldMapPdf({
      drawings: [
        { sourcePdfUrl: 'http://fake/multi.pdf', label: 'DWG-M', placements: [] },
      ],
      fetchImpl: mockFetch({ 'http://fake/multi.pdf': bytes }),
    });
    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(1); // only first page copied
  });

  it('a drawing with zero placements still produces a page', async () => {
    const a = await loadFixture('blank-iso-A.pdf');

    const out = await exportWeldMapPdf({
      drawings: [
        {
          sourcePdfUrl: 'http://fake/a.pdf',
          label: 'DWG-A',
          placements: [],
        },
      ],
      fetchImpl: mockFetch({ 'http://fake/a.pdf': a }),
    });

    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(1);
  });

  it('uses default hexSize when not provided', async () => {
    const a = await loadFixture('blank-iso-A.pdf');

    // Should not throw — hexSize defaults to HEX_SIZE.default
    const out = await exportWeldMapPdf({
      drawings: [
        {
          sourcePdfUrl: 'http://fake/a.pdf',
          label: 'DWG-A',
          placements: [
            {
              position_x: 0.5,
              position_y: 0.5,
              symbol_x: 0.5,
              symbol_y: 0.5,
              weldNumber: 'W-001',
              welderStencil: 'X-01',
              status: 'rejected',
            },
          ],
        },
      ],
      fetchImpl: mockFetch({ 'http://fake/a.pdf': a }),
    });

    const reloaded = await PDFDocument.load(out);
    expect(reloaded.getPageCount()).toBe(1);
  });
});
