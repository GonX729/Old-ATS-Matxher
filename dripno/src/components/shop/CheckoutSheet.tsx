'use client';
import { useState, type FormEvent } from 'react';
import { formatPrice, productById } from '@/data/products';
import { bagTotal, useBag, useSheet } from '@/lib/store';
import { Sheet } from '../ui/Sheet';

const FIELDS = [
  { name: 'name', label: 'Full name', autoComplete: 'name', error: 'Enter the name for the order.' },
  { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel', pattern: '[+0-9 \\(\\)\\-]{8,18}', error: 'Enter a phone number with at least 8 digits.' },
  { name: 'address', label: 'Delivery address', autoComplete: 'street-address', error: 'Enter the delivery address.' },
  { name: 'pin', label: 'PIN code', autoComplete: 'postal-code', inputMode: 'numeric' as const, pattern: '[0-9]{6}', error: 'Enter a 6-digit PIN code.' },
];

/**
 * Collects an order and hands the shopper a written summary. Nothing is sent
 * anywhere: connect a payment provider or order API inside `submit`.
 */
export function CheckoutSheet() {
  const { open, close } = useSheet();
  const lines = useBag((s) => s.lines);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState('');
  const [copied, setCopied] = useState<'' | 'yes' | 'no'>('');

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const bad: Record<string, string> = {};
    for (const f of FIELDS) {
      const el = form.elements.namedItem(f.name) as HTMLInputElement;
      if (!el.value.trim() || !el.validity.valid) bad[f.name] = f.error;
    }
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) return (form.elements.namedItem(first) as HTMLInputElement).focus();
    const d = new FormData(form);
    setSummary(
      [
        'DRIPNO order request',
        ...lines.map((l) => {
          const p = productById(l.id)!;
          return `${l.qty} × ${p.name}, ${p.variant}, size ${l.size}: ${formatPrice(p.price * l.qty)}`;
        }),
        `Subtotal: ${formatPrice(bagTotal(lines))}`,
        '',
        `${d.get('name')}, ${d.get('phone')}`,
        `${d.get('address')}, ${d.get('pin')}`,
      ].join('\n'),
    );
  };

  return (
    <Sheet side label="Order" onClose={close}>
      <h2 className="name">{summary ? 'Order summary' : 'Your details'}</h2>
      {summary ? (
        <div className="summary">
          <p className="lead">This order has not been placed. Online payment isn’t connected yet, so copy the summary and send it to DRIPNO to confirm.</p>
          <pre tabIndex={0}>{summary}</pre>
          <button type="button" className="solid" onClick={() => navigator.clipboard.writeText(summary).then(() => setCopied('yes'), () => setCopied('no'))}>Copy summary</button>
          <p role="status">{copied === 'yes' ? 'Summary copied.' : copied === 'no' ? 'Your browser blocked copying. Select the text above instead.' : ''}</p>
          <button type="button" className="text-link" onClick={() => setSummary('')}>Edit details</button>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="checkout">
          {FIELDS.map(({ error, label, ...f }) => (
            <div key={f.name}>
              <label htmlFor={`f-${f.name}`}>{label}</label>
              <input id={`f-${f.name}`} type="text" required aria-invalid={!!errors[f.name]} aria-describedby={errors[f.name] ? `e-${f.name}` : undefined} {...f} />
              {errors[f.name] && <p id={`e-${f.name}`} className="error">{error}</p>}
            </div>
          ))}
          <p className="total"><span>Subtotal</span><span>{formatPrice(bagTotal(lines))}</span></p>
          <button type="submit" className="solid" disabled={!lines.length}>Review order</button>
          <button type="button" className="text-link" onClick={() => open({ kind: 'bag' })}>Back to bag</button>
        </form>
      )}
    </Sheet>
  );
}
