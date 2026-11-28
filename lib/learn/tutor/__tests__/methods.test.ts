// Run: npx tsx lib/learn/tutor/__tests__/methods.test.ts
import assert from 'node:assert/strict';
import { gradeExplanation } from '../grader';
import { isTheoryHeavy, type MethodContext, planRemediation, selectMethods } from '../methods';
import { buildPack } from '../pack';
import { CPR, done, PROMPTING, test } from './fixtures';

const base: MethodContext = { mode: 'explain', status: 'missing', attempt: 1, gapCount: 1, theoryHeavy: false, lessonMinutes: 5 };
const first = (ctx: Partial<MethodContext>) => selectMethods({ ...base, ...ctx })[0].method;

test('missing idea → active recall first, spaced repetition always offered', () => {
  const m = selectMethods(base).map((x) => x.method);
  assert.equal(m[0], 'active-recall');
  assert.ok(m.includes('spaced-repetition'));
  assert.ok(m.includes('feynman'));
});

test('misconception → Feynman first', () => assert.equal(first({ status: 'wrong' }), 'feynman'));
test('signs / procedures → deliberate practice', () => {
  assert.equal(first({ mode: 'emoji' }), 'deliberate-practice');
  assert.equal(first({ mode: 'steps' }), 'deliberate-practice');
});
test('theory-heavy (philosophy/ethics) → SQ4R', () => assert.equal(first({ theoryHeavy: true }), 'sq4r'));
test('build skills → applied project', () => assert.equal(first({ kind: 'build' }), 'applied-project'));
test('many gaps / long sequences → chunking', () => {
  assert.equal(first({ gapCount: 4 }), 'chunking');
  assert.ok(selectMethods({ ...base, mode: 'steps', sequenceLength: 6 }).some((x) => x.method === 'chunking'));
});
test('Pomodoro break after repeated attempts or long lessons', () => {
  assert.ok(!selectMethods(base).some((x) => x.method === 'pomodoro'));
  assert.ok(selectMethods({ ...base, attempt: 2 }).some((x) => x.method === 'pomodoro'));
  assert.ok(selectMethods({ ...base, lessonMinutes: 40 }).some((x) => x.method === 'pomodoro'));
});

test('theory detection', () => {
  assert.equal(isTheoryHeavy({ ...PROMPTING, skillTitle: 'Intro to Ethics' }), true);
  assert.equal(isTheoryHeavy(PROMPTING), false);
});

test('remediation plan: rewatch segment, curated alt video (no search), note, flashcard, 5-step task, practice', () => {
  const m = { ...CPR, category: 'other' as const };
  const pack = buildPack(m, 'explain');
  const depth = pack.concepts[3];
  const focus = pack.concepts.filter((c) => c.id === depth.id);
  const review = gradeExplanation('Push it about 1 cm, gently.', focus, { misconceptions: pack.misconceptions });
  const plans = planRemediation({
    pack,
    material: m,
    results: review.concepts,
    attempt: 1,
    ranked: [
      { youtubeId: CPR.video.youtubeId, title: 'same video', channel: 'x', durationSec: 100 },
      { youtubeId: 'alt1', title: 'Knitting for fun', channel: 'y', durationSec: 300 },
      { youtubeId: 'alt2', title: 'CPR compression depth explained: push hard and fast', channel: 'z', durationSec: 200 },
    ],
  });
  assert.equal(plans.length, 1);
  const p = plans[0];
  assert.equal(p.altVideo?.youtubeId, 'alt2');
  assert.ok(p.rewatch && p.rewatch.startSec < p.rewatch.endSec, 'rewatch segment from checkpoint atSec');
  assert.match(p.note?.text ?? '', /5 to 6 cm/);
  assert.equal(p.miniTask.length, 5);
  assert.ok(p.practice.length >= 1);
  assert.ok(p.flashcard.front.length > 3 && p.flashcard.back === depth.text);
  assert.ok(p.followUp.focus.includes(depth.id));
});

done('methods.test');
