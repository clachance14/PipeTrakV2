import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { WeldPlacementLayer } from './WeldPlacementLayer';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE, REPAIR_OFFSET_PX } from '@/lib/weld-map/constants';

// Mock the create mutation hook
const mockCreateMutate = vi.fn();
vi.mock('@/hooks/useCreateFieldWeldWithPlacement', () => ({
  useCreateFieldWeldWithPlacement: () => ({ mutate: mockCreateMutate, isPending: false }),
}));

// Mock the update-position mutation hook
const mockUpdateMutate = vi.fn();
vi.mock('@/hooks/useUpdatePlacementPosition', () => ({
  useUpdatePlacementPosition: () => ({ mutate: mockUpdateMutate, isPending: false }),
}));

// Mock WeldHexagonPopover — render children + a sentinel div so we can detect open state
vi.mock('./WeldHexagonPopover', () => ({
  WeldHexagonPopover: ({ children, open, onOpenChange }: {
    children: ReactNode;
    open?: boolean;
    onOpenChange?: (v: boolean) => void;
    weld: unknown;
    projectId: string;
  }) => (
    <g data-testid="popover-wrapper" data-open={open ? 'true' : 'false'}>
      {/* Clicking the wrapper toggles open via onOpenChange */}
      <g onClick={() => onOpenChange?.(!open)}>{children}</g>
      {open && <g data-testid="popover-content" />}
    </g>
  ),
}));

// Mock the two data hooks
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
      {
        id: 'fw1',
        component_id: 'c1',
        project_id: 'proj1',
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
        created_at: '',
        updated_at: '',
        component: { id: 'c1', identity_key: { weld_number: 'W-047' }, drawing_id: 'd1', type: 'field_weld', percent_complete: 0, current_milestones: {}, area_id: null, system_id: null, test_package_id: null },
        drawing: { id: 'd1', drawing_no_norm: 'DWG-001', project_id: 'proj1' },
        welder: { id: 'welder1', stencil: 'L-17', name: 'John', status: 'verified' },
        area: null,
        system: null,
        test_package: null,
        identityDisplay: 'W-047',
      },
      {
        id: 'fw2',
        component_id: 'c2',
        project_id: 'proj1',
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
        created_at: '',
        updated_at: '',
        component: { id: 'c2', identity_key: { weld_number: 'W-003' }, drawing_id: 'd1', type: 'field_weld', percent_complete: 0, current_milestones: {}, area_id: null, system_id: null, test_package_id: null },
        drawing: { id: 'd1', drawing_no_norm: 'DWG-001', project_id: 'proj1' },
        welder: null,
        area: null,
        system: null,
        test_package: null,
        identityDisplay: 'W-003',
      },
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

describe('WeldPlacementLayer — pointer events', () => {
  beforeEach(() => {
    mockCreateMutate.mockReset();
    mockUpdateMutate.mockReset();
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('does not capture pointer events when readOnly=true', () => {
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly />,
      { wrapper },
    );
    const svg = container.querySelector('svg');
    expect(svg?.style.pointerEvents).toBe('none');
  });

  it('captures pointer events when readOnly=false (even when tool inactive) — enables popover + drag', () => {
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly={false} />,
      { wrapper },
    );
    expect(container.querySelector('svg')?.style.pointerEvents).toBe('auto');
  });

  it('captures pointer events when readOnly=false AND tool active', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', hexSize: HEX_SIZE.default, pickedGap: null });
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly={false} />,
      { wrapper },
    );
    expect(container.querySelector('svg')?.style.pointerEvents).toBe('auto');
  });
});

