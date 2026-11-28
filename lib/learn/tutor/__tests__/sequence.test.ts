// Run: npx tsx lib/learn/tutor/__tests__/sequence.test.ts
import assert from 'node:assert/strict';
import { checkSequence, gradeSequence, lcs } from '../grader';
import { buildPack } from '../pack';
import { ASL_PHRASES, choosePhrase, signsInMaterial, signTask, spellTask, tileWhy } from '../signs';
import { ASL, CPR, done, test } from './fixtures';

test('lcs finds the in-order part', () => {
  const r = lcs(['a', 'c', 'b', 'd'], ['a', 'b', 'c', 'd']);
  assert.equal(r.length, 3);
  assert.equal(r[0], 'a');
  assert.equal(r[2], 'd');
});

test('exact sequence scores 1', () => {
  const r = checkSequence(['me', 'like', 'you'], ['me', 'like', 'you']);
  assert.equal(r.exact, true);
  assert.equal(r.score, 1);
});

test('an accepted alternative order also counts as exact', () => {
  const r = checkSequence(['you', 'me', 'like'], ['me', 'like', 'you'], [['you', 'me', 'like']]);
  assert.equal(r.exact, true);
});

test('wrong order: misplaced tiles, partial score', () => {
  const r = checkSequence(['like', 'me', 'you'], ['me', 'like', 'you']);
  assert.equal(r.exact, false);
  assert.equal(r.inOrder.length, 2);
  assert.equal(r.misplaced.length, 1);
  assert.ok(r.score > 0.5 && r.score < 1);
});

test('extra and missing tiles are reported', () => {
  const r = checkSequence(['me', 'love', 'you'], ['me', 'like', 'you']);
  assert.deepEqual(r.extra, ['love']);
  assert.deepEqual(r.missing, ['like']);
});

test('sign tiles show the motion, reveal the gloss; distractors added', () => {
  const t = signTask('I like you', ['me', 'like', 'you'], [['you', 'me', 'like']], 'seed', 4);
  assert.ok(t);
  assert.equal(t.palette.length, 3 + 4);
  const like = t.palette.find((p) => p.id === 'like');
  assert.ok(like && !/like/i.test(like.label) && like.reveal === 'LIKE');
  assert.equal(signTask('x', ['not-a-sign'], [], 's'), null);
});

test('phrase choice follows the signs the lesson teaches', () => {
  const taught = signsInMaterial(ASL.keyPoints.join(' '));
  assert.ok(taught.includes('hello') && taught.includes('thank-you') && taught.includes('please'));
  const p = choosePhrase(taught, 'x');
  assert.ok(p.seq.some((s) => taught.includes(s)));
  assert.ok(ASL_PHRASES.includes(p));
});

test('fingerspelling task expects letters in order', () => {
  const t = spellTask('Valko', 's');
  assert.deepEqual(t.expected, ['letter:V', 'letter:A', 'letter:L', 'letter:K', 'letter:O']);
  assert.ok(t.palette.length >= 8);
});

test('ASL pack is emoji mode with follow-ups per sign', () => {
  const pack = buildPack(ASL);
  assert.equal(pack.mode, 'emoji');
  assert.ok(pack.main.sequence);
  for (const id of pack.main.focus) assert.ok(pack.followUps[id]?.sequence, `follow-up for ${id}`);
});

test('gradeSequence: wrong sign → misconception with the gloss, mastery < 90', () => {
  const pack = buildPack(ASL);
  const task = pack.main.sequence;
  assert.ok(task);
  const wrongTile = task.palette.find((t) => !task.expected.includes(t.id) && !task.alternatives.flat().includes(t.id));
  assert.ok(wrongTile);
  const chosen = [...task.expected.slice(0, -1), wrongTile.id];
  const r = gradeSequence(chosen, task, pack.concepts, (id) => id, tileWhy);
  assert.ok(r.mastery < 90);
  assert.equal(r.misconceptions.length, 1);
  assert.match(r.misconceptions[0].why, /means/);
  const ok = gradeSequence(task.expected, task, pack.concepts, (id) => id, tileWhy);
  assert.equal(ok.mastery, 100);
});

test('CPR steps pack: trap cards come from checkpoint distractors', () => {
  const pack = buildPack(CPR);
  assert.equal(pack.mode, 'steps');
  const s = pack.main.sequence;
  assert.ok(s);
  assert.equal(s.expected.length, 5);
  assert.ok(s.palette.some((t) => /water|compressions immediately/i.test(t.label)));
  const r = gradeSequence([...s.expected], s, pack.concepts, (id) => id, () => 'no');
  assert.equal(r.mastery, 100);
});

done('sequence.test');
