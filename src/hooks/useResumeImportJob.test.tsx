import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useResumeImportJob } from './useImportJobs';
import type { ImportJob } from './useImportJobs';

const JOB: ImportJob = {
  id: 'job-1',
  project_id: 'proj-1',
  file_path: 'proj-1/combined.pdf',
  file_name: 'combined.pdf',
  total_pages: 4,
  pages_done: 2,
  status: 'processing',
  created_by: 'user-1',
  created_at: '2026-06-09T20:02:00Z',
  updated_at: '2026-06-09T20:08:00Z',
};

// Drawings already produced by the dead run: page 1 complete, page 2 error.
// Pages 3 and 4 were never attempted.
const DRAWING_ROWS = [
  { id: 'd1', source_page: 1, processing_status: 'complete' },
  { id: 'd2', source_page: 2, processing_status: 'error' },
];

const { drawingsEq2, drawingsEq1, drawingsSelect, jobUpdateEq, jobUpdate, invoke } = vi.hoisted(() => {
  const drawingsEq2 = vi.fn();
  const drawingsEq1 = vi.fn(() => ({ eq: drawingsEq2 }));
  const drawingsSelect = vi.fn(() => ({ eq: drawingsEq1 }));
  const jobUpdateEq = vi.fn();
  const jobUpdate = vi.fn(() => ({ eq: jobUpdateEq }));
  const invoke = vi.fn();
  return { drawingsEq2, drawingsEq1, drawingsSelect, jobUpdateEq, jobUpdate, invoke };
});

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn((table: string) =>
      table === 'drawings' ? { select: drawingsSelect } : { update: jobUpdate },
    ),
    functions: { invoke },
  },
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  drawingsEq2.mockResolvedValue({ data: DRAWING_ROWS, error: null });
  drawingsEq1.mockReturnValue({ eq: drawingsEq2 });
  drawingsSelect.mockReturnValue({ eq: drawingsEq1 });
  jobUpdate.mockReturnValue({ eq: jobUpdateEq });
  jobUpdateEq.mockResolvedValue({ error: null });
  invoke.mockResolvedValue({
    data: { success: true, drawingsProcessed: 1, componentsCreated: 2, bomItemsStored: 3, errors: [] },
    error: null,
  });
});

describe('useResumeImportJob', () => {
  it('re-dispatches only missing and errored pages, then marks the job completed', async () => {
    const { result } = renderHook(() => useResumeImportJob(), { wrapper: createWrapper() });

    const summary = await result.current.mutateAsync(JOB);

    // Pages 2 (errored), 3 and 4 (never attempted) — NOT page 1 (complete)
    const dispatchedPages = invoke.mock.calls.map(
      (c) => (c[1] as { body: { pageNumber: number } }).body.pageNumber,
    );
    expect(dispatchedPages.sort()).toEqual([2, 3, 4]);

    expect(summary.attempted).toBe(3);
    expect(summary.succeeded).toBe(3);

    // Job marked completed
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('marks the job completed without dispatching when nothing is missing', async () => {
    drawingsEq2.mockResolvedValue({
      data: [
        { id: 'd1', source_page: 1, processing_status: 'complete' },
        { id: 'd2', source_page: 2, processing_status: 'complete' },
        { id: 'd3', source_page: 3, processing_status: 'complete' },
        { id: 'd4', source_page: 4, processing_status: 'complete' },
      ],
      error: null,
    });

    const { result } = renderHook(() => useResumeImportJob(), { wrapper: createWrapper() });
    const summary = await result.current.mutateAsync(JOB);

    expect(invoke).not.toHaveBeenCalled();
    expect(summary.attempted).toBe(0);
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('keeps the job processing when some resumed pages fail', async () => {
    invoke.mockResolvedValue({
      data: { success: false, drawingsProcessed: 0, componentsCreated: 0, bomItemsStored: 0, errors: ['boom'] },
      error: null,
    });

    const { result } = renderHook(() => useResumeImportJob(), { wrapper: createWrapper() });
    const summary = await result.current.mutateAsync(JOB);

    expect(summary.succeeded).toBe(0);
    expect(summary.failed).toBe(3);
    // Not marked completed — still resumable
    expect(jobUpdate).not.toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });

  it('re-dispatches up to 5 pages concurrently', async () => {
    // Nothing attempted yet — all 12 pages are resume targets
    drawingsEq2.mockResolvedValue({ data: [], error: null });

    let inFlight = 0;
    let maxInFlight = 0;
    invoke.mockImplementation(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 10));
      inFlight--;
      return {
        data: { success: true, drawingsProcessed: 1, componentsCreated: 0, bomItemsStored: 0, errors: [] },
        error: null,
      };
    });

    const bigJob: ImportJob = { ...JOB, total_pages: 12, pages_done: 0 };
    const { result } = renderHook(() => useResumeImportJob(), { wrapper: createWrapper() });
    await result.current.mutateAsync(bigJob);

    expect(invoke).toHaveBeenCalledTimes(12);
    expect(maxInFlight).toBe(5);
  });
});
