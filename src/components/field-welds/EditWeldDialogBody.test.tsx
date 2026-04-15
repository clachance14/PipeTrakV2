/**
 * EditWeldDialogBody – Delete Weld button visibility tests (Task 5.4)
 *
 * Verifies that the "Delete Weld" button is:
 *  1. Shown when project is unlocked AND user has delete permission.
 *  2. Hidden when project is locked (even when user has delete permission).
 *  3. Hidden when user lacks delete permission (existing behaviour preserved).
 *
 * All heavy hooks are mocked so we are testing only the conditional
 * rendering logic introduced in Task 5.4.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds'

// ---------------------------------------------------------------------------
// Mocks – declared before the component import so Vitest hoisting picks them up
// ---------------------------------------------------------------------------

// Auth context
const mockUseAuth = vi.fn()
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

// Lock state hook
const mockUseProjectLockState = vi.fn()
vi.mock('@/hooks/useProjectLockState', () => ({
  useProjectLockState: () => mockUseProjectLockState(),
}))

// Stub out all data-fetching hooks so they return empty/safe defaults
vi.mock('@/hooks/useWelders', () => ({
  useWelders: () => ({ data: [], isLoading: false }),
}))
vi.mock('@/hooks/useDrawings', () => ({
  useDrawings: () => ({ data: [] }),
}))
vi.mock('@/hooks/useUpdateWelderAssignment', () => ({
  useUpdateWelderAssignment: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useClearWelderAssignment', () => ({
  useClearWelderAssignment: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useRecordNDE', () => ({
  useRecordNDE: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useUpdateNDE', () => ({
  useUpdateNDE: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useClearNDE', () => ({
  useClearNDE: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useUpdateWeldSpecs', () => ({
  useUpdateWeldSpecs: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useReassignWeldDrawing', () => ({
  useReassignWeldDrawing: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useRetireFieldWeld', () => ({
  useRetireFieldWeld: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/useHasRepairWeld', () => ({
  useHasRepairWeld: () => ({ data: false }),
}))

// Suppress toast side-effects
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

// ---------------------------------------------------------------------------
// Component under test (imported AFTER mocks)
// ---------------------------------------------------------------------------
import { EditWeldDialogBody } from './EditWeldDialogBody'

// ---------------------------------------------------------------------------
// Fixture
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
}

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

function renderBody() {
  return render(
    <EditWeldDialogBody
      weld={mockWeld}
      projectId="proj-1"
      open={true}
      onClose={vi.fn()}
    />,
    { wrapper },
  )
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('EditWeldDialogBody – Delete Weld button visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows "Delete Weld" button when project is unlocked and user has delete permission', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1', role: 'admin' } })
    mockUseProjectLockState.mockReturnValue({
      data: { locked: false, lockedAt: null, lockedBy: null },
    })

    renderBody()

    expect(screen.getByRole('button', { name: /delete weld/i })).toBeInTheDocument()
  })

  it('hides "Delete Weld" button when project is locked (even with delete permission)', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1', role: 'admin' } })
    mockUseProjectLockState.mockReturnValue({
      data: { locked: true, lockedAt: new Date('2026-04-01T00:00:00Z'), lockedBy: 'Alice' },
    })

    renderBody()

    expect(screen.queryByRole('button', { name: /delete weld/i })).toBeNull()
  })

  it('hides "Delete Weld" button when user lacks delete permission (existing behaviour)', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'u1', role: 'viewer' } })
    mockUseProjectLockState.mockReturnValue({
      data: { locked: false, lockedAt: null, lockedBy: null },
    })

    renderBody()

    expect(screen.queryByRole('button', { name: /delete weld/i })).toBeNull()
  })
})
