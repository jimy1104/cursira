import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { buy } from '@/lib/learn/progress/service';
import { badRequest, respond } from '../_respond';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  itemId: z.string().min(1).max(60),
  /** Put it on right away (default true). */
  equip: z.boolean().default(true),
});

/** Spend coins on a shop item ("outfit:sailor", "item:crown"…). */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues);
  const { userId } = await resolveLearnerId();
  return respond(() => buy(userId, parsed.data.itemId, parsed.data.equip));
}
