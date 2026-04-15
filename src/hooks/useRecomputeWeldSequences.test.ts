/**
 * Test Suite: useRecomputeWeldSequences Hook
 *
 * Feature: 035-weld-map
 * Date: 2026-04-15
 *
 * Tests for renumbering field weld sequences via the
 * recompute_weld_sequences RPC.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { useRecomputeWeldSequences } from './useRecomputeWeldSequences'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

// Mock Supabase client
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
  },
}))

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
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

describe('useRecomputeWeldSequences hook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Correct RPC invocation', () => {
    it('calls recompute_weld_sequences RPC by name', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { updated_count: 10 },
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(supabase.rpc).toHaveBeenCalledWith('recompute_weld_sequences', {
        p_project_id: 'proj-1',
      })
    })
  })

  describe('Success path', () => {
    it('returns the updated_count from RPC', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { updated_count: 42 },
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(result.current.data).toEqual({ updated_count: 42 })
    })

    it('shows success toast containing the updated_count', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { updated_count: 42 },
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(toast.success).toHaveBeenCalledWith(
        expect.stringContaining('42'),
      )
    })

    it('invalidates field-welds query on success', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      })

      const invalidateQueriesSpy = vi.spyOn(queryClient, 'invalidateQueries')

      const wrapper = ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: queryClient }, children)

      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { updated_count: 42 },
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper,
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(invalidateQueriesSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['field-welds'] }),
      )
    })

    it('invalidates components query on success', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      })

      const invalidateQueriesSpy = vi.spyOn(queryClient, 'invalidateQueries')

      const wrapper = ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: queryClient }, children)

      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { updated_count: 42 },
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper,
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(invalidateQueriesSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['components'] }),
      )
    })
  })

  describe('Locked-project error path', () => {
    it('enters error state when RPC returns a locked error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: {
          message: 'Cannot recompute: weld numbering locked at 2026-04-15T00:00:00Z',
          code: 'P0001',
        },
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(result.current.error?.message).toContain('Cannot recompute: weld numbering locked')
    })

    it('shows error toast when RPC returns a locked error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: {
          message: 'Cannot recompute: weld numbering locked at 2026-04-15T00:00:00Z',
          code: 'P0001',
        },
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(toast.error).toHaveBeenCalled()
    })

    it('does NOT invalidate field-welds on error', async () => {
      const queryClient = new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      })

      const invalidateQueriesSpy = vi.spyOn(queryClient, 'invalidateQueries')

      const wrapper = ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: queryClient }, children)

      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: {
          message: 'Cannot recompute: weld numbering locked at 2026-04-15T00:00:00Z',
          code: 'P0001',
        },
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper,
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      const calls = invalidateQueriesSpy.mock.calls
      const fieldWeldsCalls = calls.filter(
        (call) =>
          Array.isArray(call[0]?.queryKey) &&
          call[0].queryKey[0] === 'field-welds',
      )
      expect(fieldWeldsCalls).toHaveLength(0)
    })

    it('does NOT show success toast on error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: {
          message: 'Cannot recompute: weld numbering locked at 2026-04-15T00:00:00Z',
          code: 'P0001',
        },
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(toast.success).not.toHaveBeenCalled()
    })
  })

  describe('Null data without error', () => {
    it('throws "No data returned" when RPC returns null without error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: null,
      })

      const { result } = renderHook(() => useRecomputeWeldSequences(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({ projectId: 'proj-1' })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(result.current.error?.message).toContain('No data returned')
    })
  })
})
