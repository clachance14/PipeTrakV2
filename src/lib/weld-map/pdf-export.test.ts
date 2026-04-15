import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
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

/**
 * Extracts the raw text from a pdf-lib–generated PDF by inflating each
 * FlateDecode content stream and returning the concatenated PDF operators.
 * pdf-lib hex-encodes characters (e.g. "42" → "<3432>"), so the caller
 * should search for the hex-encoded form via `pdfTextHex`.
 */
function extractPdfStreams(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const streamMarker = Buffer.from('stream\n');
  const endstreamMarker = Buffer.from('\nendstream');
  const parts: string[] = [];
  let offset = 0;
  while (offset < buf.length) {
    const markerPos = buf.indexOf(streamMarker, offset);
    if (markerPos === -1) break;
    const dataStart = markerPos + streamMarker.length;
    const dataEnd = buf.indexOf(endstreamMarker, dataStart);
    if (dataEnd === -1) break;
    const streamData = buf.slice(dataStart, dataEnd);
    try {
      parts.push(inflateSync(streamData).toString('latin1'));
    } catch {
      parts.push(streamData.toString('latin1'));
    }
    offset = dataEnd + endstreamMarker.length;
  }
  return parts.join('\n');
}

/** Returns the PDF hex-string representation of a text string (e.g. "42" → "3432"). */
function pdfTextHex(text: string): string {
  return Array.from(text)
    .map(c => c.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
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

  it('throws with drawing label when fetch throws a network error', async () => {
    const throwingFetch: typeof fetch = () =>
      Promise.reject(new TypeError('Failed to fetch'));

    await expect(
      exportWeldMapPdf({
        drawings: [
          { sourcePdfUrl: 'http://fake/a.pdf', label: 'DWG-NET', placements: [] },
        ],
        fetchImpl: throwingFetch,
      }),
    ).rejects.toThrow(/DWG-NET/);
  });

  it('output PDF contains weld number text for each placement', async () => {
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
              weldNumber: 'W-042',
              welderStencil: 'G-02',
              status: 'accepted',
            },
          ],
        },
      ],
      fetchImpl: mockFetch({ 'http://fake/a.pdf': a, 'http://fake/b.pdf': b }),
    });

    // pdf-lib encodes text as hex in content streams (e.g. "42" → "<3432>").
    // displayNumber('W-001') → '1' (hex: 31), displayNumber('W-042') → '42' (hex: 3432).
    const streams = extractPdfStreams(out);
    expect(streams).toContain(`<${pdfTextHex('1')}>`);  // from W-001
    expect(streams).toContain(`<${pdfTextHex('42')}>`); // from W-042
  });
});