describe('WeldPlacementLayer — create-weld drag', () => {
  beforeEach(() => {
    mockCreateMutate.mockReset();
    mockUpdateMutate.mockReset();
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('on mouseup, calls create mutation with correct args', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', hexSize: HEX_SIZE.default, pickedGap: null });
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
        nextWeldNumber="W-007"
        drawingDefaults={{ spec: 'A106', schedule: '40', material: 'CS' }}
      />,
      { wrapper },
    );
    const svg = container.querySelector('svg')!;
    // Stub getBoundingClientRect so screenToNormalized can do its math
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}) });

    fireEvent.mouseDown(svg, { clientX: 500, clientY: 400, button: 0 });
    fireEvent.mouseMove(svg, { clientX: 600, clientY: 350 });
    fireEvent.mouseUp(svg, { clientX: 600, clientY: 350 });

    expect(mockCreateMutate).toHaveBeenCalledTimes(1);
    const args = mockCreateMutate.mock.calls[0][0];
    expect(args.projectId).toBe('proj1');
    expect(args.drawingId).toBe('d1');
    expect(args.weldNumber).toBe('W-007');
    expect(args.weldType).toBe('BW');
    expect(args.spec).toBe('A106');
    expect(args.schedule).toBe('40');
    expect(args.baseMetal).toBe('CS');
    expect(args.positionX).toBeCloseTo(0.5, 5);
    expect(args.positionY).toBeCloseTo(0.5, 5);
    expect(args.symbolX).toBeCloseTo(0.6, 5);
    expect(args.symbolY).toBeCloseTo(0.4375, 5);
  });

  it('does not fire create mutation when mouseup happens without a prior mousedown (no drag)', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', hexSize: HEX_SIZE.default, pickedGap: null });
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly={false}
        nextWeldNumber="W-001" drawingDefaults={{ spec: null, schedule: null, material: null }}
      />,
      { wrapper },
    );
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.mouseUp(svg, { clientX: 500, clientY: 400 });
    expect(mockCreateMutate).not.toHaveBeenCalled();
  });
});

describe('WeldPlacementLayer — drag-to-reposition', () => {
  beforeEach(() => {
    mockCreateMutate.mockReset();
    mockUpdateMutate.mockReset();
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  function setupSvg(container: HTMLElement) {
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 1000, height: 800,
      right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}),
    });
    return svg;
  }

  it('fires updatePlacement mutation when hexagon is dragged beyond threshold', () => {
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
      />,
      { wrapper },
    );
    const svg = setupSvg(container);

    // Placement p1 has symbol_x=0.6, symbol_y=0.4 → pixel coords (600, 320)
    // Drag the hexagon: mousedown on hexagon group, then move significantly, then mouseup
    const hexagonGroup = container.querySelectorAll('[data-testid="weld-hexagon"]')[0]!.parentElement!;
    fireEvent.mouseDown(hexagonGroup, { clientX: 600, clientY: 320, button: 0 });
    // Move well past threshold (> 2px normalized = > 2 normalized units)
    fireEvent.mouseMove(svg, { clientX: 700, clientY: 250 });
    fireEvent.mouseUp(svg);

    expect(mockUpdateMutate).toHaveBeenCalledTimes(1);
    const args = mockUpdateMutate.mock.calls[0][0];
    expect(args.placementId).toBe('p1');
    expect(args.symbolX).toBeCloseTo(0.7, 5);
    expect(args.symbolY).toBeCloseTo(0.3125, 5);
  });

  it('does NOT fire updatePlacement when hexagon mousedown has no movement (click)', () => {
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
      />,
      { wrapper },
    );
    setupSvg(container);

    const hexagonGroup = container.querySelectorAll('[data-testid="weld-hexagon"]')[0]!.parentElement!;
    // Mousedown and immediate mouseup on the same spot — no movement
    fireEvent.mouseDown(hexagonGroup, { clientX: 600, clientY: 320, button: 0 });
    const svg = container.querySelector('svg')!;
    fireEvent.mouseUp(svg);

    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });

  it('does NOT fire create mutation when hexagon mousedown (stopPropagation prevents create drag)', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', hexSize: HEX_SIZE.default, pickedGap: null });
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
        nextWeldNumber="W-010"
        drawingDefaults={{ spec: null, schedule: null, material: null }}
      />,
      { wrapper },
    );
    const svg = setupSvg(container);

    // Mousedown on hexagon should NOT trigger create drag
    const hexagonGroup = container.querySelectorAll('[data-testid="weld-hexagon"]')[0]!.parentElement!;
    fireEvent.mouseDown(hexagonGroup, { clientX: 600, clientY: 320, button: 0 });
    fireEvent.mouseMove(svg, { clientX: 700, clientY: 250 });
    fireEvent.mouseUp(svg);

    // updatePlacement should be called (reposition drag), not createWeld
    expect(mockUpdateMutate).toHaveBeenCalledTimes(1);
    expect(mockCreateMutate).not.toHaveBeenCalled();
  });

  it('does not start reposition drag when readOnly=true', () => {
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly
      />,
      { wrapper },
    );
    setupSvg(container);

    // In readOnly mode the SVG has pointer-events:none but we can still fireEvent
    const hexagonGroup = container.querySelectorAll('[data-testid="weld-hexagon"]')[0]!.parentElement!;
    const svg = container.querySelector('svg')!;
    fireEvent.mouseDown(hexagonGroup, { clientX: 600, clientY: 320, button: 0 });
    fireEvent.mouseMove(svg, { clientX: 700, clientY: 250 });
    fireEvent.mouseUp(svg);

    expect(mockUpdateMutate).not.toHaveBeenCalled();
  });
});

