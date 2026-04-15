import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ReactElement, ReactNode } from 'react';
import { MappingDrawingViewerPage } from './MappingDrawingViewerPage';

vi.mock('@/hooks/useDrawingsWithProgress', () => ({
  useDrawingsWithProgress: () => ({
    data: [
      {
        id: 'd1',
        project_id: 'proj1',
        drawing_no_raw: 'ISO-001',
        title: 'Pipe run A',
        file_path: 'proj1/iso-001.pdf',
        spec: 'A106',
        schedule: '40',
        material: 'CS',
      },
    ],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useFieldWelds', () => ({
  useFieldWelds: () => ({
    data: [
      {
        id: 'fw1',
        component: { identity_key: { weld_number: 'W-001' } },
        welder: null,
      },
    ],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useDrawingPlacements', () => ({
  useDrawingPlacements: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/contexts/ProjectContext', () => ({
  useProject: () => ({ selectedProjectId: 'proj1', setSelectedProjectId: vi.fn() }),
}));

// Mock useDrawingFile which calls supabase storage internally
vi.mock('@/hooks/useDrawingFile', () => ({
  useDrawingFile: () => ({
    data: { signedUrl: 'https://fake/signed.pdf' },
    isLoading: false,
    error: null,
  }),
}));

// Mock PdfCanvas so it renders its overlay without the real PDF machinery
vi.mock('@/components/drawing-viewer/PdfCanvas', () => ({
  PdfCanvas: ({ renderOverlay }: { renderOverlay?: (ctx: { canvasWidth: number; canvasHeight: number; zoom: number; panOffsetX: number; panOffsetY: number }) => ReactNode }) => (
    React.createElement('div', { 'data-testid': 'pdf-canvas' },
      renderOverlay?.({ canvasWidth: 800, canvasHeight: 600, zoom: 1, panOffsetX: 0, panOffsetY: 0 })
    )
  ),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    storage: {
      from: () => ({
        createSignedUrl: async () => ({
          data: { signedUrl: 'https://fake/signed.pdf' },
          error: null,
        }),
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    rpc: vi.fn(),
  },
}));

function wrap(path: string, ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/mapping/drawings/:drawingId" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MappingDrawingViewerPage', () => {
  it('renders back link to /mapping', async () => {
    wrap('/mapping/drawings/d1', <MappingDrawingViewerPage />);
    const link = await screen.findByRole('link', { name: /back to mapping/i });
    expect(link).toHaveAttribute('href', '/mapping');
  });

  it('renders drawing number in the header', async () => {
    wrap('/mapping/drawings/d1', <MappingDrawingViewerPage />);
    expect(await screen.findByText(/ISO-001/i)).toBeInTheDocument();
  });

  it('renders drawing title in the header', async () => {
    wrap('/mapping/drawings/d1', <MappingDrawingViewerPage />);
    expect(await screen.findByText(/Pipe run A/i)).toBeInTheDocument();
  });

  it('renders the tool panel with enable placement button', async () => {
    wrap('/mapping/drawings/d1', <MappingDrawingViewerPage />);
    expect(
      await screen.findByRole('button', { name: /enable placement/i }),
    ).toBeInTheDocument();
  });
});
