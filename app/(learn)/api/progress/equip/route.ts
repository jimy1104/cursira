import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { RewardError } from '@/lib/learn/progress/logic';
import { equip } from '@/lib/learn/progress/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  equippedMedalIds: z.array(z.string().max(200)).max(20),
});

/** Replaces the medals pinned on Valko (order = slot order). */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid body' }, { status: 400 });
  }
  const { userId } = await resolveLearnerId();
  try {
    return Response.json(await equip(userId, parsed.data.equippedMedalIds));
  } catch (error) {
    if (error instanceof RewardError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
