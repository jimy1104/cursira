// Run: npx tsx lib/learn/curation/__tests__/score.test.ts
import assert from 'node:assert/strict';
import {
  audienceMismatchFactor,
  buildScore,
  commentPolarity,
  concisionScore,
  durationScore,
  engagementScore,
  keywordRelevance,
  looksEnglish,
  metaVideoFactor,
  parseIsoDuration,
  quantile,
  rankVideos,
  sentimentScore,
  viewGateThreshold,
  viewsScore,
} from '../score';
import { MemoryTtlCache } from '../cache';
import { extractJsonArray, parseCaptionJson3, parseCaptionXml, pickEnglishTrack } from '../youtube';
import {
  deterministicQuestions,
  keyPointsFromDescription,
  keyPointsFromTranscript,
} from '../lesson';
import { mockCuratedVideos, mockLesson } from '../mock';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}`);
    throw e;
  }
}

(async () => {
  await test('parseIsoDuration', () => {
    assert.equal(parseIsoDuration('PT1H2M3S'), 3723);
    assert.equal(parseIsoDuration('PT12M'), 720);
    assert.equal(parseIsoDuration('PT45S'), 45);
    assert.equal(parseIsoDuration('P1DT1S'), 86401);
    assert.equal(parseIsoDuration('garbage'), 0);
  });

  await test('viewsScore is log-scaled and clamped', () => {
    assert.equal(viewsScore(1000), 0);
    assert.equal(viewsScore(10_000_000), 100);
    assert.equal(viewsScore(100_000), 50);
    assert.equal(viewsScore(0), 0);
  });

  await test('engagementScore rewards likes ratio', () => {
    assert.ok(engagementScore(100_000, 4000, 400) >= 99);
    assert.ok(engagementScore(100_000, 500, 10) < 20);
  });

  await test('quantile + view gate scales with topic popularity', () => {
    assert.equal(quantile([1, 2, 3, 4, 5], 0.5), 3);
    const opts = { quantile: 0.6, medianFactor: 0.5, floor: 10_000, ceiling: 200_000 };
    // Niche topic: views in the tens of thousands → threshold well under ceiling.
    const niche = viewGateThreshold([5_000, 12_000, 20_000, 40_000, 80_000], opts);
    assert.ok(niche >= 10_000 && niche < 50_000, `niche=${niche}`);
    // Popular topic: millions → ceiling applies at minimum, quantile dominates.
    const popular = viewGateThreshold([100_000, 2e6, 3e6, 5e6, 9e6], opts);
    assert.ok(popular >= 3e6, `popular=${popular}`);
    // Absolute floor holds even when every candidate is tiny.
    assert.equal(viewGateThreshold([100, 200, 300], opts), 10_000);
  });

  await test('comment polarity: praise vs complaints', () => {
    assert.ok(commentPolarity('This is the best explanation on YouTube') > 0.5);
    assert.ok(commentPolarity('I love how fast you explain things') > 0.5);
    assert.ok(commentPolarity('Finally understood recursion after 3 years') > 0.5);
    assert.ok(commentPolarity('lol this made me laugh, so good') > 0.4);
    assert.ok(commentPolarity('Clickbait, he didn\'t explain anything') < -0.5);
    assert.ok(commentPolarity('way too long, get to the point') < -0.3);
    assert.equal(commentPolarity('first'), 0);
    assert.ok(commentPolarity('honestly not the best video') < 0);
  });

  await test('sentimentScore aggregates with likes, neutral without data', () => {
    assert.equal(sentimentScore([]), 50);
    const good = sentimentScore([
      { text: 'best tutorial ever', likeCount: 500 },
      { text: 'so clear, thank you', likeCount: 50 },
      { text: 'finally understood it', likeCount: 30 },
      { text: 'better than my professor', likeCount: 10 },
      { text: 'love how quick this is', likeCount: 3 },
      { text: 'who is here in 2026' },
    ]);
    const bad = sentimentScore([
      { text: 'clickbait', likeCount: 200 },
      { text: 'waste of time', likeCount: 20 },
      { text: 'too long and confusing' },
      { text: 'he did not explain anything' },
      { text: 'terrible' },
    ]);
    assert.ok(good > 85, `good=${good}`);
    assert.ok(bad < 20, `bad=${bad}`);
    // A single comment cannot swing the score fully (confidence shrink).
    const one = sentimentScore([{ text: 'best explanation ever' }]);
    assert.ok(one > 50 && one < 70, `one=${one}`);
  });

  await test('durationScore: sweet spot 5–20 min, >50 min crushed', () => {
    assert.equal(durationScore(10 * 60), 100);
    assert.equal(durationScore(5 * 60), 100);
    assert.equal(durationScore(20 * 60), 100);
    assert.ok(durationScore(30 * 60) < 100);
    assert.ok(durationScore(55 * 60) <= 5);
    assert.ok(durationScore(30) < 30);
    assert.equal(durationScore(4 * 3600), 0);
  });

  await test('concisionScore penalises "full course" titles', () => {
    const a = concisionScore(12 * 60, 'CPR explained in 10 minutes', '');
    const b = concisionScore(12 * 60, 'CPR full course 2024', '');
    assert.ok(a > b + 15);
  });

  await test('keywordRelevance prefers on-topic transcripts', () => {
    const on = keywordRelevance(
      'CPR basics',
      'How to do CPR',
      'First, check the scene. Then start CPR: push hard and fast in the center of the chest. CPR compressions at 100 to 120 per minute. Next, give rescue breaths if trained.',
    );
    const off = keywordRelevance('CPR basics', 'My vlog day 3', 'Today we went to the beach and ate ice cream.');
    assert.ok(on > 60, `on=${on}`);
    assert.ok(off < 10, `off=${off}`);
  });

  await test('buildScore + rankVideos: gate is a hard filter', () => {
    const parts = { views: 100, engagement: 100, sentiment: 100, concision: 100, relevance: 100 };
    const gated = buildScore({ ...parts, views: 40, sentiment: 60 }, true, 600);
    const ungated = buildScore(parts, false, 600);
    const ranked = rankVideos([{ id: 'u', score: ungated }, { id: 'g', score: gated }]);
    assert.equal(ranked[0].id, 'g');
    assert.ok(ungated.total <= 50);
    const long = buildScore({ ...parts, concision: 0 }, true, 60 * 60);
    assert.ok(long.total < 50, `long=${long.total}`);
  });

  await test('looksEnglish', () => {
    assert.ok(looksEnglish('Learn Python in 10 minutes - the basics explained'));
    assert.ok(!looksEnglish('Aprende Python en 10 minutos para los que empiezan de cero'));
    assert.ok(!looksEnglish('Python を10分で学ぶ 初心者向け'));
  });

  await test('caption parsers', () => {
    const xml = '<transcript><text start="1.5" dur="2">Hello &amp;amp; welcome</text><text start="4" dur="3">to CPR</text></transcript>';
    const segs = parseCaptionXml(xml);
    assert.equal(segs.length, 2);
    assert.equal(segs[1].start, 4);
    const srv3 = parseCaptionXml('<timedtext><body><p t="1000" d="2000">Hi there</p></body></timedtext>');
    assert.deepEqual(srv3, [{ start: 1, dur: 2, text: 'Hi there' }]);
    const j = parseCaptionJson3({ events: [{ tStartMs: 2000, dDurationMs: 1000, segs: [{ utf8: 'push ' }, { utf8: 'hard' }] }] });
    assert.equal(j[0].text, 'push hard');
    const html = 'xx"captionTracks":[{"baseUrl":"https://x/a?b=1","languageCode":"en","kind":"asr"},{"baseUrl":"https://x/es","languageCode":"es"}],"other":1';
    const tracks = extractJsonArray(html, 'captionTracks') as { baseUrl: string; languageCode: string }[];
    assert.equal(tracks.length, 2);
    assert.equal(pickEnglishTrack(tracks), 'https://x/a?b=1');
  });

  await test('memory TTL cache expires', async () => {
    let now = 0;
    const c = new MemoryTtlCache(2, () => now);
    await c.set('a', 1, 100);
    assert.equal(await c.get('a'), 1);
    now = 101;
    assert.equal(await c.get('a'), undefined);
    await c.set('x', 1, 1000);
    await c.set('y', 2, 1000);
    await c.set('z', 3, 1000);
    assert.equal(await c.get('x'), undefined); // evicted (max 2)
  });

  await test('deterministic lesson from a transcript covers every Question kind', () => {
    const lines = [
      'Welcome to this quick video about CPR basics.',
      'First, make sure the scene is safe before you approach the person.',
      'Check responsiveness by tapping their shoulders and shouting loudly.',
      'Call emergency services and ask someone to bring a defibrillator.',
      'Place the heel of your hand in the centre of the chest.',
      'Push hard and fast, about two inches deep, at one hundred compressions per minute.',
      'Allow the chest to recoil completely between compressions.',
      'If you are trained, give two rescue breaths after thirty compressions.',
      'Keep going until professional help arrives or the defibrillator is ready.',
    ];
    const segs = lines.map((text, i) => ({ start: i * 60, dur: 55, text }));
    const points = keyPointsFromTranscript(segs, 600, 6);
    assert.ok(points.length >= 4, `points=${points.length}`);
    assert.ok(points.every((p, i) => i === 0 || p.atSec >= points[i - 1].atSec));
    const video = { ...mockCuratedVideos()[0], durationSec: 600, title: 'CPR in 10 minutes', channel: 'Test' };
    const { checkpoints, practice, podcastScript } = deterministicQuestions('cpr-basics', video, points, 'CPR basics');
    assert.ok(checkpoints.length >= 2);
    for (const q of checkpoints) {
      assert.ok('atSec' in q && typeof q.atSec === 'number' && q.atSec > 0 && q.atSec < 600);
      if (q.kind === 'fill-blank') assert.ok(q.sentence.includes('___'));
      if (q.kind === 'multiple-choice') assert.ok(q.answerIndex >= 0 && q.answerIndex < q.options.length);
    }
    const kinds = new Set(practice.map((q) => q.kind));
    for (const k of ['multiple-choice', 'fill-blank', 'match-pairs', 'riddle', 'order-steps'])
      assert.ok(kinds.has(k as never), `missing ${k}`);
    assert.ok(podcastScript.length > 100);
    // stable output
    assert.deepEqual(deterministicQuestions('cpr-basics', video, points, 'CPR basics').checkpoints, checkpoints);
  });

  await test('key points from description chapters', () => {
    const pts = keyPointsFromDescription('Great video\n0:00 Intro\n1:20 Check the scene\n3:05 Chest compressions\n6:40 Rescue breaths\nhttps://x.y', 600);
    assert.deepEqual(pts.map((p) => p.atSec), [80, 185, 400]);
  });

  await test('mock lesson is clearly marked and complete', () => {
    const l = mockLesson('neural-networks', 'no key');
    assert.equal(l.mock, true);
    assert.ok(l.video.title.startsWith('[MOCK]'));
    assert.ok(l.checkpoints.every((q) => 'atSec' in q && q.atSec !== undefined));
    assert.equal(new Set(l.practice.map((q) => q.kind)).size, 5);
  });

  console.log(`\n${passed} tests passed`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

// --- relevance: audience mismatch & meta videos ---
{
  const body = 'In this video we explain step by step how to perform the Heimlich maneuver.';
  const human = keywordRelevance('Heimlich Maneuver', 'How to do the Heimlich Maneuver', body);
  const dog = keywordRelevance('Heimlich Maneuver', 'Heimlich Maneuver for Dogs', body);
  assert.ok(dog < 25 && human > dog * 2, `dog video should sink (${dog} vs ${human})`);
  assert.equal(audienceMismatchFactor('Infant CPR', 'Infant CPR (Basic Life Support)'), 1);
  assert.equal(audienceMismatchFactor('CPR Basics', 'Infant CPR (Basic Life Support)'), 0.2);
  assert.equal(metaVideoFactor('How I Would Learn Python FAST (if I could start over)'), 0.4);
  assert.equal(metaVideoFactor('How to Learn Python FAST with ChatGPT?'), 0.4);
  assert.equal(metaVideoFactor('Python Tutorial for Beginners - Learn Python in 1 Hour'), 1);
  assert.equal(metaVideoFactor('Python in 100 Seconds'), 1);
  console.log('relevance penalties ok');
}
