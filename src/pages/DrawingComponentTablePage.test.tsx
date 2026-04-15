/**
 * DrawingComponentTablePage tests — field-weld edit routing (Task 6.5)
 *
 * When a user clicks a field-weld component row in the expanded drawing table,
 * the page must open EditWeldDialog (not the generic ComponentMetadataModal).
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DrawingComponentTablePage } from './DrawingComponentTablePage';

// ── Minimal fixtures ─────────────────────────────────────────────────────────

const DRAWING = {
  id: 'd1',
  project_id: 'proj1',
  drawing_no_norm: 'ISO-001',
  drawing_no_raw: 'ISO-001',
  title: 'Pipe run A',
  file_path: null,
  spec: null,
  rev: null,
  is_retired: false,
  area: null,
  system: null,
  test_package: null,
  total_components: 1,
  completed_components: 0,
  avg_percent_complete: 0,
  total_budgeted_manhours: 0,
  total_earned_manhours: 0,
};

const FIELD_WELD_COMPONENT_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeee0001'; // UUID-like (passes validation)

const ENRICHED_WELD = {
  id: 'fw-1',
  component_id: FIELD_WELD_COMPONENT_ID,
  project_id: 'proj1',
  weld_type: 'BW' as const,
  weld_size: '4"',
  schedule: 'STD',
  base_metal: 'CS',
  spec: 'A-234',
  welder_id: null,
  date_welded: null,
  nde_required: false,
  nde_type: null,
  nde_result: null,
  nde_date: null,
  nde_notes: null,
  status: 'active' as const,
  original_weld_id: null,
  is_repair: false,
  is_unplanned: false,
  notes: null,
  created_at: '2025-01-01',
  updated_at: '2025-01-01',
  component: {
    id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeee0001',
    drawing_id: 'd1',
    type: 'field_weld',
    identity_key: { weld_number: 'FW-001' },
    percent_complete: 0,
    current_milestones: { 'Weld Complete': 0 },
    area_id: null,
    system_id: null,
    test_package_id: null,
  },
  drawing: { id: 'd1', drawing_no_norm: 'ISO-001', project_id: 'proj1' },
  welder: null,
  area: null,
  system: null,
  test_package: null,
  identityDisplay: 'FW-001',
};

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('@/contexts/ProjectContext', () => ({
  useProject: () => ({ selectedProjectId: 'proj1' }),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', email: 'test@example.com' } }),
}));

vi.mock('@/hooks/useDrawingsWithProgress', () => ({
  useDrawingsWithProgress: () => ({ data: [DRAWING], isLoading: false, isError: false }),
}));

vi.mock('@/hooks/useComponentsByDrawings', () => ({
  useComponentsByDrawings: () => ({ componentsMap: new Map() }),
}));

vi.mock('@/hooks/useExpandedDrawings', () => ({
  useExpandedDrawings: () => ({
    expandedDrawingId: null,
    toggleDrawing: vi.fn(),
    collapseDrawing: vi.fn(),
  }),
}));

vi.mock('@/hooks/useDrawingFilters', () => ({
  useDrawingFilters: () => ({
    searchTerm: '',
    statusFilter: 'all',
    sortField: 'drawing_no',
    sortDirection: 'asc',
    setSearch: vi.fn(),
    setStatusFilter: vi.fn(),
    setSort: vi.fn(),
    filterAndSortDrawings: (drawings: unknown[]) => drawings,
  }),
}));

vi.mock('@/hooks/useUpdateMilestone', () => ({
  useUpdateMilestone: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useDrawingSelection', () => ({
  useDrawingSelection: () => ({
    selectedDrawingIds: new Set(),
    toggleDrawing: vi.fn(),
    selectAll: vi.fn(),
    clearSelection: vi.fn(),
  }),
}));

vi.mock('@/hooks/usePermissions', () => ({
  usePermissions: () => ({ canEditComponents: true, canUpdateMilestones: true }),
}));

vi.mock('@/hooks/useRetireComponents', () => ({
  useRetireComponents: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useCreateManualComponent', () => ({
  useCreateManualComponent: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useAreas', () => ({ useAreas: () => ({ data: [] }) }));
vi.mock('@/hooks/useSystems', () => ({ useSystems: () => ({ data: [] }) }));
vi.mock('@/hooks/useTestPackages', () => ({ useTestPackages: () => ({ data: [] }) }));

vi.mock('@/hooks/useMobileDetection', () => ({ useMobileDetection: () => false }));
vi.mock('@/hooks/useMobileFilterState', () => ({
  useMobileFilterState: () => ({ isExpanded: false, handleToggle: vi.fn() }),
}));
vi.mock('@/hooks/useDemoTour', () => ({ advanceDemoTour: vi.fn() }));

vi.mock('@/hooks/useFieldWelds', () => ({
  useFieldWelds: () => ({ data: [ENRICHED_WELD] }),
}));

// DrawingTable: expose a button that simulates clicking a field-weld component row
vi.mock('@/components/drawing-table/DrawingTable', () => ({
  DrawingTable: React.forwardRef(
    (
      {
        onComponentClick,
      }: {
        onComponentClick?: (id: string) => void;
      },
      _ref: React.Ref<unknown>,
    ) => (
      <div>
        <button
          data-testid="fw-component-click"
          onClick={() => onComponentClick?.(FIELD_WELD_COMPONENT_ID)}
        >
          Click FW component
        </button>
      </div>
    ),
  ),
}));

vi.mock('@/components/drawing-table/MobileFilterStack', () => ({
  MobileFilterStack: () => ({ toggleButton: null, collapsibleContent: null }),
}));

vi.mock('@/components/drawing-table/DrawingAssignDialog', () => ({
  DrawingAssignDialog: () => null,
}));

vi.mock('@/components/field-welds/WelderAssignDialog', () => ({
  WelderAssignDialog: () => null,
}));

vi.mock('@/components/component-metadata/ComponentMetadataModal', () => ({
  ComponentMetadataModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="generic-component-modal">Generic Component Modal</div> : null,
}));

vi.mock('@/components/field-welds/EditWeldDialog', () => ({
  EditWeldDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="edit-weld-dialog">Edit Weld Dialog</div> : null,
}));

vi.mock('@/components/component-metadata/AddComponentModal', () => ({
  AddComponentModal: () => null,
}));

vi.mock('@/components/component-metadata/DeleteConfirmationDialog', () => ({
  DeleteConfirmationDialog: () => null,
}));

vi.mock('@/components/drawing-table/BulkDeleteBar', () => ({
  BulkDeleteBar: () => null,
}));

vi.mock('@/components/drawing-table/DrawingBulkActions', () => ({
  DrawingBulkActions: () => null,
}));

vi.mock('@/components/Layout', () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  },
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        {ui}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('DrawingComponentTablePage – field-weld edit routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens EditWeldDialog (not ComponentMetadataModal) when a field-weld component row is clicked', async () => {
    wrap(<DrawingComponentTablePage />);

    const btn = screen.getByTestId('fw-component-click');
    fireEvent.click(btn);

    await waitFor(() => {
      expect(screen.getByTestId('edit-weld-dialog')).toBeInTheDocument();
    });

    // Generic modal must NOT open for a field weld
    expect(screen.queryByTestId('generic-component-modal')).not.toBeInTheDocument();
  });
});
