/**
 * Camera shot list. Every key is an orbit around a target, so moving between
 * keys produces true arcs instead of straight lines. A new `reel` is a cut.
 */
export interface Shot {
  at: number;
  t: [number, number, number];
  az: number;
  el: number;
  r: number;
  fov?: number;
  roll?: number;
  /** Focus distance offset from the target, + is behind it. */
  focus?: number;
  /** Depth over which blur reaches full strength. Small = shallow. */
  dof?: number;
  bokeh?: number;
  /** Portrait art direction: overrides for this key only. */
  m?: Partial<Omit<Shot, 'at' | 'm'>>;
}

/** Sleeve patch, front zip and collection row, in world space. */
const PATCH: [number, number, number] = [-0.42, 13.05, 3.2];
const ROW: [number, number, number] = [16.7, 2.0, 19.9];

export const REELS: Shot[][] = [
  // 01 The arrival, into 02 The footwear: one take. The swap happens in the blackout.
  [
    { at: 0.0, t: [-0.6, 9.6, -1.5], az: 58, el: 1.5, r: 47, fov: 30, dof: 26, bokeh: 1.6, m: { r: 50, fov: 38, t: [-0.6, 10.2, -1.5] } },
    { at: 0.055, t: [-0.5, 8.0, -1.4], az: 52, el: 5, r: 36, fov: 30, dof: 20, bokeh: 1.8, m: { r: 40, fov: 38 } },
    { at: 0.105, t: [1.2, 3.0, 1.6], az: 40, el: 16, r: 21, fov: 30, roll: -2.5, dof: 14, bokeh: 2, m: { r: 24, fov: 38 } },
    { at: 0.15, t: [0.1, 1.0, 0.0], az: 26, el: 8, r: 10.5, fov: 28, roll: -1, dof: 5, bokeh: 3, m: { r: 14, fov: 32 } },
    { at: 0.185, t: [0, 0.8, 0], az: 12, el: 5, r: 9.6, fov: 28, dof: 5, bokeh: 3, m: { r: 15, fov: 32 } },
    { at: 0.225, t: [0, 0.85, 0], az: -16, el: 7, r: 9.4, fov: 28, roll: 1.5, dof: 5, bokeh: 3, m: { r: 15.5, fov: 32 } },
    { at: 0.262, t: [-0.05, 0.85, 0], az: -48, el: 13, r: 7.6, fov: 28, dof: 3.2, bokeh: 3.4, m: { r: 11.5, fov: 32 } },
    { at: 0.302, t: [0.62, 0.95, 0.12], az: 24, el: 30, r: 3.7, fov: 30, roll: -3, dof: 0.9, bokeh: 4.6, m: { r: 5.0, fov: 34 } },
    { at: 0.335, t: [-0.22, 1.02, 0.36], az: 6, el: 9, r: 3.5, fov: 30, dof: 0.8, bokeh: 4.6, m: { r: 5.4, fov: 34 } },
    { at: 0.385, t: [0, 1.3, 0], az: 10, el: 6, r: 13, fov: 28, dof: 8, bokeh: 2.6, m: { r: 18, fov: 34 } },
    // 03 The deconstruction
    { at: 0.432, t: [0, 2.15, 0], az: 26, el: 9, r: 17, fov: 28, dof: 10, bokeh: 2.2, m: { r: 19, fov: 34 } },
    { at: 0.48, t: [0, 4.55, 0], az: 44, el: 15, r: 8.4, fov: 28, roll: -2, dof: 2.6, bokeh: 3.8, m: { r: 11.5, fov: 34, t: [0, 4.2, 0] } },
    { at: 0.523, t: [0, 2.75, 0], az: 24, el: 13, r: 8.0, fov: 28, dof: 2.6, bokeh: 3.8, m: { r: 12, fov: 34 } },
    { at: 0.565, t: [0, 1.35, 0], az: -14, el: 25, r: 8.2, fov: 28, roll: 2, dof: 2.4, bokeh: 3.8, m: { r: 12, fov: 34 } },
    { at: 0.605, t: [0, -0.2, 0], az: -30, el: -14, r: 8.6, fov: 28, dof: 2.8, bokeh: 3.6, m: { r: 12, fov: 34 } },
    { at: 0.645, t: [0, 0.9, 0], az: -38, el: 6, r: 11, fov: 28, dof: 6, bokeh: 2.6, m: { r: 16, fov: 34 } },
    { at: 0.678, t: [-1.0, 0.72, 0], az: -72, el: 6, r: 5.0, fov: 28, dof: 2.4, bokeh: 3.4, m: { r: 6, fov: 34 } },
    { at: 0.702, t: [-1.48, 0.72, 0], az: -90, el: 0, r: 0.42, fov: 28, focus: 0.5, dof: 0.5, bokeh: 4, m: { r: 0.6 } },
  ],
  // 04 The apparel: opens on red cloth, exactly where the red suede left off.
  [
    { at: 0.702, t: PATCH, az: -4, el: 6, r: 0.55, fov: 28, focus: 0.5, dof: 0.5, bokeh: 4, m: { r: 0.8 } },
    { at: 0.722, t: PATCH, az: 8, el: 6, r: 3.6, fov: 28, dof: 1.2, bokeh: 4, m: { r: 4.6 } },
    { at: 0.75, t: [1.35, 11.6, 0.35], az: 62, el: 4, r: 5.6, fov: 28, roll: 2, dof: 1.6, bokeh: 4.4, m: { r: 7 } },
    { at: 0.778, t: [1.2, 14.6, 0.1], az: 74, el: 2, r: 8.4, fov: 28, dof: 3, bokeh: 3.6, m: { r: 12 } },
    { at: 0.825, t: [0, 9.7, 0], az: 44, el: 1, r: 45, fov: 30, dof: 24, bokeh: 1.8, m: { r: 50, fov: 38, t: [0, 10.4, 0] } },
    // 05 The collection
    { at: 0.868, t: [2.5, 9.0, 3.0], az: 40, el: 2, r: 47, fov: 30, dof: 22, bokeh: 2.2, m: { r: 50, fov: 38 } },
    { at: 0.925, t: [ROW[0], 3.6, ROW[2]], az: 40, el: 4, r: 25, fov: 30, focus: 4, dof: 14, bokeh: 3, m: { r: 27, fov: 38, t: [ROW[0], 5.4, ROW[2]] } },
    { at: 1.0, t: [ROW[0], 3.1, ROW[2]], az: 40, el: 3.5, r: 18.5, fov: 30, dof: 9, bokeh: 3.2, m: { r: 24, fov: 38, t: [ROW[0], 5.2, ROW[2]] } },
  ],
];
export const COLLECTION_ROW = ROW;

