import gsap from 'gsap';
import { PARTS } from '@/data/components';
import type { SceneId } from '@/lib/store';
import { film, resetFilm, type WordId } from './film';

/**
 * Storyboard boundaries, as fractions of the film's scroll length.
 * `approach` and `reassembly` are the silent stretches: picture only, no captions.
 */
export const SCENES: { id: SceneId; from: number; to: number }[] = [
  { id: 'arrival', from: 0, to: 0.075 },
  { id: 'approach', from: 0.075, to: 0.18 },
  { id: 'footwear', from: 0.18, to: 0.36 },
  { id: 'construction', from: 0.36, to: 0.66 },
  { id: 'reassembly', from: 0.66, to: 0.716 },
  { id: 'apparel', from: 0.716, to: 0.85 },
  { id: 'collection', from: 0.85, to: 1.0001 },
];
export const sceneAt = (p: number): SceneId => (SCENES.find((s) => p < s.to) ?? SCENES[SCENES.length - 1]).id;

type Rig = { x: number; y: number; z: number; i: number };
interface Look { key: Rig; rim: Rig; kick: Rig; red: Rig; subject: { x: number; y: number; z: number }; env: number; fog: number }

/** Named lighting set-ups. Scenes move between these rather than setting lights ad hoc. */
export const LOOKS = {
  hall: {
    key: { x: 19, y: 25, z: 15, i: 4600 }, rim: { x: -14, y: 17, z: -10, i: 6800 }, kick: { x: 22, y: 5, z: 2, i: 420 }, red: { x: -5, y: 10, z: 12, i: 700 },
    subject: { x: -0.6, y: 8, z: -1.5 }, env: 0.2, fog: 0.011,
  },
  black: {
    key: { x: 1, y: 8, z: 4, i: 0 }, rim: { x: -5, y: 5, z: -5, i: 55 }, kick: { x: 8, y: 2, z: 3, i: 0 }, red: { x: 5, y: 3, z: -5, i: 0 },
    subject: { x: 0, y: 0.8, z: 0 }, env: 0.015, fog: 0.03,
  },
  studio: {
    key: { x: -2.6, y: 7, z: 5.2, i: 330 }, rim: { x: 5, y: 4.4, z: -5, i: 420 }, kick: { x: 7, y: 1.4, z: 5, i: 40 }, red: { x: -6, y: 2, z: -4, i: 90 },
    subject: { x: 0, y: 0.9, z: 0 }, env: 0.26, fog: 0.03,
  },
  studioTurn: {
    key: { x: -6, y: 6, z: 2.4, i: 300 }, rim: { x: 5.5, y: 4, z: 3.4, i: 210 }, kick: { x: 2, y: 1.4, z: 7, i: 40 }, red: { x: -3, y: 2, z: -6, i: 120 },
    subject: { x: 0, y: 0.9, z: 0 }, env: 0.26, fog: 0.03,
  },
  macro: {
    key: { x: 3.6, y: 6.2, z: 3.2, i: 260 }, rim: { x: -5, y: 3.2, z: 2.4, i: 150 }, kick: { x: 5, y: 1, z: 5, i: 26 }, red: { x: -4, y: 2, z: -5, i: 60 },
    subject: { x: 0.1, y: 0.9, z: 0 }, env: 0.24, fog: 0.03,
  },
  exploded: {
    key: { x: -4.5, y: 11, z: 8.5, i: 1150 }, rim: { x: 7, y: 8, z: -5, i: 1500 }, kick: { x: 8, y: 3, z: 9, i: 420 }, red: { x: -7, y: 2, z: -5, i: 260 },
    subject: { x: 0, y: 2.2, z: 0 }, env: 0.6, fog: 0.016,
  },
  redfill: {
    key: { x: -8, y: 3.4, z: 2.6, i: 420 }, rim: { x: 3, y: 5, z: 5, i: 60 }, kick: { x: -7, y: 1, z: -3, i: 90 }, red: { x: 3, y: 2, z: -5, i: 0 },
    subject: { x: -1, y: 0.8, z: 0 }, env: 0.4, fog: 0.02,
  },
  cloth: {
    key: { x: 10, y: 9, z: 12, i: 1500 }, rim: { x: -8, y: 6, z: 7, i: 900 }, kick: { x: 14, y: 1, z: -4, i: 330 }, red: { x: 6, y: -2, z: -12, i: 200 },
    subject: { x: 0, y: 13, z: 0.4 }, env: 0.42, fog: 0.008,
  },
  portrait: {
    key: { x: 10, y: 23, z: 17, i: 5200 }, rim: { x: -14, y: 15, z: -6, i: 7600 }, kick: { x: 22, y: 6, z: -2, i: 760 }, red: { x: -4, y: 8, z: 15, i: 900 },
    subject: { x: 0, y: 9, z: 0 }, env: 0.28, fog: 0.009,
  },
  lineup: {
    key: { x: 4, y: 17, z: 13, i: 2900 }, rim: { x: -24, y: 14, z: -10, i: 9000 }, kick: { x: 12, y: 3, z: 10, i: 260 }, red: { x: -14, y: 5, z: 4, i: 420 },
    subject: { x: 16.7, y: 2, z: 19.9 }, env: 0.4, fog: 0.007,
  },
} satisfies Record<string, Look>;

