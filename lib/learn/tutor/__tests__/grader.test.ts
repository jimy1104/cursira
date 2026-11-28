// Run: npx tsx lib/learn/tutor/__tests__/grader.test.ts
import assert from 'node:assert/strict';
import { buildConcepts } from '../concepts';
import { findMisconceptions, gradeConcept, gradeExplanation, mergeBest, overallMastery, vagueNotes } from '../grader';
import { buildPack, misconceptionsFrom, modeFor } from '../pack';
import { canon, numberFits, numbers, stem } from '../text';
import { CPR, done, PROMPTING, test } from './fixtures';

const concepts = buildConcepts(CPR);
const depth = concepts[3];
const recoil = concepts[4];
const call = concepts[1];

test('stemmer + synonyms unify word forms', () => {
  assert.equal(stem('compressions'), stem('compress'));
  assert.equal(stem('breathing'), stem('breath'));
  assert.equal(canon('press'), canon('push'));
  assert.equal(canon('911'), canon('call'));
  assert.equal(canon('quickly'), canon('fast'));
});

test('number ranges are unit-aware', () => {
  const [r] = numbers('about 5–6 cm deep');
  assert.deepEqual(r, { lo: 5, hi: 6, unit: 'cm' });
  assert.ok(numberFits(r, numbers('2 inches')[0]), '2 in ≈ 5.1 cm fits');
  assert.ok(!numberFits(r, numbers('2 cm')[0]));
});

test('good paraphrase covers a concept (synonyms + numbers)', () => {
  const g = gradeConcept('Press firmly and quickly in the middle, around 5 or 6 cm, about 110 times per minute', depth);
  assert.equal(g.status, 'covered', JSON.stringify(g));
});

test('wrong number is flagged as a misconception', () => {
  const g = gradeConcept('Push hard and fast, about 2 cm deep', depth);
  assert.equal(g.status, 'wrong');
  assert.match(g.note ?? '', /5–6 cm/);
});

test('negation flip is wrong', () => {
  const g = gradeConcept("Don't let the chest recoil between compressions", recoil);
  assert.equal(g.status, 'wrong', JSON.stringify(g));
});

test('missing concept stays missing', () => {
  assert.equal(gradeConcept('I would sing a song', call).status, 'missing');
});

test('checkpoint distractors become misconceptions', () => {
  const list = misconceptionsFrom(CPR, concepts);
  const hits = findMisconceptions('First give the person some water and then wait', list, CPR.keyPoints);
  assert.equal(hits.length, 1);
  assert.match(hits[0].correct, /danger/);
});

test('word forms match in misconceptions ("type" vs "Typing")', () => {
  const list = [{ triggers: ['Typing in all caps'], wrong: 'Typing in all caps', correct: 'Show an example', why: 'caps do not help' }];
  assert.equal(findMisconceptions('just type it in all caps', list, ['Show an example of the output']).length, 1);
});

test('vague words and too-short answers are noted', () => {
  assert.ok(vagueNotes('do the stuff basically').length >= 2);
  assert.equal(vagueNotes('Check the scene is safe, call for help, then push hard and fast in the centre of the chest.').length, 0);
});

test('a complete explanation reaches mastery; a partial one does not', () => {
  const pack = buildPack(PROMPTING);
  assert.equal(pack.mode, 'explain');
  const focus = pack.concepts.filter((c) => pack.main.focus.includes(c.id));
  const full = gradeExplanation(
    'First give it context: who you are and what the result is for. Then show an example of the output you want, add constraints such as length, format and tone, and iterate by refining the prompt after each answer.',
    focus,
  );
  assert.ok(full.mastery >= 90, `full ${full.mastery} ${JSON.stringify(full.concepts)}`);
  const part = gradeExplanation('Just tell the AI some context about yourself and what it is for, then hope for the best.', focus);
  assert.ok(part.mastery < 90, `partial ${part.mastery}`);
  assert.ok(part.corrections.length > 0);
});

test('best-of across attempts; a wrong answer erases credit', () => {
  let best = mergeBest({}, [{ id: 'a', text: '', status: 'covered', score: 1 }]);
  best = mergeBest(best, [{ id: 'b', text: '', status: 'partial', score: 0.5 }]);
  assert.equal(overallMastery(best, ['a', 'b']), 75);
  best = mergeBest(best, [{ id: 'b', text: '', status: 'covered', score: 1 }]);
  assert.equal(overallMastery(best, ['a', 'b']), 100);
  best = mergeBest(best, [{ id: 'a', text: '', status: 'wrong', score: 0 }]);
  assert.equal(overallMastery(best, ['a', 'b']), 50);
  assert.equal(overallMastery(best, ['a', 'b'], 1), 38);
});

test('mode picks: CPR → steps, ASL → emoji, prompting → explain', () => {
  assert.equal(modeFor(CPR), 'steps');
  assert.equal(modeFor({ ...CPR, category: 'sign-language' }), 'emoji');
  assert.equal(modeFor(PROMPTING), 'explain');
});

done('grader.test');
