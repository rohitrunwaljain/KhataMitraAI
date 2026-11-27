import './globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { AppShell } from '@/components/app-shell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KhataMitra AI — India\'s Voice-First Khata Book',
  description:
    'Ab Hisaab Likhna Nahi, Bas Bolna Hai! Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!',
  applicationName: 'KhataMitra AI',
  authors: [{ name: 'Rohit Runwal Jain' }],
  keywords: ['khata', 'bahi khata', 'udhaar', 'voice assistant', 'kirana', 'hisaab', 'India', 'AI Munim'],
  icons: {
    icon: '/favicon.svg',
    apple: '/favicon.svg',
  },
};

export const metadataViewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#0B192F',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
