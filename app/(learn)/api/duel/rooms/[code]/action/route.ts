import { z } from 'zod';
import { duelErrorResponse } from '../../../_lib/http';
import { actOnDuel } from '../../../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  playerId: z.string(),
  token: z.string(),
  action: z.enum(['ready', 'unready', 'rematch', 'leave']),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid action' }, { status: 400 });
  }
  const { playerId, token, action } = parsed.data;
  try {
    const ok = await actOnDuel(code, playerId, token, action);
    return Response.json({ ok });
  } catch (error) {
    return duelErrorResponse(error);
  }
}
