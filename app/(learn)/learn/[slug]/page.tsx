import type { Metadata } from 'next';
import { LessonPlayer } from '@/components/learn/lesson/lesson-player';
import { getSampleSkill } from '@/lib/learn/skills';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<{ title?: string | string[]; step?: string | string[] }>;

function titleFromSlug(slug: string) {
  const known = getSampleSkill(decodeURIComponent(slug));
  if (known) return known.title;
  return decodeURIComponent(slug)
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: titleFromSlug(slug) };
}

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const { title, step } = await searchParams;
  const titleText = Array.isArray(title) ? title[0] : title;

  // Transparent page: the ocean background from the (learn) layout shows through.
  return (
    <main className="min-h-dvh bg-transparent">
      <LessonPlayer
        slug={decodeURIComponent(slug)}
        title={titleText || titleFromSlug(slug)}
        resumeTeach={step === 'teach'}
      />
    </main>
  );
}
