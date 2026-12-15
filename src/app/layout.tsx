import { Inter } from 'next/font/google';
import type { Metadata } from 'next';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Scheduler',
  description: 'AI-powered calendar scheduler',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}> 
        <main className="max-w-8xl mx-auto p-6">
          {children}
        </main>
      </body>
    </html>
  );
}
