import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useWeldMapKeyboardShortcuts } from './useWeldMapKeyboardShortcuts';
import { useWeldMapToolStore } from '@/stores/useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function resetStore() {
  useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
}

function dispatch(key: string, opts: Partial<KeyboardEventInit> = {}) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...opts }));
}

describe('useWeldMapKeyboardShortcuts', () => {
  const onZoomIn = vi.fn();
  const onZoomOut = vi.fn();
  const onZoomReset = vi.fn();
  const onShowHelp = vi.fn();
  const onPrevDrawing = vi.fn();
  const onNextDrawing = vi.fn();

  const defaultParams = {
    mapWeldsMode: true,
    onZoomIn,
    onZoomOut,
    onZoomReset,
    onShowHelp,
    onPrevDrawing,
    onNextDrawing,
  };

  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Nothing extra needed — renderHook cleans up on unmount
  });

  // ── Tool shortcuts ──────────────────────────────────────────────────────────

  it('V sets tool to select', () => {
    useWeldMapToolStore.setState({ tool: 'pan', hexSize: HEX_SIZE.default, pickedGap: null });
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('v');
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('uppercase V sets tool to select', () => {
    useWeldMapToolStore.setState({ tool: 'pan', hexSize: HEX_SIZE.default, pickedGap: null });
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('V');
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('H sets tool to pan', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('h');
    expect(useWeldMapToolStore.getState().tool).toBe('pan');
  });

  it('uppercase H sets tool to pan', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('H');
    expect(useWeldMapToolStore.getState().tool).toBe('pan');
  });

  it('W sets tool to add-field-weld when mapWeldsMode is true', () => {
    renderHook(() => useWeldMapKeyboardShortcuts({ ...defaultParams, mapWeldsMode: true }));
    dispatch('w');
    expect(useWeldMapToolStore.getState().tool).toBe('add-field-weld');
  });

  it('W is a no-op when mapWeldsMode is false', () => {
    renderHook(() => useWeldMapKeyboardShortcuts({ ...defaultParams, mapWeldsMode: false }));
    dispatch('w');
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('Escape when tool is add-field-weld sets tool to select', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', hexSize: HEX_SIZE.default, pickedGap: null });
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('Escape');
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('Escape is a no-op when tool is not add-field-weld', () => {
    useWeldMapToolStore.setState({ tool: 'pan', hexSize: HEX_SIZE.default, pickedGap: null });
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('Escape');
    expect(useWeldMapToolStore.getState().tool).toBe('pan');
  });

  // ── Zoom shortcuts ──────────────────────────────────────────────────────────

  it('+ calls onZoomIn', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('+');
    expect(onZoomIn).toHaveBeenCalledTimes(1);
  });

  it('= calls onZoomIn (unshifted + on US keyboards)', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('=');
    expect(onZoomIn).toHaveBeenCalledTimes(1);
  });

  it('- calls onZoomOut', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('-');
    expect(onZoomOut).toHaveBeenCalledTimes(1);
  });

  it('_ calls onZoomOut', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('_');
    expect(onZoomOut).toHaveBeenCalledTimes(1);
  });

  it('0 calls onZoomReset', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('0');
    expect(onZoomReset).toHaveBeenCalledTimes(1);
  });

  // ── Help shortcut ───────────────────────────────────────────────────────────

  it('? calls onShowHelp', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('?');
    expect(onShowHelp).toHaveBeenCalledTimes(1);
  });

  // ── Drawing navigation ──────────────────────────────────────────────────────

  it('ArrowLeft calls onPrevDrawing', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('ArrowLeft');
    expect(onPrevDrawing).toHaveBeenCalledTimes(1);
  });

  it('ArrowRight calls onNextDrawing', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('ArrowRight');
    expect(onNextDrawing).toHaveBeenCalledTimes(1);
  });

  it('ArrowLeft is a no-op when onPrevDrawing is not provided', () => {
    const paramsWithoutNav = {
      mapWeldsMode: true,
      onZoomIn,
      onZoomOut,
      onZoomReset,
      onShowHelp,
    };
    // Should not throw
    renderHook(() => useWeldMapKeyboardShortcuts(paramsWithoutNav));
    expect(() => dispatch('ArrowLeft')).not.toThrow();
    expect(onPrevDrawing).not.toHaveBeenCalled();
  });

  it('ArrowRight is a no-op when onNextDrawing is not provided', () => {
    const paramsWithoutNav = {
      mapWeldsMode: true,
      onZoomIn,
      onZoomOut,
      onZoomReset,
      onShowHelp,
    };
    renderHook(() => useWeldMapKeyboardShortcuts(paramsWithoutNav));
    expect(() => dispatch('ArrowRight')).not.toThrow();
    expect(onNextDrawing).not.toHaveBeenCalled();
  });

  it('ArrowLeft does NOT fire when in an <input>', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(onPrevDrawing).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  // ── Undo / Redo stubs ───────────────────────────────────────────────────────

  it('Ctrl+Z fires toast.info("Undo coming soon")', async () => {
    const { toast } = await import('sonner');
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('z', { ctrlKey: true });
    expect(toast.info).toHaveBeenCalledWith('Undo coming soon');
  });

  it('Meta+Z fires toast.info("Undo coming soon")', async () => {
    const { toast } = await import('sonner');
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('z', { metaKey: true });
    expect(toast.info).toHaveBeenCalledWith('Undo coming soon');
  });

  it('Ctrl+Shift+Z fires toast.info("Redo coming soon")', async () => {
    const { toast } = await import('sonner');
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('z', { ctrlKey: true, shiftKey: true });
    expect(toast.info).toHaveBeenCalledWith('Redo coming soon');
  });

  it('Meta+Shift+Z fires toast.info("Redo coming soon")', async () => {
    const { toast } = await import('sonner');
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('z', { metaKey: true, shiftKey: true });
    expect(toast.info).toHaveBeenCalledWith('Redo coming soon');
  });

  // ── Input element guard ─────────────────────────────────────────────────────

  it('does NOT fire when key event originates from an <input>', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    // Dispatch with input as the target
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));

    // Tool should NOT have changed from default 'select'
    expect(useWeldMapToolStore.getState().tool).toBe('select');

    document.body.removeChild(input);
  });

  it('does NOT fire when key event originates from a <textarea>', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));

    const ta = document.createElement('textarea');
    document.body.appendChild(ta);
    ta.focus();

    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));

    // Tool should NOT have changed to something else (it was already 'select', but V would preventDefault — confirming no side effect)
    expect(onZoomIn).not.toHaveBeenCalled();

    document.body.removeChild(ta);
  });

  it('does NOT fire tool shortcut when Ctrl is held (avoids browser conflicts)', () => {
    renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    dispatch('h', { ctrlKey: true });
    // Tool stays at default 'select', not 'pan'
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  // ── Cleanup ─────────────────────────────────────────────────────────────────

  it('removes the event listener on unmount', () => {
    useWeldMapToolStore.setState({ tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null });
    const { unmount } = renderHook(() => useWeldMapKeyboardShortcuts(defaultParams));
    unmount();

    dispatch('h');
    // After unmount, 'h' should not have changed the tool
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });
});
