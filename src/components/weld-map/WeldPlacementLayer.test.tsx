import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { WeldPlacementLayer } from './WeldPlacementLayer';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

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
    useWeldMapToolStore.setState({ isActive: false, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: true, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: false, hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('on mouseup, calls create mutation with correct args', () => {
    useWeldMapToolStore.setState({ isActive: true, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: true, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: false, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: true, hexSize: HEX_SIZE.default, pickedGap: null });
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
    useWeldMapToolStore.setState({ isActive: false, hexSize: HEX_SIZE.default, pickedGap: null });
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
