// Run: npx tsx lib/learn/curation/__tests__/funnel.test.ts
import assert from 'node:assert/strict';
import { getSampleSkill } from '../../skills';
import { demoCandidates } from '../fixtures';
import {
  type Candidate,
  combinedScore,
  coverage,
  evaluatePopularity,
  evaluateSteps,
  evaluateStructure,
  evaluateTopic,
  funnelSkillOf,
  hasTerm,
  isShort,
  parseChapters,
  runFunnel,
  stageFinal,
  stagePopularity,
  stageSearch,
  stageSteps,
  stageStructure,
  stageTopic,
  verdictScore,
} from '../funnel';
import { lowResVideoBody, withYoutubeUrls } from '../llm';
import type { RawComment, RawVideo } from '../youtube';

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

let n = 0;
function vid(p: Partial<RawVideo> = {}): RawVideo {
  n++;
  return {
    youtubeId: `v${n}`,
    title: 'Build a web app with Claude – step by step tutorial',
    description: 'In this tutorial you will learn to build an app with Claude step by step.',
    channel: 'Chan',
    durationSec: 900,
    viewCount: 200_000,
    likeCount: 8_000,
    commentCount: 400,
    thumbnailUrl: '',
    embeddable: true,
    liveBroadcastContent: 'none',
    defaultAudioLanguage: 'en',
    ...p,
  };
}
const cand = (p: Partial<RawVideo> = {}, comments: RawComment[] = []): Candidate => {
  const raw = vid(p);
  return { raw, comments, chapters: parseChapters(raw.description), stageScores: {} };
};

const app = getSampleSkill('build-an-app-with-claude');
assert.ok(app?.topic && app.project, 'build skill has topic + project');
const APP = funnelSkillOf(app.title, app);
const CPR = funnelSkillOf('CPR basics', getSampleSkill('cpr-basics'));

