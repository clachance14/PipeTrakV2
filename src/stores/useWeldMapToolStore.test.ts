import { describe, it, expect, beforeEach } from 'vitest';
import { useWeldMapToolStore } from './useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

describe('useWeldMapToolStore', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({
      tool: 'select', hexSize: HEX_SIZE.default, pickedGap: null,
    });
  });

  it('initial state has tool=select', () => {
    const s = useWeldMapToolStore.getState();
    expect(s.tool).toBe('select');
    expect(s.hexSize).toBe(HEX_SIZE.default);
    expect(s.pickedGap).toBeNull();
  });

  it('setTool to add-field-weld', () => {
    useWeldMapToolStore.getState().setTool('add-field-weld');
    expect(useWeldMapToolStore.getState().tool).toBe('add-field-weld');
  });

  it('setTool to pan', () => {
    useWeldMapToolStore.getState().setTool('pan');
    expect(useWeldMapToolStore.getState().tool).toBe('pan');
  });

  it('setTool back to select', () => {
    useWeldMapToolStore.setState({ tool: 'add-field-weld', pickedGap: 'W-042' });
    useWeldMapToolStore.getState().setTool('select');
    expect(useWeldMapToolStore.getState().tool).toBe('select');
  });

  it('setHexSize clamps above max', () => {
    useWeldMapToolStore.getState().setHexSize(999);
    expect(useWeldMapToolStore.getState().hexSize).toBe(HEX_SIZE.max);
  });

  it('setHexSize clamps below min', () => {
    useWeldMapToolStore.getState().setHexSize(-5);
    expect(useWeldMapToolStore.getState().hexSize).toBe(HEX_SIZE.min);
  });

  it('setHexSize accepts valid values', () => {
    useWeldMapToolStore.getState().setHexSize(72);
    expect(useWeldMapToolStore.getState().hexSize).toBe(72);
  });

  it('setPickedGap updates and clears', () => {
    useWeldMapToolStore.getState().setPickedGap('W-050');
    expect(useWeldMapToolStore.getState().pickedGap).toBe('W-050');
    useWeldMapToolStore.getState().setPickedGap(null);
    expect(useWeldMapToolStore.getState().pickedGap).toBeNull();
  });
});
