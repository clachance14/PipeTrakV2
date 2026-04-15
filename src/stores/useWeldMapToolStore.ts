import { create } from 'zustand';
import { HEX_SIZE } from '@/lib/weld-map/constants';

interface WeldMapToolState {
  isActive: boolean;
  hexSize: number;
  pickedGap: string | null;
  activate: () => void;
  deactivate: () => void;
  setHexSize: (n: number) => void;
  setPickedGap: (n: string | null) => void;
}

export const useWeldMapToolStore = create<WeldMapToolState>((set) => ({
  isActive: false,
  hexSize: HEX_SIZE.default,
  pickedGap: null,
  activate: () => set({ isActive: true }),
  deactivate: () => set({ isActive: false, pickedGap: null }),
  setHexSize: (n) =>
    set({ hexSize: Math.max(HEX_SIZE.min, Math.min(HEX_SIZE.max, n)) }),
  setPickedGap: (n) => set({ pickedGap: n }),
}));
