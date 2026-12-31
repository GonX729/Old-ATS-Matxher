import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ColorwayId } from '@/data/colorways';
import type { PartId } from '@/data/components';
import { productById } from '@/data/products';

export type SceneId = 'arrival' | 'approach' | 'footwear' | 'construction' | 'reassembly' | 'apparel' | 'collection';

interface FilmUi {
  scene: SceneId;
  colorway: ColorwayId;
  part: PartId | null;
  assembled: boolean;
  ready: boolean;
  setScene: (s: SceneId) => void;
  setColorway: (c: ColorwayId) => void;
  setPart: (p: PartId | null) => void;
  setAssembled: (a: boolean) => void;
  setReady: () => void;
}
export const useFilm = create<FilmUi>((set) => ({
  scene: 'arrival', colorway: 'red', part: null, assembled: false, ready: false,
  setScene: (scene) => set((s) => (s.scene === scene ? s : { scene, part: null, assembled: false })),
  setColorway: (colorway) => set({ colorway }),
  setPart: (part) => set(part ? { part, assembled: false } : { part }),
  setAssembled: (assembled) => set({ assembled, part: null }),
  setReady: () => set({ ready: true }),
}));

export interface BagLine { id: string; size: string; qty: number }
interface Bag {
  lines: BagLine[];
  add: (id: string, size: string) => void;
  setQty: (id: string, size: string, qty: number) => void;
  clear: () => void;
}
export const MAX_QTY = 9;
export const useBag = create<Bag>()(
  persist(
    (set) => ({
      lines: [],
      add: (id, size) =>
        set(({ lines }) => {
          const hit = lines.find((l) => l.id === id && l.size === size);
          return hit
            ? { lines: lines.map((l) => (l === hit ? { ...l, qty: Math.min(MAX_QTY, l.qty + 1) } : l)) }
            : { lines: [...lines, { id, size, qty: 1 }] };
        }),
      setQty: (id, size, qty) =>
        set(({ lines }) => ({
          lines: lines.flatMap((l) => (l.id !== id || l.size !== size ? [l] : qty < 1 ? [] : [{ ...l, qty: Math.min(MAX_QTY, qty) }])),
        })),
      clear: () => set({ lines: [] }),
    }),
    {
      name: 'dripno-bag',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      // Drop lines whose product or size has since left the catalogue.
      merge: (saved, current) => ({
        ...current,
        lines: ((saved as Partial<Bag> | undefined)?.lines ?? []).filter((l) => productById(l.id)?.sizes.includes(l.size) && l.qty > 0),
      }),
    },
  ),
);
export const bagCount = (lines: BagLine[]) => lines.reduce((n, l) => n + l.qty, 0);
export const bagTotal = (lines: BagLine[]) => lines.reduce((n, l) => n + l.qty * (productById(l.id)?.price ?? 0), 0);

/** Which sheet is open. One at a time. */
type Sheet = { kind: 'product'; id: string } | { kind: 'bag' } | { kind: 'checkout' } | null;
export const useSheet = create<{ sheet: Sheet; open: (s: Sheet) => void; close: () => void }>((set) => ({
  sheet: null, open: (sheet) => set({ sheet }), close: () => set({ sheet: null }),
}));
