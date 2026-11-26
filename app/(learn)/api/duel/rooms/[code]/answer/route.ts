import { z } from 'zod';
import { duelErrorResponse } from '../../../_lib/http';
import { answerDuel } from '../../../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  playerId: z.string(),
  token: z.string(),
  round: z.number().int().min(0),
  answer: z.union([
    z.number().int(),
    z.string().max(120),
    z.array(z.number().int()).max(10),
  ]),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: 'Invalid answer' }, { status: 400 });
  }
  const { playerId, token, round, answer } = parsed.data;
  try {
    const outcome = await answerDuel(code, playerId, token, round, answer);
    return Response.json(outcome, { status: outcome.ok ? 200 : 409 });
  } catch (error) {
    return duelErrorResponse(error);
  }
}
