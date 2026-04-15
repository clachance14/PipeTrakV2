/**
 * Hook: useRecomputeWeldSequences
 *
 * Feature: 035-weld-map
 * Date: 2026-04-15
 *
 * TanStack Query mutation hook for renumbering field weld sequences
 * via the recompute_weld_sequences RPC.
 *
 * Only owner/admin/project_manager roles may call this RPC.
 * Returns the number of welds that were renumbered (updated_count).
 * On success, invalidates field-welds and components query caches
 * so updated weld numbers appear immediately.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

export interface RecomputeArgs {
  projectId: string
}

export interface RecomputeResponse {
  updated_count: number
}

export function useRecomputeWeldSequences() {
  const queryClient = useQueryClient()

  return useMutation<RecomputeResponse, Error, RecomputeArgs>({
    mutationFn: async ({ projectId }) => {
      const { data, error } = await supabase.rpc('recompute_weld_sequences', {
        p_project_id: projectId,
      })

      if (error) {
        throw new Error(error.message)
      }

      if (!data) {
        throw new Error('No data returned from recompute_weld_sequences')
      }

      return data as unknown as RecomputeResponse
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['field-welds'] })
      queryClient.invalidateQueries({ queryKey: ['components'] })
      toast.success(`Renumbered ${data.updated_count} welds`)
    },
    onError: (error) => {
      toast.error('Could not renumber welds', { description: error.message })
    },
  })
}
