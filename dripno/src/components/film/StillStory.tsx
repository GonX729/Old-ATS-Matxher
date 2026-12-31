'use client';
import Image from 'next/image';
import { PARTS } from '@/data/components';

const FRAMES = [
  { id: 'arrival', title: 'After hours', text: 'Footwear and clothing, built for the streets.', alt: 'A hooded figure in a black oversized jacket, baggy cargos and red sneakers stands in a dark concrete hall in front of the words After Hours' },
  { id: 'footwear', title: 'Vector low-top', text: 'Red overlays on off-white, with a black strap that runs from the laces to the heel.', alt: 'The red Vector sneaker floating in a dark studio' },
  { id: 'construction', title: 'Inside the runner', text: '', alt: 'The Vector sneaker separated into laces, tongue, upper, insole, cushioning, midsole and outsole' },
  { id: 'apparel', title: 'Signal Shell', text: 'Oversized hooded jacket. Dropped shoulder, full zip, red patch on the sleeve.', alt: 'The complete outfit: black hooded shell jacket, cargos and red sneakers' },
] as const;

/** The same story as full-bleed stills: reduced motion, no WebGL, or a lost GPU. */
export function StillStory({ onPlay }: { onPlay?: () => void }) {
  return (
    <section id="film" aria-label="The DRIPNO story">
      {FRAMES.map((f, i) => {
        const H = i === 0 ? 'h1' : 'h2';
        return (
          <article key={f.id} id={`still-${f.id}`} className="still">
            <picture>
              <source media="(max-aspect-ratio: 4/5)" srcSet={`/stills/${f.id}-m.webp`} />
              <Image src={`/stills/${f.id}.webp`} alt={f.alt} fill sizes="100vw" priority={i === 0} unoptimized />
            </picture>
            <div className="still-copy">
              <H className="name">{f.title}</H>
              {f.text && <p className="lead">{f.text}</p>}
              {f.id === 'construction' && (
                <>
                  <dl className="still-parts">
                    {PARTS.map((p) => (
                      <div key={p.id}><dt>{p.name}</dt><dd>{p.note}</dd></div>
                    ))}
                  </dl>
                  <p className="fine">Construction is illustrative, modelled from the launch artwork.</p>
                </>
              )}
              {i === 0 && onPlay && <button type="button" className="text-link" onClick={onPlay}>Play the moving version</button>}
            </div>
          </article>
        );
      })}
    </section>
  );
}
