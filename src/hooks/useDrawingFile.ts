/**
 * useDrawingFile Hook
 * Gets a signed URL for a drawing PDF from Supabase Storage
 */

import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

interface DrawingFileResult {
  signedUrl: string;
}

/**
 * Shared query options so prefetchers (e.g. DrawingViewerPage prev/next hover)
 * stay in sync with the hook's cache key and fetcher.
 */
export function drawingFileQueryOptions(filePath: string | null) {
  return {
    queryKey: ['drawing-file', filePath] as const,
    queryFn: async (): Promise<DrawingFileResult> => {
      if (!filePath) {
        throw new Error('No file path provided');
      }

      const { data, error } = await supabase.storage
        .from('drawing-pdfs')
        .createSignedUrl(filePath, 3600); // 1 hour expiry

      if (error) {
        throw new Error(`Failed to get signed URL: ${error.message}`);
      }

      if (!data?.signedUrl) {
        throw new Error('No signed URL returned');
      }

      return { signedUrl: data.signedUrl };
    },
    staleTime: 30 * 60 * 1000, // 30 minutes (URL valid for 60)
  };
}

export function useDrawingFile(filePath: string | null) {
  return useQuery({
    ...drawingFileQueryOptions(filePath),
    enabled: !!filePath,
  });
}
