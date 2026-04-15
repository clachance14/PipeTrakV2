import { create } from 'zustand';
import { HEX_SIZE } from '@/lib/weld-map/constants';

export type WeldMapTool = 'select' | 'pan' | 'add-field-weld';

interface WeldMapToolState {
  tool: WeldMapTool;
  hexSize: number;
  pickedGap: string | null;
  setTool: (tool: WeldMapTool) => void;
  setHexSize: (n: number) => void;
  setPickedGap: (n: string | null) => void;
}

export const useWeldMapToolStore = create<WeldMapToolState>((set) => ({
  tool: 'select',
  hexSize: HEX_SIZE.default,
  pickedGap: null,
  setTool: (tool) => set({ tool }),
  setHexSize: (n) =>
    set({ hexSize: Math.max(HEX_SIZE.min, Math.min(HEX_SIZE.max, n)) }),
  setPickedGap: (n) => set({ pickedGap: n }),
}));
