// Run: npx tsx lib/learn/games/__tests__/adapters.test.ts
import assert from 'node:assert/strict';
import type { Lesson, Question } from '../../types';
import {
  buildPool,
  fillSentence,
  gapSentence,
  isGuessable,
  pickDistractors,
  planMix,
  sameText,
  seededRng,
  Tally,
  toChoiceRounds,
  toSequenceRound,
  toSingleChoice,
  toTrueFalseRounds,
  toWordRounds,
} from '../adapters';
import { PHET_SIMS, phetUrl, pickSimulator } from '../simulators';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`✗ ${name}`);
    throw err;
  }
}

const QS: Question[] = [
  {
    kind: 'multiple-choice',
    id: 'mc',
    prompt: 'How many compressions per minute?',
    options: ['30–50', '60–80', '100–120', '150–200'],
    answerIndex: 2,
  },
  { kind: 'fill-blank', id: 'fb', sentence: 'Let the chest fully ___ between compressions.', answer: 'recoil' },
  {
    kind: 'match-pairs',
    id: 'mp',
    pairs: [
      { left: 'Depth', right: '5–6 cm' },
      { left: 'Rate', right: '100–120 / min' },
      { left: 'Hand position', right: 'Centre of chest' },
      { left: 'AED', right: 'Follow spoken prompts' },
    ],
  },
  { kind: 'riddle', id: 'rd', prompt: 'I shock a heart back into rhythm. What am I?', answer: 'AED', hint: 'Three letters' },
  {
    kind: 'order-steps',
    id: 'os',
    prompt: 'Put the rescue steps in order.',
    steps: ['Check for danger', 'Check response', 'Call emergency services', 'Start compressions', 'Use an AED'],
  },
];
const pool = buildPool(QS, ['heart', 'breathing', 'emergency']);

const answerOf = (r: { options: string[]; answerIndex: number }) => r.options[r.answerIndex];

