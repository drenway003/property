import type { Metadata } from 'next';
import localFont from 'next/font/local';
import '../../../../packages/ui/styles/ui.css';
import { AppStateProvider } from '@/components/AppState';

const inter = localFont({ src: '../../../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });
const notoSi = localFont({ src: '../../../../node_modules/@fontsource-variable/noto-sans-sinhala/files/noto-sans-sinhala-sinhala-wght-normal.woff2', weight: '100 900', variable: '--font-si', display: 'swap' });
const notoTa = localFont({ src: '../../../../node_modules/@fontsource-variable/noto-sans-tamil/files/noto-sans-tamil-tamil-wght-normal.woff2', weight: '100 900', variable: '--font-ta', display: 'swap' });

export function generateMetadata():Metadata { return {
  robots:process.env.PB_DEMO_LOGIN==='true'?{index:false,follow:false}:undefined,
  title: 'Property Book — Sri Lankan Real Estate Marketplace',
  description:
    'Browse verified houses, apartments, land, annexes, commercial spaces, and shared rooms across Colombo and Kandy. Free to browse, call, and message.',
}; }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${notoSi.variable} ${notoTa.variable}`}>
      <body>
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
