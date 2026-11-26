import { z } from 'zod';
import { isCouponId } from '@/lib/learn/progress/catalog';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { RewardError } from '@/lib/learn/progress/logic';
import { redeem } from '@/lib/learn/progress/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({ couponId: z.string() });

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !isCouponId(parsed.data.couponId)) {
    return Response.json({ error: 'Unknown coupon' }, { status: 400 });
  }
  const { userId } = await resolveLearnerId();
  try {
    return Response.json(await redeem(userId, parsed.data.couponId));
  } catch (error) {
    if (error instanceof RewardError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