const NUM = ['az', 'el', 'r', 'fov', 'roll', 'focus', 'dof', 'bokeh'] as const;
const DEF = { fov: 28, roll: 0, focus: 0, dof: 6, bokeh: 2.5 };
export interface Pose { t: [number, number, number]; az: number; el: number; r: number; fov: number; roll: number; focus: number; dof: number; bokeh: number }

function flatten(reel: Shot[], portrait: boolean) {
  return reel.map((s) => {
    const k = { ...DEF, ...s, ...(portrait ? s.m : null) };
    return { at: s.at, v: [...k.t, ...NUM.map((n) => k[n] as number)] };
  });
}
const TABLE = { land: REELS.map((r) => flatten(r, false)), port: REELS.map((r) => flatten(r, true)) };

/** Monotone cubic interpolation: smooth velocity through keys with no overshoot. */
export function samplePose(p: number, portrait: boolean, out: number[] = []): number[] {
  const reels = portrait ? TABLE.port : TABLE.land;
  const reel = p < reels[1][0].at ? reels[0] : reels[1];
  const last = reel.length - 1;
  const q = Math.min(Math.max(p, reel[0].at), reel[last].at);
  let i = 0;
  while (i < last - 1 && q > reel[i + 1].at) i++;
  const a = reel[i], b = reel[i + 1], h = b.at - a.at, u = (q - a.at) / h;
  const slope = (j: number, c: number) => (reel[j + 1].v[c] - reel[j].v[c]) / (reel[j + 1].at - reel[j].at);
  const tan = (j: number, c: number) => {
    if (j === 0 || j === last) return 0;
    const l = slope(j - 1, c), r = slope(j, c);
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  };
  const u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < a.v.length; c++) {
    out[c] = (2 * u3 - 3 * u2 + 1) * a.v[c] + (u3 - 2 * u2 + u) * h * tan(i, c) + (-2 * u3 + 3 * u2) * b.v[c] + (u3 - u2) * h * tan(i + 1, c);
  }
  return out;
}
