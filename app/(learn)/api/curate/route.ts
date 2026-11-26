import { NextResponse } from 'next/server';
import { curateSkill } from '@/lib/learn/curation/curate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** GET /api/curate?skill=<title> → ranked English videos for a skill. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const skill = searchParams.get('skill')?.trim();
  if (!skill || skill.length > 120) {
    return NextResponse.json(
      { error: 'Query parameter "skill" is required (max 120 chars).' },
      { status: 400 },
    );
  }
  const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit') ?? 10) || 10));
  const { descriptions: _internal, ...result } = await curateSkill(skill);
  return NextResponse.json(
    { ...result, videos: result.videos.slice(0, limit) },
    {
      headers: {
        'Cache-Control': 'private, max-age=300',
        ...(result.source === 'mock' ? { 'X-DeepDive-Mock': '1' } : {}),
      },
    },
  );
}