describe('WeldPlacementLayer — popover', () => {
  beforeEach(() => {
    mockCreateMutate.mockReset();
    mockUpdateMutate.mockReset();
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('renders popover wrappers for each placement when readOnly=false', () => {
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly={false} />,
      { wrapper },
    );
    const popoverWrappers = container.querySelectorAll('[data-testid="popover-wrapper"]');
    expect(popoverWrappers.length).toBe(2);
  });

  it('does NOT render popover wrappers when readOnly=true', () => {
    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={800} readOnly />,
      { wrapper },
    );
    const popoverWrappers = container.querySelectorAll('[data-testid="popover-wrapper"]');
    expect(popoverWrappers.length).toBe(0);
  });

  it('click (no drag) on hexagon opens the popover', () => {
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
      />,
      { wrapper },
    );
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 1000, height: 800,
      right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}),
    });

    // Initially no popovers open
    const popoverWrappers = container.querySelectorAll('[data-testid="popover-wrapper"]');
    expect(popoverWrappers[0]?.getAttribute('data-open')).toBe('false');

    // Click (mousedown + immediate mouseup) on hexagon → opens popover
    const hexagonGroup = container.querySelectorAll('[data-testid="weld-hexagon"]')[0]!.parentElement!;
    fireEvent.mouseDown(hexagonGroup, { clientX: 600, clientY: 320, button: 0 });
    fireEvent.mouseUp(svg);

    // After click the first popover should be open
    expect(container.querySelectorAll('[data-testid="popover-wrapper"]')[0]?.getAttribute('data-open')).toBe('true');
    expect(container.querySelectorAll('[data-testid="popover-content"]').length).toBe(1);
  });

  it('only one popover open at a time', () => {
    const { container } = render(
      <WeldPlacementLayer
        drawingId="d1"
        projectId="proj1"
        canvasWidth={1000}
        canvasHeight={800}
        readOnly={false}
      />,
      { wrapper },
    );
    const svg = container.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 1000, height: 800,
      right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}),
    });

    // Click first hexagon
    const hexGroups = container.querySelectorAll('[data-testid="weld-hexagon"]');
    fireEvent.mouseDown(hexGroups[0]!.parentElement!, { clientX: 600, clientY: 320, button: 0 });
    fireEvent.mouseUp(svg);

    expect(container.querySelectorAll('[data-testid="popover-content"]').length).toBe(1);

    // Click second hexagon — first should close, second opens
    fireEvent.mouseDown(hexGroups[1]!.parentElement!, { clientX: 200, clientY: 160, button: 0 });
    fireEvent.mouseUp(svg);

    expect(container.querySelectorAll('[data-testid="popover-content"]').length).toBe(1);
    const popoverWrappers = container.querySelectorAll('[data-testid="popover-wrapper"]');
    expect(popoverWrappers[0]?.getAttribute('data-open')).toBe('false');
    expect(popoverWrappers[1]?.getAttribute('data-open')).toBe('true');
  });
});

// ---- Helpers used by repair + status tests --------------------------------

/** A minimal placement for fw1 (parent weld). */
const parentPlacement = {
  id: 'p1',
  drawing_id: 'd1',
  project_id: 'proj1',
  target_type: 'field_weld',
  target_id: 'fw-parent',
  position_x: 0.5,
  position_y: 0.5,
  symbol_x: 0.5,
  symbol_y: 0.5,
  shape: 'hexagon-pointy',
  created_at: '',
  updated_at: '',
  created_by: '',
};

/** Factory for a minimal EnrichedFieldWeld */
function makeWeld(overrides: Partial<{
  id: string;
  status: 'active' | 'accepted' | 'rejected';
  nde_required: boolean;
  nde_result: 'PASS' | 'FAIL' | 'PENDING' | null;
  is_repair: boolean;
  original_weld_id: string | null;
  created_at: string;
  weld_number: string;
}> = {}) {
  return {
    id: overrides.id ?? 'fw-parent',
    component_id: 'c1',
    project_id: 'proj1',
    weld_type: 'BW',
    weld_size: null,
    schedule: null,
    base_metal: null,
    spec: null,
    welder_id: null,
    date_welded: null,
    nde_required: overrides.nde_required ?? false,
    nde_type: null,
    nde_result: overrides.nde_result ?? null,
    nde_date: null,
    nde_notes: null,
    status: overrides.status ?? 'active',
    original_weld_id: overrides.original_weld_id ?? null,
    is_repair: overrides.is_repair ?? false,
    is_unplanned: false,
    notes: null,
    created_at: overrides.created_at ?? '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    component: {
      id: 'c1',
      identity_key: { weld_number: overrides.weld_number ?? 'W-001' },
      drawing_id: 'd1',
      type: 'field_weld',
      percent_complete: 0,
      current_milestones: {},
      area_id: null,
      system_id: null,
      test_package_id: null,
    },
    drawing: { id: 'd1', drawing_no_norm: 'DWG-001', project_id: 'proj1' },
    welder: null,
    area: null,
    system: null,
    test_package: null,
    identityDisplay: overrides.weld_number ?? 'W-001',
  };
}

