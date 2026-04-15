/**
 * Test Suite: useProjectLockState Hook
 *
 * Tests for reading weld numbering lock state on a project.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { useProjectLockState } from './useProjectLockState'
import { supabase } from '@/lib/supabase'

// Mock Supabase client
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}))

// Test wrapper with QueryClient
const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)
}

const buildChain = (result: { data: unknown; error: unknown }) => {
  const single = vi.fn().mockResolvedValue(result)
  const eq = vi.fn().mockReturnValue({ single })
  const select = vi.fn().mockReturnValue({ eq })
  vi.mocked(supabase.from).mockReturnValue({ select } as ReturnType<typeof supabase.from>)
  return { single, eq, select }
}

describe('useProjectLockState hook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns locked=false when weld_numbering_locked_at is null', async () => {
    buildChain({
      data: {
        weld_numbering_locked_at: null,
        weld_numbering_locked_by: null,
        locked_by_user: null,
      },
      error: null,
    })

    const { result } = renderHook(() => useProjectLockState('proj-1'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      locked: false,
      lockedAt: null,
      lockedBy: null,
    })
  })

  it('returns locked=true with correct lockedAt Date and lockedBy display name when lock is set', async () => {
    const isoString = '2026-04-15T10:00:00.000Z'
    buildChain({
      data: {
        weld_numbering_locked_at: isoString,
        weld_numbering_locked_by: 'user-uuid-123',
        locked_by_user: { full_name: 'Jane Smith' },
      },
      error: null,
    })

    const { result } = renderHook(() => useProjectLockState('proj-1'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      locked: true,
      lockedAt: new Date(isoString),
      lockedBy: 'Jane Smith',
    })
  })

  it('returns lockedBy=null when locked but weld_numbering_locked_by is null (service-role lock)', async () => {
    const isoString = '2026-04-15T10:00:00.000Z'
    buildChain({
      data: {
        weld_numbering_locked_at: isoString,
        weld_numbering_locked_by: null,
        locked_by_user: null,
      },
      error: null,
    })

    const { result } = renderHook(() => useProjectLockState('proj-1'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(result.current.data).toEqual({
      locked: true,
      lockedAt: new Date(isoString),
      lockedBy: null,
    })
  })

  it('propagates error from Supabase client', async () => {
    buildChain({
      data: null,
      error: { message: 'permission denied for table projects' },
    })

    const { result } = renderHook(() => useProjectLockState('proj-1'), {
      wrapper: createWrapper(),
    })

    await waitFor(() => expect(result.current.isError).toBe(true))

    expect(result.current.error?.message).toBe('permission denied for table projects')
  })

  it('does not call Supabase when projectId is undefined', async () => {
    const { result } = renderHook(() => useProjectLockState(undefined), {
      wrapper: createWrapper(),
    })

    // Query should be disabled — stays in loading state without issuing a request
    expect(result.current.isPending).toBe(true)
    expect(result.current.fetchStatus).toBe('idle')
    expect(supabase.from).not.toHaveBeenCalled()
  })
})
