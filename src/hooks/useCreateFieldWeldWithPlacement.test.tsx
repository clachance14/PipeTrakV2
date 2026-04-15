import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useCreateFieldWeldWithPlacement } from './useCreateFieldWeldWithPlacement'

const mockRpc = vi.fn()
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}))

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidateSpy = vi.spyOn(qc, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  )
  return { qc, invalidateSpy, wrapper }
}

const sampleArgs = {
  projectId: 'proj1',
  drawingId: 'draw1',
  weldNumber: 'W-001',
  weldType: 'BW',
  weldSize: '2',
  spec: null,
  schedule: null,
  baseMetal: null,
  positionX: 0.5,
  positionY: 0.5,
  symbolX: 0.6,
  symbolY: 0.4,
}

describe('useCreateFieldWeldWithPlacement', () => {
  beforeEach(() => {
    mockRpc.mockReset()
  })

  it('calls create_field_weld_with_placement with snake_case params', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { component: { id: 'c1' }, field_weld: { id: 'fw1' }, placement: { id: 'p1' } },
      error: null,
    })
    const { wrapper } = makeWrapper()
    const { result } = renderHook(() => useCreateFieldWeldWithPlacement(), { wrapper })

    result.current.mutate(sampleArgs)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockRpc).toHaveBeenCalledWith(
      'create_field_weld_with_placement',
      expect.objectContaining({
        p_project_id: 'proj1',
        p_drawing_id: 'draw1',
        p_weld_number: 'W-001',
        p_weld_type: 'BW',
        p_weld_size: '2',
        p_spec: null,
        p_schedule: null,
        p_base_metal: null,
        p_position_x: 0.5,
        p_position_y: 0.5,
        p_symbol_x: 0.6,
        p_symbol_y: 0.4,
      }),
    )
  })

  it('invalidates drawing-placements and field-welds on success', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { component: { id: 'c1' }, field_weld: { id: 'fw1' }, placement: { id: 'p1' } },
      error: null,
    })
    const { wrapper, invalidateSpy } = makeWrapper()
    const { result } = renderHook(() => useCreateFieldWeldWithPlacement(), { wrapper })
    result.current.mutate(sampleArgs)
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    const invalidationKeys = invalidateSpy.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey[0],
    )
    expect(invalidationKeys).toContain('drawing-placements')
    expect(invalidationKeys).toContain('field-welds')
  })

  it('surfaces RPC errors', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Insufficient permissions', code: '42501' },
    })
    const { wrapper } = makeWrapper()
    const { result } = renderHook(() => useCreateFieldWeldWithPlacement(), { wrapper })
    result.current.mutate(sampleArgs)
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toContain('Insufficient permissions')
  })
})