test('seeded rng is deterministic and in [0,1)', () => {
  const a = seededRng(42);
  const b = seededRng(42);
  for (let i = 0; i < 50; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(seededRng('x')(), seededRng('y')());
});

test('pool contains answers from every kind, without duplicates', () => {
  for (const t of ['recoil', 'AED', '100–120', 'Centre of chest', 'Use an AED', 'heart']) {
    assert.ok(pool.includes(t), t);
  }
  assert.equal(new Set(pool.map((p) => p.toLowerCase())).size, pool.length);
});

test('distractors never include the answer and pad tiny pools', () => {
  const rng = seededRng(1);
  const d = pickDistractors('recoil', pool, 3, rng);
  assert.equal(d.length, 3);
  assert.ok(!d.some((x) => sameText(x, 'recoil')));
  const tiny = pickDistractors('yes', ['yes'], 3, rng);
  assert.equal(tiny.length, 3);
  assert.ok(!tiny.includes('yes'));
});

test('gap / fill sentence helpers', () => {
  assert.equal(gapSentence('Push hard and ___.'), 'Push hard and ____.');
  assert.equal(fillSentence('Push hard and ___.', 'fast'), 'Push hard and fast.');
  assert.equal(fillSentence('No blank', 'x'), 'No blank x');
});

test('choice rounds: every kind, correct answer always present, ≤4 options, unique', () => {
  for (let seed = 0; seed < 30; seed++) {
    const rng = seededRng(seed);
    for (const q of QS) {
      const rounds = toChoiceRounds(q, pool, rng);
      assert.ok(rounds.length >= 1, q.kind);
      for (const r of rounds) {
        assert.equal(r.qid, q.id);
        assert.ok(r.options.length >= 2 && r.options.length <= 4, `${q.kind} ${r.options.length}`);
        assert.ok(r.answerIndex >= 0 && r.answerIndex < r.options.length);
        assert.equal(new Set(r.options).size, r.options.length, `dupes in ${r.options}`);
      }
      const ids = rounds.map((r) => r.id);
      assert.equal(new Set(ids).size, ids.length);
    }
  }
  const rng = seededRng(3);
  assert.equal(answerOf(toChoiceRounds(QS[0], pool, rng)[0]), '100–120');
  assert.equal(answerOf(toChoiceRounds(QS[1], pool, rng)[0]), 'recoil');
  assert.equal(answerOf(toChoiceRounds(QS[3], pool, rng)[0]), 'AED');
  const pairs = toChoiceRounds(QS[2], pool, rng);
  assert.equal(pairs.length, 4);
  assert.equal(answerOf(pairs[0]), '5–6 cm');
  const steps = toChoiceRounds(QS[4], pool, rng);
  assert.equal(answerOf(steps[0]), 'Check for danger');
  for (const r of steps.slice(1)) {
    const after = /after “(.+)”/.exec(r.prompt)?.[1] ?? '';
    const i = (QS[4] as Extract<Question, { kind: 'order-steps' }>).steps.indexOf(after);
    assert.equal(answerOf(r), (QS[4] as Extract<Question, { kind: 'order-steps' }>).steps[i + 1]);
  }
});

test('single choice: exactly one round per question, still correct', () => {
  for (let seed = 0; seed < 30; seed++) {
    const rng = seededRng(seed);
    for (const q of QS) {
      const r = toSingleChoice(q, pool, rng);
      assert.equal(r.qid, q.id);
      assert.ok(r.options.length >= 2 && r.options.length <= 4);
      assert.equal(new Set(r.options).size, r.options.length);
      if (q.kind === 'match-pairs') {
        const [l, rt] = answerOf(r).split(' → ');
        assert.ok(q.pairs.some((p) => p.left === l && p.right === rt), answerOf(r));
        for (const o of r.options.filter((_, i) => i !== r.answerIndex)) {
          const [ol, or] = o.split(' → ');
          assert.ok(!q.pairs.some((p) => p.left === ol && p.right === or), `wrong option is a real pair: ${o}`);
        }
      }
    }
  }
});

test('sequence rounds: order-steps keeps order, match keeps partners, others one target', () => {
  const rng = seededRng(9);
  const os = toSequenceRound(QS[4], pool, rng);
  assert.deepEqual(
    os.targets.map((t) => t.answer),
    (QS[4] as Extract<Question, { kind: 'order-steps' }>).steps,
  );
  assert.ok(!os.decoys.some((d) => os.targets.some((t) => sameText(t.answer, d))));
  const mp = toSequenceRound(QS[2], pool, rng);
  assert.equal(mp.targets.length, 4);
  assert.equal(mp.targets[1].cue, 'Rate →');
  assert.equal(mp.targets[1].answer, '100–120 / min');
  const mc = toSequenceRound(QS[0], pool, rng);
  assert.equal(mc.targets.length, 1);
  assert.equal(mc.targets[0].answer, '100–120');
  assert.equal(mc.decoys.length, 3);
  for (const q of [QS[1], QS[3]]) {
    const s = toSequenceRound(q, pool, rng);
    assert.equal(s.targets.length, 1);
    assert.ok(s.decoys.length >= 2);
  }
});

test('word rounds: guessable answers, capped rounds, long answers shortened', () => {
  const rng = seededRng(5);
  assert.equal(toWordRounds(QS[1], rng)[0].answer, 'recoil');
  assert.equal(toWordRounds(QS[3], rng)[0].answer, 'AED');
  assert.equal(toWordRounds(QS[2], rng, 2).length, 2);
  const os = toWordRounds(QS[4], rng, 2);
  assert.equal(os.length, 2);
  assert.equal(os[0].answer, 'Check for danger');
  assert.equal(os[1].answer, 'Use an AED');
  const long: Question = {
    kind: 'multiple-choice',
    id: 'long',
    prompt: 'p',
    options: ['A very long answer that would never fit in hangman at all', 'b'],
    answerIndex: 0,
  };
  const w = toWordRounds(long, rng)[0].answer;
  assert.ok(w.length <= 28 && w.length >= 2, w);
  assert.ok(isGuessable('é') && isGuessable('a') && isGuessable('5') && !isGuessable('–') && !isGuessable(' '));
  assert.equal(toWordRounds(QS[0], rng)[0].answer, '100–120', 'numbers are guessable too');
});

test('true/false: one true + one false statement per question', () => {
  for (let seed = 0; seed < 20; seed++) {
    const rng = seededRng(seed);
    for (const q of QS) {
      const r = toTrueFalseRounds(q, pool, rng);
      assert.equal(r.length, 2, q.kind);
      assert.equal(r.filter((x) => x.truth).length, 1);
      assert.notEqual(r[0].statement, r[1].statement);
      assert.ok(r.every((x) => x.qid === q.id && x.fact.length > 0));
    }
  }
  const fb = toTrueFalseRounds(QS[1], pool, seededRng(1)).find((r) => r.truth);
  assert.equal(fb?.statement, 'Let the chest fully recoil between compressions.');
});

test('tally: reports once per question, after its last round, 75% rule', () => {
  const rounds = toChoiceRounds(QS[2], pool, seededRng(1)).concat(toChoiceRounds(QS[0], pool, seededRng(1)));
  const t = new Tally(rounds);
  assert.equal(t.pending, 2);
  const pairRounds = rounds.filter((r) => r.qid === 'mp');
  assert.equal(t.record(pairRounds[0], true), null);
  assert.equal(t.record(pairRounds[0], false), null, 'retry of a round is ignored');
  assert.equal(t.record(pairRounds[1], true), null);
  assert.equal(t.record(pairRounds[2], false), null);
  assert.deepEqual(t.record(pairRounds[3], true), { qid: 'mp', correct: true }); // 3/4
  assert.equal(t.record(pairRounds[3], true), null, 'never twice');
  const mc = rounds.find((r) => r.qid === 'mc');
  assert.ok(mc);
  assert.equal(t.pending, 1);
  assert.deepEqual(t.flush(), [{ qid: 'mc', correct: false }]);
  assert.equal(t.record(mc, true), null, 'flushed questions stay closed');
  const t2 = new Tally(pairRounds);
  t2.record(pairRounds[0], true);
  t2.record(pairRounds[1], false);
  t2.record(pairRounds[2], false);
  assert.deepEqual(t2.record(pairRounds[3], true), { qid: 'mp', correct: false }); // 2/4
});

test('planMix: covers every question once, varies games', () => {
  const games = ['a', 'b', 'c'] as const;
  const plan = planMix(QS, games, seededRng(7), 2);
  assert.equal(plan.length, 3);
  assert.deepEqual(
    plan.flatMap((p) => p.questions.map((q) => q.id)),
    QS.map((q) => q.id),
  );
  for (let i = 1; i < plan.length; i++) assert.notEqual(plan[i].game, plan[i - 1].game);
  assert.deepEqual(planMix([], games, seededRng(1)), []);
});

const baseLesson = (slug: string, keyPoints: string[], title = ''): Lesson => ({
  skillSlug: slug,
  video: {
    youtubeId: 'x',
    title,
    channel: 'c',
    durationSec: 1,
    viewCount: 1,
    likeCount: 1,
    commentCount: 1,
    language: 'en',
    thumbnailUrl: '',
    score: { views: 0, engagement: 0, sentiment: 0, concision: 0, relevance: 0, total: 0, passedViewGate: true },
    topComments: [],
  },
  keyPoints,
  checkpoints: [],
  practice: QS,
});

test('simulator picker: CPR, PhET by keywords, none for unrelated skills', () => {
  assert.deepEqual(pickSimulator(baseLesson('cpr-basics', [])), { kind: 'cpr' });
  assert.deepEqual(pickSimulator(baseLesson('first-aid-kids', ['Call for help'])), { kind: 'cpr' });
  const ohm = pickSimulator(baseLesson('ohms-law', ['Current equals voltage divided by resistance.']));
  assert.equal(ohm?.kind === 'phet' && ohm.sim, 'ohms-law');
  const circuit = pickSimulator(baseLesson('basic-electronics', ['A battery pushes current around a circuit.', 'A bulb lights when the circuit is closed.']));
  assert.equal(circuit?.kind === 'phet' && circuit.sim, 'circuit-construction-kit-dc');
  assert.equal(pickSimulator(baseLesson('prompting-ai-well', ['Give context and examples.'])), null);
  assert.equal(pickSimulator(baseLesson('asl-10-signs', ['Wave your hand to say hello.'])), null, 'one weak hit is not enough');
  assert.equal(
    phetUrl('ohms-law'),
    'https://phet.colorado.edu/sims/html/ohms-law/latest/ohms-law_all.html',
  );
  for (const s of PHET_SIMS) {
    assert.ok(s.check.answerIndex < s.check.options.length);
    assert.match(s.sim, /^[a-z-]+$/);
  }
});

console.log(`✓ ${passed} adapter tests passed`);
