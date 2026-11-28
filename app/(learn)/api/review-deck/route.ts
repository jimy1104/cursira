import { resolveLearnerId } from '@/lib/learn/progress/identity';
import { addDeckCards, getDeck, removeDeckCard, reviewDeckCard } from '@/lib/learn/progress/service';
import { deckBody } from '@/lib/learn/tutor/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/review-deck → { cards, due, summary } (Leitner boxes 1–4). */
export async function GET() {
  const { userId } = await resolveLearnerId();
  return Response.json(await getDeck(userId), { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * POST /api/review-deck
 *   { action: 'add', cards: [{ skillSlug, front, back }] }
 *   { action: 'review', cardId, correct }   right → next box, wrong → box 1
 *   { action: 'remove', cardId }
 */
export async function POST(request: Request) {
  const parsed = deckBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid body', issues: parsed.error.issues }, { status: 400 });
  const { userId } = await resolveLearnerId();
  const b = parsed.data;
  if (b.action === 'add') return Response.json(await addDeckCards(userId, b.cards));
  if (b.action === 'review') return Response.json(await reviewDeckCard(userId, b.cardId, b.correct));
  return Response.json(await removeDeckCard(userId, b.cardId));
}
