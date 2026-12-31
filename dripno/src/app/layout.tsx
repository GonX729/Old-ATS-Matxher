import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import './globals.css';

const anton = localFont({ src: '../fonts/anton-latin-400-normal.woff2', variable: '--font-anton', display: 'swap' });
const dm = localFont({ src: '../fonts/dm-sans.woff2', variable: '--font-dm', weight: '100 1000', display: 'swap' });

export const metadata: Metadata = {
  title: 'DRIPNO | Original Footwear Co.',
  description: 'Walk through the DRIPNO drop: the Vector low-top, taken apart piece by piece, and the Signal Shell jacket.',
  icons: { icon: '/brand/icon.svg' },
};
export const viewport: Viewport = { themeColor: '#060607', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${anton.variable} ${dm.variable}`}>
      <body>{children}</body>
    </html>
  );
}
