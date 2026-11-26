import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { duelErrorResponse } from '../_lib/http';
import { PACKS } from '../_lib/sample-pack';
import { createDuel } from '../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Available built-in question packs. */
export async function GET() {
  return Response.json({
    packs: PACKS.map((p) => ({
      slug: p.slug,
      title: p.title,
      emoji: p.emoji,
      questions: p.questions.length,
    })),
  });
}

/**
 * Create a room. Body: { name?, packSlug?, packTitle?, questions? }
 * `questions` (shared Question[] from a curated lesson) overrides the pack.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const { userId, name } = await resolveLearnerId();
    const creds = await createDuel({
      userId,
      name: body.name ?? name,
      packSlug: typeof body.packSlug === 'string' ? body.packSlug : undefined,
      packTitle: typeof body.packTitle === 'string' ? body.packTitle : undefined,
      questions: body.questions,
    });
    return Response.json(creds, { status: 201 });
  } catch (error) {
    return duelErrorResponse(error);
  }
}
