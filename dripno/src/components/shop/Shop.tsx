'use client';
import Image from 'next/image';
import { useMemo, useState } from 'react';
import { formatPrice, PRODUCTS, SAMPLE_COMMERCE_DATA, type Category } from '@/data/products';
import { useSheet } from '@/lib/store';

const CATS: { id: 'all' | Category; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'footwear', label: 'Footwear' },
  { id: 'clothing', label: 'Clothing' },
];

export function Shop() {
  const [cat, setCat] = useState<'all' | Category>('all');
  const [size, setSize] = useState('');
  const open = useSheet((s) => s.open);

  const inCat = useMemo(() => PRODUCTS.filter((p) => cat === 'all' || p.category === cat), [cat]);
  const groups = useMemo(() => {
    const g = new Map<string, Set<string>>();
    for (const p of inCat) {
      const k = p.category === 'footwear' ? 'Footwear' : 'Clothing';
      g.set(k, new Set([...(g.get(k) ?? []), ...p.sizes]));
    }
    return [...g];
  }, [inCat]);
  const list = inCat.filter((p) => !size || (p.sizes.includes(size) && !p.soldOut?.includes(size)));

  return (
    <section id="shop" className="shop" aria-labelledby="shop-title">
      <div className="shop-head">
        <h2 id="shop-title">The drop</h2>
        <div className="filters">
          <div role="group" aria-label="Filter by type" className="toggle">
            {CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={cat === c.id}
                onClick={() => {
                  setCat(c.id);
                  setSize('');
                }}
              >
                {c.label}
              </button>
            ))}
          </div>
          <label className="size-filter">
            <span>Size</span>
            <select value={size} onChange={(e) => setSize(e.target.value)}>
              <option value="">Any</option>
              {groups.map(([k, s]) => (
                <optgroup key={k} label={k}>
                  {[...s].map((x) => <option key={x}>{x}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="count" role="status">{list.length} {list.length === 1 ? 'piece' : 'pieces'}</p>
        </div>
        {SAMPLE_COMMERCE_DATA && <p className="fine">Prices and sizes are samples until launch.</p>}
      </div>

      <ul className={`grid n${list.length}`}>
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" className="piece" onClick={() => open({ kind: 'product', id: p.id })}>
              <Image src={p.images[0]} alt={p.alt} fill sizes="(max-width: 760px) 100vw, 60vw" />
              <Image src={p.images[1]} alt="" fill sizes="(max-width: 760px) 100vw, 60vw" className="alt" />
              <span className="piece-text">
                <span className="piece-name">{p.name}</span>
                <span>{p.variant}</span>
                <span className="price">{formatPrice(p.price)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
