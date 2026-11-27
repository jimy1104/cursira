import { RewardError } from '@/lib/learn/progress/logic';

/** Shared error mapping for the progress POST routes. */
export async function respond<T>(work: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await work());
  } catch (error) {
    if (error instanceof RewardError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

export function badRequest(issues?: unknown) {
  return Response.json({ error: 'Invalid body', issues }, { status: 400 });
}
