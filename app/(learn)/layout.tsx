import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { OceanBackdrop } from '@/components/learn/ocean/ocean-backdrop';
import { TopBar } from '@/components/learn/ui/top-bar';
import './learn.css';

const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-dd-display',
});

export const metadata: Metadata = {
  title: {
    default: 'Deep Dive – Learn any skill in a day',
    template: '%s · Deep Dive',
  },
  description:
    'Dive into bite-sized skills with the best short videos, playful games and Valko the diver.',
};

export const viewport: Viewport = {
  themeColor: '#04223a',
};

export default function LearnLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className={`dd-root ${display.variable}`}>
      <OceanBackdrop />
      <div className="dd-shell">
        <TopBar />
        <main id="dd-main" className="dd-panel">
          {children}
        </main>
      </div>
    </div>
  );
}
