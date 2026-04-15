import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useDrawingPlacements } from './useDrawingPlacements';

const mockEq = vi.fn();
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: mockEq })),
    })),
  },
}));

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('useDrawingPlacements', () => {
  beforeEach(() => { mockEq.mockReset(); });

  it('fetches placements for a drawing', async () => {
    mockEq.mockResolvedValueOnce({ data: [{ id: 'p1' }], error: null });
    const { result } = renderHook(() => useDrawingPlacements({ drawingId: 'd1' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'p1' }]));
  });

  it('fetches placements for a project when drawingId not provided', async () => {
    mockEq.mockResolvedValueOnce({ data: [{ id: 'p2' }], error: null });
    const { result } = renderHook(() => useDrawingPlacements({ projectId: 'proj1' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'p2' }]));
  });

  it('is disabled when neither id is provided', () => {
    const { result } = renderHook(() => useDrawingPlacements({}), { wrapper });
    expect(result.current.isFetching).toBe(false);
    expect(result.current.data).toBeUndefined();
  });

  it('prefers drawingId when both are given', async () => {
    mockEq.mockResolvedValueOnce({ data: [{ id: 'drawing-only' }], error: null });
    const { result } = renderHook(() => useDrawingPlacements({ drawingId: 'd1', projectId: 'proj1' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'drawing-only' }]));
  });

  it('returns empty array when data is null', async () => {
    mockEq.mockResolvedValueOnce({ data: null, error: null });
    const { result } = renderHook(() => useDrawingPlacements({ drawingId: 'd1' }), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it('throws when supabase returns an error', async () => {
    mockEq.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useDrawingPlacements({ drawingId: 'd1' }), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
