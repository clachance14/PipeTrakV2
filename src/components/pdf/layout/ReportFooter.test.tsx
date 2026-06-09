/**
 * Unit Tests: ReportFooter Component (Feature 029)
 *
 * Tests that ReportFooter renders correctly:
 * - Page numbers (optional)
 * - Company info (optional)
 * - Default showPageNumbers behavior
 * - "Powered by pipetrak.co" link rendered on last page only
 */

import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ReportFooter } from './ReportFooter';
import type { ReportFooterProps } from '@/types/pdf-components';

// Current page context used by the mock (mutable so tests can toggle last-page behavior)
const pageContext = { pageNumber: 1, totalPages: 5 };

// Mock @react-pdf/renderer to avoid actual PDF generation
vi.mock('@react-pdf/renderer', () => ({
  Document: ({ children }: any) => <div data-testid="pdf-document">{children}</div>,
  Page: ({ children }: any) => <div data-testid="pdf-page">{children}</div>,
  View: ({ children }: any) => <div data-testid="pdf-view">{children}</div>,
  Text: ({ children, render: renderProp }: any) => {
    if (renderProp) {
      const renderedText = renderProp(pageContext);
      return <span data-testid="pdf-text" data-render-prop="true">{renderedText}</span>;
    }
    return <span data-testid="pdf-text">{children}</span>;
  },
  Link: ({ children, src }: any) => (
    <a data-testid="pdf-link" href={src}>{children}</a>
  ),
  Image: ({ src }: any) => <img data-testid="pdf-image" src={src} alt="" />,
  StyleSheet: { create: (styles: any) => styles },
}));

describe('ReportFooter', () => {
  it('renders page numbers by default', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const { container } = render(<ReportFooter />);
    expect(container.textContent).toContain('Page 1 of 5');
  });

  it('renders page numbers when showPageNumbers is true', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const props: ReportFooterProps = {
      showPageNumbers: true,
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Page 1 of 5');
  });

  it('does not render page numbers when showPageNumbers is false', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const props: ReportFooterProps = {
      showPageNumbers: false,
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).not.toContain('Page 1 of 5');
  });

  it('renders company info when provided', () => {
    const props: ReportFooterProps = {
      companyInfo: 'Acme Construction Inc. | www.acmeconstruction.com',
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Acme Construction Inc. | www.acmeconstruction.com');
  });

  it('does not render company info when not provided', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const { container } = render(<ReportFooter />);
    const nonPoweredByText = Array.from(
      container.querySelectorAll('[data-testid="pdf-text"]:not([data-render-prop="true"])')
    );
    expect(nonPoweredByText.length).toBe(0);
  });

  it('renders both company info and page numbers when both provided', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const props: ReportFooterProps = {
      companyInfo: 'Test Company',
      showPageNumbers: true,
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Test Company');
    expect(container.textContent).toContain('Page 1 of 5');
  });

  it('renders only company info when page numbers disabled', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 5;
    const props: ReportFooterProps = {
      companyInfo: 'Test Company',
      showPageNumbers: false,
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Test Company');
    expect(container.textContent).not.toContain('Page');
  });

  it('handles special characters in company info', () => {
    const props: ReportFooterProps = {
      companyInfo: 'Company & "Special" <Characters>',
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Company & "Special" <Characters>');
  });

  it('renders View components for layout structure', () => {
    const { container } = render(<ReportFooter />);
    const views = container.querySelectorAll('[data-testid="pdf-view"]');
    expect(views.length).toBeGreaterThan(0);
  });

  it('renders empty footer with no props', () => {
    const { container } = render(<ReportFooter showPageNumbers={false} />);
    const views = container.querySelectorAll('[data-testid="pdf-view"]');
    expect(views.length).toBeGreaterThan(0);
  });

  it('handles long company info text', () => {
    const props: ReportFooterProps = {
      companyInfo: 'Very Long Company Name Inc. with Many Subsidiaries and Divisions | 123 Long Address Street, City, State 12345 | phone@example.com',
    };
    const { container } = render(<ReportFooter {...props} />);
    expect(container.textContent).toContain('Very Long Company Name Inc.');
  });

  it('renders a pipetrak.co link in the footer', () => {
    const { container } = render(<ReportFooter />);
    const link = container.querySelector('[data-testid="pdf-link"]');
    expect(link).toBeTruthy();
    expect(link?.getAttribute('href')).toBe('https://pipetrak.co');
  });

  it('shows "Powered by pipetrak.co" on the last page', () => {
    pageContext.pageNumber = 3;
    pageContext.totalPages = 3;
    const { container } = render(<ReportFooter />);
    expect(container.textContent).toContain('Powered by pipetrak.co');
  });

  it('does not show "Powered by pipetrak.co" on non-last pages', () => {
    pageContext.pageNumber = 1;
    pageContext.totalPages = 3;
    const { container } = render(<ReportFooter />);
    expect(container.textContent).not.toContain('Powered by pipetrak.co');
  });
});
