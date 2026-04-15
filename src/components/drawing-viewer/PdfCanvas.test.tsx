import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { PdfCanvas } from './PdfCanvas';

// Shared mock page returned by the resolving mock
const mockPage = {
  getViewport: vi.fn(() => ({ width: 800, height: 600, scale: 1 })),
  render: vi.fn(() => ({ promise: Promise.resolve() })),
  cleanup: vi.fn(),
};

const mockDocResolved = {
  numPages: 1,
  getPage: vi.fn(() => Promise.resolve(mockPage)),
  destroy: vi.fn(),
};

// The getDocument spy — tests can control whether it resolves or hangs
const getDocumentSpy = vi.fn();

vi.mock('@/lib/pdf-worker', () => ({
  pdfjsLib: {
    getDocument: (...args: unknown[]) => getDocumentSpy(...args),
  },
}));

// --- Existing tests (loading state — getDocument never resolves) ---
describe('PdfCanvas', () => {
  beforeEach(() => {
    // Default: never resolves → stays in loading state
    getDocumentSpy.mockReturnValue({
      promise: new Promise(() => {
        // intentionally never resolves
      }),
      destroy: vi.fn(),
    });
  });

  it('renders loading state when URL is provided', () => {
    render(
      <PdfCanvas
        fileUrl="https://example.com/test.pdf"
        currentPage={1}
        onPageChange={vi.fn()}
        onPageCountChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it('renders container when fileUrl is empty', () => {
    render(
      <PdfCanvas
        fileUrl=""
        currentPage={1}
        onPageChange={vi.fn()}
        onPageCountChange={vi.fn()}
      />,
    );

    expect(document.querySelector('[data-testid="pdf-canvas-container"]')).toBeInTheDocument();
    // No loading state when no URL
    expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
  });
});

// --- Overlay slot tests (getDocument resolves with mock page) ---
describe('PdfCanvas overlay slot', () => {
  beforeEach(() => {
    mockPage.getViewport.mockReturnValue({ width: 800, height: 600, scale: 1 });
    mockPage.render.mockReturnValue({ promise: Promise.resolve() });
    mockDocResolved.getPage.mockResolvedValue(mockPage);

    getDocumentSpy.mockReturnValue({
      promise: Promise.resolve(mockDocResolved),
      destroy: vi.fn(),
    });
  });

  it('renders the overlay when renderOverlay is provided', async () => {
    render(
      <PdfCanvas
        fileUrl="/fake.pdf"
        currentPage={1}
        onPageChange={vi.fn()}
        onPageCountChange={vi.fn()}
        renderOverlay={() => <div data-testid="ov" />}
      />,
    );
    await screen.findByTestId('pdf-overlay');
    expect(screen.getByTestId('ov')).toBeInTheDocument();
  });

  it('does not render overlay when renderOverlay is not provided', async () => {
    render(
      <PdfCanvas
        fileUrl="/fake.pdf"
        currentPage={1}
        onPageChange={vi.fn()}
        onPageCountChange={vi.fn()}
      />,
    );
    await waitFor(() => expect(document.querySelector('canvas')).toBeTruthy());
    expect(screen.queryByTestId('pdf-overlay')).toBeNull();
  });

  it('passes canvas dimensions + zoom + pan to renderOverlay', async () => {
    const overlayCtx = vi.fn();
    render(
      <PdfCanvas
        fileUrl="/fake.pdf"
        currentPage={1}
        onPageChange={vi.fn()}
        onPageCountChange={vi.fn()}
        renderOverlay={(ctx) => {
          overlayCtx(ctx);
          return <div data-testid="ov" />;
        }}
      />,
    );
    await screen.findByTestId('ov');
    await waitFor(() => expect(overlayCtx).toHaveBeenCalled());
    const ctx = overlayCtx.mock.calls.at(-1)![0] as {
      canvasWidth: number;
      canvasHeight: number;
      zoom: number;
      panOffsetX: number;
      panOffsetY: number;
    };
    expect(ctx).toEqual(
      expect.objectContaining({
        canvasWidth: expect.any(Number),
        canvasHeight: expect.any(Number),
        zoom: expect.any(Number),
        panOffsetX: expect.any(Number),
        panOffsetY: expect.any(Number),
      }),
    );
    expect(ctx.canvasWidth).toBeGreaterThan(0);
  });
});
