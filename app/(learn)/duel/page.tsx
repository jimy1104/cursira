import type { Metadata } from 'next';
import { DuelHome } from '@/components/learn/duel/duel-home';

export const metadata: Metadata = {
  title: 'Live Duel',
  description: 'Challenge a friend to a real-time skill duel.',
};

export default async function DuelPage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string }>;
}) {
  const { pack } = await searchParams;
  return (
    <div className="relative bg-transparent">
      <DuelHome initialPack={pack} />
    </div>
  );
}
