'use client';
import { useSheet } from '@/lib/store';
import { BagSheet } from './BagSheet';
import { CheckoutSheet } from './CheckoutSheet';
import { ProductSheet } from './ProductSheet';

export function Sheets() {
  const sheet = useSheet((s) => s.sheet);
  if (!sheet) return null;
  if (sheet.kind === 'product') return <ProductSheet key={sheet.id} id={sheet.id} />;
  return sheet.kind === 'bag' ? <BagSheet /> : <CheckoutSheet />;
}
