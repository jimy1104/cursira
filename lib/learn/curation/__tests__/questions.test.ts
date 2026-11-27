// Run: npx tsx lib/learn/curation/__tests__/questions.test.ts
import assert from 'node:assert/strict';
import { deterministicReview, improvedPromptTemplate } from '../../project/review';
import { getSampleSkill } from '../../skills';
import {
  causePair,
  descriptionSentences,
  deterministicQuestions,
  isStepSentence,
  keyPointsFromTranscript,
  projectTipsFor,
  stripSeq,
  timedSentences,
} from '../lesson';
import { mockCuratedVideos } from '../mock';

const lines = [
  'Welcome back, today we build a habit tracker app with Claude.',
  'First, describe the app to Claude in one clear paragraph so it knows who the users are.',
  'Then ask Claude to propose a plan and a file structure before writing any code.',
  'Keep the first version tiny, because big prompts produce messy code that is hard to fix.',
  'Next, paste the generated code into a new project and run it in the browser.',
  'If you see an error, copy the full error message back to Claude and ask it to explain the fix.',
  'Add one feature at a time so that you always know which change broke something.',
  'Use version control and commit after every working step, which helps you undo mistakes quickly.',
  'Finally, deploy the app to a free host and share the link with a friend for feedback.',
];
const segs = lines.map((text, i) => ({ start: i * 70, dur: 65, text }));
const video = { ...mockCuratedVideos()[0], durationSec: 660, title: 'Build an app with Claude', channel: 'T' };

