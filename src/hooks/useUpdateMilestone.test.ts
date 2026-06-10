/**
 * Test Suite: useUpdateMilestone Hook
 *
 * Regression tests for the optimistic update/rollback cycle.
 *
 * Bug (2026-06-10 mobile audit): onMutate snapshotted the query key
 * ['components', { drawing_id: payload.component_id }] — a component id
 * stuffed into drawing_id — so the snapshot was always undefined and the
 * onError rollback never executed. On network failure the milestone stayed
 * visually "saved" (fail-loudly violation).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { useUpdateMilestone } from './useUpdateMilestone'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import type { ComponentRow } from '@/types/drawing-table.types'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}))

const makeComponent = (overrides: Partial<ComponentRow> = {}): ComponentRow => ({
  id: 'comp-1',
  project_id: 'proj-1',
  drawing_id: 'drawing-1',
  component_type: 'spool',
  identity_key: { spool_id: 'SP-1' } as ComponentRow['identity_key'],
  current_milestones: { Receive: 0, Erect: 0 },
  percent_complete: 0,
  created_at: '2026-01-01T00:00:00Z',
  last_updated_at: '2026-01-01T00:00:00Z',
  last_updated_by: null,
  is_retired: false,
  template: {
    id: 'tpl-1',
    component_type: 'spool',
    version: 1,
    workflow_type: 'discrete',
    milestones_config: [
      { name: 'Receive', weight: 50, order: 1, is_partial: false, requires_welder: false },
      { name: 'Erect', weight: 50, order: 2, is_partial: false, requires_welder: false }
    ]
  } as ComponentRow['template'],
  identityDisplay: 'SP-1',
  canUpdate: true,
  ...overrides
})

// The key shape actually used by the drawing table page for per-drawing components
const COMPONENTS_KEY = ['components', { drawing_id: 'drawing-1' }]

const setup = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  })
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)
  return { queryClient, wrapper }
}

describe('useUpdateMilestone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('optimistically updates the cached component on mutate', async () => {
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(COMPONENTS_KEY, [makeComponent()])

    // Never-resolving RPC keeps the mutation in-flight so we observe the optimistic state
    vi.mocked(supabase.rpc).mockReturnValue(new Promise(() => {}) as ReturnType<typeof supabase.rpc>)

    const { result } = renderHook(() => useUpdateMilestone(), { wrapper })
    result.current.mutate({
      component_id: 'comp-1',
      milestone_name: 'Receive',
      value: true,
      user_id: 'user-1'
    })

    await waitFor(() => {
      const cached = queryClient.getQueryData<ComponentRow[]>(COMPONENTS_KEY)
      expect(cached?.[0]?.current_milestones['Receive']).toBe(100)
    })
  })

  it('restores the cached component when the RPC fails (fail loudly)', async () => {
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(COMPONENTS_KEY, [makeComponent()])

    vi.mocked(supabase.rpc).mockRejectedValue(new TypeError('Failed to fetch'))

    const { result } = renderHook(() => useUpdateMilestone(), { wrapper })
    result.current.mutate({
      component_id: 'comp-1',
      milestone_name: 'Receive',
      value: true,
      user_id: 'user-1'
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    const cached = queryClient.getQueryData<ComponentRow[]>(COMPONENTS_KEY)
    expect(cached?.[0]?.current_milestones['Receive']).toBe(0)
    expect(toast.error).toHaveBeenCalledWith('Failed to update milestone. Please try again.')
  })

  it('restores every matching components query on failure, not just one key shape', async () => {
    const { queryClient, wrapper } = setup()
    const otherKey = ['components', { drawing_id: 'drawing-2' }]
    queryClient.setQueryData(COMPONENTS_KEY, [makeComponent()])
    queryClient.setQueryData(otherKey, [
      makeComponent({ id: 'comp-1', drawing_id: 'drawing-2' })
    ])

    vi.mocked(supabase.rpc).mockRejectedValue(new Error('boom'))

    const { result } = renderHook(() => useUpdateMilestone(), { wrapper })
    result.current.mutate({
      component_id: 'comp-1',
      milestone_name: 'Erect',
      value: 100,
      user_id: 'user-1'
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    for (const key of [COMPONENTS_KEY, otherKey]) {
      const cached = queryClient.getQueryData<ComponentRow[]>(key)
      expect(cached?.[0]?.current_milestones['Erect']).toBe(0)
    }
  })

  it('rejects RPC errors returned in the response envelope', async () => {
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(COMPONENTS_KEY, [makeComponent()])

    vi.mocked(supabase.rpc).mockResolvedValue({
      data: null,
      error: { message: 'permission denied' }
    } as Awaited<ReturnType<typeof supabase.rpc>>)

    const { result } = renderHook(() => useUpdateMilestone(), { wrapper })
    result.current.mutate({
      component_id: 'comp-1',
      milestone_name: 'Receive',
      value: true,
      user_id: 'user-1'
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    const cached = queryClient.getQueryData<ComponentRow[]>(COMPONENTS_KEY)
    expect(cached?.[0]?.current_milestones['Receive']).toBe(0)
  })
})
