import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { IncompleteImportBanner } from './IncompleteImportBanner';
import type { ImportJob } from '@/hooks/useImportJobs';

const { resumeMutate, updateMutate, mockJobs } = vi.hoisted(() => ({
  resumeMutate: vi.fn(),
  updateMutate: vi.fn(),
  mockJobs: { current: [] as unknown[] },
}));

vi.mock('@/hooks/useImportJobs', () => ({
  useIncompleteImportJobs: () => ({ data: mockJobs.current }),
  useResumeImportJob: () => ({ mutate: resumeMutate, isPending: false }),
  useUpdateImportJob: () => ({ mutate: updateMutate }),
}));

function staleJob(overrides: Partial<ImportJob> = {}): ImportJob {
  return {
    id: 'job-1',
    project_id: 'proj-1',
    file_path: 'proj-1/combined.pdf',
    file_name: 'combined.pdf',
    total_pages: 55,
    pages_done: 20,
    status: 'processing',
    created_by: 'user-1',
    created_at: '2026-06-09T19:00:00Z',
    updated_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(), // 10 min stale
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockJobs.current = [];
});

describe('IncompleteImportBanner', () => {
  it('renders nothing when there are no stale jobs', () => {
    const { container } = render(<IncompleteImportBanner projectId="proj-1" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for a job that updated recently (still actively running)', () => {
    mockJobs.current = [staleJob({ updated_at: new Date().toISOString() })];
    const { container } = render(<IncompleteImportBanner projectId="proj-1" />);
    expect(container.firstChild).toBeNull();
  });

  it('shows file name and progress for a stale incomplete job', () => {
    mockJobs.current = [staleJob()];
    render(<IncompleteImportBanner projectId="proj-1" />);

    expect(screen.getByText(/combined\.pdf/)).toBeInTheDocument();
    expect(screen.getByText(/20 of 55 pages processed/i)).toBeInTheDocument();
  });

  it('Resume re-dispatches the job', () => {
    const job = staleJob();
    mockJobs.current = [job];
    render(<IncompleteImportBanner projectId="proj-1" />);

    fireEvent.click(screen.getByRole('button', { name: /resume/i }));
    expect(resumeMutate).toHaveBeenCalledWith(job, expect.anything());
  });

  it('Dismiss cancels the job', () => {
    mockJobs.current = [staleJob()];
    render(<IncompleteImportBanner projectId="proj-1" />);

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(updateMutate).toHaveBeenCalledWith(
      expect.objectContaining({ jobId: 'job-1', status: 'cancelled' }),
    );
  });
});