(async () => {
  // building blocks
  assert.ok(isStepSentence('First, describe the app'));
  assert.ok(isStepSentence('Paste the code into a new file'));
  assert.ok(!isStepSentence('Claude is a large language model'));
  assert.equal(stripSeq('Finally, deploy the app to a free host'), 'Deploy the app to a free host');
  const because = causePair({ text: 'Keep the first version tiny, because big prompts produce messy code.', atSec: 10 });
  assert.deepEqual([because?.kind, because?.claim, because?.reason], ['because', 'Keep the first version tiny', 'Big prompts produce messy code']);
  assert.equal(causePair({ text: 'If you see an error, copy the message back to Claude.', atSec: 1 })?.kind, 'if');
  assert.equal(causePair({ text: 'Commit after every step, which helps you undo mistakes.', atSec: 1 })?.reason, 'It helps you undo mistakes');
  assert.equal(causePair({ text: 'Claude is helpful.', atSec: 1 }), null);
  console.log('ok   step + cause→effect detection');

  const sentences = timedSentences(segs);
  assert.equal(sentences.length, lines.length);
  const points = keyPointsFromTranscript(segs, 660, 6);
  const { checkpoints, practice } = deterministicQuestions('b', video, points, 'Build an App with Claude', sentences);

  // checkpoints: reasoning MCs with explanations and in-range timestamps, no cloze
  assert.ok(checkpoints.length >= 3 && checkpoints.length <= 4, `cp=${checkpoints.length}`);
  for (const q of checkpoints) {
    assert.equal(q.kind, 'multiple-choice');
    if (q.kind !== 'multiple-choice') continue;
    assert.ok(q.atSec !== undefined && q.atSec > 0 && q.atSec < 660);
    assert.ok(q.options.length >= 3 && q.answerIndex >= 0 && q.answerIndex < q.options.length);
    assert.ok(q.explanation && q.explanation.length > 10);
    assert.ok(!q.prompt.includes('___'), 'no cloze in checkpoints');
    assert.equal(new Set(q.options).size, q.options.length, 'options unique');
    // options must not give the answer away with sequence words
    assert.ok(!q.options.some((o) => /^(first|then|next|finally)\b/i.test(o)), q.options.join(' | '));
  }
  const at = (q: (typeof checkpoints)[number]) => ('atSec' in q ? (q.atSec ?? 0) : 0);
  assert.ok(checkpoints.every((q, i) => i === 0 || at(q) >= at(checkpoints[i - 1])), 'sorted by time');
  const prompts = checkpoints.map((q) => (q.kind === 'multiple-choice' ? q.prompt : ''));
  assert.ok(prompts.some((p) => p.startsWith('Scenario:')), 'has an application scenario');
  assert.ok(prompts.some((p) => p.startsWith('Why does')), 'has a why question');
  assert.ok(prompts.some((p) => /next move/.test(p)), 'has a sequence question');
  const why = checkpoints.find((q) => q.kind === 'multiple-choice' && q.prompt.startsWith('Why does'));
  if (why?.kind === 'multiple-choice') assert.match(why.options[why.answerIndex], /messy code|undo mistakes|which change broke/);
  console.log('ok   checkpoints are scenario / why / sequence questions with explanations');

  // practice: every game kind, at most ONE fill-blank in the whole lesson
  const all = [...checkpoints, ...practice];
  assert.ok(all.filter((q) => q.kind === 'fill-blank').length <= 1, 'max one fill-blank');
  for (const k of ['multiple-choice', 'fill-blank', 'match-pairs', 'riddle', 'order-steps'])
    assert.ok(practice.some((q) => q.kind === k), `missing ${k}`);
  const match = practice.find((q) => q.kind === 'match-pairs');
  if (match?.kind === 'match-pairs') {
    assert.ok(match.pairs.length >= 2);
    assert.ok(match.pairs.every((p) => !p.right.includes('___')), 'match pairs are action ↔ reason, not cloze');
  }
  const order = practice.find((q) => q.kind === 'order-steps');
  if (order?.kind === 'order-steps') assert.ok(order.steps.every((s) => !/^(first|then|next|finally)\b/i.test(s)));
  const riddle = practice.find((q) => q.kind === 'riddle');
  if (riddle?.kind === 'riddle') assert.ok(!riddle.prompt.includes('___'));
  // deterministic
  assert.deepEqual(deterministicQuestions('b', video, points, 'Build an App with Claude', sentences), { checkpoints, practice, podcastScript: deterministicQuestions('b', video, points, 'Build an App with Claude', sentences).podcastScript });
  console.log('ok   practice covers every game, ≤1 fill-blank, stable output');

  // sparse material still yields ≥2 checkpoints (main-idea fallback)
  const sparse = keyPointsFromTranscript(
    [
      { start: 0, dur: 60, text: 'Neural networks are layers of simple numeric units connected by weights.' },
      { start: 200, dur: 60, text: 'Gradient descent slowly adjusts every weight to reduce the overall error.' },
      { start: 400, dur: 60, text: 'Activation functions decide how strongly each unit responds to its input.' },
    ],
    600,
    3,
  );
  const sp = deterministicQuestions('s', { ...video, durationSec: 600 }, sparse, 'Neural networks');
  assert.ok(sp.checkpoints.length >= 2);
  console.log('ok   sparse transcript fallback');

  // description path: chapters become steps
  const desc = descriptionSentences('Learn it all.\n0:00 Intro\n1:00 Plan the app with Claude\n4:00 Build the first screen\n9:00 Deploy to the web\nhttps://x.y', 700, []);
  assert.ok(desc.some((d) => d.text === 'Plan the app with Claude' && d.atSec === 60));
  console.log('ok   description chapters → steps');

  // project tips + review
  const tips = projectTipsFor(sentences, [{ id: 's', title: 'LLM coding study', url: 'https://x', origin: 'openalex', year: 2024, abstract: 'Developers who iterate in small steps fix bugs faster. More text.' }]);
  assert.ok(tips.some((t) => t.startsWith('From the video')));
  assert.ok(tips.some((t) => t.includes('Developers who iterate in small steps fix bugs faster.')));

  const skill = getSampleSkill('build-an-app-with-claude');
  const weak = deterministicReview({ skillSlug: 'build-an-app-with-claude', idea: 'an app', links: [], prompt: 'make me an app' }, skill);
  const strong = deterministicReview(
    {
      skillSlug: 'build-an-app-with-claude',
      idea: 'A habit tracker for students who forget to drink water, so that they build a daily streak.',
      links: ['https://dribbble.com/shots/1', 'https://github.com/example/habits', 'not a link'],
      prompt:
        'Build a habit tracker web app for students. Must have: add habit, daily check-off, streak counter. Design: dark mode, rounded cards, playful colours like Duolingo, mobile first. Tech: a single HTML file with vanilla JavaScript, saves to localStorage. No login, keep it under 300 lines. First version only.',
    },
    skill,
  );
  const sum = (r: typeof weak) => r.criteria.reduce((a, c) => a + c.level, 0);
  assert.equal(weak.criteria.length, 5);
  assert.ok(sum(strong) > sum(weak) + 6, `strong ${sum(strong)} vs weak ${sum(weak)}`);
  assert.ok(weak.improvements.length >= 3);
  assert.ok(strong.improvements.some((i) => /link/.test(i)), 'flags the invalid link');
  assert.ok(strong.improvedPrompt.includes('https://dribbble.com/shots/1'));
  assert.equal(weak.generator, 'deterministic');
  const art = improvedPromptTemplate({ skillSlug: 'pixel-art', idea: 'a knight', links: [], prompt: '' }, getSampleSkill('pixel-art'), []);
  assert.match(art, /palette/);
  console.log('ok   project tips + deterministic rubric review');

  console.log('\nquestion/project tests passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
