import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

export type Placement = Database['public']['Tables']['drawing_placements']['Row'];

interface Params {
  drawingId?: string;
  projectId?: string;
}

export function useDrawingPlacements({ drawingId, projectId }: Params) {
  return useQuery<Placement[], Error>({
    queryKey: ['drawing-placements', { drawingId, projectId }],
    enabled: Boolean(drawingId ?? projectId),
    queryFn: async () => {
      const column = drawingId ? 'drawing_id' : 'project_id';
      const value = (drawingId ?? projectId)!;
      const { data, error } = await supabase
        .from('drawing_placements')
        .select('*')
        .eq(column, value);
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}
