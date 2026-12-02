import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'CampusFix — Smart Campus Infrastructure Reporting & Management',
  description:
    'Report it. Track it. Fix it. A production-ready SaaS platform for campus infrastructure reporting, AI-assisted triage, and verified resolution.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
      </head>
      <body className="min-h-screen bg-civic-canvas text-civic-heavy antialiased">
        {children}
      </body>
    </html>
  );
}
