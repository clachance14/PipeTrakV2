/**
 * WeldHexagonPopover Tests
 *
 * Scope: popover shell only (open/close behaviour, controlled vs uncontrolled).
 * Body-level query invalidation is covered by hook tests
 * (useUpdateWeldSpecs.test.tsx, useUpdateWelderAssignment.test.tsx, etc.) —
 * we mock EditWeldDialogBody here to keep this suite focused.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { WeldHexagonPopover } from './WeldHexagonPopover';
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds';

// ---------------------------------------------------------------------------
// Mock EditWeldDialogBody so we don't need to wire up 10+ hook dependencies.
// The body's internal logic (spec saves, NDE recording, query invalidation) is
// tested at the hook level. This suite only cares about the popover shell.
// ---------------------------------------------------------------------------
vi.mock('@/components/field-welds/EditWeldDialogBody', () => ({
  EditWeldDialogBody: ({ onClose }: { onClose: () => void }) => (
    <div data-testid="weld-body">
      <button onClick={onClose}>Close</button>
    </div>
  ),
}));

// ---------------------------------------------------------------------------
// Minimal EnrichedFieldWeld fixture
// ---------------------------------------------------------------------------
const mockWeld: EnrichedFieldWeld = {
  id: 'fw-1',
  component_id: 'comp-1',
  project_id: 'proj-1',
  weld_type: 'BW',
  weld_size: null,
  schedule: null,
  base_metal: null,
  spec: null,
  welder_id: null,
  date_welded: null,
  nde_required: false,
  nde_type: null,
  nde_result: null,
  nde_date: null,
  nde_notes: null,
  status: 'active',
  original_weld_id: null,
  is_repair: false,
  is_unplanned: false,
  notes: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  component: {
    id: 'comp-1',
    drawing_id: 'draw-1',
    type: 'pipe',
    identity_key: { weld_number: 'W-001' },
    percent_complete: 0,
    current_milestones: {},
    area_id: null,
    system_id: null,
    test_package_id: null,
  },
  drawing: { id: 'draw-1', drawing_no_norm: 'DWG-001', project_id: 'proj-1' },
  welder: null,
  area: null,
  system: null,
  test_package: null,
  identityDisplay: 'W-001',
};

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('WeldHexagonPopover', () => {
  it('renders the trigger child', () => {
    render(
      <WeldHexagonPopover weld={mockWeld} projectId="proj-1">
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    expect(screen.getByRole('button', { name: 'Hex' })).toBeInTheDocument();
  });

  it('popover content is not visible before trigger is clicked', () => {
    render(
      <WeldHexagonPopover weld={mockWeld} projectId="proj-1">
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    expect(screen.queryByTestId('weld-body')).toBeNull();
  });

  it('opens popover content when trigger is clicked', () => {
    render(
      <WeldHexagonPopover weld={mockWeld} projectId="proj-1">
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hex' }));
    expect(screen.getByTestId('weld-body')).toBeInTheDocument();
  });

  it('closes when Escape is pressed', () => {
    render(
      <WeldHexagonPopover weld={mockWeld} projectId="proj-1">
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hex' }));
    expect(screen.getByTestId('weld-body')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('weld-body')).toBeNull();
  });

  it('closes when the body calls onClose (e.g. after successful save)', () => {
    render(
      <WeldHexagonPopover weld={mockWeld} projectId="proj-1">
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hex' }));
    expect(screen.getByTestId('weld-body')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('weld-body')).toBeNull();
  });

  it('controlled mode — renders open when open=true is passed', () => {
    const onOpenChange = vi.fn();
    render(
      <WeldHexagonPopover
        weld={mockWeld}
        projectId="proj-1"
        open={true}
        onOpenChange={onOpenChange}
      >
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    expect(screen.getByTestId('weld-body')).toBeInTheDocument();
  });

  it('controlled mode — calls onOpenChange(false) when Escape is pressed', () => {
    const onOpenChange = vi.fn();
    render(
      <WeldHexagonPopover
        weld={mockWeld}
        projectId="proj-1"
        open={true}
        onOpenChange={onOpenChange}
      >
        <button>Hex</button>
      </WeldHexagonPopover>,
      { wrapper },
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
