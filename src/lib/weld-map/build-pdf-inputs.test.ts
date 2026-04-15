import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildWeldMapDrawingInputs } from './build-pdf-inputs';
import type { EnrichedFieldWeld } from '@/hooks/useFieldWelds';
import type { Placement } from '@/hooks/useDrawingPlacements';

// The global setup mocks @/lib/supabase, but we need to configure createSignedUrl per test.
// We re-import the mock after setting it up.
import { supabase } from '@/lib/supabase';

const mockCreateSignedUrl = vi.fn();

beforeEach(() => {
  // Wire up createSignedUrl on the storage mock from global setup
  vi.mocked(supabase.storage.from).mockReturnValue({
    upload: vi.fn(),
    download: vi.fn(),
    remove: vi.fn(),
    createSignedUrl: mockCreateSignedUrl,
  } as unknown as ReturnType<typeof supabase.storage.from>);

  mockCreateSignedUrl.mockResolvedValue({
    data: { signedUrl: 'https://storage.example.com/signed' },
    error: null,
  });
});

function makeDrawing(overrides: Partial<{ id: string; file_path: string | null; drawing_no_raw: string }> = {}) {
  return {
    id: 'drawing-1',
    file_path: 'projects/abc/drawing-1.pdf',
    drawing_no_raw: 'DWG-001',
    drawing_no_norm: 'DWG-001',
    project_id: 'project-1',
    title: null,
    rev: null,
    spec: null,
    is_retired: false,
    retire_reason: null,
    created_at: '2024-01-01T00:00:00Z',
    created_by: 'user-1',
    ...overrides,
  };
}

function makePlacement(overrides: Partial<Placement> = {}): Placement {
  return {
    id: 'placement-1',
    drawing_id: 'drawing-1',
    project_id: 'project-1',
    target_id: 'weld-1',
    target_type: 'field_weld',
    position_x: 0.5,
    position_y: 0.5,
    symbol_x: 0.6,
    symbol_y: 0.4,
    shape: 'hexagon',
    created_at: '2024-01-01T00:00:00Z',
    created_by: 'user-1',
    updated_at: '2024-01-01T00:00:00Z',
    ...overrides,
  };
}

function makeWeld(overrides: Partial<EnrichedFieldWeld> = {}): EnrichedFieldWeld {
  return {
    id: 'weld-1',
    component_id: 'comp-1',
    project_id: 'project-1',
    weld_type: 'BW',
    weld_size: null,
    schedule: null,
    base_metal: null,
    spec: null,
    welder_id: 'welder-1',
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
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    component: {
      id: 'comp-1',
      drawing_id: 'drawing-1',
      type: 'field_weld',
      identity_key: { weld_number: 'W-001' },
      percent_complete: 0,
      current_milestones: {},
      area_id: null,
      system_id: null,
      test_package_id: null,
    },
    drawing: {
      id: 'drawing-1',
      drawing_no_norm: 'DWG-001',
      project_id: 'project-1',
    },
    welder: { id: 'welder-1', stencil: 'L-17', name: 'Larry', status: 'verified' },
    area: null,
    system: null,
    test_package: null,
    identityDisplay: 'W-001',
    ...overrides,
  };
}

describe('buildWeldMapDrawingInputs', () => {
  it('builds inputs for a drawing with placements matched to welds', async () => {
    const drawings = [makeDrawing()];
    const placements = [makePlacement()];
    const welds = [makeWeld()];

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result).toHaveLength(1);
    const input = result[0]!;
    expect(input.label).toBe('DWG-001');
    expect(input.sourcePdfUrl).toBe('https://storage.example.com/signed');
    expect(input.placements).toHaveLength(1);
    expect(input.placements[0]!.weldNumber).toBe('W-001');
    expect(input.placements[0]!.welderStencil).toBe('L-17');
    expect(input.placements[0]!.status).toBe('active');
  });

  it('skips placements whose weld is not found (orphans)', async () => {
    const drawings = [makeDrawing()];
    const placements = [makePlacement({ target_id: 'non-existent-weld' })];
    const welds = [makeWeld()]; // weld-1 exists but placement targets a different id

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result).toHaveLength(1);
    expect(result[0]!.placements).toHaveLength(0); // orphan skipped
  });

  it('groups placements by drawing_id', async () => {
    const drawings = [
      makeDrawing({ id: 'drawing-1', drawing_no_raw: 'DWG-001', file_path: 'path-1.pdf' }),
      makeDrawing({ id: 'drawing-2', drawing_no_raw: 'DWG-002', file_path: 'path-2.pdf' }),
    ];
    const placements = [
      makePlacement({ id: 'p1', drawing_id: 'drawing-1', target_id: 'weld-1' }),
      makePlacement({ id: 'p2', drawing_id: 'drawing-2', target_id: 'weld-2' }),
    ];
    const welds = [
      makeWeld({ id: 'weld-1', component: { id: 'comp-1', drawing_id: 'drawing-1', type: 'field_weld', identity_key: { weld_number: 'W-001' }, percent_complete: 0, current_milestones: {}, area_id: null, system_id: null, test_package_id: null }, welder: { id: 'welder-1', stencil: 'A', name: 'Alice', status: 'verified' } }),
      makeWeld({ id: 'weld-2', component: { id: 'comp-2', drawing_id: 'drawing-2', type: 'field_weld', identity_key: { weld_number: 'W-002' }, percent_complete: 0, current_milestones: {}, area_id: null, system_id: null, test_package_id: null }, welder: null }),
    ];

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result).toHaveLength(2);
    const d1 = result.find(r => r.label === 'DWG-001')!;
    const d2 = result.find(r => r.label === 'DWG-002')!;
    expect(d1.placements).toHaveLength(1);
    expect(d1.placements[0]!.weldNumber).toBe('W-001');
    expect(d2.placements).toHaveLength(1);
    expect(d2.placements[0]!.weldNumber).toBe('W-002');
    expect(d2.placements[0]!.welderStencil).toBe(''); // no welder
  });

  it('skips drawings with no file_path and logs a warning', async () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const drawings = [makeDrawing({ file_path: null })];
    const placements = [makePlacement()];
    const welds = [makeWeld()];

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result).toHaveLength(0);
    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('no file_path'), expect.any(String));
    consoleSpy.mockRestore();
  });

  it('returns correct status via computeWeldStatus', async () => {
    const drawings = [makeDrawing()];
    const placements = [makePlacement()];
    const welds = [
      makeWeld({ status: 'active', nde_required: true, nde_result: null }),
    ];

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result[0]!.placements[0]!.status).toBe('pending_nde');
  });

  it('calls createSignedUrl with the drawing file_path', async () => {
    const drawings = [makeDrawing({ file_path: 'projects/abc/my-drawing.pdf' })];
    const placements = [makePlacement()];
    const welds = [makeWeld()];

    await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(supabase.storage.from).toHaveBeenCalledWith('drawing-pdfs');
    expect(mockCreateSignedUrl).toHaveBeenCalledWith('projects/abc/my-drawing.pdf', 3600);
  });

  it('skips drawing if createSignedUrl returns an error', async () => {
    const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockCreateSignedUrl.mockResolvedValueOnce({ data: null, error: { message: 'access denied' } });

    const drawings = [makeDrawing()];
    const placements = [makePlacement()];
    const welds = [makeWeld()];

    const result = await buildWeldMapDrawingInputs({ drawings, placements, welds });

    expect(result).toHaveLength(0);
    expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('signed URL'), expect.any(String));
    consoleSpy.mockRestore();
  });
});
