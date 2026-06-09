import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

export type Placement = Database['public']['Tables']['drawing_placements']['Row'];

interface Params {
  drawingId?: string;
  projectId?: string;
}

/**
 * Shared query options so prefetchers (e.g. DrawingViewerPage prev/next hover)
 * stay in sync with the hook's cache key and fetcher.
 */
export function drawingPlacementsQueryOptions({ drawingId, projectId }: Params) {
  return {
    queryKey: ['drawing-placements', { drawingId, projectId }] as const,
    queryFn: async (): Promise<Placement[]> => {
      const column = drawingId ? 'drawing_id' : 'project_id';
      const value = (drawingId ?? projectId)!;
      const { data, error } = await supabase
        .from('drawing_placements')
        .select('*')
        .eq(column, value);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  };
}

export function useDrawingPlacements(params: Params) {
  return useQuery<Placement[], Error>({
    ...drawingPlacementsQueryOptions(params),
    enabled: Boolean(params.drawingId ?? params.projectId),
  });
}
