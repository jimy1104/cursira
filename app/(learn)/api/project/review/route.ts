import { z } from 'zod';
import { reviewProject } from '@/lib/learn/project/llm-review';
import { getSampleSkill } from '@/lib/learn/skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const bodySchema = z.object({
  skillSlug: z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9-]*$/),
  idea: z.string().max(2000).default(''),
  links: z.array(z.string().max(500)).max(10).default([]),
  prompt: z.string().max(6000).default(''),
  /** Key points of the lesson, so the review can refer to what was taught. */
  keyPoints: z.array(z.string().max(300)).max(12).optional(),
});

/** POST /api/project/review → rubric review + improved prompt (+ medal when earned). */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid body', issues: parsed.error.issues }, { status: 400 });
  }
  const { keyPoints, ...sub } = parsed.data;
  if (sub.idea.trim().length < 3 && sub.prompt.trim().length < 3) {
    return Response.json({ error: 'Write your idea or your prompt first.' }, { status: 400 });
  }
  const skill = getSampleSkill(sub.skillSlug);
  const review = await reviewProject(sub, skill, keyPoints);

  // Reward a real attempt with a medal. Progress storage is optional: never fail the review.
  let newMedals: unknown[] = [];
  const earned = sub.idea.trim().split(/\s+/).length >= 4 && sub.prompt.trim().split(/\s+/).length >= 8;
  if (earned) {
    try {
      const [{ resolveLearnerId }, { awardProjectMedal }] = await Promise.all([
        import('@/lib/learn/progress/identity'),
        import('@/lib/learn/progress/service'),
      ]);
      const { userId } = await resolveLearnerId();
      newMedals = await awardProjectMedal(userId);
    } catch (err) {
      console.warn('[cursito] project medal not saved:', (err as Error).message);
    }
  }
  return Response.json({ review, newMedals });
}
