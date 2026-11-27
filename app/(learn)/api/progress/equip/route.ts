import { z } from 'zod';
import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { equip, equipShopItem } from '@/lib/learn/progress/service';
import { badRequest, respond } from '../_respond';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.union([
  /** Replaces the medals pinned on the character (order = slot order). */
  z.object({ equippedMedalIds: z.array(z.string().max(200)).max(20) }),
  /** Put on / take off an owned outfit or accessory. */
  z.object({ itemId: z.string().min(1).max(60), equipped: z.boolean() }),
]);

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues);
  const { userId } = await resolveLearnerId();
  const body = parsed.data;
  return respond(() =>
    'itemId' in body
      ? equipShopItem(userId, body.itemId, body.equipped)
      : equip(userId, body.equippedMedalIds),
  );
}
