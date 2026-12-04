import './globals.css';
import Shell from '@/components/Shell';

export const metadata = {
  title: 'InstanHire — Tailor your resume to a job',
  description: 'Paste a job link, check your existing resume ATS score, and download an accurate, tailored LaTeX resume.',
};
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#16a34a' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
