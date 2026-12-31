import type { ColorwayId } from './colorways';

export type Category = 'footwear' | 'clothing';

export interface Product {
  id: string;
  name: string;
  variant: string;
  category: Category;
  price: number;
  sizes: string[];
  soldOut?: string[];
  colorway?: ColorwayId;
  images: [string, string];
  alt: string;
  description: string;
  details: string[];
}

/**
 * Prices and size runs below are SAMPLES so the shop can be used end to end.
 * Replace them, then set this to false to remove the notices in the interface.
 */
export const SAMPLE_COMMERCE_DATA = true;

const SHOE_SIZES = ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];
const APPAREL_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const shoeDetails = ['Low-top court silhouette', 'Stitched overlays and perforated toe box', 'Seven eyelets a side, flat laces', 'Stitched cupsole, treaded outsole'];
const img = (n: string): [string, string] => [`/products/${n}-a.webp`, `/products/${n}-b.webp`];

export const PRODUCTS: Product[] = [
  {
    id: 'vector-racing-red', name: 'Vector', variant: 'Racing red', category: 'footwear', price: 6999, sizes: SHOE_SIZES, colorway: 'red',
    images: img('red'), alt: 'Vector low-top sneaker in racing red, off-white and black',
    description: 'The court low-top from the film. Red overlays, black strap, off-white base.', details: shoeDetails,
  },
  {
    id: 'signal-shell', name: 'Signal Shell', variant: 'Black', category: 'clothing', price: 8499, sizes: APPAREL_SIZES,
    images: img('shell'), alt: 'Oversized black hooded shell jacket with a red sleeve patch',
    description: 'An oversized hooded jacket, cut boxy with a dropped shoulder and a full front zip.',
    details: ['Boxy fit, dropped shoulder', 'Full front zip with red pull', 'Welt hand pockets and a flap chest pocket', 'Red DN patch on the right sleeve'],
  },
  {
    id: 'vector-black-white', name: 'Vector', variant: 'Black and white', category: 'footwear', price: 6999, sizes: SHOE_SIZES, colorway: 'mono',
    images: img('mono'), alt: 'Vector low-top sneaker in black and white',
    description: 'Black overlays on white. The pair from the launch poster.', details: shoeDetails,
  },
  {
    id: 'stack-cargo', name: 'Stack Cargo', variant: 'Washed black', category: 'clothing', price: 4499, sizes: APPAREL_SIZES,
    images: img('cargo'), alt: 'Baggy washed-black cargo pants stacked over red sneakers',
    description: 'Baggy through the leg and gathered at the hem, so it stacks over a low-top.',
    details: ['Baggy leg, gathered hem', 'Flap cargo pocket on each thigh', 'Double-stitched knee seams'],
  },
  {
    id: 'vector-butter', name: 'Vector', variant: 'Brown, white and butter yellow', category: 'footwear', price: 6999, sizes: SHOE_SIZES, colorway: 'butter',
    images: img('butter'), alt: 'Vector low-top sneaker in brown, white and butter yellow',
    description: 'Brown overlays with a butter yellow strap. The festive edit from the launch poster.', details: shoeDetails,
  },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);
export const formatPrice = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n);
