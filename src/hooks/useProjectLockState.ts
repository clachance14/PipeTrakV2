/**
 * useProjectLockState Hook (Feature 035 - Weld Map Hexagons)
 * Query hook for reading the weld numbering lock state of a project.
 */

import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export interface ProjectLockState {
  locked: boolean
  lockedAt: Date | null
  lockedBy: string | null
}

// Narrow interface matching the PostgREST response shape for this query
interface LockStateRow {
  weld_numbering_locked_at: string | null
  weld_numbering_locked_by: string | null
  locked_by_user: { full_name: string | null } | null
}

export function useProjectLockState(projectId: string | undefined) {
  return useQuery<ProjectLockState>({
    queryKey: ['project-lock-state', { projectId }],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('projects')
        .select(`
          weld_numbering_locked_at,
          weld_numbering_locked_by,
          locked_by_user:users!weld_numbering_locked_by(full_name)
        `)
        .eq('id', projectId!)
        .single()

      if (error) throw new Error(error.message)

      const row = data as unknown as LockStateRow
      const lockedAt = row.weld_numbering_locked_at
        ? new Date(row.weld_numbering_locked_at)
        : null

      return {
        locked: lockedAt !== null,
        lockedAt,
        lockedBy: row.locked_by_user?.full_name ?? null,
      }
    },
  })
}