export function applyLook(l: Look) {
  for (const k of ['key', 'rim', 'kick', 'red', 'subject'] as const) Object.assign(film[k], l[k]);
  film.env = l.env;
  film.fog = l.fog;
}

/** Scrubbed master timeline. Its duration is exactly 1, so positions read as scroll fractions. */
export function buildFilmTimeline(): gsap.core.Timeline {
  resetFilm();
  applyLook(LOOKS.hall);
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
  const look = (l: Look, from: number, to: number, ease = 'sine.inOut') => {
    const d = Math.max(to - from, 0.0001);
    for (const k of ['key', 'rim', 'kick', 'red', 'subject'] as const) tl.to(film[k], { ...l[k], duration: d, ease }, from);
    tl.to(film, { env: l.env, fog: l.fog, duration: d, ease }, from);
  };
  const word = (id: WordId, inAt: number, standing: number, outAt?: number, gone?: number) => {
    tl.fromTo(film.words, { [id]: 0 }, { [id]: 1, duration: standing - inAt, ease: 'none', immediateRender: false }, inAt);
    if (outAt !== undefined) tl.to(film.words, { [id]: 2, duration: gone! - outAt, ease: 'none' }, outAt);
  };
  const swap = (at: number, v: Partial<Record<'hall' | 'studio' | 'figure' | 'collection' | 'beam', number>>) => tl.set(film, v, at);

  // 01 The arrival. Lights fail one by one; the last one left is on the shoe.
  tl.to(film.words, { afterHours: 2, duration: 0.045, ease: 'none' }, 0.05);
  word('streets', 0.05, 0.1, 0.135, 0.165);
  tl.to(film.red, { i: 0, duration: 0.02 }, 0.118);
  tl.to(film, { beam: 0, duration: 0.03 }, 0.125);
  look(LOOKS.black, 0.14, 0.168, 'power2.in');
  swap(0.169, { hall: 0, figure: 0, studio: 1 });

  // 02 The footwear.
  look(LOOKS.studio, 0.172, 0.205, 'power2.out');
  word('vector', 0.176, 0.212, 0.268, 0.3);
  tl.to(film, { float: 1, tilt: 1, duration: 0.04 }, 0.185);
  look(LOOKS.studioTurn, 0.225, 0.262);
  look(LOOKS.macro, 0.27, 0.3);
  tl.to(film, { tilt: 0, duration: 0.05 }, 0.262);

  // 03 The deconstruction. Outer parts leave first, the core opens last.
  look(LOOKS.exploded, 0.345, 0.41);
  const order = ['laces', 'outsole', 'tongue', 'upper', 'midsole', 'insole', 'cushion'];
  for (const part of PARTS) {
    const i = order.indexOf(part.id);
    tl.to(film.parts, { [part.id]: 1, duration: 0.052, ease: 'power2.inOut' }, 0.37 + i * 0.006);
    tl.to(film.parts, { [part.id]: 0, duration: 0.04, ease: 'power2.inOut' }, 0.62 + (order.length - 1 - i) * 0.0035);
  }
  word('runner', 0.378, 0.424, 0.448, 0.476);
  tl.to(film, { notes: 1, duration: 0.03, ease: 'none' }, 0.42);
  tl.to(film, { notes: 0, duration: 0.015, ease: 'none' }, 0.612);

  // 04 The apparel. Match cut: red suede fills the frame, then red cloth does.
  look(LOOKS.redfill, 0.65, 0.685);
  tl.to(film, { redshift: 1, duration: 0.02 }, 0.676);
  tl.to(film, { float: 0, duration: 0.03 }, 0.65);
  swap(0.702, { studio: 0, figure: 1 });
  look(LOOKS.cloth, 0.7019, 0.702);
  look(LOOKS.portrait, 0.775, 0.822);
  // The mark prints itself onto the patch once the cut has landed.
  tl.to(film, { mark: 1, duration: 0.012, ease: 'none' }, 0.706);
  swap(0.76, { hall: 1 });
  tl.to(film, { beam: 1, duration: 0.03 }, 0.785);
  word('shell', 0.784, 0.82, 0.85, 0.885);

  // 05 The collection.
  swap(0.84, { collection: 1 });
  look(LOOKS.lineup, 0.868, 0.93);
  word('drop', 0.888, 0.935);

  tl.to(film, { p: 1, duration: 1, ease: 'none' }, 0);
  return tl;
}
