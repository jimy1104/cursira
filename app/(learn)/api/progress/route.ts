import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { getProgress, markSkillComplete } from '@/lib/learn/progress/service';
import { getSampleSkill } from '@/lib/learn/skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { userId, anonymous } = await resolveLearnerId();
  const data = await getProgress(userId);
  return Response.json({ ...data, anonymous });
}

const attemptSchema = z.object({
  questionId: z.string().min(1).max(200),
  correct: z.boolean(),
  answeredAt: z.string().datetime(),
});

const bodySchema = z.object({
  skillSlug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'skillSlug must be kebab-case'),
  attempts: z.array(attemptSchema).max(500).default([]),
  /** Optional nicer medal labels (otherwise derived from the slug). */
  title: z.string().max(80).optional(),
  emoji: z.string().max(16).optional(),
});

/** Marks a skill complete, awards its medal and updates the streak. */
export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      { error: 'Invalid body', issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { userId } = await resolveLearnerId();
  const skill = getSampleSkill(parsed.data.skillSlug);
  const data = await markSkillComplete(userId, {
    ...parsed.data,
    title: parsed.data.title ?? skill?.title,
    emoji: parsed.data.emoji ?? skill?.emoji,
  });
  return Response.json(data);
}
