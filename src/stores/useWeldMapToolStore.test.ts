import { describe, it, expect, beforeEach } from 'vitest';
import { useWeldMapToolStore } from './useWeldMapToolStore';
import { HEX_SIZE } from '@/lib/weld-map/constants';

describe('useWeldMapToolStore', () => {
  beforeEach(() => {
    useWeldMapToolStore.setState({
      isActive: false, hexSize: HEX_SIZE.default, pickedGap: null,
    });
  });

  it('initial state', () => {
    const s = useWeldMapToolStore.getState();
    expect(s.isActive).toBe(false);
    expect(s.hexSize).toBe(HEX_SIZE.default);
    expect(s.pickedGap).toBeNull();
  });

  it('activate toggles isActive true', () => {
    useWeldMapToolStore.getState().activate();
    expect(useWeldMapToolStore.getState().isActive).toBe(true);
  });

  it('deactivate toggles isActive false and clears pickedGap', () => {
    useWeldMapToolStore.setState({ isActive: true, pickedGap: 'W-042' });
    useWeldMapToolStore.getState().deactivate();
    const s = useWeldMapToolStore.getState();
    expect(s.isActive).toBe(false);
    expect(s.pickedGap).toBeNull();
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
