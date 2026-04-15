/**
 * Hook: useUpdatePlacementPosition
 *
 * Feature: 035-weld-map
 * Date: 2026-04-15
 *
 * TanStack Query mutation hook for repositioning a drawing placement symbol
 * via the update_placement_position RPC.
 *
 * Only updates symbol_x / symbol_y (the hexagon anchor).
 * The weld dot (position_x / position_y) is NOT changed.
 * On success, invalidates the drawing-placements cache so the layer re-renders.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface UpdatePlacementPositionArgs {
  placementId: string
  symbolX: number
  symbolY: number
}

export interface UpdatePlacementPositionResponse {
  id: string
  symbol_x: number
  symbol_y: number
  [key: string]: unknown
}

export function useUpdatePlacementPosition() {
  const queryClient = useQueryClient()

  return useMutation<UpdatePlacementPositionResponse, Error, UpdatePlacementPositionArgs>({
    mutationFn: async (args) => {
      const { data, error } = await supabase.rpc('update_placement_position', {
        p_placement_id: args.placementId,
        p_symbol_x: args.symbolX,
        p_symbol_y: args.symbolY,
      })

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        throw new Error('No data returned from update_placement_position')
      }

      return data as unknown as UpdatePlacementPositionResponse
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drawing-placements'] })
    },
  })
}
