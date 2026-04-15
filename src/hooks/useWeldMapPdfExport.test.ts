import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { toast } from 'sonner';
import { useWeldMapPdfExport } from './useWeldMapPdfExport';
import type { WeldMapDrawingInput } from '@/lib/weld-map/pdf-export';

// Mock the pdf-export orchestrator
vi.mock('@/lib/weld-map/pdf-export', () => ({
  exportWeldMapPdf: vi.fn(),
}));

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { exportWeldMapPdf } from '@/lib/weld-map/pdf-export';

const mockExportWeldMapPdf = vi.mocked(exportWeldMapPdf);

// Mock browser download APIs
const mockObjectUrl = 'blob:http://localhost/mock-url';
let mockAnchorClick: ReturnType<typeof vi.fn>;
let createdAnchors: HTMLAnchorElement[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  createdAnchors = [];

  // Mock URL.createObjectURL and revokeObjectURL
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn().mockReturnValue(mockObjectUrl),
    revokeObjectURL: vi.fn(),
  });

  // Mock document.createElement to capture anchor creation
  mockAnchorClick = vi.fn();
  const originalCreateElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag === 'a') {
      const anchor = originalCreateElement('a') as HTMLAnchorElement;
      anchor.click = mockAnchorClick;
      createdAnchors.push(anchor);
      return anchor;
    }
    return originalCreateElement(tag);
  });

  // Default: exportWeldMapPdf returns some bytes
  mockExportWeldMapPdf.mockResolvedValue(new Uint8Array([1, 2, 3]));
});

const sampleDrawings: WeldMapDrawingInput[] = [
  {
    sourcePdfUrl: 'https://storage.example.com/drawing-1.pdf',
    label: 'DWG-001',
    placements: [],
  },
];

describe('useWeldMapPdfExport', () => {
  describe('success path', () => {
    it('calls exportWeldMapPdf with the provided drawings', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test-export.pdf');
      });

      expect(mockExportWeldMapPdf).toHaveBeenCalledWith({ drawings: sampleDrawings });
    });

    it('creates a Blob and triggers an anchor download', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'my-file.pdf');
      });

      expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
      expect(mockAnchorClick).toHaveBeenCalled();

      // Verify the anchor had the correct filename
      const anchor = createdAnchors[0]!;
      expect(anchor.download).toBe('my-file.pdf');
      expect(anchor.href).toBe(mockObjectUrl);
    });

    it('revokes the object URL after download', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(URL.revokeObjectURL).toHaveBeenCalledWith(mockObjectUrl);
    });

    it('shows success toast with drawing count', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('1 drawing'));
    });

    it('shows plural "drawings" when multiple drawings exported', async () => {
      const multiDrawings: WeldMapDrawingInput[] = [
        { sourcePdfUrl: 'https://a.pdf', label: 'A', placements: [] },
        { sourcePdfUrl: 'https://b.pdf', label: 'B', placements: [] },
      ];
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(multiDrawings, 'test.pdf');
      });

      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('2 drawings'));
    });
  });

  describe('empty drawings array', () => {
    it('shows toast.error and does not call exportWeldMapPdf', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf([], 'test.pdf');
      });

      expect(toast.error).toHaveBeenCalledWith('No drawings to export');
      expect(mockExportWeldMapPdf).not.toHaveBeenCalled();
    });
  });

  describe('error from orchestrator', () => {
    it('shows toast.error with the error message', async () => {
      mockExportWeldMapPdf.mockRejectedValueOnce(new Error('network failure'));
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(toast.error).toHaveBeenCalledWith('Export failed', {
        description: 'network failure',
      });
    });

    it('handles non-Error throws', async () => {
      mockExportWeldMapPdf.mockRejectedValueOnce('something went wrong');
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(toast.error).toHaveBeenCalledWith('Export failed', {
        description: 'something went wrong',
      });
    });
  });

  describe('isExporting state', () => {
    it('starts as false', () => {
      const { result } = renderHook(() => useWeldMapPdfExport());
      expect(result.current.isExporting).toBe(false);
    });

    it('is false after a successful export', async () => {
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(result.current.isExporting).toBe(false);
    });

    it('is false after a failed export', async () => {
      mockExportWeldMapPdf.mockRejectedValueOnce(new Error('oops'));
      const { result } = renderHook(() => useWeldMapPdfExport());

      await act(async () => {
        await result.current.exportPdf(sampleDrawings, 'test.pdf');
      });

      expect(result.current.isExporting).toBe(false);
    });
  });
});
