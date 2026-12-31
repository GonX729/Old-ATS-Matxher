'use client';
import type Lenis from 'lenis';

/** The one smooth scroller, registered by <Film/>. Null under reduced motion. */
export const scroller: { lenis: Lenis | null } = { lenis: null };

export function scrollToY(y: number) {
  if (scroller.lenis) scroller.lenis.scrollTo(y, { duration: 1.8 });
  else window.scrollTo({ top: y });
}
export function scrollToFilm(p: number) {
  const el = document.getElementById('film');
  if (el) scrollToY(el.offsetTop + p * (el.offsetHeight - window.innerHeight));
}
export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (el) scrollToY(el.getBoundingClientRect().top + window.scrollY);
}
