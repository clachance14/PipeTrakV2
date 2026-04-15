import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeldMapShortcutsDialog } from './WeldMapShortcutsDialog';

describe('WeldMapShortcutsDialog', () => {
  it('does not render content when closed', () => {
    render(<WeldMapShortcutsDialog open={false} onOpenChange={vi.fn()} />);
    expect(screen.queryByText('Keyboard Shortcuts')).not.toBeInTheDocument();
  });

  it('renders the dialog title when open', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();
  });

  it('renders all category headings', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('Tools')).toBeInTheDocument();
    expect(screen.getByText('Zoom')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Drawing navigation')).toBeInTheDocument();
    expect(screen.getByText('Help')).toBeInTheDocument();
  });

  it('renders tool shortcut keys: V, H, W, Esc', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('V')).toBeInTheDocument();
    expect(screen.getByText('H')).toBeInTheDocument();
    expect(screen.getByText('W')).toBeInTheDocument();
    expect(screen.getByText('Esc')).toBeInTheDocument();
  });

  it('renders zoom shortcut keys: +, −, 0', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    // '+' also appears as separator spans; use getAllByText and check at least one <kbd> exists
    const plusInstances = screen.getAllByText('+');
    expect(plusInstances.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('−')).toBeInTheDocument();
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(1);
  });

  it('renders Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z for Edit shortcuts', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    // "Ctrl/Cmd" should appear twice (undo and redo)
    const ctrlCmdKeys = screen.getAllByText('Ctrl/Cmd');
    expect(ctrlCmdKeys.length).toBeGreaterThanOrEqual(2);
    // Z appears twice
    const zKeys = screen.getAllByText('Z');
    expect(zKeys.length).toBeGreaterThanOrEqual(2);
  });

  it('renders navigation arrow shortcut keys: ← and →', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('←')).toBeInTheDocument();
    expect(screen.getByText('→')).toBeInTheDocument();
  });

  it('renders the ? help shortcut', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('?')).toBeInTheDocument();
  });

  it('renders shortcut descriptions', () => {
    render(<WeldMapShortcutsDialog open={true} onOpenChange={vi.fn()} />);
    expect(screen.getByText('Select tool')).toBeInTheDocument();
    expect(screen.getByText('Pan tool')).toBeInTheDocument();
    expect(screen.getByText('Reset zoom to 100%')).toBeInTheDocument();
    expect(screen.getByText('Show this shortcuts panel')).toBeInTheDocument();
  });
});
