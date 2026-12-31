'use client';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { film } from '@/animations/film';
import { buildFilmTimeline, sceneAt } from '@/animations/timeline';
import { detectTier, hasWebGL2, useMedia, type Tier } from '@/lib/quality';
import { scroller } from '@/lib/scroll';
import { useFilm } from '@/lib/store';
import { Overlay } from './Overlay';
import { StillStory } from './StillStory';

gsap.registerPlugin(ScrollTrigger, useGSAP);
const Scene = dynamic(() => import('./Scene'), { ssr: false });

/** If the 3D stage throws (driver, memory, failed download), the stills take over. */
class Guard extends Component<{ onError: () => void; children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Mode = 'pending' | 'film' | 'stills';

export function Film() {
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [mode, setMode] = useState<Mode>('pending');
  const [tier, setTier] = useState<Tier>('high');
  const [optIn, setOptIn] = useState(false);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    const ok = hasWebGL2() && !new URLSearchParams(location.search).has('stills');
    setWebgl(ok);
    setTier(detectTier());
    setMode(ok && (!reduced || optIn) ? 'film' : 'stills');
  }, [reduced, optIn]);

  if (mode === 'stills') return <StillStory onPlay={webgl && reduced ? () => setOptIn(true) : undefined} />;
  return (
    <FilmStage
      tier={tier}
      live={mode === 'film'}
      onFail={() => {
        setWebgl(false);
        setMode('stills');
      }}
    />
  );
}

function FilmStage({ tier, live, onFail }: { tier: Tier; live: boolean; onFail: () => void }) {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(true);
  const ready = useFilm((s) => s.ready);
  const part = useFilm((s) => s.part);
  const assembled = useFilm((s) => s.assembled);

  useGSAP(
    () => {
      if (!live) return;
      const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9, syncTouch: false });
      scroller.lenis = lenis;
      const tick = (t: number) => lenis.raf(t * 1000);
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const tl = buildFilmTimeline();
      const st = ScrollTrigger.create({
        trigger: section.current,
        start: 'top top',
        end: 'bottom bottom',
        animation: tl,
        scrub: true,
        onUpdate: (s) => {
          useFilm.getState().setScene(sceneAt(s.progress));
          section.current?.toggleAttribute('data-moving', s.progress > 0.012);
        },
      });
      // Stop rendering once the shop has fully covered the stage.
      const vis = ScrollTrigger.create({ trigger: section.current, start: 'top bottom', end: 'bottom top', onToggle: (s) => setActive(s.isActive) });
      ScrollTrigger.refresh();
      return () => {
        st.kill();
        vis.kill();
        tl.kill();
        gsap.ticker.remove(tick);
        lenis.destroy();
        scroller.lenis = null;
      };
    },
    { dependencies: [live] },
  );

  useEffect(() => {
    gsap.to(film, { partFocus: part ? 1 : 0, duration: 1.1, ease: 'power3.inOut', overwrite: 'auto' });
  }, [part]);
  useEffect(() => {
    const t = gsap.to(film, { assembled: assembled ? 1 : 0, duration: 1.2, ease: 'power3.inOut' });
    return () => void t.kill();
  }, [assembled]);

  return (
    <section ref={section} id="film" className="film" aria-label="The DRIPNO film">
      <div className="stage">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/stills/arrival-m.webp" />
          <Image src="/stills/arrival.webp" alt="" fill priority unoptimized sizes="100vw" className={`poster ${ready ? 'is-gone' : ''}`} />
        </picture>
        {live && (
          <Guard onError={onFail}>
            <div className={`canvas ${ready ? 'is-ready' : ''}`}>
              <Scene tier={tier} active={active} onLost={onFail} />
            </div>
          </Guard>
        )}
        <Overlay />
      </div>
    </section>
  );
}
