/**
 * Test Suite: useUpdatePlacementPosition Hook
 *
 * Tests for repositioning a drawing placement symbol via the
 * update_placement_position RPC.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import { useUpdatePlacementPosition } from './useUpdatePlacementPosition'
import { supabase } from '@/lib/supabase'

// Mock Supabase client
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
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

describe('useUpdatePlacementPosition hook', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Successful update', () => {
    it('calls update_placement_position RPC with correct params', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: { id: 'placement-uuid', symbol_x: 0.7, symbol_y: 0.3 },
        error: null,
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.7,
        symbolY: 0.3,
      })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(supabase.rpc).toHaveBeenCalledWith('update_placement_position', {
        p_placement_id: 'placement-uuid',
        p_symbol_x: 0.7,
        p_symbol_y: 0.3,
      })
    })

    it('returns the updated placement data on success', async () => {
      const mockPlacement = { id: 'placement-uuid', symbol_x: 0.55, symbol_y: 0.45 }
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: mockPlacement,
        error: null,
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.55,
        symbolY: 0.45,
      })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(result.current.data).toEqual(mockPlacement)
    })
  })

  describe('Error handling', () => {
    it('throws when RPC returns an error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: { message: 'Placement not found or not accessible', code: '42501' },
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({
        placementId: 'non-existent-uuid',
        symbolX: 0.5,
        symbolY: 0.5,
      })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(result.current.error?.message).toContain('Placement not found')
    })

    it('throws when RPC returns null data without error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: null,
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.5,
        symbolY: 0.5,
      })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(result.current.error?.message).toContain('No data returned')
    })

    it('propagates permission denied error message', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: { message: 'Insufficient permissions', code: '42501' },
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper: createWrapper(),
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.5,
        symbolY: 0.5,
      })

      await waitFor(() => {
        expect(result.current.isError).toBe(true)
      })

      expect(result.current.error?.message).toBe('Insufficient permissions')
    })
  })

  describe('Query invalidation', () => {
    it('invalidates drawing-placements query on success', async () => {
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
        data: { id: 'placement-uuid', symbol_x: 0.7, symbol_y: 0.3 },
        error: null,
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper,
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.7,
        symbolY: 0.3,
      })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      expect(invalidateQueriesSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['drawing-placements'] }),
      )
    })

    it('does NOT invalidate field-welds (only symbol position changed)', async () => {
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
        data: { id: 'placement-uuid', symbol_x: 0.7, symbol_y: 0.3 },
        error: null,
      })

      const { result } = renderHook(() => useUpdatePlacementPosition(), {
        wrapper,
      })

      result.current.mutate({
        placementId: 'placement-uuid',
        symbolX: 0.7,
        symbolY: 0.3,
      })

      await waitFor(() => {
        expect(result.current.isSuccess).toBe(true)
      })

      // Should NOT have invalidated field-welds — only symbol_x/y changed
      const calls = invalidateQueriesSpy.mock.calls
      const fieldWeldsCalls = calls.filter(
        (call) =>
          Array.isArray(call[0]?.queryKey) &&
          call[0].queryKey[0] === 'field-welds',
      )
      expect(fieldWeldsCalls).toHaveLength(0)
    })
  })
})
