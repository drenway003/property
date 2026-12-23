import type { Metadata } from 'next';
import { Inter, Noto_Sans_Sinhala, Noto_Sans_Tamil } from 'next/font/google';
import '../../../../packages/ui/styles/ui.css';
import { AppStateProvider } from '@/components/AppState';

const inter = Inter({ subsets: ['latin'], weight: ['400', '600'], variable: '--font-inter', display: 'swap' });
const notoSi = Noto_Sans_Sinhala({ subsets: ['sinhala'], weight: ['400', '600'], variable: '--font-si', display: 'swap' });
const notoTa = Noto_Sans_Tamil({ subsets: ['tamil'], weight: ['400', '600'], variable: '--font-ta', display: 'swap' });

export const metadata: Metadata = {
  title: 'Property Book — Sri Lankan Real Estate Marketplace',
  description:
    'Browse verified houses, apartments, land, annexes, commercial spaces, and shared rooms across Colombo and Kandy. Free to browse, call, and message.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${notoSi.variable} ${notoTa.variable}`}>
      <body>
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
