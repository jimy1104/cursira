// Run: npx tsx lib/learn/tutor/__tests__/leitner.test.ts
import assert from 'node:assert/strict';
import { addCards, BOX_DAYS, deckSummary, dueCards, isDue, newCard, sanitizeDeck, schedule } from '../leitner';
import { done, test } from './fixtures';

const DAY = 86_400_000;
const t0 = new Date('2026-11-28T10:00:00Z');
const days = (c: { dueAt: string }) => Math.round((new Date(c.dueAt).getTime() - t0.getTime()) / DAY);

test('intervals are 1 / 7 / 15 / 30 days', () => {
  assert.deepEqual(BOX_DAYS, { 1: 1, 2: 7, 3: 15, 4: 30 });
});

test('new card lands in box 1 and is due today', () => {
  const c = newCard({ skillSlug: 'cpr', front: 'Depth?', back: '5–6 cm' }, t0);
  assert.equal(c.box, 1);
  assert.ok(isDue(c, t0));
});

test('right answers climb the boxes; box 4 stays at 30 days', () => {
  let c = newCard({ skillSlug: 'cpr', front: 'Q', back: 'A' }, t0);
  c = schedule(c, true, t0);
  assert.equal(c.box, 2);
  assert.equal(days(c), 7);
  c = schedule(c, true, t0);
  assert.equal(c.box, 3);
  assert.equal(days(c), 15);
  c = schedule(c, true, t0);
  assert.equal(c.box, 4);
  assert.equal(days(c), 30);
  c = schedule(c, true, t0);
  assert.equal(c.box, 4);
  assert.equal(days(c), 30);
});

test('a wrong answer sends the card back to box 1 (tomorrow)', () => {
  let c = newCard({ skillSlug: 'cpr', front: 'Q', back: 'A' }, t0);
  c = schedule(schedule(c, true, t0), true, t0);
  c = schedule(c, false, t0);
  assert.equal(c.box, 1);
  assert.equal(days(c), 1);
  assert.equal(c.lapses, 1);
  assert.equal(c.reviews, 3);
});

test('due list, dedupe and summary', () => {
  const a = newCard({ skillSlug: 's', front: 'One', back: '1' }, t0);
  const b = schedule(newCard({ skillSlug: 's', front: 'Two', back: '2' }, t0), true, t0);
  const { deck, added } = addCards([a], [a, b, newCard({ skillSlug: 's', front: ' one ', back: 'x' }, t0)]);
  assert.equal(added, 1, 'same front = same card');
  assert.deepEqual(dueCards(deck, t0).map((c) => c.id), [a.id]);
  const sum = deckSummary(deck, t0);
  assert.equal(sum.total, 2);
  assert.equal(sum.due, 1);
  assert.equal(sum.boxes[2], 1);
  assert.equal(sum.nextDueAt, b.dueAt);
  assert.ok(isDue(b, new Date(t0.getTime() + 7 * DAY)));
});

test('sanitizeDeck drops junk', () => {
  assert.deepEqual(sanitizeDeck('nope'), []);
  assert.equal(sanitizeDeck([{ id: 'x' }, newCard({ skillSlug: 's', front: 'f', back: 'b' }, t0)]).length, 1);
});

done('leitner.test');
