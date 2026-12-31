'use client';
import Image from 'next/image';
import { useState } from 'react';
import { formatPrice, PRODUCTS, productById, SAMPLE_COMMERCE_DATA } from '@/data/products';
import { useBag, useSheet } from '@/lib/store';
import { Sheet } from '../ui/Sheet';

export function ProductSheet({ id }: { id: string }) {
  const p = productById(id)!;
  const { open, close } = useSheet();
  const add = useBag((s) => s.add);
  const [size, setSize] = useState('');
  const [missing, setMissing] = useState(false);
  const [added, setAdded] = useState('');
  const siblings = PRODUCTS.filter((x) => x.name === p.name);

  return (
    <Sheet label={`${p.name}, ${p.variant}`} onClose={close}>
      <div className="product">
        <div className="product-shots">
          {p.images.map((src, i) => (
            <div key={src}><Image src={src} alt={i ? `${p.alt}, second view` : p.alt} fill sizes="(max-width: 900px) 100vw, 58vw" priority={!i} /></div>
          ))}
        </div>
        <div className="product-info">
          <h2 className="name">{p.name}</h2>
          <p>{p.variant}</p>
          <p className="price">{formatPrice(p.price)}{SAMPLE_COMMERCE_DATA && <small> sample price</small>}</p>
          <p className="lead">{p.description}</p>

          {siblings.length > 1 && (
            <div className="siblings">
              {siblings.map((s) => (
                <button key={s.id} type="button" aria-current={s.id === id} onClick={() => open({ kind: 'product', id: s.id })}>{s.variant}</button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!size) return setMissing(true);
              add(p.id, size);
              setAdded(size);
            }}
          >
            <fieldset className="sizes" aria-describedby={missing ? 'size-error' : undefined}>
              <legend>Size</legend>
              {p.sizes.map((s) => (
                <label key={s}>
                  <input
                    type="radio"
                    name="size"
                    value={s}
                    checked={size === s}
                    disabled={p.soldOut?.includes(s)}
                    onChange={() => {
                      setSize(s);
                      setMissing(false);
                      setAdded('');
                    }}
                  />
                  <span>{s.replace('UK ', '')}</span>
                </label>
              ))}
            </fieldset>
            {p.category === 'footwear' && <p className="fine">UK sizes</p>}
            <p id="size-error" className="error" role="alert">{missing ? 'Choose a size to add this to your bag.' : ''}</p>
            <button type="submit" className="solid">Add to bag</button>
            <p className="added" role="status">
              {added && (
                <>Added to bag, size {added}. <button type="button" className="text-link" onClick={() => open({ kind: 'bag' })}>View bag</button></>
              )}
            </p>
          </form>
          <ul className="details">{p.details.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="fine">Images are 3D renders. Materials and measurements will be confirmed before sale.</p>
        </div>
      </div>
    </Sheet>
  );
}
