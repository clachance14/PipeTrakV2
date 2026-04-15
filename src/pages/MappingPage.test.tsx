import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MappingPage } from './MappingPage';

vi.mock('@/hooks/useDrawingsWithProgress', () => ({
  useDrawingsWithProgress: () => ({
    data: [{ id: 'd1', drawing_no_raw: 'ISO-001', title: 'Pipe run A' }],
    isLoading: false,
  }),
}));

vi.mock('@/contexts/ProjectContext', () => ({
  useProject: () => ({ selectedProjectId: 'project-1', setSelectedProjectId: vi.fn() }),
}));

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MappingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Field Welds and Flange Mapping tabs', () => {
    render(wrap(<MappingPage />));
    expect(screen.getByRole('tab', { name: /field welds/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /flange mapping/i })).toBeInTheDocument();
  });

  it('shows Field Welds tab active by default with drawing picker', () => {
    render(wrap(<MappingPage />));
    expect(screen.getByText('ISO-001')).toBeInTheDocument();
  });

  it('marks Flange Mapping tab disabled', () => {
    render(wrap(<MappingPage />));
    const flangeTab = screen.getByRole('tab', { name: /flange mapping/i });
    expect(flangeTab).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows page heading', () => {
    render(wrap(<MappingPage />));
    expect(screen.getByRole('heading', { name: /mapping/i })).toBeInTheDocument();
  });

  it('shows drawing title alongside drawing number', () => {
    render(wrap(<MappingPage />));
    expect(screen.getByText('Pipe run A')).toBeInTheDocument();
  });
});
