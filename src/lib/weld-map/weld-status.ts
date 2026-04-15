import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds'
import type { WeldStatusColorKey } from '@/lib/weld-map/constants'

/**
 * Narrow structural type — only the fields needed for status computation.
 * Decouples this helper from future changes to EnrichedFieldWeld.
 */
export type WeldStatusInput = Pick<EnrichedFieldWeld, 'status' | 'nde_required' | 'nde_result'>

/**
 * Compute the display color key for a field weld.
 * Order of precedence: rejected > accepted > pending_nde > active
 */
export function computeWeldStatus(weld: WeldStatusInput): WeldStatusColorKey {
  if (weld.status === 'rejected') return 'rejected'
  if (weld.status === 'accepted') return 'accepted'
  if (weld.nde_required && weld.nde_result == null) return 'pending_nde'
  return 'active'
}
