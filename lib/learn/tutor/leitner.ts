// Leitner spaced repetition: box 1 daily, box 2 every 7 days, box 3 every 15,
// box 4 every 30. Right → next box; wrong → back to box 1.

import { hash } from './text';
import type { ReviewCard } from './types';

export const BOX_DAYS = { 1: 1, 2: 7, 3: 15, 4: 30 } as const;
export const MAX_CARDS = 300;
const DAY = 86_400_000;

export function newCard(input: { skillSlug: string; front: string; back: string }, now = new Date()): ReviewCard {
  return {
    id: `card-${hash(`${input.skillSlug}|${input.front.trim().toLowerCase()}`).toString(36)}`,
    skillSlug: input.skillSlug,
    front: input.front.trim().slice(0, 300),
    back: input.back.trim().slice(0, 600),
    box: 1,
    // A fresh card is due right away (box 1 = every day).
    dueAt: now.toISOString(),
    createdAt: now.toISOString(),
    reviews: 0,
    lapses: 0,
  };
}

/** Next state after a review. */
export function schedule(card: ReviewCard, correct: boolean, now = new Date()): ReviewCard {
  const box = (correct ? Math.min(4, card.box + 1) : 1) as ReviewCard['box'];
  return {
    ...card,
    box,
    dueAt: new Date(now.getTime() + BOX_DAYS[box] * DAY).toISOString(),
    lastReviewedAt: now.toISOString(),
    reviews: card.reviews + 1,
    lapses: card.lapses + (correct ? 0 : 1),
  };
}

/** Due by the end of today (local server day, UTC). */
export function isDue(card: ReviewCard, now = new Date()): boolean {
  const end = new Date(now);
  end.setUTCHours(23, 59, 59, 999);
  return new Date(card.dueAt).getTime() <= end.getTime();
}

export function dueCards(deck: ReviewCard[], now = new Date()): ReviewCard[] {
  return deck.filter((c) => isDue(c, now)).sort((a, b) => a.box - b.box || a.dueAt.localeCompare(b.dueAt));
}

/** Add cards (deduped by id), newest kept, capped. */
export function addCards(deck: ReviewCard[], cards: ReviewCard[]): { deck: ReviewCard[]; added: number } {
  const ids = new Set(deck.map((c) => c.id));
  const fresh = cards.filter((c) => !ids.has(c.id));
  const next = [...deck, ...fresh];
  return { deck: next.slice(Math.max(0, next.length - MAX_CARDS)), added: fresh.length };
}

export function deckSummary(deck: ReviewCard[], now = new Date()) {
  const boxes = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<1 | 2 | 3 | 4, number>;
  for (const c of deck) boxes[c.box]++;
  const upcoming = deck
    .filter((c) => !isDue(c, now))
    .map((c) => c.dueAt)
    .sort()[0];
  return { total: deck.length, due: dueCards(deck, now).length, boxes, nextDueAt: upcoming ?? null };
}

export function sanitizeDeck(raw: unknown): ReviewCard[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (c): c is ReviewCard =>
        !!c && typeof c === 'object' && typeof c.id === 'string' && typeof c.front === 'string' && typeof c.back === 'string' && [1, 2, 3, 4].includes(c.box) && typeof c.dueAt === 'string',
    )
    .slice(-MAX_CARDS);
}
