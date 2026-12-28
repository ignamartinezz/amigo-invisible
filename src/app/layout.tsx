import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Fredoka, Nunito } from 'next/font/google';

import { SiteFooter, SiteHeader } from '@/components/SiteAttribution';
import { ThemeProvider } from '@/components/ThemeProvider';

import './globals.css';

const fredoka = Fredoka({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-fredoka',
});

const nunito = Nunito({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-nunito',
});

export const metadata: Metadata = {
  title: '🎁 Amigo Invisible Familiar',
  description:
    'Sorteá el Amigo Invisible de tu familia con links secretos por WhatsApp, pistas de regalo y preguntas anónimas. Nadie se entera de quién le regala a quién.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="es" className={`${fredoka.variable} ${nunito.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