describe('WeldPlacementLayer — repair hexagons', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('renders 3 hexagons for 1 parent + 2 repairs on the same placement', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const parentWeld = makeWeld({ id: 'fw-parent', weld_number: 'W-001' });
    const repair1 = makeWeld({
      id: 'fw-r1',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.1',
      created_at: '2024-01-02T00:00:00Z',
    });
    const repair2 = makeWeld({
      id: 'fw-r2',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.2',
      created_at: '2024-01-03T00:00:00Z',
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentPlacement],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentWeld, repair1, repair2],
      isLoading: false,
      isError: false,
    });

    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    const hexagons = container.querySelectorAll('[data-testid="weld-hexagon"]');
    expect(hexagons.length).toBe(3);
  });

  it('repairs are ordered by created_at: earliest repair gets index=1 (smallest offset)', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const canvasSize = 1000;
    // parent symbol at (0.3, 0.3), dot at (0.5, 0.5) — leader is visible
    // repair1 (earlier): index=1 → symbol at (0.3 + 20/1000, 0.3 + 20/1000) = (0.32, 0.32)
    // repair2 (later):   index=2 → symbol at (0.3 + 40/1000, 0.3 + 40/1000) = (0.34, 0.34)
    const parentSymX = 0.3;
    const parentDotX = 0.5;
    const expectedParentLineX2 = parentSymX * canvasSize; // 300
    const expectedR1SymX = (parentSymX + REPAIR_OFFSET_PX / canvasSize) * canvasSize; // 320
    const expectedR2SymX = (parentSymX + (REPAIR_OFFSET_PX * 2) / canvasSize) * canvasSize; // 340

    const placementWithOffset = {
      ...parentPlacement,
      position_x: parentDotX,
      position_y: parentDotX,
      symbol_x: parentSymX,
      symbol_y: parentSymX,
    };

    const parentWeld = makeWeld({ id: 'fw-parent', weld_number: 'W-001' });
    const repair1 = makeWeld({
      id: 'fw-r1',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.1',
      created_at: '2024-01-02T00:00:00Z', // earlier → index=1
    });
    const repair2 = makeWeld({
      id: 'fw-r2',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.2',
      created_at: '2024-01-03T00:00:00Z', // later → index=2
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [placementWithOffset],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentWeld, repair1, repair2],
      isLoading: false,
      isError: false,
    });

    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={canvasSize} canvasHeight={canvasSize} />,
      { wrapper },
    );

    // Collect all leader line x2 values
    const lines = container.querySelectorAll('line');
    const lineX2s = Array.from(lines).map((l) => Number(l.getAttribute('x2')));

    // Parent line ends at 300, repair1 (earliest, index=1) at 320, repair2 (later, index=2) at 340
    expect(lineX2s).toContain(expectedParentLineX2);
    expect(lineX2s).toContain(expectedR1SymX);
    expect(lineX2s).toContain(expectedR2SymX);
  });

  it('repair hexagons show the REPAIR weld number (not parent)', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const parentWeld = makeWeld({ id: 'fw-parent', weld_number: 'W-001' });
    const repair1 = makeWeld({
      id: 'fw-r1',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.1',
      created_at: '2024-01-02T00:00:00Z',
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentPlacement],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentWeld, repair1],
      isLoading: false,
      isError: false,
    });

    render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    // WeldHexagon strips "W-" prefix and leading zeros, so "W-001.1" -> "1.1"
    expect(screen.getByText('1.1')).toBeInTheDocument();
    // Parent shows "1"
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('repair hexagons render with popover wrappers in non-readOnly mode', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const parentWeld = makeWeld({ id: 'fw-parent', weld_number: 'W-001' });
    const repair1 = makeWeld({
      id: 'fw-r1',
      is_repair: true,
      original_weld_id: 'fw-parent',
      weld_number: 'W-001.1',
      created_at: '2024-01-02T00:00:00Z',
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentPlacement],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [parentWeld, repair1],
      isLoading: false,
      isError: false,
    });

    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} readOnly={false} />,
      { wrapper },
    );

    // 2 hexagons (parent + repair), both in popover wrappers
    const popoverWrappers = container.querySelectorAll('[data-testid="popover-wrapper"]');
    expect(popoverWrappers.length).toBe(2);
  });
});

