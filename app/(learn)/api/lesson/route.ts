import { NextResponse } from 'next/server';
import { getLesson } from '@/lib/learn/curation/lesson';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** GET /api/lesson?slug=<slug>&title=<title> → Lesson (+ generator/mock flags). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get('slug')?.trim().toLowerCase() ?? '';
  const title = searchParams.get('title')?.trim() || slug.replace(/-/g, ' ');
  if (!SLUG.test(slug) || slug.length > 80 || title.length > 120) {
    return NextResponse.json(
      { error: 'Query parameter "slug" (kebab-case) is required; "title" max 120 chars.' },
      { status: 400 },
    );
  }
  try {
    const lesson = await getLesson(slug, title);
    return NextResponse.json(lesson, {
      headers: {
        'Cache-Control': 'private, max-age=300',
        ...(lesson.mock ? { 'X-DeepDive-Mock': '1' } : {}),
      },
    });
  } catch (err) {
    console.error('[deep-dive] lesson failed:', err);
    return NextResponse.json({ error: 'Could not build lesson.' }, { status: 500 });
  }
}
