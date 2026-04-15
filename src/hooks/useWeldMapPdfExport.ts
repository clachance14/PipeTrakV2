import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { exportWeldMapPdf, type WeldMapDrawingInput } from '@/lib/weld-map/pdf-export';

export interface UseWeldMapPdfExportResult {
  exportPdf: (drawings: WeldMapDrawingInput[], filename: string) => Promise<void>;
  isExporting: boolean;
}

/**
 * Encapsulates the browser-download orchestration for the Weld Map PDF export.
 * Keeps DOM/Blob/URL code out of page components.
 */
export function useWeldMapPdfExport(): UseWeldMapPdfExportResult {
  const [isExporting, setIsExporting] = useState(false);

  const exportPdf = useCallback(async (drawings: WeldMapDrawingInput[], filename: string) => {
    if (drawings.length === 0) {
      toast.error('No drawings to export');
      return;
    }

    setIsExporting(true);
    try {
      const bytes = await exportWeldMapPdf({ drawings });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${drawings.length} drawing${drawings.length === 1 ? '' : 's'}`);
    } catch (err) {
      toast.error('Export failed', {
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsExporting(false);
    }
  }, []);

  return { exportPdf, isExporting };
}
