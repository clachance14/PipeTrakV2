import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WeldMapToolPanel } from './WeldMapToolPanel';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

describe('WeldMapToolPanel', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({ isActive: false, hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('renders "Enable Placement" button when inactive', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    expect(screen.getByRole('button', { name: /enable placement/i })).toBeInTheDocument();
  });

  it('toggles store.isActive when the activate button is clicked', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    fireEvent.click(screen.getByRole('button', { name: /enable placement/i }));
    expect(useWeldMapToolStore.getState().isActive).toBe(true);
  });

  it('shows "click PDF" prompt when active', () => {
    useWeldMapToolStore.setState({ isActive: true, hexSize: HEX_SIZE.default, pickedGap: null });
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    expect(screen.getByText(/click pdf/i)).toBeInTheDocument();
  });

  it('shows next weld number as W-001 when no welds exist', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    expect(screen.getByText(/W-001/)).toBeInTheDocument();
  });

  it('shows incremented next weld number when welds exist', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={['W-001', 'W-002', 'W-003']} />);
    expect(screen.getByText(/W-004/)).toBeInTheDocument();
  });

  it('updates store.hexSize when slider changes', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    // Radix Slider renders the thumb as role="slider"; only one slider exists in the panel.
    // We use aria-label on the thumb via data-testid fallback since Radix Root doesn't
    // forward aria-label to the Thumb element.
    const slider = screen.getByRole('slider');
    // Radix Slider responds to ArrowRight key events
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(useWeldMapToolStore.getState().hexSize).toBeGreaterThan(HEX_SIZE.default);
  });

  it('disables Export Weld Map PDF button when no onExport is provided', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    const btn = screen.getByRole('button', { name: /export weld map/i });
    expect(btn).toBeDisabled();
  });

  it('enables Export Weld Map PDF button when onExport is provided', () => {
    const onExport = vi.fn();
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} onExport={onExport} />);
    const btn = screen.getByRole('button', { name: /export weld map/i });
    expect(btn).not.toBeDisabled();
  });

  it('calls onExport when the Export Weld Map PDF button is clicked', () => {
    const onExport = vi.fn();
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} onExport={onExport} />);
    fireEvent.click(screen.getByRole('button', { name: /export weld map/i }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it('shows "Exporting…" and disables button when exporting=true', () => {
    const onExport = vi.fn();
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} onExport={onExport} exporting />);
    const btn = screen.getByRole('button', { name: /exporting/i });
    expect(btn).toBeDisabled();
  });

  it('disables Resequence button', () => {
    render(<WeldMapToolPanel projectId="proj1" existingWeldNumbers={[]} />);
    const btn = screen.getByRole('button', { name: /resequence/i });
    expect(btn).toBeDisabled();
  });
});
