import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WeldMapModeBar } from './WeldMapModeBar';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

describe('WeldMapModeBar', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
  });

  it('renders three mode buttons: Select, Pan, Add Field Weld', () => {
    render(<WeldMapModeBar placementCount={0} />);
    expect(screen.getByTestId('mode-btn-select')).toBeInTheDocument();
    expect(screen.getByTestId('mode-btn-pan')).toBeInTheDocument();
    expect(screen.getByTestId('mode-btn-add-field-weld')).toBeInTheDocument();
  });

  it('Select button is active (aria-pressed=true) by default', () => {
    render(<WeldMapModeBar placementCount={0} />);
    expect(screen.getByTestId('mode-btn-select')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mode-btn-pan')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('mode-btn-add-field-weld')).toHaveAttribute('aria-pressed', 'false');
  });

  it('clicking Pan sets tool to pan in the store', () => {
    render(<WeldMapModeBar placementCount={0} />);
    fireEvent.click(screen.getByTestId('mode-btn-pan'));
    expect(useWeldMapToolStore.getState().tool).toBe('pan');
  });

  it('clicking Add Field Weld sets tool to add-field-weld in the store', () => {
    render(<WeldMapModeBar placementCount={0} />);
    fireEvent.click(screen.getByTestId('mode-btn-add-field-weld'));
    expect(useWeldMapToolStore.getState().tool).toBe('add-field-weld');
  });

  it('clicking Select sets tool to select in the store', () => {
    useWeldMapToolStore.setState({ tool: 'pan', hexSize: HEX_SIZE.default, pickedGap: null });
    render(<WeldMapModeBar placementCount={0} />);
    fireEvent.click(screen.getByTestId('mode-btn-select'));
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('active tool button reflects store state — pan is active when store.tool=pan', () => {
    useWeldMapToolStore.setState({ tool: 'pan', hexSize: HEX_SIZE.default, pickedGap: null });
    render(<WeldMapModeBar placementCount={0} />);
    expect(screen.getByTestId('mode-btn-pan')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mode-btn-select')).toHaveAttribute('aria-pressed', 'false');
  });

  it('does NOT show placement count badge when placementCount=0', () => {
    render(<WeldMapModeBar placementCount={0} />);
    expect(screen.queryByTestId('placement-count-badge')).toBeNull();
  });

  it('shows placement count badge with correct number when placementCount > 0', () => {
    render(<WeldMapModeBar placementCount={7} />);
    const badge = screen.getByTestId('placement-count-badge');
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toBe('7');
  });

  it('renders the help button', () => {
    render(<WeldMapModeBar placementCount={0} />);
    expect(screen.getByTestId('mode-bar-help-btn')).toBeInTheDocument();
  });

  it('fires onHelp when help button is clicked', () => {
    const onHelp = vi.fn();
    render(<WeldMapModeBar placementCount={0} onHelp={onHelp} />);
    fireEvent.click(screen.getByTestId('mode-bar-help-btn'));
    expect(onHelp).toHaveBeenCalledTimes(1);
  });

  it('each mode button shows its keyboard shortcut', () => {
    render(<WeldMapModeBar placementCount={0} />);
    // Keyboard shortcuts V, H, W should appear as <kbd> elements
    expect(screen.getByText('V')).toBeInTheDocument();
    expect(screen.getByText('H')).toBeInTheDocument();
    expect(screen.getByText('W')).toBeInTheDocument();
  });
});
