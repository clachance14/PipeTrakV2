import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { WeldMapPage } from './WeldMapPage'

// ── Mocks ────────────────────────────────────────────────────────────────────

vi.mock('@/hooks/useDrawingsWithProgress', () => ({
  useDrawingsWithProgress: vi.fn(),
}))

vi.mock('@/hooks/useFieldWelds', () => ({
  useFieldWelds: vi.fn(),
}))

vi.mock('@/contexts/ProjectContext', () => ({
  useProject: vi.fn(() => ({ selectedProjectId: 'proj-1' })),
  ProjectProvider: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('@/hooks/useProjects', () => ({
  useProjects: vi.fn(() => ({
    data: [{ id: 'proj-1', name: 'Test Project Alpha' }],
    isLoading: false,
  })),
}))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({
    user: { id: 'user-1', role: 'owner' },
    session: null,
    loading: false,
  })),
}))

vi.mock('@/components/Layout', () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}))

import * as useDrawingsWithProgressModule from '@/hooks/useDrawingsWithProgress'
import * as useFieldWeldsModule from '@/hooks/useFieldWelds'

// ── Fixtures ─────────────────────────────────────────────────────────────────

const DRAWING_1 = {
  id: 'd1',
  project_id: 'proj-1',
  drawing_no_raw: 'ISO-001',
  drawing_no_norm: 'ISO-001',
  title: 'Main line',
  file_path: null,
  sheet_number: null,
  source_page: null,
  spec: null,
  area: null,
  system: null,
  test_package: null,
  line_number: null,
  rev: 'A',
  processing_status: null,
  processing_note: null,
  is_retired: false,
  avg_percent_complete: 0,
  total_components: 2,
  completed_components: 1,
  total_budgeted_manhours: 0,
  total_earned_manhours: 0,
}

const DRAWING_2 = {
  ...DRAWING_1,
  id: 'd2',
  drawing_no_raw: 'ISO-002',
  drawing_no_norm: 'ISO-002',
}

const makeWeld = (id: string, drawingId: string, overrides = {}) => ({
  id,
  component_id: `comp-${id}`,
  project_id: 'proj-1',
  weld_type: 'BW' as const,
  weld_size: '2"',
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
  status: 'active' as const,
  original_weld_id: null,
  is_repair: false,
  is_unplanned: false,
  notes: null,
  created_at: '2025-01-01',
  updated_at: '2025-01-01',
  drawing: { id: drawingId, drawing_no_norm: 'ISO-001', project_id: 'proj-1' },
  welder: null,
  area: null,
  system: null,
  test_package: null,
  identityDisplay: 'FW-001',
  component: {
    id: `comp-${id}`,
    drawing_id: drawingId,
    type: 'field_weld',
    identity_key: { weld_number: id },
    percent_complete: 0,
    current_milestones: {} as Record<string, unknown>,
    area_id: null,
    system_id: null,
    test_package_id: null,
  },
  ...overrides,
})

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <WeldMapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function mockDrawings(drawings: typeof DRAWING_1[]) {
  vi.mocked(useDrawingsWithProgressModule.useDrawingsWithProgress).mockReturnValue({
    data: drawings,
    isLoading: false,
    isError: false,
    error: null,
  } as any)
}

function mockWelds(welds: ReturnType<typeof makeWeld>[]) {
  vi.mocked(useFieldWeldsModule.useFieldWelds).mockReturnValue({
    data: welds,
    isLoading: false,
    isError: false,
    error: null,
  } as any)
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('WeldMapPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the "Weld Map" heading', () => {
    mockDrawings([DRAWING_1])
    mockWelds([])
    renderPage()
    expect(screen.getByRole('heading', { name: /Weld Map/i })).toBeInTheDocument()
  })

  it('renders drawing rows from mock data', () => {
    mockDrawings([DRAWING_1, DRAWING_2])
    mockWelds([])
    renderPage()
    expect(screen.getByText('ISO-001')).toBeInTheDocument()
    expect(screen.getByText('ISO-002')).toBeInTheDocument()
  })

  it('shows "0" total for drawings with no welds', () => {
    mockDrawings([DRAWING_1])
    mockWelds([])
    renderPage()
    // Total Welds column — the 0/0 fraction in MiniBar for Welds Complete
    expect(screen.getByText('0/0')).toBeInTheDocument()
  })

  it('shows correct fraction for Welds Complete', () => {
    mockDrawings([DRAWING_1])
    const weld1 = makeWeld('w1', 'd1', {
      component: {
        id: 'comp-w1',
        drawing_id: 'd1',
        type: 'field_weld',
        identity_key: {},
        percent_complete: 100,
        current_milestones: { 'Weld Complete': 100 },
        area_id: null,
        system_id: null,
        test_package_id: null,
      },
    })
    const weld2 = makeWeld('w2', 'd1')
    mockWelds([weld1, weld2])
    renderPage()
    // 1 complete out of 2 total → "1/2"
    expect(screen.getByText('1/2')).toBeInTheDocument()
  })

  it('action button links to viewer with ?mode=map', () => {
    mockDrawings([DRAWING_1])
    mockWelds([])
    renderPage()
    const links = screen.getAllByRole('link', { name: /map/i })
    const actionLink = links.find((l) =>
      l.getAttribute('href')?.includes('?mode=map'),
    )
    expect(actionLink).toBeDefined()
    expect(actionLink?.getAttribute('href')).toContain(
      '/projects/proj-1/drawings/d1/viewer?mode=map',
    )
  })

  it('renders empty state when no drawings exist', () => {
    mockDrawings([])
    mockWelds([])
    renderPage()
    expect(screen.getByText(/No drawings imported yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Go to Imports/i })).toBeInTheDocument()
  })
})
