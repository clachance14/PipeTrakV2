/**
 * Hook: useCreateFieldWeldWithPlacement
 *
 * Feature: 035-weld-map
 * Date: 2026-04-15
 *
 * TanStack Query mutation hook for atomically creating a field weld component
 * and its canvas placement via the create_field_weld_with_placement RPC.
 *
 * No optimistic update — server-generated IDs (component, field_weld, placement)
 * are not known until the RPC returns. On success, invalidates the affected
 * query caches so fresh rows appear within ~100ms.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

export interface CreateFieldWeldArgs {
  projectId: string
  drawingId: string
  weldNumber: string
  weldType: string
  weldSize: string
  spec: string | null
  schedule: string | null
  baseMetal: string | null
  positionX: number
  positionY: number
  symbolX: number
  symbolY: number
}

export interface CreateFieldWeldResponse {
  component: { id: string; [key: string]: unknown }
  field_weld: { id: string; [key: string]: unknown }
  placement: { id: string; [key: string]: unknown }
}

export function useCreateFieldWeldWithPlacement() {
  const queryClient = useQueryClient()

  return useMutation<CreateFieldWeldResponse, Error, CreateFieldWeldArgs>({
    mutationFn: async (args) => {
      const { data, error } = await supabase.rpc('create_field_weld_with_placement', {
        p_project_id: args.projectId,
        p_drawing_id: args.drawingId,
        p_weld_number: args.weldNumber,
        p_weld_type: args.weldType,
        p_weld_size: args.weldSize,
        p_spec: args.spec as string,
        p_schedule: args.schedule as string,
        p_base_metal: args.baseMetal as string,
        p_position_x: args.positionX,
        p_position_y: args.positionY,
        p_symbol_x: args.symbolX,
        p_symbol_y: args.symbolY,
      })

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        throw new Error('No data returned from create_field_weld_with_placement')
      }

      return data as unknown as CreateFieldWeldResponse
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drawing-placements'] })
      queryClient.invalidateQueries({ queryKey: ['field-welds'] })
      queryClient.invalidateQueries({ queryKey: ['components'] })
    },
    onError: (error) => {
      toast.error('Failed to place weld', { description: error.message })
    },
  })
}
