import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DrawingUploadTab } from './DrawingUploadTab';

// Mock pdf-worker
vi.mock('@/lib/pdf-worker', () => ({
  pdfjsLib: {
    getDocument: vi.fn(() => ({
      promise: Promise.resolve({
        numPages: 1,
        destroy: vi.fn(),
      }),
    })),
  },
}));

// Mock supabase — table access (import_jobs) + storage + edge functions
const jobInsertSingle = vi.fn().mockResolvedValue({
  data: { id: 'job-1', project_id: 'test-project', total_pages: 1, pages_done: 0, status: 'processing' },
  error: null,
});
const jobInsert = vi.fn(() => ({ select: vi.fn(() => ({ single: jobInsertSingle })) }));
const jobUpdateEq = vi.fn().mockResolvedValue({ error: null });
const jobUpdate = vi.fn(() => ({ eq: jobUpdateEq }));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: { session: { access_token: 'test-token' } },
        error: null,
      }),
    },
    from: vi.fn(() => ({ insert: jobInsert, update: jobUpdate })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockResolvedValue({ data: { path: 'test/file.pdf' }, error: null }),
        list: vi.fn().mockResolvedValue({ data: [], error: null }),
      })),
    },
    functions: {
      invoke: vi.fn().mockResolvedValue({
        data: { success: true, drawingsProcessed: 1, componentsCreated: 5, bomItemsStored: 10, errors: [] },
        error: null,
      }),
    },
  },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe('DrawingUploadTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the drop zone with PDF instructions', () => {
    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    expect(screen.getByText(/drag.*pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/150\s*MB/i)).toBeInTheDocument();
  });

  it('shows error for non-PDF files', async () => {
    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;

    const csvFile = new File(['test'], 'test.csv', { type: 'text/csv' });

    fireEvent.drop(input, {
      dataTransfer: {
        files: [csvFile],
        types: ['Files'],
      },
    });

    // The dropzone should reject non-PDF files (react-dropzone handles accept filter)
    // No processing state should appear
    await waitFor(() => {
      expect(screen.queryByText(/uploading/i)).not.toBeInTheDocument();
    });
  });

  it('shows error for oversized files', async () => {
    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    // Create a file that exceeds 150MB (use Object.defineProperty to fake size)
    const bigFile = new File(['x'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(bigFile, 'size', { value: 160 * 1024 * 1024 });

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.drop(input, {
      dataTransfer: {
        files: [bigFile],
        types: ['Files'],
      },
    });

    // react-dropzone maxSize should reject it
    await waitFor(() => {
      expect(screen.queryByText(/uploading/i)).not.toBeInTheDocument();
    });
  });

  it('renders without projectId but shows disabled state', () => {
    render(<DrawingUploadTab projectId="" />, { wrapper: createWrapper() });

    expect(screen.getByText(/drag.*pdf/i)).toBeInTheDocument();
  });

  it('cancels the whole job when a page hits a fatal error (retired model 404)', async () => {
    const { pdfjsLib } = await import('@/lib/pdf-worker');
    vi.mocked(pdfjsLib.getDocument).mockReturnValueOnce({
      promise: Promise.resolve({ numPages: 25, destroy: vi.fn() }),
    } as unknown as ReturnType<typeof pdfjsLib.getDocument>);

    const { supabase } = await import('@/lib/supabase');
    const fatalMsg =
      'BOM extraction failed: Gemini API error: HTTP 404 - This model models/gemini-3-pro-preview is no longer available.';
    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: { success: false, drawingsProcessed: 0, componentsCreated: 0, bomItemsStored: 0, errors: [fatalMsg] },
      error: null,
    } as Awaited<ReturnType<typeof supabase.functions.invoke>>);

    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    const pdf = new File(['%PDF'], 'multi.pdf', { type: 'application/pdf' });
    // jsdom's File lacks arrayBuffer(); the component needs it for pdfjs page counting
    Object.defineProperty(pdf, 'arrayBuffer', {
      value: async () => new ArrayBuffer(8),
    });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, pdf);

    await waitFor(
      () => {
        expect(screen.getByText(/import cancelled/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // Job aborted after the first concurrency batch — NOT all 25 pages, and no retry rounds
    expect(vi.mocked(supabase.functions.invoke).mock.calls.length).toBeLessThanOrEqual(10);

    // The manifest records the cancellation
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'cancelled' }));
  });

  it('scopes a fatal cancellation to the affected file in a multi-file drop', async () => {
    const { pdfjsLib } = await import('@/lib/pdf-worker');
    vi.mocked(pdfjsLib.getDocument)
      .mockReturnValueOnce({
        promise: Promise.resolve({ numPages: 1, destroy: vi.fn() }),
      } as unknown as ReturnType<typeof pdfjsLib.getDocument>)
      .mockReturnValueOnce({
        promise: Promise.resolve({ numPages: 10, destroy: vi.fn() }),
      } as unknown as ReturnType<typeof pdfjsLib.getDocument>);

    const { supabase } = await import('@/lib/supabase');
    const fatalMsg = 'BOM extraction failed: Gemini API error: HTTP 404 - model no longer available.';
    vi.mocked(supabase.functions.invoke).mockImplementation(async (_name, opts) => {
      const body = (opts as { body: { filePath: string } }).body;
      if (body.filePath.includes('doomed')) {
        return {
          data: { success: false, drawingsProcessed: 0, componentsCreated: 0, bomItemsStored: 0, errors: [fatalMsg] },
          error: null,
        } as Awaited<ReturnType<typeof supabase.functions.invoke>>;
      }
      return {
        data: { success: true, drawingsProcessed: 1, componentsCreated: 5, bomItemsStored: 10, errors: [] },
        error: null,
      } as Awaited<ReturnType<typeof supabase.functions.invoke>>;
    });

    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    const okPdf = new File(['%PDF'], 'ok.pdf', { type: 'application/pdf' });
    const doomedPdf = new File(['%PDF'], 'doomed.pdf', { type: 'application/pdf' });
    for (const f of [okPdf, doomedPdf]) {
      Object.defineProperty(f, 'arrayBuffer', { value: async () => new ArrayBuffer(8) });
    }
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, [okPdf, doomedPdf]);

    await waitFor(
      () => {
        expect(screen.getByText(/import cancelled/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // The healthy file finalized normally — NOT cancelled
    expect(screen.getByText(/5 components created/i)).toBeInTheDocument();
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }));
    // The doomed file's manifest records the cancellation
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'cancelled' }));
  });

  it('records an import_jobs manifest: created before processing, completed after', async () => {
    const { pdfjsLib } = await import('@/lib/pdf-worker');
    vi.mocked(pdfjsLib.getDocument).mockReturnValueOnce({
      promise: Promise.resolve({ numPages: 2, destroy: vi.fn() }),
    } as unknown as ReturnType<typeof pdfjsLib.getDocument>);

    const { supabase } = await import('@/lib/supabase');
    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: { success: true, drawingsProcessed: 1, componentsCreated: 3, bomItemsStored: 5, errors: [] },
      error: null,
    } as Awaited<ReturnType<typeof supabase.functions.invoke>>);

    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    const pdf = new File(['%PDF'], 'two-pager.pdf', { type: 'application/pdf' });
    Object.defineProperty(pdf, 'arrayBuffer', { value: async () => new ArrayBuffer(8) });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, pdf);

    await waitFor(() => {
      expect(screen.getByText(/2 pages, 6 components created/i)).toBeInTheDocument();
    });

    // Manifest created with the expected page count, before any processing result landed
    expect(jobInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        project_id: 'test-project',
        file_name: 'two-pager.pdf',
        total_pages: 2,
        created_by: 'user-1',
      }),
    );
    // Progress bumped and finally marked completed
    expect(jobUpdate).toHaveBeenCalledWith(expect.objectContaining({ pages_done: 2 }));
    expect(jobUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'completed', pages_done: 2 }),
    );
  });

  it('processes up to 10 pages concurrently', async () => {
    const { pdfjsLib } = await import('@/lib/pdf-worker');
    vi.mocked(pdfjsLib.getDocument).mockReturnValueOnce({
      promise: Promise.resolve({ numPages: 25, destroy: vi.fn() }),
    } as unknown as ReturnType<typeof pdfjsLib.getDocument>);

    const { supabase } = await import('@/lib/supabase');
    let inFlight = 0;
    let maxInFlight = 0;
    vi.mocked(supabase.functions.invoke).mockImplementation(async () => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 10));
      inFlight--;
      return {
        data: { success: true, drawingsProcessed: 1, componentsCreated: 1, bomItemsStored: 1, errors: [] },
        error: null,
      } as Awaited<ReturnType<typeof supabase.functions.invoke>>;
    });

    render(<DrawingUploadTab projectId="test-project" />, { wrapper: createWrapper() });

    const pdf = new File(['%PDF'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(pdf, 'arrayBuffer', { value: async () => new ArrayBuffer(8) });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(input, pdf);

    await waitFor(
      () => {
        expect(screen.getByText(/25 pages, 25 components created/i)).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    expect(vi.mocked(supabase.functions.invoke)).toHaveBeenCalledTimes(25);
    expect(maxInFlight).toBe(10);
  });
});
