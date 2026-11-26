import 'server-only';

import { DuelError } from './server';

export function duelErrorResponse(error: unknown) {
  if (error instanceof DuelError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error('[duel]', error);
  return Response.json({ error: 'Something went wrong' }, { status: 500 });
}