(async () => {
  await test('helpers: chapters, whole-word terms, shorts', () => {
    const ch = parseChapters('Intro text\n0:00 Intro\n1:30 Plan\n(5:10) Build it\n12:00 - Deploy\nhttps://x.y');
    assert.deepEqual(ch.map((c) => c.atSec), [0, 90, 310, 720]);
    assert.deepEqual(parseChapters('5:00 b\n1:00 a'), [], 'out-of-order timestamps are not chapters');
    assert.ok(hasTerm('Build a web app', 'app'));
    assert.ok(!hasTerm('Great apple pie', 'app'));
    assert.ok(hasTerm('Using Claude Code today', 'claude code'));
    assert.ok(isShort(vid({ durationSec: 45 })));
    assert.ok(isShort(vid({ title: 'Claude trick #shorts', durationSec: 120 })));
    assert.ok(!isShort(vid()));
  });

  await test('stage 1 search: dedupes and drops non-English / live / unembeddable / too long', () => {
    const a = vid();
    const raw = [a, { ...a }, vid({ embeddable: false }), vid({ liveBroadcastContent: 'live' }), vid({ defaultAudioLanguage: 'es' }), vid({ durationSec: 4 * 3600 }), vid()];
    const { kept, record } = stageSearch(raw, { hardMaxSec: 5400, queries: 4, pages: 4 });
    assert.equal(kept.length, 2);
    assert.equal(record.kept, 2);
    assert.equal(record.dropped, 4);
    assert.equal(record.stage, 1);
    assert.ok(record.examplesDropped.some((e) => e.includes('cannot be embedded')));
  });

  await test('stage 2 popularity: min views, complaints, like ratio; keeps top N by score', () => {
    assert.match(evaluatePopularity(cand({ viewCount: 900 }), 5000).fail ?? '', /only 900 views/);
    const complaints = ['Clickbait', 'Waste of time', 'So confusing', 'Useless garbage', 'Did not explain anything'].map((text) => ({ text, likeCount: 3 }));
    assert.match(evaluatePopularity(cand({}, complaints), 5000).fail ?? '', /complaints/);
    assert.match(evaluatePopularity(cand({ viewCount: 1_000_000, likeCount: 1000 }), 5000).fail ?? '', /few likes/);
    const praise = ['Best tutorial ever, so clear', 'Finally understood', 'Thank you!', 'Amazing', 'So easy to follow'].map((text) => ({ text, likeCount: 50 }));
    assert.ok(evaluatePopularity(cand({}, praise), 5000).score > evaluatePopularity(cand({}), 5000).score, 'praise raises the score');

    const items = Array.from({ length: 10 }, (_, i) => cand({ viewCount: 10_000 * (i + 1), likeCount: 400 * (i + 1) }));
    const { kept, record } = stagePopularity(items, 4, 5000);
    assert.equal(kept.length, 4);
    assert.equal(record.dropped, 6);
    assert.equal(kept[0].raw.viewCount, 100_000, 'most popular first');
  });

  await test('stage 3 steps: tutorials pass, showcases/reactions without steps are cut', () => {
    assert.equal(evaluateSteps(cand()).fail, undefined);
    assert.match(evaluateSteps(cand({ title: 'I built a SaaS with Claude in 24 hours', description: 'Crazy results!' })).fail ?? '', /showcase/);
    assert.match(evaluateSteps(cand({ title: 'Claude reacts to my startup', description: 'lol' })).fail ?? '', /showcase/);
    assert.match(evaluateSteps(cand({ title: 'Claude and me', description: 'Some thoughts.' })).fail ?? '', /no sign/);
    // "I built X" WITH chapters / step-by-step is fine.
    const withSteps = cand({ title: 'I built an app with Claude', description: '0:00 Intro\n1:00 Plan\n4:00 Build\n9:00 Deploy\nStep by step.' });
    assert.equal(evaluateSteps(withSteps).fail, undefined);
    const cues = cand({}, [{ text: 'Followed along and it worked for me!', likeCount: 5 }]);
    assert.ok(evaluateSteps(cues).score > evaluateSteps(cand()).score, 'comment cues add evidence');
    const { kept, record } = stageSteps([cand(), cand({ title: 'Top 10 AI news', description: 'news' }), cand(), cand()], 60);
    assert.equal(kept.length, 3);
    assert.equal(record.dropped, 1);
  });

  await test('stage 4 structure: chapters preferred, shorts and too-short build videos cut', () => {
    assert.match(evaluateStructure(cand({ durationSec: 40 }), APP, 180).fail ?? '', /Short/);
    assert.match(evaluateStructure(cand({ durationSec: 150 }), APP, 180).fail ?? '', /too short to build/);
    assert.equal(evaluateStructure(cand({ durationSec: 150 }), CPR, 180).fail, undefined, '2.5 min is fine for a knowledge skill');
    const chap = cand({ description: '0:00 Intro\n1:00 Plan the app\n4:00 Build with Claude\n9:00 Deploy\n12:00 Wrap up' });
    assert.ok(evaluateStructure(chap, APP, 180).score > evaluateStructure(cand(), APP, 180).score);
    assert.ok(coverage(chap, APP) === 1);
    const { kept } = stageStructure([cand({ durationSec: 30 }), chap, cand(), cand()], APP, 40, 180);
    assert.equal(kept.length, 3);
    assert.equal(kept[0], chap, 'chaptered video ranks first');
  });

  await test('stage 5 topic: must build software with Claude; forbidden terms cut', () => {
    assert.equal(evaluateTopic(cand(), APP).fail, undefined);
    assert.match(evaluateTopic(cand({ title: 'Claude Monet painting tutorial step by step', description: 'Paint water lilies.' }), APP).fail ?? '', /monet|never mentions/);
    assert.match(evaluateTopic(cand({ title: 'ChatGPT tutorial: build an app', description: 'OpenAI only.' }), APP).fail ?? '', /never mentions/);
    assert.match(evaluateTopic(cand({ title: 'Claude tutorial: write better emails', description: 'Writing emails with Claude.' }), APP).fail ?? '', /never mentions/);
    // without a topic spec: keyword relevance
    const generic = funnelSkillOf('Juggling');
    assert.ok(evaluateTopic(cand({ title: 'Cooking pasta', description: 'pasta' }), generic).fail);
    const { kept, record } = stageTopic([cand(), cand({ title: 'Claude Monet tutorial', description: 'paint' })], APP, 20);
    assert.equal(kept.length, 1);
    assert.equal(record.stage, 5);
  });

  await test('stage 5 keeps one weak match rather than returning nothing', () => {
    const { kept, record } = stageTopic([cand({ title: 'Claude Monet tutorial', description: 'paint' })], APP, 20);
    assert.equal(kept.length, 1);
    assert.ok(kept[0].backfilled);
    assert.match(record.rule ?? '', /weaker match/);
  });

  await test('stage 6 final: judge verdict decides; without judge best combined score wins', () => {
    const a = cand();
    const b = cand();
    a.stageScores = { popularity: 90, steps: 90, structure: 90, topic: 90 };
    b.stageScores = { popularity: 70, steps: 70, structure: 70, topic: 70 };
    const plain = stageFinal([b, a], [], 5);
    assert.equal(plain.ranked[0], a);
    assert.equal(plain.record.kept, 1);
    assert.equal(plain.record.dropped, 1);
    assert.match(plain.record.rule ?? '', /no Gemini key/);
    const judged = stageFinal([a, b], [
      { youtubeId: a.raw.youtubeId, score: 20, personas: [], summary: 'boring intro' },
      { youtubeId: b.raw.youtubeId, score: 95, personas: [], summary: 'hooks fast' },
    ], 5);
    assert.equal(judged.ranked[0], b, 'judge outweighs the funnel score');
    assert.ok(judged.record.examplesDropped[0].includes('boring intro'));
    assert.equal(verdictScore([{ engagement: 100, goalReach: 100, showsSteps: 100 }, { engagement: 0, goalReach: 0, showsSteps: 0 }]), 50);
    assert.ok(combinedScore(b) > 70);
  });

  await test('whole funnel on ~200 sample videos: 200 → 80 → 60 → 40 → 20 → 1 shape', async () => {
    const { raw, comments } = demoCandidates(app.title, app);
    assert.equal(raw.length, 200);
    const out = await runFunnel(raw, APP, {
      hardMaxSec: 5400, queries: 4, pages: 4, minViews: 5000, minBuildSec: 180,
      keepPopularity: 80, keepSteps: 60, keepStructure: 40, keepTopic: 20, judgeTop: 5,
    }, {
      commentFetch: 100,
      attachComments: async (cs) => {
        for (const c of cs) c.comments = comments[c.raw.youtubeId] ?? [];
      },
      judge: async (finalists) => {
        assert.equal(finalists.length, 5, 'judge sees top 5');
        return [{ youtubeId: finalists[3].raw.youtubeId, score: 99, personas: [], summary: 'best' }];
      },
    });
    const kept = out.funnel.map((s) => s.kept);
    assert.equal(out.funnel.length, 6);
    assert.ok(kept[0] >= 170 && kept[0] <= 200, `stage1 ${kept[0]}`);
    assert.deepEqual(kept.slice(1), [80, 60, 40, 20, 1]);
    for (let i = 1; i < kept.length; i++) assert.ok(kept[i] <= kept[i - 1]);
    for (const s of out.funnel) assert.equal(s.kept + s.dropped, s.stage === 1 ? 200 : out.funnel[s.stage - 2].kept, `stage ${s.stage} adds up`);
    const winner = out.ranked[0].raw;
    assert.ok(!/reaction|#shorts|Monet|news/i.test(winner.title), winner.title);
    assert.ok(out.verdicts.length === 1 && out.ranked[0].raw.youtubeId === out.verdicts[0].youtubeId);
  });

  await test('Gemini helpers: YouTube URLs marked supported; low media resolution injected', async () => {
    const fake = { supportedUrls: { '*': [/^https:\/\/files\//] }, modelId: 'm', doGenerate() { return this.modelId; } };
    const w = withYoutubeUrls(fake);
    const urls = (await (w.supportedUrls as unknown as Promise<Record<string, RegExp[]>>)) ?? {};
    assert.ok(urls['video/*'].some((r) => r.test('https://www.youtube.com/watch?v=abcdefgh')));
    assert.ok(urls['*'].length === 1, 'keeps provider patterns');
    assert.equal(w.doGenerate(), 'm', 'methods still work through the prototype');
    const body = JSON.stringify({ contents: [{ parts: [{ fileData: { fileUri: 'https://www.youtube.com/watch?v=x' } }] }], generationConfig: { temperature: 0 } });
    assert.equal(JSON.parse(lowResVideoBody(body)).generationConfig.mediaResolution, 'MEDIA_RESOLUTION_LOW');
    assert.equal(lowResVideoBody('{"contents":[]}'), '{"contents":[]}');
  });

  console.log(`\n${passed} funnel tests passed`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
