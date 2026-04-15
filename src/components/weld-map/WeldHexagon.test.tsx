import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeldHexagon } from './WeldHexagon';

function renderInSvg(el: React.ReactElement) {
  return render(<svg viewBox="0 0 200 200">{el}</svg>);
}

describe('WeldHexagon', () => {
  it('renders the numeric portion of weld_number in the top half', () => {
    renderInSvg(
      <WeldHexagon size={56} weldNumber="W-047" welderStencil="L-17" status="active" />
    );
    expect(screen.getByText('47')).toBeInTheDocument();
    expect(screen.getByText('L-17')).toBeInTheDocument();
  });

  it('renders repair weld number with dot notation', () => {
    renderInSvg(
      <WeldHexagon size={56} weldNumber="W-012.1" welderStencil="" status="pending_nde" />
    );
    expect(screen.getByText('12.1')).toBeInTheDocument();
  });

  it('renders empty bottom half when welder stencil is empty', () => {
    renderInSvg(
      <WeldHexagon size={56} weldNumber="W-001" welderStencil="" status="active" />
    );
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.queryByText('L-17')).toBeNull();
  });

  it('handles zero-padded weld numbers by stripping leading zeros', () => {
    renderInSvg(
      <WeldHexagon size={56} weldNumber="W-003" welderStencil="" status="active" />
    );
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('handles weld numbers without a W- prefix', () => {
    renderInSvg(
      <WeldHexagon size={56} weldNumber="47" welderStencil="" status="active" />
    );
    expect(screen.getByText('47')).toBeInTheDocument();
  });

  it('uses status-driven stroke color', () => {
    const { container } = renderInSvg(
      <WeldHexagon size={56} weldNumber="W-001" welderStencil="" status="rejected" />
    );
    const polygon = container.querySelector('polygon');
    expect(polygon?.getAttribute('stroke')).toBe('#DC2626'); // red from STATUS_COLORS.rejected
  });

  it('applies selected drop-shadow filter when selected=true', () => {
    const { container } = renderInSvg(
      <WeldHexagon size={56} weldNumber="W-001" welderStencil="" status="active" selected />
    );
    const g = container.querySelector('g[data-testid="weld-hexagon"]');
    expect(g?.getAttribute('style')).toMatch(/drop-shadow/);
  });

  it('scales via transform when size differs from 56', () => {
    const { container } = renderInSvg(
      <WeldHexagon size={112} weldNumber="W-001" welderStencil="" status="active" />
    );
    const g = container.querySelector('g[data-testid="weld-hexagon"]');
    expect(g?.getAttribute('transform')).toBe('scale(2)');
  });
});
