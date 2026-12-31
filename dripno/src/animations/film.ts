/**
 * The film's live state. GSAP writes to it, the render loop reads from it.
 * It is a plain mutable object on purpose: nothing here should re-render React.
 */
export type WordId = 'afterHours' | 'streets' | 'vector' | 'runner' | 'shell' | 'drop';

export const film = {
  /** Overall scroll progress, 0..1. */
  p: 0,
  /** Which set is on stage. Only one is ever visible. */
  hall: 1,
  studio: 0,
  figure: 1,
  collection: 0,
  /** Sneaker choreography. */
  tilt: 0,
  float: 0,
  parts: { laces: 0, tongue: 0, upper: 0, insole: 0, cushion: 0, midsole: 0, outsole: 0 },
  /** Overlay colour bleeds to racing red so the cut into the sleeve patch is invisible. */
  redshift: 0,
  /** Opacity of the logo on the sleeve patch. */
  mark: 0,
  /** User-driven overrides, tweened in Sneaker controls. */
  assembled: 0,
  partFocus: 0,
  notes: 0,
  /** Light rig: positions are relative to the shot subject. */
  key: { x: 14, y: 26, z: 14, i: 0 },
  rim: { x: -16, y: 16, z: -14, i: 0 },
  kick: { x: 4, y: 4, z: 22, i: 0 },
  red: { x: 6, y: 9, z: -14, i: 0 },
  subject: { x: 0, y: 8, z: 0 },
  env: 0.12,
  beam: 1,
  fog: 0.012,
  /** Letter choreography: 0 hidden, 1 standing, 2 gone. */
  words: { afterHours: 1, streets: 0, vector: 0, runner: 0, shell: 0, drop: 0 } as Record<WordId, number>,
};
export type Film = typeof film;

const START = structuredClone(film);
/** Back to frame one. Needed when the timeline is rebuilt (remount, breakpoint change). */
export function resetFilm() {
  const { assembled, partFocus } = film;
  for (const k of Object.keys(START) as (keyof Film)[]) {
    const v = START[k];
    if (typeof v === 'object') Object.assign(film[k] as object, v);
    else (film as Record<string, unknown>)[k] = v;
  }
  Object.assign(film, { assembled, partFocus });
}
