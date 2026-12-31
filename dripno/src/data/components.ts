export type PartId = 'laces' | 'tongue' | 'upper' | 'insole' | 'cushion' | 'midsole' | 'outsole';

export interface ShoePart {
  id: PartId;
  name: string;
  note: string;
  /** Vertical travel in the exploded view (scene units, 1 = 10 cm). */
  lift: number;
  /** Local point the annotation line touches. */
  anchor: [number, number, number];
  side: 'left' | 'right';
  /** Camera pose used when the part is singled out. */
  focus: { az: number; el: number; r: number; at: [number, number, number] };
}

/** Descriptions cover only what the model shows. No materials or performance are claimed. */
export const PARTS: ShoePart[] = [
  { id: 'laces', name: 'Laces', note: 'Flat woven laces over seven eyelet rows.', lift: 3.95, anchor: [0.3, 1.0, 0.16], side: 'right', focus: { az: 38, el: 24, r: 5.2, at: [0.05, 1.15, 0] } },
  { id: 'tongue', name: 'Tongue', note: 'Padded tongue with a woven DripNo label.', lift: 2.95, anchor: [-0.5, 1.55, 0.2], side: 'left', focus: { az: 52, el: 26, r: 5.4, at: [-0.05, 1.2, 0] } },
  { id: 'upper', name: 'Upper', note: 'Perforated toe box under stitched overlays.', lift: 1.75, anchor: [1.0, 0.7, 0.34], side: 'right', focus: { az: 24, el: 14, r: 6.4, at: [0, 0.85, 0] } },
  { id: 'insole', name: 'Insole', note: 'Shaped footbed, raised around the heel.', lift: 1.3, anchor: [-1.3, 0.42, 0.2], side: 'left', focus: { az: -28, el: 34, r: 6.2, at: [0, 0.36, 0] } },
  { id: 'cushion', name: 'Cushioning', note: 'Cored insert, open cells at heel and forefoot.', lift: 0.8, anchor: [1.1, 0.26, 0.2], side: 'right', focus: { az: 22, el: 40, r: 6.0, at: [0, 0.24, 0] } },
  { id: 'midsole', name: 'Midsole', note: 'Cupsole that wraps the upper, stitched at the edge.', lift: 0.05, anchor: [-1.1, 0.3, 0.46], side: 'left', focus: { az: -24, el: 16, r: 6.2, at: [0, 0.26, 0] } },
  { id: 'outsole', name: 'Outsole', note: 'Herringbone tread around a pivot point.', lift: -0.75, anchor: [1.0, 0.1, 0.5], side: 'right', focus: { az: 20, el: -38, r: 6.4, at: [0, 0.1, 0] } },
];
export const partById = (id: PartId) => PARTS.find((p) => p.id === id)!;
