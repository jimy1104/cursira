import type { Metadata } from 'next';
import { DuelRoom } from '@/components/learn/duel/duel-room';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  return { title: `Duel ${code.toUpperCase()}` };
}

export default async function DuelRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return (
    <div className="relative bg-transparent">
      <DuelRoom code={clean} />
    </div>
  );
}
