import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import type {
  MilestoneUpdatePayload,
  MilestoneUpdateResponse,
  ComponentRow,
} from '@/types/drawing-table.types'

/**
 * Custom hook to update a component milestone with optimistic UI
 *
 * Flow:
 * 1. onMutate: Cancel queries, snapshot state, optimistically update cache
 * 2. mutationFn: Call Supabase RPC update_component_milestone
 * 3. onSuccess: Invalidate related queries (['components'], ['drawing-progress'], ['drawings-with-progress'])
 * 4. onError: Rollback cache to snapshot, show error toast
 *
 * @returns UseMutationResult for milestone updates
 */
export function useUpdateMilestone() {
  const queryClient = useQueryClient()

  return useMutation<
    MilestoneUpdateResponse,
    Error,
    MilestoneUpdatePayload,
    { previous: Array<[QueryKey, ComponentRow[] | undefined]> }
  >({
    mutationFn: async (payload: MilestoneUpdatePayload) => {
      // Convert boolean to numeric (100 or 0) for discrete milestones
      // Partial milestones already send numeric values (0-100)
      // All milestones use 0-100 scale for consistency
      let numericValue: number;

      if (typeof payload.value === 'boolean') {
        numericValue = payload.value ? 100 : 0;
      } else if (typeof payload.value === 'string') {
        // Handle string values (shouldn't happen, but be defensive)
        if (payload.value === 'true') numericValue = 100;
        else if (payload.value === 'false') numericValue = 0;
        else numericValue = parseFloat(payload.value) || 0;
      } else {
        numericValue = Number(payload.value);
      }

      // Ensure we have a valid number
      if (isNaN(numericValue)) {
        throw new Error(`Invalid milestone value: ${payload.value}`);
      }

      // Build RPC parameters
      const rpcParams: {
        p_component_id: string
        p_milestone_name: string
        p_new_value: number
        p_user_id: string
        p_metadata?: {
          rollback_reason?: string
          rollback_reason_label?: string
          rollback_details?: string
        }
      } = {
        p_component_id: payload.component_id,
        p_milestone_name: payload.milestone_name,
        p_new_value: numericValue,
        p_user_id: payload.user_id,
      }

      // Add rollback reason to metadata if provided
      if (payload.rollbackReason) {
        rpcParams.p_metadata = {
          rollback_reason: payload.rollbackReason.reason,
          rollback_reason_label: payload.rollbackReason.reasonLabel,
        }
        // Only include details if provided
        if (payload.rollbackReason.details) {
          rpcParams.p_metadata.rollback_details = payload.rollbackReason.details
        }
      }

      const { data, error } = await supabase.rpc('update_component_milestone', rpcParams)

      if (error) throw error

      return data as unknown as MilestoneUpdateResponse
    },

    onMutate: async (payload) => {
      // Cancel any outgoing refetches to avoid overwriting optimistic update
      await queryClient.cancelQueries({ queryKey: ['components'] })

      // Snapshot every components query for rollback — the optimistic update
      // below touches all of them, so the error path must restore all of them
      const previous = queryClient.getQueriesData<ComponentRow[]>({
        queryKey: ['components'],
      })

      // Optimistically update cache
      // Note: We can't easily determine the drawing_id from payload alone,
      // so we update all component queries
      // Convert boolean to numeric for consistency with database (0-100 scale)
      const optimisticValue = typeof payload.value === 'boolean'
        ? (payload.value ? 100 : 0)
        : payload.value

      queryClient.setQueriesData<ComponentRow[]>(
        { queryKey: ['components'] },
        (old) => {
          if (!old || !Array.isArray(old)) return old

          return old.map((component) =>
            component.id === payload.component_id
              ? {
                  ...component,
                  current_milestones: {
                    ...component.current_milestones,
                    [payload.milestone_name]: optimisticValue,
                  },
                  // TODO: Recalculate percent_complete client-side for instant feedback
                }
              : component
          )
        }
      )

      return { previous }
    },

    onError: (error, _payload, context) => {
      // Rollback optimistic update on error
      for (const [queryKey, data] of context?.previous ?? []) {
        queryClient.setQueryData(queryKey, data)
      }

      // Show error toast
      toast.error('Failed to update milestone. Please try again.')

      console.error('Milestone update error:', error)
    },

    onSuccess: (data, payload) => {
      // Update component cache with server response (has updated percent_complete)
      queryClient.setQueriesData<ComponentRow[]>(
        { queryKey: ['components'] },
        (old) => {
          if (!old || !Array.isArray(old)) return old

          return old.map((component) =>
            component.id === payload.component_id
              ? {
                  ...component,
                  percent_complete: data.new_percent_complete,
                  current_milestones: {
                    ...component.current_milestones,
                    [payload.milestone_name]: typeof payload.value === 'boolean'
                      ? (payload.value ? 100 : 0)
                      : payload.value,
                  },
                  last_updated_at: new Date().toISOString(),
                  last_updated_by: payload.user_id,
                }
              : component
          )
        }
      )

      // Invalidate drawing-level queries to update progress aggregates
      // Note: Don't invalidate ['components'] since we already updated it above via setQueriesData
      // Invalidating would trigger a refetch/resort which causes visual flickering
      queryClient.invalidateQueries({ queryKey: ['drawing-progress'] })
      queryClient.invalidateQueries({ queryKey: ['drawings-with-progress'] })
      queryClient.invalidateQueries({ queryKey: ['package-readiness'] })
      // Invalidate field weld queries for Weld Log page
      queryClient.invalidateQueries({ queryKey: ['field-weld'] })
      queryClient.invalidateQueries({ queryKey: ['field-welds'] })
    },
  })
}
