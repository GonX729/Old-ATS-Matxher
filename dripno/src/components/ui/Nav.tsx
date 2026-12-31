'use client';
import { useEffect } from 'react';
import { scrollToFilm, scrollToId, scrollToY } from '@/lib/scroll';
import { bagCount, useBag, useSheet } from '@/lib/store';

const LINKS = [
  { label: 'Sneaker', p: 0.215, still: 'still-footwear' },
  { label: 'Construction', p: 0.436, still: 'still-construction' },
  { label: 'Jacket', p: 0.826, still: 'still-apparel' },
];

export function Nav() {
  const count = useBag((s) => bagCount(s.lines));
  const open = useSheet((s) => s.open);
  useEffect(() => void useBag.persist.rehydrate(), []);

  const go = (l: (typeof LINKS)[number]) => (document.getElementById(l.still) ? scrollToId(l.still) : scrollToFilm(l.p));
  return (
    <header className="nav">
      <a className="skip" href="#shop">Skip to the shop</a>
      <button type="button" className="logo" onClick={() => scrollToY(0)} aria-label="DRIPNO, back to the start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.svg" alt="" width={52} height={40} />
      </button>
      <nav aria-label="Main">
        {LINKS.map((l) => (
          <button key={l.label} type="button" className="only-wide" onClick={() => go(l)}>{l.label}</button>
        ))}
        <button type="button" onClick={() => scrollToId('shop')}>Shop</button>
        <button type="button" onClick={() => open({ kind: 'bag' })} aria-label={`Bag, ${count} ${count === 1 ? 'item' : 'items'}`}>
          Bag{count > 0 && <b>{count}</b>}
        </button>
      </nav>
    </header>
  );
}
