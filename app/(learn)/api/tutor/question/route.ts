import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { questionBody } from '@/lib/learn/tutor/schema';
import { startQuestion } from '@/lib/learn/tutor/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * POST /api/tutor/question { material, questionId? } → Valko's question
 * (+ saved state so "continue later" resumes). The pack behind it costs at
 * most one Gemini call per skill and is cached.
 */
export async function POST(request: Request) {
  const parsed = questionBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid body', issues: parsed.error.issues }, { status: 400 });
  const { userId } = await resolveLearnerId();
  try {
    return Response.json(await startQuestion(userId, parsed.data.material, parsed.data.questionId));
  } catch (err) {
    console.error('[cursito] tutor question failed:', err);
    return Response.json({ error: 'Valko got tangled in seaweed. Try again!' }, { status: 500 });
  }
}
