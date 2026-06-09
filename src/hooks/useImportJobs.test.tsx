import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  useCreateImportJob,
  useUpdateImportJob,
  useIncompleteImportJobs,
} from './useImportJobs';

const JOB_ROW = {
  id: 'job-1',
  project_id: 'proj-1',
  file_path: 'proj-1/combined.pdf',
  file_name: 'combined.pdf',
  total_pages: 55,
  pages_done: 20,
  status: 'processing',
  created_by: 'user-1',
  created_at: '2026-06-09T20:02:00Z',
  updated_at: '2026-06-09T20:08:00Z',
};

const single = vi.fn();
const insertSelect = vi.fn(() => ({ single }));
const insert = vi.fn(() => ({ select: insertSelect }));
const updateEq = vi.fn();
const update = vi.fn(() => ({ eq: updateEq }));
const selectChain = {
  eq: vi.fn(),
  order: vi.fn(),
};
const select = vi.fn(() => selectChain);

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({ insert, update, select })),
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
  // re-wire chains after clearAllMocks
  insertSelect.mockReturnValue({ single });
  insert.mockReturnValue({ select: insertSelect });
  update.mockReturnValue({ eq: updateEq });
  select.mockReturnValue(selectChain);
  selectChain.eq.mockReturnValue(selectChain);
  selectChain.order.mockResolvedValue({ data: [JOB_ROW], error: null });
});

describe('useCreateImportJob', () => {
  it('inserts a manifest row and returns it', async () => {
    single.mockResolvedValue({ data: JOB_ROW, error: null });

    const { result } = renderHook(() => useCreateImportJob(), { wrapper: createWrapper() });
    const job = await result.current.mutateAsync({
      projectId: 'proj-1',
      filePath: 'proj-1/combined.pdf',
      fileName: 'combined.pdf',
      totalPages: 55,
      userId: 'user-1',
    });

    expect(insert).toHaveBeenCalledWith({
      project_id: 'proj-1',
      file_path: 'proj-1/combined.pdf',
      file_name: 'combined.pdf',
      total_pages: 55,
      created_by: 'user-1',
    });
    expect(job.id).toBe('job-1');
  });

  it('throws on insert error', async () => {
    single.mockResolvedValue({ data: null, error: { message: 'nope' } });

    const { result } = renderHook(() => useCreateImportJob(), { wrapper: createWrapper() });
    await expect(
      result.current.mutateAsync({
        projectId: 'proj-1',
        filePath: 'p',
        fileName: 'f',
        totalPages: 1,
        userId: 'u',
      }),
    ).rejects.toThrow('nope');
  });
});

describe('useUpdateImportJob', () => {
  it('updates pages_done without touching trigger-maintained updated_at', async () => {
    updateEq.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useUpdateImportJob(), { wrapper: createWrapper() });
    await result.current.mutateAsync({ jobId: 'job-1', projectId: 'proj-1', pagesDone: 21 });

    expect(update).toHaveBeenCalledWith({ pages_done: 21 });
    expect(updateEq).toHaveBeenCalledWith('id', 'job-1');
  });

  it('passes status when provided', async () => {
    updateEq.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useUpdateImportJob(), { wrapper: createWrapper() });
    await result.current.mutateAsync({ jobId: 'job-1', projectId: 'proj-1', status: 'completed' });

    expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
  });
});

describe('useIncompleteImportJobs', () => {
  it('queries processing jobs for the project', async () => {
    const { result } = renderHook(() => useIncompleteImportJobs('proj-1'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([JOB_ROW]);
    expect(selectChain.eq).toHaveBeenCalledWith('project_id', 'proj-1');
    expect(selectChain.eq).toHaveBeenCalledWith('status', 'processing');
  });

  it('is disabled without a projectId', () => {
    const { result } = renderHook(() => useIncompleteImportJobs(''), {
      wrapper: createWrapper(),
    });
    expect(result.current.fetchStatus).toBe('idle');
  });
});
