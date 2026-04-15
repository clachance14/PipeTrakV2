import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { WeldPlacementLayer } from './WeldPlacementLayer';

// Mock the two hooks
vi.mock('@/hooks/useDrawingPlacements', () => ({
  useDrawingPlacements: vi.fn(() => ({
    data: [
      { id: 'p1', drawing_id: 'd1', project_id: 'proj1', target_type: 'field_weld', target_id: 'fw1', position_x: 0.5, position_y: 0.5, symbol_x: 0.6, symbol_y: 0.4, shape: 'hexagon-pointy', created_at: '', updated_at: '', created_by: '' },
      { id: 'p2', drawing_id: 'd1', project_id: 'proj1', target_type: 'field_weld', target_id: 'fw2', position_x: 0.2, position_y: 0.2, symbol_x: 0.2, symbol_y: 0.2, shape: 'hexagon-pointy', created_at: '', updated_at: '', created_by: '' },
    ],
    isLoading: false, isError: false,
  })),
}));

vi.mock('@/hooks/useFieldWelds', () => ({
  useFieldWelds: vi.fn(() => ({
    data: [
      { id: 'fw1', component: { identity_key: { weld_number: 'W-047' } }, welder: { stencil: 'L-17' } },
      { id: 'fw2', component: { identity_key: { weld_number: 'W-003' } }, welder: null },
    ],
    isLoading: false, isError: false,
  })),
}));

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('WeldPlacementLayer', () => {
  it('renders a hexagon per placement with matched weld data', () => {
    render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} />,
      { wrapper },
    );
    expect(screen.getByText('47')).toBeInTheDocument();
    expect(screen.getByText('L-17')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('positions the weld dot at position_x * canvasWidth', () => {
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} />,
      { wrapper },
    );
    // p1 dot at (0.5 * 1000, 0.5 * 800) = (500, 400)
    const dots = container.querySelectorAll('circle[data-testid="weld-dot"]');
    expect(dots.length).toBe(2);
    const p1Dot = Array.from(dots).find((c) => c.getAttribute('cx') === '500');
    expect(p1Dot?.getAttribute('cy')).toBe('400');
  });

  it('skips placements without a matched field weld', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [{ id: 'p3', drawing_id: 'd1', project_id: 'proj1', target_type: 'field_weld', target_id: 'unknown', position_x: 0.1, position_y: 0.1, symbol_x: 0.1, symbol_y: 0.1, shape: 'hexagon-pointy', created_at: '', updated_at: '', created_by: '' }],
      isLoading: false, isError: false,
    });
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} />,
      { wrapper },
    );
    expect(container.querySelectorAll('circle[data-testid="weld-dot"]').length).toBe(0);
  });

  it('returns null while queries are loading', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({ data: undefined, isLoading: true, isError: false });
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} />,
      { wrapper },
    );
    expect(container.querySelector('svg')).toBeNull();
  });
});
