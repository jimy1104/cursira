import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { reviewBody } from '@/lib/learn/tutor/schema';
import { reviewAnswer } from '@/lib/learn/tutor/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/tutor/review { material, questionId, answer | sequence } →
 * rubric review (≤1 Gemini call, else the deterministic quick check),
 * mastery, remediation plans and — once mastered — stretch + field manual.
 */
export async function POST(request: Request) {
  const parsed = reviewBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid body', issues: parsed.error.issues }, { status: 400 });
  const { userId } = await resolveLearnerId();
  try {
    const out = await reviewAnswer({ userId, ...parsed.data });
    if ('error' in out) return Response.json({ error: out.error }, { status: out.status });
    return Response.json(out);
  } catch (err) {
    console.error('[cursito] tutor review failed:', err);
    return Response.json({ error: 'Valko got tangled in seaweed. Try again!' }, { status: 500 });
  }
}
