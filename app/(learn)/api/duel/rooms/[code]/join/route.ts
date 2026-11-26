import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { duelErrorResponse } from '../../../_lib/http';
import { joinDuel } from '../../../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const body = (await request.json().catch(() => ({}))) as { name?: unknown };
  try {
    const { userId, name } = await resolveLearnerId();
    return Response.json(await joinDuel(code, { userId, name: body.name ?? name }));
  } catch (error) {
    return duelErrorResponse(error);
  }
}
