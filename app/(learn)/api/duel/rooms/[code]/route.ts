import { peekDuel } from '../../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public room summary (no answers, no tokens). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const view = await peekDuel(code);
  if (!view) return Response.json({ error: 'Room not found' }, { status: 404 });
  return Response.json(view);
}