describe('WeldPlacementLayer — computeWeldStatus wiring', () => {
  it('uses computeWeldStatus to set status: pending_nde for nde_required + no result', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const pendingWeld = makeWeld({
      id: 'fw-pending',
      weld_number: 'W-010',
      nde_required: true,
      nde_result: null,
      status: 'active',
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [{
        ...parentPlacement,
        id: 'p-pending',
        target_id: 'fw-pending',
      }],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [pendingWeld],
      isLoading: false,
      isError: false,
    });

    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    // STATUS_COLORS.pending_nde.hex = '#D97706' (amber) is used as stroke on the polygon
    const polygon = container.querySelector('polygon');
    expect(polygon?.getAttribute('stroke')).toBe('#D97706');
  });

  it('uses computeWeldStatus to set status: accepted for accepted weld', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const acceptedWeld = makeWeld({
      id: 'fw-accepted',
      weld_number: 'W-020',
      status: 'accepted',
    });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [{
        ...parentPlacement,
        id: 'p-accepted',
        target_id: 'fw-accepted',
      }],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [acceptedWeld],
      isLoading: false,
      isError: false,
    });

    const { container } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    // STATUS_COLORS.accepted.hex = '#16A34A' (green)
    const polygon = container.querySelector('polygon');
    expect(polygon?.getAttribute('stroke')).toBe('#16A34A');
  });
});

describe('WeldPlacementLayer — welder stencil live data', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('renders no stencil text when weld has welder: null', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const weldNoWelder = makeWeld({ id: 'fw-no-welder', weld_number: 'W-005' });

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [{ ...parentPlacement, target_id: 'fw-no-welder' }],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [weldNoWelder],
      isLoading: false,
      isError: false,
    });

    render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    // weld number "W-005" → displays as "5"
    expect(screen.getByText('5')).toBeInTheDocument();
    // stencil text element should NOT be in the document
    const stencilTexts = screen.queryAllByText(/^[A-Z]-\d+$/);
    expect(stencilTexts.length).toBe(0);
  });

  it('renders the stencil text when weld has a welder assigned', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const weldWithWelder = {
      ...makeWeld({ id: 'fw-with-welder', weld_number: 'W-042' }),
      welder: { id: 'w1', stencil: 'A-99', name: 'Jane', status: 'verified' },
    };

    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [{ ...parentPlacement, target_id: 'fw-with-welder' }],
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: [weldWithWelder],
      isLoading: false,
      isError: false,
    });

    render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    expect(screen.getByText('A-99')).toBeInTheDocument();
  });

  it('hexagon stencil updates live when useFieldWelds returns a new welder after assignment', async () => {
    const { useDrawingPlacements } = await import('@/hooks/useDrawingPlacements');
    const { useFieldWelds } = await import('@/hooks/useFieldWelds');

    const placement = [{ ...parentPlacement, target_id: 'fw-live' }];

    const weldNoWelder = makeWeld({ id: 'fw-live', weld_number: 'W-088' });
    const weldWithWelder = {
      ...makeWeld({ id: 'fw-live', weld_number: 'W-088' }),
      welder: { id: 'w2', stencil: 'L-17', name: 'Bob', status: 'verified' },
    };

    // First render: no welder assigned
    (useDrawingPlacements as ReturnType<typeof vi.fn>).mockReturnValue({
      data: placement,
      isLoading: false,
      isError: false,
    });
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValue({
      data: [weldNoWelder],
      isLoading: false,
      isError: false,
    });

    const { rerender } = render(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
      { wrapper },
    );

    expect(screen.queryByText('L-17')).toBeNull();

    // Simulate useUpdateWelderAssignment succeeding: useFieldWelds now returns the weld with welder
    (useFieldWelds as ReturnType<typeof vi.fn>).mockReturnValue({
      data: [weldWithWelder],
      isLoading: false,
      isError: false,
    });

    rerender(
      <WeldPlacementLayer drawingId="d1" projectId="proj1" canvasWidth={1000} canvasHeight={1000} />,
    );

    expect(screen.getByText('L-17')).toBeInTheDocument();
  });
});
