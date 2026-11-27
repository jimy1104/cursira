import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { reward } from '@/lib/learn/progress/service';
import { badRequest, respond } from '../_respond';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  kind: z.enum(['answer', 'complete']),
  skillSlug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
});

/**
 * Coins + XP: 'answer' = +5 coins/+10 XP per correct answer (30/skill/day),
 * 'complete' = +50 coins/+100 XP + streak bonus, once per skill.
 * Response: progress snapshot + `reward` (what this call earned).
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues);
  const { userId } = await resolveLearnerId();
  return respond(() => reward(userId, parsed.data.kind, parsed.data.skillSlug));
}
