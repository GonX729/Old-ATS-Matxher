'use client';
import Image from 'next/image';
import { formatPrice, productById, SAMPLE_COMMERCE_DATA } from '@/data/products';
import { scrollToId } from '@/lib/scroll';
import { bagTotal, MAX_QTY, useBag, useSheet } from '@/lib/store';
import { Sheet } from '../ui/Sheet';

export function BagSheet() {
  const { open, close } = useSheet();
  const { lines, setQty } = useBag();
  return (
    <Sheet side label="Bag" onClose={close}>
      <h2 className="name">Bag</h2>
      {lines.length === 0 ? (
        <div className="empty">
          <p className="lead">Nothing in here yet.</p>
          <button
            type="button"
            className="solid"
            onClick={() => {
              close();
              // wait for the sheet to release the scroll lock
              setTimeout(() => scrollToId('shop'), 50);
            }}
          >
            Shop the drop
          </button>
        </div>
      ) : (
        <>
          <ul className="lines-list">
            {lines.map((l) => {
              const p = productById(l.id)!;
              return (
                <li key={l.id + l.size}>
                  <Image src={p.images[0]} alt="" width={112} height={112} />
                  <div>
                    <strong>{p.name}</strong>
                    <span>{p.variant}</span>
                    <span>Size {l.size}</span>
                    <div className="qty">
                      <button type="button" onClick={() => setQty(l.id, l.size, l.qty - 1)} aria-label={l.qty === 1 ? `Remove ${p.name} ${l.size}` : `One fewer ${p.name} ${l.size}`}>−</button>
                      <output aria-label="Quantity">{l.qty}</output>
                      <button type="button" disabled={l.qty >= MAX_QTY} onClick={() => setQty(l.id, l.size, l.qty + 1)} aria-label={`One more ${p.name} ${l.size}`}>+</button>
                      <button type="button" className="text-link" onClick={() => setQty(l.id, l.size, 0)}>Remove</button>
                    </div>
                  </div>
                  <span className="price">{formatPrice(p.price * l.qty)}</span>
                </li>
              );
            })}
          </ul>
          <p className="total"><span>Subtotal</span><span>{formatPrice(bagTotal(lines))}</span></p>
          {SAMPLE_COMMERCE_DATA && <p className="fine">Prices are samples until launch.</p>}
          <button type="button" className="solid" onClick={() => open({ kind: 'checkout' })}>Continue to order</button>
        </>
      )}
    </Sheet>
  );
}
