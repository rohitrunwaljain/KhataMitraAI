import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/700.css";
import './globals.css';
import type { Metadata, Viewport } from 'next';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import { AppShell } from '@/components/app-shell';

export const metadata: Metadata = {
  title: 'KhataMitra AI — India\'s Voice-First Khata Book',
  description:
    'Ab Hisaab Likhna Nahi, Bas Bolna Hai! Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!',
  applicationName: 'KhataMitra AI',
  authors: [{ name: 'Rohit Runwal Jain' }],
  keywords: ['khata', 'bahi khata', 'udhaar', 'voice assistant', 'kirana', 'hisaab', 'India', 'AI Munim'],
  icons: {
    icon: '/khatamitra-icon.png',
    apple: '/khatamitra-icon.png',
  },
};

export const viewport: Viewport = {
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
    <html lang="en">
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
