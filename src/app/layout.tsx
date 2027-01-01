import { Inter } from 'next/font/google';
import type { Metadata } from 'next';
import { Header } from '@/components/layout-header/header';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Manik Projects',
  description: 'AI-powered applications dashboard',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <Header />
        <main className="app-main">
          {children}
        </main>
      </body>
    </html>
  );
}
